"""Vercel Python Serverless Function for /api/enquiries.

Note: Vercel serverless filesystems (/tmp) are ephemeral across cold starts.
Configure SMTP environment variables in Vercel Project Settings to receive
every enquiry directly in your email inbox.
"""

from __future__ import annotations

import csv
import io
import json
import os
import re
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse

STORE_PATH = Path("/tmp/enquiries.json")
ALLOWED_STATUSES = {"New", "Contacted", "Proposal Sent", "Closed"}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
CSV_FIELDS = [
    "id",
    "created_at",
    "status",
    "name",
    "phone",
    "email",
    "company",
    "service",
    "budget",
    "timeline",
    "message",
]


def load_records() -> list[dict]:
    if not STORE_PATH.exists():
        return []
    try:
        data = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_records(records: list[dict]) -> None:
    STORE_PATH.write_text(json.dumps(records, indent=2, ensure_ascii=False), encoding="utf-8")


def maybe_send_email(record: dict) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    notify_to = os.getenv("NOTIFY_TO", user).strip()
    if not (host and user and password and notify_to):
        return False

    port = int(os.getenv("SMTP_PORT", "587"))
    msg = EmailMessage()
    msg["Subject"] = f"New Website Enquiry from {record['name']} ({record['service']})"
    msg["From"] = user
    msg["To"] = notify_to
    msg.set_content(
        "\n".join(
            [
                "You received a new website enquiry:",
                "",
                f"Name:      {record['name']}",
                f"WhatsApp:  {record['phone']}",
                f"Email:     {record['email']}",
                f"Company:   {record['company'] or '-'}",
                f"Service:   {record['service']}",
                f"Budget:    {record['budget']}",
                f"Timeline:  {record['timeline']}",
                f"Date:      {record['created_at']}",
                "",
                "Message:",
                record["message"],
            ]
        )
    )
    try:
        with smtplib.SMTP(host, port, timeout=10) as smtp:
            smtp.starttls()
            smtp.login(user, password)
            smtp.send_message(msg)
        return True
    except Exception as exc:
        print(f"[email] Failed: {exc}")
        return False


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 1_000_000:
            return None
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        records = load_records()
        records.sort(key=lambda r: r.get("created_at", ""), reverse=True)

        if path.endswith("/export.csv"):
            buf = io.StringIO()
            writer = csv.DictWriter(buf, fieldnames=CSV_FIELDS)
            writer.writeheader()
            for rec in records:
                writer.writerow({k: rec.get(k, "") for k in CSV_FIELDS})
            raw = buf.getvalue().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="kinetix-enquiries.csv"')
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        self._send_json(200, {"enquiries": records, "count": len(records)})

    def do_POST(self) -> None:
        body = self._read_json()
        if body is None:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        name = str(body.get("name", "")).strip()
        phone = str(body.get("phone", "")).strip()
        email = str(body.get("email", "")).strip()
        company = str(body.get("company", "")).strip()
        service = str(body.get("service", "Custom Website")).strip()
        budget = str(body.get("budget", "Not specified")).strip()
        timeline = str(body.get("timeline", "Flexible")).strip()
        message = str(body.get("message", "")).strip()

        if len(name) < 2:
            self._send_json(400, {"error": "Please enter your full name."})
            return
        if len(re.sub(r"\D", "", phone)) < 7:
            self._send_json(400, {"error": "Please enter a valid WhatsApp number."})
            return
        if not EMAIL_RE.match(email):
            self._send_json(400, {"error": "Please enter a valid email address."})
            return
        if len(message) < 5:
            self._send_json(400, {"error": "Please share a brief note about your project."})
            return

        record = {
            "id": uuid.uuid4().hex[:10].upper(),
            "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            "status": "New",
            "name": name,
            "phone": phone,
            "email": email,
            "company": company,
            "service": service,
            "budget": budget,
            "timeline": timeline,
            "message": message,
        }

        records = load_records()
        records.insert(0, record)
        save_records(records)

        email_sent = maybe_send_email(record)
        self._send_json(
            201,
            {
                "ok": True,
                "message": "Enquiry received! We’ll reach out within 24 hours.",
                "email_sent": email_sent,
                "enquiry": record,
            },
        )

    def do_PATCH(self) -> None:
        path = urlparse(self.path).path
        enquiry_id = path.rstrip("/").split("/")[-1]
        body = self._read_json()
        if body is None:
            self._send_json(400, {"error": "Invalid JSON body"})
            return
        new_status = str(body.get("status", "")).strip()
        if new_status not in ALLOWED_STATUSES:
            self._send_json(400, {"error": "Invalid status value"})
            return

        records = load_records()
        for rec in records:
            if rec.get("id") == enquiry_id:
                rec["status"] = new_status
                save_records(records)
                self._send_json(200, {"ok": True, "enquiry": rec})
                return
        self._send_json(404, {"error": "Enquiry not found"})

    def do_DELETE(self) -> None:
        path = urlparse(self.path).path
        enquiry_id = path.rstrip("/").split("/")[-1]
        records = load_records()
        new_records = [r for r in records if r.get("id") != enquiry_id]
        if len(new_records) == len(records):
            self._send_json(404, {"error": "Enquiry not found"})
            return
        save_records(new_records)
        self._send_json(200, {"ok": True, "deleted": enquiry_id})

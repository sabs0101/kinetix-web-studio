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
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
FIELD_LIMITS = {
    "name": 120,
    "phone": 32,
    "email": 254,
    "company": 120,
    "service": 100,
    "budget": 80,
    "timeline": 80,
    "message": 3000,
}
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


def csv_safe(value: object) -> str:
    text = str(value if value is not None else "")
    if text.startswith(CSV_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def sanitize_header_text(value: str) -> str:
    return re.sub(r"[\r\n]+", " ", value).strip()


def validate_enquiry_payload(body: dict) -> tuple[dict | None, str | None]:
    name = str(body.get("name", "")).strip()
    phone = str(body.get("phone", "")).strip()
    email = str(body.get("email", "")).strip()
    company = str(body.get("company", "")).strip()
    service = str(body.get("service", "Custom Website")).strip() or "Custom Website"
    budget = str(body.get("budget", "Not specified")).strip() or "Not specified"
    timeline = str(body.get("timeline", "Flexible")).strip() or "Flexible"
    message = str(body.get("message", "")).strip()

    cleaned = {
        "name": name,
        "phone": phone,
        "email": email,
        "company": company,
        "service": service,
        "budget": budget,
        "timeline": timeline,
        "message": message,
    }
    for field, limit in FIELD_LIMITS.items():
        if len(cleaned[field]) > limit:
            return None, f"{field.capitalize()} must be {limit} characters or fewer."

    digits = re.sub(r"\D", "", phone)
    if len(name) < 2:
        return None, "Please enter your full name."
    if len(digits) < 7 or len(digits) > 20:
        return None, "Please enter a valid WhatsApp / phone number."
    if not EMAIL_RE.match(email):
        return None, "Please enter a valid email address."
    if len(message) < 5:
        return None, "Please share a brief note about your project."
    return cleaned, None


def extract_enquiry_id(path: str) -> str | None:
    prefix = "/api/enquiries/"
    if not path.startswith(prefix):
        return None
    enquiry_id = path[len(prefix) :].rstrip("/")
    if not enquiry_id or "/" in enquiry_id or not ID_RE.match(enquiry_id):
        return None
    return enquiry_id


def load_records() -> list[dict]:
    if not STORE_PATH.exists():
        return []
    try:
        data = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_records(records: list[dict]) -> None:
    tmp_path = STORE_PATH.with_suffix(f".{uuid.uuid4().hex}.tmp")
    try:
        tmp_path.write_text(json.dumps(records, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp_path, STORE_PATH)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def maybe_send_email(record: dict) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    notify_to = os.getenv("NOTIFY_TO", user).strip()
    if not (host and user and password and notify_to):
        return False

    try:
        port = int(os.getenv("SMTP_PORT", "587"))
    except ValueError:
        port = 587

    msg = EmailMessage()
    subject_name = sanitize_header_text(record["name"])
    subject_service = sanitize_header_text(record["service"])
    msg["Subject"] = f"New Website Enquiry from {subject_name} ({subject_service})"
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
    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict | None:
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except (TypeError, ValueError):
            return None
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
        self._send_security_headers()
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
                writer.writerow({k: csv_safe(rec.get(k, "")) for k in CSV_FIELDS})
            raw = buf.getvalue().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="kinetix-enquiries.csv"')
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self._send_security_headers()
            self.end_headers()
            self.wfile.write(raw)
            return

        self._send_json(200, {"enquiries": records, "count": len(records), "storage": "ephemeral-tmp"})

    def do_POST(self) -> None:
        body = self._read_json()
        if body is None:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        cleaned, error = validate_enquiry_payload(body)
        if error or cleaned is None:
            self._send_json(400, {"error": error or "Invalid enquiry payload."})
            return

        record = {
            "id": uuid.uuid4().hex[:10].upper(),
            "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            "status": "New",
            **cleaned,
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
        enquiry_id = extract_enquiry_id(path)
        if not enquiry_id:
            self._send_json(400, {"error": "Invalid enquiry ID"})
            return

        body = self._read_json()
        if body is None:
            self._send_json(400, {"error": "Invalid JSON body"})
            return
        new_status = str(body.get("status", "")).strip()
        if new_status not in ALLOWED_STATUSES:
            self._send_json(
                400,
                {"error": f"Status must be one of: {', '.join(sorted(ALLOWED_STATUSES))}"},
            )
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
        enquiry_id = extract_enquiry_id(path)
        if not enquiry_id:
            self._send_json(400, {"error": "Invalid enquiry ID"})
            return

        records = load_records()
        new_records = [r for r in records if r.get("id") != enquiry_id]
        if len(new_records) == len(records):
            self._send_json(404, {"error": "Enquiry not found"})
            return
        save_records(new_records)
        self._send_json(200, {"ok": True, "deleted": enquiry_id})

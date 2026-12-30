"""Zero-dependency Python server for Kinetix Studio website and enquiry backend.

Usage:
    python server.py

Optional environment variables for email notifications:
    SMTP_HOST   (e.g. smtp.gmail.com)
    SMTP_PORT   (default: 587)
    SMTP_USER   (your sender email)
    SMTP_PASS   (your app password)
    NOTIFY_TO   (recipient email; defaults to SMTP_USER)
    PORT        (default: 8000)
"""

from __future__ import annotations

import csv
import io
import json
import mimetypes
import os
import re
import smtplib
import threading
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DATA_DIR = BASE_DIR / "data"
JSON_STORE = DATA_DIR / "enquiries.json"
CSV_STORE = DATA_DIR / "enquiries.csv"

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

ALLOWED_STATUSES = {"New", "Contacted", "Proposal Sent", "Closed"}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
LOCK = threading.Lock()


def ensure_storage() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not JSON_STORE.exists():
        JSON_STORE.write_text("[]", encoding="utf-8")
    if not CSV_STORE.exists():
        with CSV_STORE.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
            writer.writeheader()


def load_enquiries() -> list[dict]:
    ensure_storage()
    try:
        data = json.loads(JSON_STORE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def save_enquiries(records: list[dict]) -> None:
    ensure_storage()
    JSON_STORE.write_text(json.dumps(records, indent=2, ensure_ascii=False), encoding="utf-8")
    with CSV_STORE.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        writer.writeheader()
        for rec in records:
            writer.writerow({k: rec.get(k, "") for k in CSV_FIELDS})


def maybe_send_email_notification(record: dict) -> bool:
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
                f"Name:     {record['name']}",
                f"Phone:    {record['phone']}",
                f"Email:    {record['email']}",
                f"Company:  {record['company'] or '-'}",
                f"Service:  {record['service']}",
                f"Budget:   {record['budget']}",
                f"Timeline: {record['timeline']}",
                f"Date:     {record['created_at']}",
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
        print(f"[email] Failed to send notification: {exc}")
        return False


class StudioHandler(BaseHTTPRequestHandler):
    server_version = "KinetixStudio/1.0"

    def _send_json(self, status: int, payload: dict | list) -> None:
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

    def _read_json_body(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 1_000_000:
            return None
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            return body if isinstance(body, dict) else None
        except Exception:
            return None

    def _serve_static(self, rel_path: str) -> None:
        rel_path = rel_path.lstrip("/")
        if rel_path in ("", "index"):
            target = PUBLIC_DIR / "index.html"
        elif rel_path in ("admin", "admin/", "enquiries"):
            target = PUBLIC_DIR / "admin.html"
        else:
            target = (PUBLIC_DIR / rel_path).resolve()

        # Prevent directory traversal outside PUBLIC_DIR
        try:
            target.relative_to(PUBLIC_DIR.resolve())
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return

        if not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return

        content_type, _ = mimetypes.guess_type(str(target))
        if content_type is None:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in (
            "application/javascript",
            "application/json",
        ):
            content_type = f"{content_type}; charset=utf-8"

        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json(HTTPStatus.OK, {"ok": True, "service": "kinetix-studio"})
            return

        if path == "/api/enquiries":
            with LOCK:
                records = load_enquiries()
            records.sort(key=lambda r: r.get("created_at", ""), reverse=True)
            self._send_json(HTTPStatus.OK, {"enquiries": records, "count": len(records)})
            return

        if path == "/api/enquiries/export.csv":
            with LOCK:
                records = load_enquiries()
            buf = io.StringIO()
            writer = csv.DictWriter(buf, fieldnames=CSV_FIELDS)
            writer.writeheader()
            for rec in records:
                writer.writerow({k: rec.get(k, "") for k in CSV_FIELDS})
            data = buf.getvalue().encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="kinetix-enquiries.csv"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/enquiries":
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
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
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter your full name."})
            return
        if len(re.sub(r"\D", "", phone)) < 7:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a valid phone number."})
            return
        if not EMAIL_RE.match(email):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Please enter a valid email address."})
            return
        if len(message) < 5:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Please share a brief note about your project."},
            )
            return

        record = {
            "id": uuid.uuid4().hex[:10].upper(),
            "created_at": datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S %z"),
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

        with LOCK:
            records = load_enquiries()
            records.insert(0, record)
            save_enquiries(records)

        email_sent = maybe_send_email_notification(record)
        print(
            f"[enquiry] #{record['id']} | {record['name']} | {record['phone']} | "
            f"{record['email']} | {record['service']} | email_sent={email_sent}"
        )

        self._send_json(
            HTTPStatus.CREATED,
            {
                "ok": True,
                "message": "Enquiry received! Our team will reach out within 24 hours.",
                "email_sent": email_sent,
                "enquiry": record,
            },
        )

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        prefix = "/api/enquiries/"
        if not parsed.path.startswith(prefix):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        enquiry_id = parsed.path[len(prefix) :].strip()
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
            return

        new_status = str(body.get("status", "")).strip()
        if new_status not in ALLOWED_STATUSES:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": f"Status must be one of: {', '.join(sorted(ALLOWED_STATUSES))}"},
            )
            return

        with LOCK:
            records = load_enquiries()
            updated = None
            for rec in records:
                if rec.get("id") == enquiry_id:
                    rec["status"] = new_status
                    updated = rec
                    break
            if updated is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Enquiry not found"})
                return
            save_enquiries(records)

        self._send_json(HTTPStatus.OK, {"ok": True, "enquiry": updated})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        prefix = "/api/enquiries/"
        if not parsed.path.startswith(prefix):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})
            return

        enquiry_id = parsed.path[len(prefix) :].strip()
        with LOCK:
            records = load_enquiries()
            new_records = [r for r in records if r.get("id") != enquiry_id]
            if len(new_records) == len(records):
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Enquiry not found"})
                return
            save_enquiries(new_records)

        self._send_json(HTTPStatus.OK, {"ok": True, "deleted": enquiry_id})

    def log_message(self, format: str, *args) -> None:
        print(f"[http] {self.address_string()} - {format % args}")


def main() -> None:
    ensure_storage()
    port = int(os.getenv("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), StudioHandler)
    print("=" * 60)
    print(f"  Kinetix Studio running at:   http://localhost:{port}")
    print(f"  Enquiries Inbox (Admin):     http://localhost:{port}/admin")
    print(f"  Saved enquiries JSON:        {JSON_STORE}")
    print(f"  Saved enquiries CSV:         {CSV_STORE}")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

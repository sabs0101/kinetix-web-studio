"""Unit and integration tests for Kinetix Studio backend (zero dependencies)."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import server  # noqa: E402
from api import enquiries as vercel_api  # noqa: E402


class BackendHelperTests(unittest.TestCase):
    def test_csv_safe_neutralizes_formula_prefixes(self) -> None:
        for mod in (server, vercel_api):
            self.assertEqual(mod.csv_safe("=SUM(A1:A2)"), "'=SUM(A1:A2)")
            self.assertEqual(mod.csv_safe("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0")
            self.assertEqual(mod.csv_safe("-1+1"), "'-1+1")
            self.assertEqual(mod.csv_safe("@IMPORTXML"), "'@IMPORTXML")
            self.assertEqual(mod.csv_safe("Normal Text"), "Normal Text")

    def test_sanitize_header_text_strips_crlf(self) -> None:
        for mod in (server, vercel_api):
            self.assertEqual(mod.sanitize_header_text("Alice\r\nBcc: evil@x.com"), "Alice Bcc: evil@x.com")

    def test_extract_enquiry_id_rejects_invalid_paths(self) -> None:
        for mod in (server, vercel_api):
            self.assertEqual(mod.extract_enquiry_id("/api/enquiries/ABC123DEF0"), "ABC123DEF0")
            self.assertEqual(mod.extract_enquiry_id("/api/enquiries/ABC123/"), "ABC123")
            self.assertIsNone(mod.extract_enquiry_id("/api/enquiries"))
            self.assertIsNone(mod.extract_enquiry_id("/api/enquiries/"))
            self.assertIsNone(mod.extract_enquiry_id("/api/enquiries/a/b"))
            self.assertIsNone(mod.extract_enquiry_id("/api/enquiries/../secret"))

    def test_validate_enquiry_payload_enforces_limits(self) -> None:
        valid = {
            "name": "Priya Sharma",
            "phone": "+91 98765 43210",
            "email": "priya@example.com",
            "company": "Solskin",
            "service": "Custom Website Development",
            "budget": "$1,199 - Growth Studio",
            "timeline": "Within a month",
            "message": "Looking to launch a sleek D2C skincare store.",
        }
        for mod in (server, vercel_api):
            cleaned, err = mod.validate_enquiry_payload(valid)
            self.assertIsNone(err)
            self.assertEqual(cleaned["name"], "Priya Sharma")

            _, err = mod.validate_enquiry_payload({**valid, "name": "A" * 121})
            self.assertIsNotNone(err)

            _, err = mod.validate_enquiry_payload({**valid, "phone": "123"})
            self.assertIsNotNone(err)

            _, err = mod.validate_enquiry_payload({**valid, "email": "bad-email"})
            self.assertIsNotNone(err)

            _, err = mod.validate_enquiry_payload({**valid, "message": "hi"})
            self.assertIsNotNone(err)


class ServerIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_data = server.DATA_DIR
        self._orig_json = server.JSON_STORE
        self._orig_csv = server.CSV_STORE

        tmp_path = Path(self._tmp.name)
        server.DATA_DIR = tmp_path
        server.JSON_STORE = tmp_path / "enquiries.json"
        server.CSV_STORE = tmp_path / "enquiries.csv"
        server.ensure_storage()

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.StudioHandler)
        self.port = self.httpd.server_address[1]
        self.base = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        server.DATA_DIR = self._orig_data
        server.JSON_STORE = self._orig_json
        server.CSV_STORE = self._orig_csv
        self._tmp.cleanup()

    def _req(self, method: str, path: str, payload: dict | None = None, headers: dict | None = None):
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        req_headers = {"Content-Type": "application/json"} if payload is not None else {}
        if headers:
            req_headers.update(headers)
        req = urllib.request.Request(f"{self.base}{path}", data=data, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, resp.read(), dict(resp.headers)
        except urllib.error.HTTPError as err:
            return err.code, err.read(), dict(err.headers)

    def test_health_and_favicon(self) -> None:
        status, body, headers = self._req("GET", "/api/health")
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertTrue(data["ok"])
        self.assertEqual(data["storage"], "local-file")
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")

        fav_status, _, _ = self._req("GET", "/favicon.ico")
        self.assertEqual(fav_status, 204)

    def test_crud_and_csv_export_protection(self) -> None:
        status, body, _ = self._req(
            "POST",
            "/api/enquiries",
            {
                "name": "=EVIL()",
                "phone": "+91 98765 43210",
                "email": "test@example.com",
                "company": "+Acme",
                "service": "Custom Website Development",
                "budget": "₹99,000 - Growth Studio",
                "timeline": "ASAP (1-2 weeks)",
                "message": "Need a fast animated website for our launch.",
            },
        )
        self.assertEqual(status, 201)
        created = json.loads(body)["enquiry"]
        enquiry_id = created["id"]

        # GET list
        status, body, _ = self._req("GET", "/api/enquiries")
        self.assertEqual(status, 200)
        listed = json.loads(body)
        self.assertEqual(listed["count"], 1)
        self.assertEqual(listed["storage"], "local-file")

        # CSV export neutralizes formula cells and disables caching
        status, csv_bytes, headers = self._req("GET", "/api/enquiries/export.csv")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Cache-Control"), "no-store")
        csv_text = csv_bytes.decode("utf-8")
        self.assertIn("'=EVIL()", csv_text)
        self.assertIn("'+Acme", csv_text)

        # PATCH status
        status, body, _ = self._req("PATCH", f"/api/enquiries/{enquiry_id}", {"status": "Contacted"})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["enquiry"]["status"], "Contacted")

        # Invalid ID rejected cleanly
        status, _, _ = self._req("PATCH", "/api/enquiries/bad/path", {"status": "Closed"})
        self.assertEqual(status, 400)

        # DELETE
        status, _, _ = self._req("DELETE", f"/api/enquiries/{enquiry_id}")
        self.assertEqual(status, 200)

        status, body, _ = self._req("GET", "/api/enquiries")
        self.assertEqual(json.loads(body)["count"], 0)


if __name__ == "__main__":
    unittest.main()

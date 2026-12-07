import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

from server import create_server, summarize

CSV = (
    "date,channel,spend,clicks,results,attributed_revenue\n"
    "2026-11-01,Search,100,10,0,0\n"
    "2026-11-02,Social,200,40,5,600\n"
)


class CampaignApiTest(unittest.TestCase):
    def test_totals_and_zero_denominators(self):
        report = summarize(CSV)
        self.assertEqual((report["total"]["cpc"], report["total"]["cpr"], report["total"]["roas"]), (6, 60, 2))
        self.assertIsNone(next(row for row in report["channels"] if row["name"] == "Search")["cpr"])
        with self.assertRaisesRegex(ValueError, "중복"):
            summarize(CSV + CSV.splitlines()[1] + "\n")

    def test_account_isolation_invalid_upload_and_logout(self):
        origin = "http://localhost:3000"
        with tempfile.TemporaryDirectory() as directory:
            server = create_server(0, Path(directory) / "campaign.sqlite3", [origin])
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()

            def call(method, path, data=None, token=None, request_origin=origin):
                connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                headers = {"Origin": request_origin, "Content-Type": "application/json"}
                if token:
                    headers["Authorization"] = f"Bearer {token}"
                try:
                    connection.request(method, path, json.dumps(data) if data is not None else None, headers)
                    response = connection.getresponse()
                    body = response.read()
                    return response.status, json.loads(body) if body else None
                finally:
                    connection.close()

            try:
                self.assertEqual(call("GET", "/report")[0], 401)
                self.assertEqual(call("GET", "/health", request_origin="https://unrelated.example")[0], 403)
                tokens = []
                for user in ("first", "second"):
                    status, session = call("POST", "/register", {"login": user, "password": "synthetic-test-only"})
                    self.assertEqual(status, 200)
                    tokens.append(session["token"])
                first, second = tokens
                self.assertEqual(call("GET", "/session", token=first), (200, {"login": "first"}))
                payload = {"csv": CSV, "currency": "KRW", "resultType": "구매", "name": "campaign.csv"}
                self.assertEqual(call("POST", "/report", payload, first)[0], 200)
                self.assertIsNone(call("GET", "/report", token=second)[1]["report"])
                self.assertEqual(call("POST", "/report", {**payload, "csv": "broken"}, first)[0], 400)
                self.assertEqual(call("GET", "/report", token=first)[1]["report"]["total"]["roas"], 2)
                self.assertEqual(call("POST", "/logout", {}, first)[0], 204)
                self.assertEqual(call("GET", "/report", token=first)[0], 401)
                status, signed_in = call("POST", "/login", {"login": "first", "password": "synthetic-test-only"})
                self.assertEqual(status, 200)
                self.assertEqual(call("GET", "/report", token=signed_in["token"])[1]["report"]["name"], "campaign.csv")
            finally:
                server.shutdown()
                server.server_close()
                thread.join()


if __name__ == "__main__":
    unittest.main()

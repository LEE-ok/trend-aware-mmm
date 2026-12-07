import json
import sqlite3
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

from server import create_server, inspect_csv, summarize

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

    def test_preview_aliases_and_partial_metrics(self):
        raw = "날짜,광고 매체,비용,링크 클릭\n2026-11-01,검색,100,10\n2026-11-02,검색,200,\n"
        preview = inspect_csv(raw)
        self.assertEqual(preview["mapping"]["clicks"], "링크 클릭")
        self.assertEqual(preview["sample"][0][1], "검색")
        summarized = summarize(raw, preview["mapping"])
        self.assertEqual(summarized["total"]["spend"], 300)
        self.assertIsNone(summarized["total"]["cpc"])
        self.assertIsNone(summarized["total"]["roas"])
        raw = "날짜,매체,비용\n2026-11-01,검색,-10\n"
        with self.assertRaisesRegex(ValueError, "2행"):
            summarize(raw, inspect_csv(raw)["mapping"])

    def test_platform_export_with_preamble_and_thousands_separators(self):
        raw = ('Google Ads campaign report\r\nDec 1 – Dec 7, 2026\r\n'
               'Day;Ad network type;Cost (KRW);Clicks;Conversions;Conv. value\r\n'
               '2026. 12. 7.;Search;1,234.50;1,000;—;2,469\r\n')
        preview = inspect_csv(raw)
        self.assertEqual(preview["headerRow"], 3)
        self.assertEqual(preview["mapping"]["spend"], "Cost (KRW)")
        report = summarize(raw, preview["mapping"])
        self.assertEqual(report["start"], "2026-12-07")
        self.assertEqual(report["total"]["spend"], 1234.5)
        self.assertEqual(report["total"]["clicks"], 1000)
        self.assertEqual(report["total"]["roas"], 2)
        self.assertIsNone(report["total"]["cpr"])
        duplicate = "title\n날짜,채널,광고비,광고비\n2026-12-07,검색,100,100\n"
        with self.assertRaisesRegex(ValueError, "2행"):
            inspect_csv(duplicate)

    def test_single_platform_campaign_rows(self):
        csv_text = ("Day,Campaign ID,Campaign name,Cost,Clicks\n"
                    "2026-12-01,111,Brand,120,30\n"
                    "2026-12-01,222,Brand,180,70\n")
        preview = inspect_csv(csv_text)
        self.assertEqual(preview["mapping"]["campaign"], "Campaign ID")
        self.assertNotIn("channel", preview["mapping"])
        with self.assertRaisesRegex(ValueError, "채널 이름"):
            summarize(csv_text, preview["mapping"])
        report = summarize(csv_text, preview["mapping"], "Google Ads")
        self.assertEqual(report["channels"][0]["name"], "Google Ads")
        self.assertEqual(report["total"]["spend"], 300)
        self.assertEqual(report["total"]["cpc"], 3)
        with self.assertRaisesRegex(ValueError, "중복"):
            summarize(csv_text + csv_text.splitlines()[1] + "\n", preview["mapping"], "Google Ads")

    def test_account_isolation_invalid_upload_and_logout(self):
        origin = "http://localhost:3000"
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "campaign.sqlite3"
            server = create_server(0, database, [origin])
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()

            def call(method, path, data=None, token=None, request_origin=origin, cookie=None, include_cookie=False):
                connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                headers = {"Origin": request_origin, "Content-Type": "application/json"}
                if token:
                    headers["Authorization"] = f"Bearer {token}"
                if cookie:
                    headers["Cookie"] = cookie
                try:
                    connection.request(method, path, json.dumps(data) if data is not None else None, headers)
                    response = connection.getresponse()
                    body = response.read()
                    result = response.status, json.loads(body) if body else None
                    return (*result, response.getheader("Set-Cookie")) if include_cookie else result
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
                self.assertEqual(call("POST", "/report/preview", {"csv": CSV}, first)[0], 200)
                self.assertEqual(call("POST", "/report", {**payload, "name": "next.csv"}, first)[0], 200)
                self.assertEqual([row["name"] for row in call("GET", "/report", token=first)[1]["reports"]], ["next.csv", "campaign.csv"])
                self.assertEqual(call("GET", "/report", token=second)[1]["reports"], [])
                self.assertEqual(call("POST", "/logout", {}, first)[0], 204)
                self.assertEqual(call("GET", "/report", token=first)[0], 401)
                status, signed_in = call("POST", "/login", {"login": "first", "password": "synthetic-test-only"})
                self.assertEqual(status, 200)
                self.assertEqual(call("GET", "/report", token=signed_in["token"])[1]["report"]["name"], "next.csv")

                credentials = {"login": "first", "password": "synthetic-test-only", "remember": True}
                status, _, cookie_header = call("POST", "/login", credentials, include_cookie=True)
                self.assertEqual(status, 200)
                for attribute in ("HttpOnly", "SameSite=Strict", "Max-Age=2592000"):
                    self.assertIn(attribute, cookie_header)
                cookie = cookie_header.split(";")[0]
                self.assertEqual(call("POST", "/resume", {}, cookie=cookie, request_origin="https://unrelated.example")[0], 403)
                self.assertEqual(call("GET", "/report", cookie=cookie)[0], 401)
                status, resumed = call("POST", "/resume", {}, cookie=cookie)
                self.assertEqual(status, 200)
                self.assertEqual(resumed["login"], "first")
                self.assertEqual(call("GET", "/report", token=resumed["token"])[1]["report"]["name"], "next.csv")
                status, _, cleared = call("POST", "/logout", {}, token=resumed["token"], cookie=cookie, include_cookie=True)
                self.assertEqual(status, 204)
                self.assertIn("Max-Age=0", cleared)
                self.assertEqual(call("POST", "/resume", {}, cookie=cookie)[0], 204)
                self.assertEqual(call("GET", "/report", token=resumed["token"])[0], 401)

                _, _, renewed = call("POST", "/login", credentials, include_cookie=True)
                second_cookie = renewed.split(";")[0]
                with sqlite3.connect(database) as connection:
                    connection.execute("UPDATE remembered_sessions SET expires = 0")
                self.assertEqual(call("POST", "/resume", {}, cookie=second_cookie)[0], 204)
                _, _, cleared = call("POST", "/login", {**credentials, "remember": False}, include_cookie=True)
                self.assertIn("Max-Age=0", cleared)
            finally:
                server.shutdown()
                server.server_close()
                thread.join()


if __name__ == "__main__":
    unittest.main()

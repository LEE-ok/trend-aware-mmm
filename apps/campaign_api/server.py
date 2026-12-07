"""Local campaign workspace API. Run from the repository root."""
import argparse
import csv
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from datetime import date
from decimal import Decimal
from itertools import islice
from unicodedata import normalize as unicode_normalize
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

MAX_BODY = 2 * 1024 * 1024
FIELDS = ("date", "channel", "spend", "clicks", "results", "attributed_revenue")
MAPPING_FIELDS = (*FIELDS, "campaign")
SESSION_SECONDS = 8 * 60 * 60
REMEMBER_SECONDS = 30 * 24 * 60 * 60
REMEMBER_COOKIE = "budget_studio_remember_v1"


COLUMN_ALIASES = {
    "date": ("date", "day", "날짜", "일자", "보고 시작", "보고 시작일", "reporting starts", "start date", "기간 시작"),
    "channel": ("channel", "platform", "publisher platform", "ad network type", "media", "채널", "채널명", "게시 플랫폼", "광고 네트워크 유형", "매체", "광고 매체"),
    "spend": ("spend", "cost", "amount spent", "total cost", "광고비", "비용", "지출", "지출 금액"),
    "campaign": ("campaign id", "campaign", "campaign name", "캠페인 ID", "캠페인", "캠페인 이름", "캠페인명"),
    "clicks": ("clicks", "link clicks", "클릭", "클릭수", "링크 클릭"),
    "results": ("results", "conversions", "purchases", "결과", "전환", "전환수", "구매", "구매 수", "all conversions", "모든 전환수"),
    "attributed_revenue": ("attributed revenue", "conversion value", "purchase conversion value", "conv. value", "전환 가치 합계", "구매 전환 가치", "기여 매출", "광고 기여 매출", "전환 가치"),
}


def detect_mapping(fields):
    def normalize(value):
        value = unicode_normalize("NFKC", value).strip()
        value = re.sub(r"\s*\((?:[A-Z]{3}|원)\)$", "", value)
        return re.sub(r"[\s_.-]+", "", value.casefold())

    headers = [(name, normalize(name)) for name in fields]
    suggested = {}
    for field, aliases in COLUMN_ALIASES.items():
        accepted = {normalize(alias) for alias in aliases}
        matches = [name for name, normalized in headers if normalized in accepted]
        if field == "campaign" and len(matches) > 1:
            matches = [name for name in matches if normalize(name) in {"campaignid", "캠페인id"}]
        if len(matches) == 1:
            suggested[field] = matches[0]
    return suggested


def csv_reader(csv_text):
    contents = csv_text.lstrip("\ufeff")
    candidates = []
    for order, delimiter in enumerate((",", "\t", ";")):
        rows = csv.reader(io.StringIO(contents), delimiter=delimiter, strict=True)
        offset = 0
        try:
            for fields in islice(rows, 12):
                if 3 <= len(fields) <= 200 and any(field.strip() for field in fields):
                    suggested = detect_mapping(fields)
                    score = (sum(field in suggested for field in FIELDS[:3]), -offset, len(suggested), -order)
                    candidates.append((score, offset, delimiter))
                offset = rows.line_num
        except csv.Error:
            continue
    if not candidates:
        raise ValueError("파일 위쪽에 중복 없이 제목 행을 넣으세요. 날짜, 채널, 광고비 열이 필요합니다.")
    _, offset, delimiter = max(candidates)
    stream = io.StringIO(contents)
    for _ in range(offset):
        stream.readline()
    reader = csv.DictReader(stream, delimiter=delimiter, strict=True)
    fields = reader.fieldnames
    if not fields or len(set(fields)) != len(fields) or any(not field.strip() or len(field) > 140 for field in fields):
        raise ValueError(f"{offset + 1}행 · 빈 제목이나 중복된 제목을 정리하세요.")
    return reader, fields, offset


def inspect_csv(csv_text):
    reader, fields, offset = csv_reader(csv_text)
    suggested = detect_mapping(fields)
    sample = []
    for row in reader:
        if None in row:
            raise ValueError(f"{offset + reader.line_num}행 · 제목 행보다 열이 많습니다.")
        sample.append([str(row.get(field) or "")[:100] for field in fields])
        if len(sample) == 3:
            break
    if not sample:
        raise ValueError("분석할 캠페인 행이 없습니다.")
    return {"fields": fields, "mapping": suggested, "sample": sample, "headerRow": offset + 1}


def summarize(csv_text, mapping=None, default_channel=None):
    reader, fields, offset = csv_reader(csv_text)
    selected = detect_mapping(fields) if mapping is None else mapping
    if not isinstance(selected, dict) or any(key not in MAPPING_FIELDS or not isinstance(value, str) or value not in fields for key, value in selected.items()):
        raise ValueError("파일에 있는 열을 분석 항목에 연결하세요.")
    if len(set(selected.values())) != len(selected) or not {"date", "spend"}.issubset(selected):
        raise ValueError("날짜와 광고비를 서로 다른 열에 연결하세요.")
    if "channel" not in selected:
        default_channel = default_channel.strip() if isinstance(default_channel, str) else ""
        if not 1 <= len(default_channel) <= 80:
            raise ValueError("채널 열을 연결하거나 파일 전체에 적용할 채널 이름을 입력하세요.")
    channels = {}
    dates = set()
    seen = set()

    def number(raw, money):
        pattern = r"[0-9]{1,12}(?:\.[0-9]{1,2})?" if money else r"[0-9]{1,12}"
        text = unicode_normalize("NFKC", raw or "").strip()
        if re.fullmatch(r"[0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?", text):
            text = text.replace(",", "")
        if not re.fullmatch(pattern, text):
            raise ValueError("광고비·기여 매출은 0 이상의 숫자, 클릭·결과는 0 이상의 정수여야 합니다.")
        return int(Decimal(text) * (100 if money else 1))

    for row in reader:
        if len(seen) >= 20000:
            raise ValueError("CSV는 최대 20,000행까지 가져올 수 있습니다.")
        try:
            day = (row[selected["date"]] or "").strip()
            try:
                parts = re.fullmatch(r"([0-9]{4})\s*[-/.]\s*([0-9]{1,2})\s*[-/.]\s*([0-9]{1,2})\.?", day)
                if not parts:
                    raise ValueError
                day = date(*map(int, parts.groups())).isoformat()
            except ValueError:
                raise ValueError("날짜는 연도부터 적어 주세요. 예: 2026-12-07.") from None
            channel = (row[selected["channel"]] or "").strip() if "channel" in selected else default_channel
            campaign = (row[selected["campaign"]] or "").strip() if "campaign" in selected else ""
            if not 1 <= len(channel) <= 80 or None in row:
                raise ValueError("채널명이나 CSV 열 개수를 확인하세요.")
            if "campaign" in selected and not campaign:
                raise ValueError("연결한 캠페인 열에 빠진 값이 있습니다.")
            key = (day, channel, campaign)
            if key in seen:
                raise ValueError("같은 날짜·채널·캠페인이 중복됩니다. 캠페인 식별자를 연결하거나 중복 행을 먼저 집계하세요.")
            if channel not in channels and len(channels) >= 100:
                raise ValueError("채널은 최대 100개까지 지원합니다.")
            seen.add(key)
            dates.add(day)
            totals = channels.setdefault(channel, [0, 0, 0, 0])
            for i, field in enumerate(FIELDS[2:]):
                raw = row.get(selected.get(field))
                if field != "spend" and (raw or "").strip() in ("", "-", "—", "–"):
                    totals[i] = None
                    continue
                value = number(raw, i in (0, 3))
                if totals[i] is not None:
                    totals[i] += value
                    if totals[i] > 10**14:
                        raise ValueError("항목의 합계가 지원 범위를 초과합니다.")
        except ValueError as exc:
            raise ValueError(f"{offset + reader.line_num}행 · {exc}") from exc
    if not seen:
        raise ValueError("분석할 캠페인 행이 없습니다.")

    def metrics(totals):
        spend, clicks, results, revenue = totals
        return dict(spend=spend / 100, clicks=clicks, results=results,
                    revenue=revenue / 100 if revenue is not None else None,
                    cpc=spend / 100 / clicks if clicks else None,
                    cpr=spend / 100 / results if results else None,
                    roas=revenue / spend if spend and revenue is not None else None)

    totals = [sum(values) if None not in values else None for values in zip(*channels.values())]
    return {
        "start": min(dates), "end": max(dates), "rows": len(seen),
        "total": metrics(totals),
        "channels": [{"name": channel, **metrics(values)} for channel, values in
                     sorted(channels.items(), key=lambda pair: (-pair[1][0], pair[0]))],
    }


def campaign_workspace(db, user_id, login):
    rows = db.execute("SELECT id, summary FROM report_history WHERE user_id = ? ORDER BY id DESC LIMIT 50", (user_id,))
    reports = [{**json.loads(summary), "id": report_id} for report_id, summary in rows]
    return {"login": login, "report": reports[0] if reports else None, "reports": reports}


def digest_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64 * 1024 * 1024)


def remember_cookie(token=""):
    cookie = SimpleCookie()
    cookie[REMEMBER_COOKIE] = token
    cookie[REMEMBER_COOKIE].update({"path": "/", "httponly": True, "samesite": "Strict",
                                    "max-age": REMEMBER_SECONDS if token else 0})
    return cookie.output(header="").strip()


def revoke_remembered_browser(db, key):
    if not key:
        return
    db.execute("DELETE FROM sessions WHERE token IN (SELECT session FROM remembered_session_links WHERE remembered = ?)", (key,))
    db.execute("DELETE FROM remembered_session_links WHERE remembered = ?", (key,))
    db.execute("DELETE FROM remembered_sessions WHERE token = ?", (key,))


def issue_session(db, user_id, now, remembered=None):
    token = secrets.token_urlsafe(32)
    key = digest_token(token)
    db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
    db.execute("DELETE FROM remembered_session_links WHERE session NOT IN (SELECT token FROM sessions)")
    db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (key, user_id, now + SESSION_SECONDS))
    if remembered:
        db.execute("INSERT INTO remembered_session_links VALUES (?, ?)", (key, remembered))
    return token


class Api(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def reply(self, status, payload=None, *, cookie=None):
        origin = self.headers.get("Origin")
        self.send_response(status)
        if origin in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "true")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if payload is None:
            self.end_headers()
            return
        content = json.dumps(payload, ensure_ascii=False).encode()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_OPTIONS(self):
        self.reply(204 if self.headers.get("Origin") in self.server.origins else 403)

    def do_GET(self):
        self.dispatch()

    def do_POST(self):
        self.dispatch()

    def body(self):
        if self.headers.get_content_type() != "application/json":
            raise ValueError("JSON 요청이 필요합니다.")
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 < size <= MAX_BODY:
            raise ValueError("파일 또는 요청 크기를 확인하세요. 최대 2 MB입니다.")
        payload = json.loads(self.rfile.read(size))
        if not isinstance(payload, dict):
            raise ValueError("요청 형식을 확인하세요.")
        return payload

    def dispatch(self):
        origin = self.headers.get("Origin")
        if origin and origin not in self.server.origins:
            return self.reply(403, {"error": "허용된 대시보드 주소에서 접속하세요."})
        try:
            with closing(sqlite3.connect(self.server.database)) as db, db:
                self.route(db, self.command, self.path)
        except (ValueError, TypeError, csv.Error) as exc:
            self.reply(400, {"error": str(exc) if isinstance(exc, ValueError) and not isinstance(exc, json.JSONDecodeError)
                             else "CSV 또는 입력 형식을 확인하세요."})
        except sqlite3.Error:
            self.reply(503, {"error": "저장소를 사용할 수 없습니다. 잠시 후 다시 시도하세요."})

    def remembered_key(self):
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", ""))
            item = cookie.get(REMEMBER_COOKIE)
            if item and re.fullmatch(r"[a-zA-Z0-9_-]{43}", item.value):
                return digest_token(item.value)
        except CookieError:
            pass
        return None

    def route(self, db, method, path):
        if method == "GET" and path == "/health":
            return self.reply(200, {"ok": True})
        if method == "POST" and path == "/resume":
            if self.headers.get("Origin") not in self.server.origins:
                return self.reply(403, {"error": "허용된 대시보드 주소에서 접속하세요."})
            key = self.remembered_key()
            now = int(time.time())
            session = db.execute("SELECT accounts.id, login FROM remembered_sessions JOIN accounts ON accounts.id = user_id "
                                 "WHERE token = ? AND expires > ?", (key, now)).fetchone()
            if not session:
                revoke_remembered_browser(db, key)
                db.commit()
                return self.reply(204, cookie=remember_cookie() if key else None)
            user_id, login = session
            token = issue_session(db, user_id, now, key)
            db.commit()
            return self.reply(200, {"token": token, "login": login})
        if method == "POST" and path in ("/register", "/login"):
            data = self.body()
            remember = data.get("remember") is True
            trusted_origin = self.headers.get("Origin") in self.server.origins
            if remember and not trusted_origin:
                return self.reply(403, {"error": "대시보드에서 로그인 유지를 선택하세요."})
            login = str(data.get("login", "")).strip().lower()
            password = data.get("password")
            if not re.fullmatch(r"[a-z0-9_.@-]{3,80}", login) or not isinstance(password, str) or not 12 <= len(password) <= 128:
                return self.reply(400, {"error": "아이디는 영문·숫자 등 3~80자, 비밀번호는 12~128자로 입력하세요."})
            now = int(time.time())
            if self.server.attempt_window + 60 <= now:
                self.server.attempt_window, self.server.attempts = now, 0
            if self.server.attempts >= 30:
                return self.reply(429, {"error": "잠시 후 다시 시도하세요."})
            self.server.attempts += 1
            account = db.execute("SELECT id, salt, password FROM accounts WHERE login = ?", (login,)).fetchone()
            if path == "/register":
                if account:
                    return self.reply(409, {"error": "이미 등록된 아이디입니다."})
                salt = secrets.token_bytes(16)
                hashed = password_hash(password, salt)
                user_id = db.execute("INSERT INTO accounts(login, salt, password) VALUES (?, ?, ?)",
                                     (login, salt, hashed)).lastrowid
            else:
                salt = account[1] if account else bytes(16)
                hashed = password_hash(password, salt)
                if not account or not hmac.compare_digest(hashed, account[2]):
                    return self.reply(401, {"error": "아이디 또는 비밀번호를 확인하세요."})
                user_id = account[0]
            browser_key = self.remembered_key() if trusted_origin else None
            revoke_remembered_browser(db, browser_key)
            remembered_token = secrets.token_urlsafe(32) if remember else None
            remembered_key = digest_token(remembered_token) if remembered_token else None
            if remembered_key:
                db.execute("DELETE FROM remembered_sessions WHERE expires <= ?", (now,))
                db.execute("INSERT INTO remembered_sessions VALUES (?, ?, ?)", (remembered_key, user_id, now + REMEMBER_SECONDS))
            token = issue_session(db, user_id, now, remembered_key)
            db.commit()
            cookie = remember_cookie(remembered_token or "") if trusted_origin else None
            return self.reply(200, {"token": token, "login": login}, cookie=cookie)

        authorization = self.headers.get("Authorization", "")
        token = authorization.removeprefix("Bearer ")
        session_key = digest_token(token)
        session = db.execute("SELECT accounts.id, login FROM sessions JOIN accounts ON accounts.id = user_id "
                             "WHERE token = ? AND expires > ?", (session_key, int(time.time()))).fetchone()
        if method == "POST" and path == "/logout":
            trusted_origin = self.headers.get("Origin") in self.server.origins
            if trusted_origin:
                revoke_remembered_browser(db, self.remembered_key())
            if authorization.startswith("Bearer ") and session:
                linked = db.execute("SELECT remembered FROM remembered_session_links WHERE session = ?", (session_key,)).fetchone()
                if linked:
                    revoke_remembered_browser(db, linked[0])
                db.execute("DELETE FROM sessions WHERE token = ?", (session_key,))
            db.commit()
            return self.reply(204, cookie=remember_cookie() if trusted_origin else None)
        if not authorization.startswith("Bearer ") or not session:
            return self.reply(401, {"error": "로그인 후 이용하세요."})
        user_id, login = session
        if method == "GET" and path == "/session":
            return self.reply(200, {"login": login})
        if method == "GET" and path == "/report":
            return self.reply(200, campaign_workspace(db, user_id, login))
        if method == "POST" and path == "/report/preview":
            raw = self.body().get("csv")
            if not isinstance(raw, str):
                raise ValueError("캠페인 CSV 파일을 선택하세요.")
            return self.reply(200, inspect_csv(raw))
        if method == "POST" and path == "/report":
            data = self.body()
            raw, currency, result_type, name = (data.get(key) for key in ("csv", "currency", "resultType", "name"))
            if not all(isinstance(value, str) for value in (raw, currency, result_type, name)):
                raise ValueError("파일, 통화, 결과 유형을 확인하세요.")
            if not re.fullmatch(r"[A-Z]{3}", currency) or not (1 <= len(result_type.strip()) <= 40 and 1 <= len(name.strip()) <= 160):
                raise ValueError("통화 코드, 파일 이름, 결과 유형을 확인하세요.")
            summary = {**summarize(raw, data.get("mapping"), data.get("defaultChannel")), "currency": currency, "resultType": result_type.strip(), "name": name.strip()}
            encoded = json.dumps(summary)
            latest = db.execute("SELECT summary FROM report_history WHERE user_id = ? ORDER BY id DESC LIMIT 1", (user_id,)).fetchone()
            if not latest or latest[0] != encoded:
                db.execute("INSERT INTO report_history(user_id, summary) VALUES (?, ?)", (user_id, encoded))
            db.commit()
            return self.reply(200, campaign_workspace(db, user_id, login))
        return self.reply(404, {"error": "요청한 기능을 찾을 수 없습니다."})


def create_server(port, database, origins):
    database.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(database, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600) if not database.exists() else None
    if fd is not None:
        os.close(fd)
    with closing(sqlite3.connect(database)) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS accounts (
          id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, password BLOB NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS remembered_sessions (
          token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS remembered_session_links (
          session TEXT PRIMARY KEY, remembered TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS remembered_session_links_browser ON remembered_session_links(remembered);
        CREATE TABLE IF NOT EXISTS reports (
          user_id INTEGER PRIMARY KEY REFERENCES accounts(id), summary TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS report_history (
          id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES accounts(id), summary TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS report_history_user ON report_history(user_id, id DESC);
        INSERT INTO report_history(user_id, summary)
        SELECT old.user_id, old.summary FROM reports AS old
        WHERE NOT EXISTS (SELECT 1 FROM report_history WHERE user_id = old.user_id);
        """)
    server = HTTPServer(("127.0.0.1", port), Api)
    server.database, server.origins = database, set(origins)
    server.attempt_window, server.attempts = 0, 0
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--db", type=Path, default=Path("artifacts/campaign-workspace.sqlite3"))
    parser.add_argument("--origin", action="append", default=["http://127.0.0.1:3000", "http://localhost:3000"])
    args = parser.parse_args()
    with create_server(args.port, args.db, args.origin) as server:
        print(f"Campaign API: http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()

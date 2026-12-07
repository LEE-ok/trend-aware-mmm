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
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

MAX_BODY = 2 * 1024 * 1024
FIELDS = ("date", "channel", "spend", "clicks", "results", "attributed_revenue")
SESSION_SECONDS = 8 * 60 * 60


def summarize(csv_text):
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")), strict=True)
    fields = reader.fieldnames or []
    if len(set(fields)) != len(fields) or not set(FIELDS).issubset(fields):
        raise ValueError("CSV에 date, channel, spend, clicks, results, attributed_revenue 열이 필요합니다.")
    channels = {}
    dates = set()
    seen = set()

    def number(raw, money):
        pattern = r"[0-9]{1,12}(?:\.[0-9]{1,2})?" if money else r"[0-9]{1,12}"
        if not re.fullmatch(pattern, (raw or "").strip()):
            raise ValueError("광고비·기여 매출은 0 이상의 숫자, 클릭·결과는 0 이상의 정수여야 합니다.")
        return int(Decimal(raw.strip()) * (100 if money else 1))

    for row in reader:
        if len(seen) >= 20000:
            raise ValueError("CSV는 최대 20,000행까지 가져올 수 있습니다.")
        try:
            day = (row["date"] or "").strip()
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError("날짜는 YYYY-MM-DD 형식이어야 합니다.")
            channel = (row["channel"] or "").strip()
            if not 1 <= len(channel) <= 80 or None in row:
                raise ValueError("채널명이나 CSV 열 개수를 확인하세요.")
            if (day, channel) in seen:
                raise ValueError("같은 날짜와 채널이 중복됩니다. 날짜·채널별로 먼저 집계하세요.")
            if channel not in channels and len(channels) >= 100:
                raise ValueError("채널은 최대 100개까지 지원합니다.")
            seen.add((day, channel))
            dates.add(day)
            totals = channels.setdefault(channel, [0, 0, 0, 0])
            for i, field in enumerate(FIELDS[2:]):
                totals[i] += number(row[field], i in (0, 3))
                if totals[i] > 10**14:
                    raise ValueError("항목의 합계가 지원 범위를 초과합니다.")
        except ValueError as exc:
            raise ValueError(f"{reader.line_num}행 · {exc}") from exc
    if not seen:
        raise ValueError("분석할 캠페인 행이 없습니다.")

    def metrics(totals):
        spend, clicks, results, revenue = totals
        return dict(spend=spend / 100, clicks=clicks, results=results,
                    revenue=revenue / 100, cpc=spend / 100 / clicks if clicks else None,
                    cpr=spend / 100 / results if results else None,
                    roas=revenue / spend if spend else None)

    return {
        "start": min(dates), "end": max(dates), "rows": len(seen),
        "total": metrics(map(sum, zip(*channels.values()))),
        "channels": [{"name": channel, **metrics(values)} for channel, values in
                     sorted(channels.items(), key=lambda pair: (-pair[1][0], pair[0]))],
    }


def digest_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64 * 1024 * 1024)


class Api(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def reply(self, status, payload=None):
        origin = self.headers.get("Origin")
        self.send_response(status)
        if origin in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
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

    def route(self, db, method, path):
        if method == "GET" and path == "/health":
            return self.reply(200, {"ok": True})
        if method == "POST" and path in ("/register", "/login"):
            data = self.body()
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
            token = secrets.token_urlsafe(32)
            db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (digest_token(token), user_id, now + SESSION_SECONDS))
            db.commit()
            return self.reply(200, {"token": token, "login": login})

        authorization = self.headers.get("Authorization", "")
        token = authorization.removeprefix("Bearer ")
        session_key = digest_token(token)
        session = db.execute("SELECT accounts.id, login FROM sessions JOIN accounts ON accounts.id = user_id "
                             "WHERE token = ? AND expires > ?", (session_key, int(time.time()))).fetchone()
        if not authorization.startswith("Bearer ") or not session:
            return self.reply(401, {"error": "로그인 후 이용하세요."})
        user_id, login = session
        if method == "GET" and path == "/session":
            return self.reply(200, {"login": login})
        if method == "POST" and path == "/logout":
            db.execute("DELETE FROM sessions WHERE token = ?", (session_key,))
            db.commit()
            return self.reply(204)
        if method == "GET" and path == "/report":
            row = db.execute("SELECT summary FROM reports WHERE user_id = ?", (user_id,)).fetchone()
            return self.reply(200, {"login": login, "report": json.loads(row[0]) if row else None})
        if method == "POST" and path == "/report":
            data = self.body()
            raw, currency, result_type, name = (data.get(key) for key in ("csv", "currency", "resultType", "name"))
            if not all(isinstance(value, str) for value in (raw, currency, result_type, name)):
                raise ValueError("파일, 통화, 결과 유형을 확인하세요.")
            if not re.fullmatch(r"[A-Z]{3}", currency) or not (1 <= len(result_type.strip()) <= 40 and 1 <= len(name.strip()) <= 160):
                raise ValueError("통화 코드, 파일 이름, 결과 유형을 확인하세요.")
            summary = {**summarize(raw), "currency": currency, "resultType": result_type.strip(), "name": name.strip()}
            db.execute("INSERT INTO reports VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET summary = excluded.summary",
                       (user_id, json.dumps(summary)))
            db.commit()
            return self.reply(200, {"login": login, "report": summary})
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
        CREATE TABLE IF NOT EXISTS reports (
          user_id INTEGER PRIMARY KEY REFERENCES accounts(id), summary TEXT NOT NULL
        );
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

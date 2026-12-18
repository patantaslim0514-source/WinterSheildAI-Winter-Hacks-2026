"""Vercel Python Serverless Function entrypoint wrapping WinterShield AI backend."""

from http.server import BaseHTTPRequestHandler
import os
import sys
from urllib.parse import parse_qs, urlparse

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from src.lambda_handler import lambda_handler  # noqa: E402


class handler(BaseHTTPRequestHandler):
    """Vercel BaseHTTPRequestHandler forwarding /api/* requests to lambda_handler."""

    def _dispatch(self) -> None:
        parsed = urlparse(self.path)
        api_path = parsed.path
        if api_path.startswith("/api"):
            api_path = api_path[4:] or "/"

        query_params = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}
        content_length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else ""

        event = {
            "httpMethod": self.command,
            "path": api_path,
            "rawPath": api_path,
            "queryStringParameters": query_params,
            "body": body,
            "headers": dict(self.headers),
        }

        result = lambda_handler(event, None)
        status_code = int(result.get("statusCode", 200))
        headers = result.get("headers") or {}
        resp_body = (result.get("body") or "").encode("utf-8")

        self.send_response(status_code)
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        if resp_body and self.command != "OPTIONS":
            self.wfile.write(resp_body)

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch()

    def do_POST(self) -> None:  # noqa: N802
        self._dispatch()

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._dispatch()

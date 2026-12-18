"""Local HTTP development server wrapping the FogSafe AWS Lambda handler."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import sys
from urllib.parse import parse_qs, urlparse

# Ensure backend/ is on sys.path so `src.*` imports work cleanly
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from src.lambda_handler import lambda_handler  # noqa: E402


class LocalLambdaHTTPHandler(BaseHTTPRequestHandler):
    """Translates HTTP requests into API Gateway proxy events for lambda_handler."""

    def _dispatch(self) -> None:
        parsed = urlparse(self.path)
        query_params = {k: v[0] for k, v in parse_qs(parsed.query).items() if v}

        content_length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else ""

        event = {
            "httpMethod": self.command,
            "path": parsed.path,
            "rawPath": parsed.path,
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


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), LocalLambdaHTTPHandler)
    print(f"FogSafe local Lambda server running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down FogSafe local server.")
        server.server_close()


if __name__ == "__main__":
    main()

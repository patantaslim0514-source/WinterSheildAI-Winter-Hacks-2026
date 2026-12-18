"""WSGI entrypoint for WinterShield AI backend (for Vercel Python Services)."""

from http import HTTPStatus
import os
import sys
from typing import Callable, Iterable, List, Tuple
from urllib.parse import parse_qs

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)

from src.lambda_handler import lambda_handler  # noqa: E402


def app(environ: dict, start_response: Callable) -> Iterable[bytes]:
    """PEP 3333 WSGI callable forwarding HTTP requests to lambda_handler."""
    method = (environ.get("REQUEST_METHOD") or "GET").upper()
    raw_path = environ.get("PATH_INFO") or "/"
    if raw_path.startswith("/api"):
        raw_path = raw_path[4:] or "/"

    query_string = environ.get("QUERY_STRING") or ""
    query_params = {k: v[0] for k, v in parse_qs(query_string).items() if v}

    try:
        content_length = int(environ.get("CONTENT_LENGTH") or "0")
    except ValueError:
        content_length = 0

    body_bytes = environ["wsgi.input"].read(content_length) if content_length > 0 else b""
    body = body_bytes.decode("utf-8", errors="replace") if body_bytes else ""

    headers = {}
    for key, val in environ.items():
        if key.startswith("HTTP_"):
            header_name = key[5:].replace("_", "-").title()
            headers[header_name] = val

    event = {
        "httpMethod": method,
        "path": raw_path,
        "rawPath": raw_path,
        "queryStringParameters": query_params,
        "body": body,
        "headers": headers,
    }

    result = lambda_handler(event, None)
    status_code = int(result.get("statusCode", 200))
    try:
        reason = HTTPStatus(status_code).phrase
    except ValueError:
        reason = "OK"

    resp_headers: List[Tuple[str, str]] = [
        (str(k), str(v)) for k, v in (result.get("headers") or {}).items()
    ]
    resp_body = (result.get("body") or "").encode("utf-8")
    if method == "OPTIONS":
        resp_body = b""

    start_response(f"{status_code} {reason}", resp_headers)
    return [resp_body]

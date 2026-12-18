"""API contract tests for FogSafe Lambda handler and scheduled checker."""

from datetime import datetime, timezone
import io
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app as wsgi_app  # noqa: E402
from src.lambda_handler import lambda_handler  # noqa: E402
from src.scheduled_check import lambda_handler as scheduled_handler  # noqa: E402
import src.storage as storage_mod  # noqa: E402
from src.weather_client import WeatherServiceError  # noqa: E402


def _parse_resp(resp):
    return resp["statusCode"], json.loads(resp["body"])


class TestLambdaHandler(unittest.TestCase):
    def test_health_endpoint(self):
        code, body = _parse_resp(lambda_handler({"httpMethod": "GET", "path": "/health"}))
        self.assertEqual(code, 200)
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["service"], "WinterShield AI API")

    def test_analyze_route_missing_location_returns_400(self):
        code, body = _parse_resp(
            lambda_handler(
                {
                    "httpMethod": "POST",
                    "path": "/analyze-route",
                    "body": json.dumps({"start": "New Delhi", "destination": ""}),
                }
            )
        )
        self.assertEqual(code, 400)
        self.assertIn("destination", body["message"].lower())

    def test_analyze_route_full_flow(self):
        now_iso = datetime.now(timezone.utc).isoformat()
        fake_route = {
            "provider": "OSRM (OpenStreetMap)",
            "fallback_used": False,
            "distance_km": 233.4,
            "duration_min": 210.0,
            "geometry": [[28.61, 77.20], [27.89, 77.60], [27.17, 78.00]],
            "checkpoints": [
                {"index": 0, "name": "Start: Delhi", "role": "start", "lat": 28.61, "lon": 77.20},
                {"index": 1, "name": "Checkpoint 1 (50% of route)", "role": "waypoint", "lat": 27.89, "lon": 77.60},
                {"index": 2, "name": "Destination: Agra", "role": "destination", "lat": 27.17, "lon": 78.00},
            ],
        }

        def fake_weather(vis_m):
            return {
                "source": "Open-Meteo",
                "updated_at": now_iso,
                "fetched_at": now_iso,
                "freshness": {"is_stale": False, "status": "fresh", "age_minutes": 2, "warning": None},
                "current": {
                    "temperature_c": 12.0,
                    "humidity_pct": 94,
                    "wind_speed_kmh": 5.0,
                    "weather_code": 45,
                    "condition": "Fog",
                    "visibility_m": vis_m,
                },
                "risk": {
                    "risk_level": "High" if vis_m < 1000 else "Low",
                    "color": "#ea580c" if vis_m < 1000 else "#16a34a",
                    "visibility_m": vis_m,
                    "visibility_available": True,
                    "summary": "Mocked visibility",
                    "factors": [],
                    "is_stale": False,
                },
                "recommendations": [],
                "forecast": {"hourly": [], "risk_changes": []},
            }

        with patch(
            "src.lambda_handler.geocode_location",
            side_effect=[
                {"name": "Delhi", "display_name": "Delhi, India", "lat": 28.61, "lon": 77.20},
                {"name": "Agra", "display_name": "Agra, India", "lat": 27.17, "lon": 78.00},
            ],
        ), patch("src.lambda_handler.fetch_route", return_value=fake_route), patch(
            "src.lambda_handler.fetch_weather_batch",
            return_value=[fake_weather(3500), fake_weather(650), fake_weather(1800)],
        ):
            code, body = _parse_resp(
                lambda_handler(
                    {
                        "httpMethod": "POST",
                        "path": "/analyze-route",
                        "body": json.dumps({"start": "Delhi", "destination": "Agra"}),
                    }
                )
            )
            self.assertEqual(code, 200)
            self.assertEqual(body["route"]["distance_km"], 233.4)
            self.assertEqual(body["overall_risk"]["risk_level"], "High")
            self.assertEqual(body["overall_risk"]["worst_checkpoint"], "Checkpoint 1 (50% of route)")

    def test_weather_api_unavailable_returns_502(self):
        with patch(
            "src.lambda_handler.fetch_weather_and_forecast",
            side_effect=WeatherServiceError("Open-Meteo timeout"),
        ):
            code, body = _parse_resp(
                lambda_handler(
                    {
                        "httpMethod": "GET",
                        "path": "/weather",
                        "queryStringParameters": {"lat": "28.61", "lon": "77.20"},
                    }
                )
            )
            self.assertEqual(code, 502)
            self.assertEqual(body["error"], "Weather API unavailable")

    def test_save_route_alerts_and_scheduled_check(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = os.path.join(tmpdir, "data.json")
            with patch.object(storage_mod, "LOCAL_STORAGE_PATH", data_file):
                code, saved = _parse_resp(
                    lambda_handler(
                        {
                            "httpMethod": "POST",
                            "path": "/save-route",
                            "body": json.dumps(
                                {
                                    "start_name": "Delhi",
                                    "destination_name": "Agra",
                                    "start_lat": 28.61,
                                    "start_lon": 77.20,
                                    "dest_lat": 27.17,
                                    "dest_lon": 78.00,
                                    "distance_km": 233.4,
                                    "last_risk_level": "High",
                                    "last_visibility_m": 650,
                                }
                            ),
                        }
                    )
                )
                self.assertEqual(code, 201)
                self.assertEqual(saved["route"]["start_name"], "Delhi")
                self.assertIsNotNone(saved["alert"])
                self.assertEqual(saved["alert"]["risk_level"], "High")

                code_alerts, alerts_body = _parse_resp(
                    lambda_handler({"httpMethod": "GET", "path": "/alerts"})
                )
                self.assertEqual(code_alerts, 200)
                self.assertEqual(len(alerts_body["alerts"]), 1)
                self.assertEqual(len(alerts_body["saved_routes"]), 1)

                # Verify scheduled check processes saved route
                with patch(
                    "src.scheduled_check.fetch_weather_batch",
                    return_value=[
                        {"risk": {"risk_level": "Low", "visibility_m": 4000, "summary": "Clear"}},
                        {"risk": {"risk_level": "Very High", "visibility_m": 300, "summary": "Dense fog"}},
                    ],
                ):
                    sched_res = scheduled_handler({})
                    self.assertEqual(sched_res["status"], "ok")
                    self.assertEqual(sched_res["checked_routes"], 1)
                    self.assertEqual(sched_res["alerts_created"], 1)

    def test_wsgi_entrypoint_handles_api_prefix(self):
        captured = {}

        def start_response(status, headers):
            captured["status"] = status
            captured["headers"] = dict(headers)

        environ = {
            "REQUEST_METHOD": "GET",
            "PATH_INFO": "/api/health",
            "QUERY_STRING": "",
            "CONTENT_LENGTH": "0",
            "wsgi.input": io.BytesIO(b""),
        }
        chunks = list(wsgi_app(environ, start_response))
        payload = json.loads(b"".join(chunks).decode("utf-8"))
        self.assertTrue(captured["status"].startswith("200"))
        self.assertEqual(payload["status"], "ok")
        self.assertEqual(payload["service"], "WinterShield AI API")


if __name__ == "__main__":
    unittest.main()

"""Unit and API contract tests for ClearAir air quality planner."""

from datetime import datetime, timedelta, timezone
import json
import os
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.air_quality_client import (  # noqa: E402
    AirQualityServiceError,
    categorize_aqi,
    fetch_air_quality_for_locations,
)
from src.lambda_handler import lambda_handler  # noqa: E402


class TestClearAir(unittest.TestCase):
    def test_aqi_categories_and_advisability(self):
        self.assertEqual(categorize_aqi(35)["advisability"], "Advisable")
        self.assertTrue(categorize_aqi(35)["practice_recommended"])

        self.assertEqual(categorize_aqi(85)["advisability"], "Advisable with Caution")
        self.assertEqual(categorize_aqi(130)["advisability"], "Limit Intense Practice")
        self.assertFalse(categorize_aqi(130)["practice_recommended"])

        self.assertEqual(categorize_aqi(185)["advisability"], "Not Advisable")
        self.assertEqual(categorize_aqi(240)["advisability"], "Avoid Outdoors")
        self.assertEqual(categorize_aqi(None)["category"], "Unavailable")
        self.assertIsNone(categorize_aqi(None)["practice_recommended"])

    def test_compare_ranks_cleanest_first_and_flags_stale(self):
        now = datetime.now(timezone.utc)
        fresh_ts = (now - timedelta(minutes=15)).isoformat()
        stale_ts = (now - timedelta(minutes=150)).isoformat()

        mock_payload = [
            {
                "current": {
                    "time": stale_ts,
                    "us_aqi": 190,
                    "european_aqi": 120,
                    "pm2_5": 112.4,
                    "pm10": 180.2,
                }
            },
            {
                "current": {
                    "time": fresh_ts,
                    "us_aqi": 48,
                    "european_aqi": 30,
                    "pm2_5": 11.2,
                    "pm10": 21.5,
                }
            },
        ]

        with patch("src.air_quality_client._http_get_json", return_value=mock_payload):
            res = fetch_air_quality_for_locations(
                [
                    {"name": "Busy Hub", "lat": 28.61, "lon": 77.20},
                    {"name": "Green Campus", "lat": 28.70, "lon": 77.25},
                ],
                now_utc=now,
            )
            self.assertEqual(res["best_location"]["name"], "Green Campus")
            self.assertEqual(res["locations"][0]["rank"], 1)
            self.assertTrue(res["any_stale"])
            self.assertTrue(res["locations"][1]["freshness"]["is_stale"])

    def test_air_quality_compare_endpoint_missing_input(self):
        resp = lambda_handler(
            {
                "httpMethod": "POST",
                "path": "/air-quality/compare",
                "body": json.dumps({"locations": []}),
            }
        )
        self.assertEqual(resp["statusCode"], 400)

    def test_air_quality_api_unavailable_returns_502(self):
        with patch(
            "src.lambda_handler.geocode_location",
            return_value={"name": "Delhi", "lat": 28.61, "lon": 77.20},
        ), patch(
            "src.lambda_handler.fetch_air_quality_for_locations",
            side_effect=AirQualityServiceError("Upstream timeout"),
        ):
            resp = lambda_handler(
                {
                    "httpMethod": "GET",
                    "path": "/air-quality",
                    "queryStringParameters": {"location": "Delhi"},
                }
            )
            self.assertEqual(resp["statusCode"], 502)
            body = json.loads(resp["body"])
            self.assertEqual(body["error"], "Air Quality API unavailable")


if __name__ == "__main__":
    unittest.main()

"""Unit and API contract tests for Cold Wave Assistance."""

from datetime import datetime, timezone
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.cold_wave_client import (  # noqa: E402
    build_clothing_recommendations,
    build_vulnerable_checkin_reminders,
    classify_cold_alert,
    fetch_cold_wave_status,
)
from src.lambda_handler import lambda_handler  # noqa: E402
import src.storage as storage_mod  # noqa: E402


class TestColdWave(unittest.TestCase):
    def test_cold_alert_classification_and_clothing(self):
        severe = classify_cold_alert(-1.5, -4.0, -3.0)
        self.assertEqual(severe["alert_level"], "Severe Cold Wave")
        self.assertTrue(severe["requires_precaution"])

        cold = classify_cold_alert(4.0, 2.5, 2.0)
        self.assertEqual(cold["alert_level"], "Cold Wave Alert")

        mild = classify_cold_alert(18.0, 18.0, 15.0)
        self.assertEqual(mild["alert_level"], "Normal / Mild")
        self.assertFalse(mild["requires_precaution"])

        unavail = classify_cold_alert(None)
        self.assertEqual(unavail["alert_level"], "Unavailable")

        clothing = build_clothing_recommendations(2.0, -1.0, 22.0)
        items = [c["item"].lower() for c in clothing]
        self.assertTrue(any("thermal" in i for i in items))
        self.assertTrue(any("windproof" in i for i in items))

        reminders = build_vulnerable_checkin_reminders("Severe Cold Wave")
        self.assertEqual(reminders[0]["cadence"], "Every 2–4 hours")

    def test_cold_wave_status_with_shelters(self):
        now_iso = datetime.now(timezone.utc).isoformat()
        weather_payload = {
            "current": {
                "time": now_iso,
                "temperature_2m": 3.2,
                "apparent_temperature": 0.5,
                "relative_humidity_2m": 82,
                "wind_speed_10m": 12.0,
                "weather_code": 2,
            },
            "hourly": {
                "temperature_2m": [3.2, 2.0, 1.4],
                "apparent_temperature": [0.5, -0.8, -1.2],
            },
        }
        overpass_payload = {
            "elements": [
                {
                    "lat": 28.62,
                    "lon": 77.21,
                    "tags": {"name": "City Night Shelter", "social_facility": "shelter"},
                }
            ]
        }

        with patch(
            "src.cold_wave_client._http_get_json",
            side_effect=[weather_payload, overpass_payload],
        ):
            res = fetch_cold_wave_status({"name": "New Delhi", "lat": 28.61, "lon": 77.20})
            self.assertEqual(res["alert"]["alert_level"], "Cold Wave Alert")
            self.assertEqual(res["temperature"]["min_24h_c"], 1.4)
            self.assertEqual(len(res["shelters"]["shelters"]), 1)
            self.assertEqual(res["shelters"]["shelters"][0]["name"], "City Night Shelter")

    def test_cold_wave_checkins_endpoints(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = os.path.join(tmpdir, "data.json")
            with patch.object(storage_mod, "LOCAL_STORAGE_PATH", data_file):
                post_resp = lambda_handler(
                    {
                        "httpMethod": "POST",
                        "path": "/cold-wave/checkins",
                        "body": json.dumps(
                            {
                                "person_label": "Grandparents",
                                "location_name": "Shimla",
                                "temp_threshold_c": 5,
                                "check_interval_hours": 3,
                                "current_temp_c": 1.5,
                                "alert_level": "Cold Wave Alert",
                            }
                        ),
                    }
                )
                self.assertEqual(post_resp["statusCode"], 201)
                created = json.loads(post_resp["body"])
                self.assertEqual(created["checkin"]["person_label"], "Grandparents")

                get_resp = lambda_handler(
                    {"httpMethod": "GET", "path": "/cold-wave/checkins"}
                )
                self.assertEqual(get_resp["statusCode"], 200)
                listed = json.loads(get_resp["body"])
                self.assertEqual(len(listed["checkins"]), 1)


if __name__ == "__main__":
    unittest.main()

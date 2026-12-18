"""Unit tests for FogSafe fog-risk calculations, freshness, and safety recommendations."""

from datetime import datetime, timedelta, timezone
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.fog_risk import (  # noqa: E402
    build_safety_recommendations,
    calculate_fog_risk,
    evaluate_freshness,
    summarize_route_risk,
)


class TestFogRisk(unittest.TestCase):
    def test_visibility_thresholds(self):
        self.assertEqual(calculate_fog_risk(3500)["risk_level"], "Low")
        self.assertEqual(calculate_fog_risk(2001)["risk_level"], "Low")
        self.assertEqual(calculate_fog_risk(2000)["risk_level"], "Moderate")
        self.assertEqual(calculate_fog_risk(1000)["risk_level"], "Moderate")
        self.assertEqual(calculate_fog_risk(999)["risk_level"], "High")
        self.assertEqual(calculate_fog_risk(500)["risk_level"], "High")
        self.assertEqual(calculate_fog_risk(499)["risk_level"], "Very High")
        self.assertEqual(calculate_fog_risk(100)["risk_level"], "Very High")

    def test_missing_visibility_never_invents_risk(self):
        for invalid in (None, "N/A", -10, float("nan"), True):
            result = calculate_fog_risk(invalid)
            self.assertEqual(result["risk_level"], "Unavailable")
            self.assertFalse(result["visibility_available"])
            self.assertIn("unavailable", result["summary"].lower())

    def test_freshness_evaluation(self):
        now = datetime(2026, 12, 18, 10, 0, tzinfo=timezone.utc)
        fresh_ts = (now - timedelta(minutes=20)).isoformat()
        stale_ts = (now - timedelta(minutes=140)).isoformat()

        fresh = evaluate_freshness(fresh_ts, now_utc=now, stale_minutes=90)
        self.assertFalse(fresh["is_stale"])
        self.assertEqual(fresh["status"], "fresh")
        self.assertIsNone(fresh["warning"])

        stale = evaluate_freshness(stale_ts, now_utc=now, stale_minutes=90)
        self.assertTrue(stale["is_stale"])
        self.assertEqual(stale["status"], "stale")
        self.assertIn("stale", stale["warning"].lower())

        missing = evaluate_freshness(None, now_utc=now)
        self.assertTrue(missing["is_stale"])
        self.assertEqual(missing["status"], "unknown")

    def test_recommendations_include_delay_for_very_high_and_refresh_for_stale(self):
        recs = build_safety_recommendations(
            "Very High", humidity_pct=96, weather_code=45, is_stale=True
        )
        titles = [r["title"].lower() for r in recs]
        self.assertTrue(any("refresh" in t for t in titles))
        self.assertTrue(any("delay" in t for t in titles))
        self.assertTrue(any("speed" in t for t in titles))

    def test_summarize_route_risk_picks_worst_checkpoint(self):
        checkpoints = [
            {
                "name": "Start: Delhi",
                "risk": calculate_fog_risk(4000),
                "freshness": {"is_stale": False},
            },
            {
                "name": "Checkpoint 1",
                "risk": calculate_fog_risk(350),
                "freshness": {"is_stale": False},
            },
            {
                "name": "Destination: Agra",
                "risk": calculate_fog_risk(1500),
                "freshness": {"is_stale": False},
            },
        ]
        overall = summarize_route_risk(checkpoints)
        self.assertEqual(overall["risk_level"], "Very High")
        self.assertEqual(overall["worst_checkpoint"], "Checkpoint 1")
        self.assertIn("Checkpoint 1", overall["risky_checkpoints"])
        self.assertIn("Destination: Agra", overall["risky_checkpoints"])


if __name__ == "__main__":
    unittest.main()

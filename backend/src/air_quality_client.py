"""Open-Meteo Air Quality client and ClearAir outdoor activity planner logic."""

from datetime import datetime, timezone
import json
import math
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

from .config import HTTP_TIMEOUT_SECONDS, OPEN_METEO_AIR_QUALITY_URL
from .fog_risk import evaluate_freshness


class AirQualityServiceError(Exception):
    """Raised when the upstream air quality provider is unavailable or invalid."""


AQI_DISCLAIMER = (
    "Air quality advisories use Open-Meteo atmospheric model/station estimates and "
    "standard US AQI bands; check local school or sports advisories before intense exertion."
)


def _is_valid_metric(val: Any) -> bool:
    if val is None or isinstance(val, bool):
        return False
    try:
        num = float(val)
    except (TypeError, ValueError):
        return False
    return not math.isnan(num) and not math.isinf(num) and num >= 0


def categorize_aqi(aqi_val: Any) -> Dict[str, Any]:
    """Categorize US AQI into category, color, and outdoor practice advisability."""
    if not _is_valid_metric(aqi_val):
        return {
            "category": "Unavailable",
            "color": "#94a3b8",
            "advisability": "Unavailable",
            "practice_recommended": None,
            "health_message": (
                "AQI reading is currently unavailable. Verify local conditions before starting outdoor sports."
            ),
            "tips": [
                "Do not rely on missing readings; check local air monitors or choose an indoor venue."
            ],
        }

    aqi = float(aqi_val)
    if aqi <= 50:
        return {
            "category": "Good",
            "color": "#22c55e",
            "advisability": "Advisable",
            "practice_recommended": True,
            "health_message": (
                "Air quality is clean. Great conditions for outdoor sports, walking, and campus travel."
            ),
            "tips": [
                "Normal outdoor sports practice and running are safe.",
                "Stay hydrated and enjoy outdoor activities.",
            ],
        }
    if aqi <= 100:
        return {
            "category": "Moderate",
            "color": "#f59e0b",
            "advisability": "Advisable with Caution",
            "practice_recommended": True,
            "health_message": (
                "Air quality is acceptable for most students, though unusually sensitive individuals may feel mild discomfort."
            ),
            "tips": [
                "Outdoor practice is generally fine; students with asthma should keep inhalers nearby.",
                "Take short water breaks during high-intensity drills.",
            ],
        }
    if aqi <= 150:
        return {
            "category": "Unhealthy for Sensitive Groups",
            "color": "#f97316",
            "advisability": "Limit Intense Practice",
            "practice_recommended": False,
            "health_message": (
                "Winter pollution may irritate lungs during heavy breathing. Shorten intense outdoor drills."
            ),
            "tips": [
                "Prefer moderate walking or indoor practice over long high-intensity sprints.",
                "Students with asthma or respiratory sensitivity should stay indoors.",
            ],
        }
    if aqi <= 200:
        return {
            "category": "Unhealthy",
            "color": "#ef4444",
            "advisability": "Not Advisable",
            "practice_recommended": False,
            "health_message": (
                "Elevated winter pollution. Outdoor sports practice is not advisable; move activities indoors."
            ),
            "tips": [
                "Reschedule outdoor sports practice or move training to an indoor gym.",
                "Wear a well-fitted N95/KN95 mask if walking or commuting outdoors.",
            ],
        }
    if aqi <= 300:
        return {
            "category": "Very Unhealthy",
            "color": "#a855f7",
            "advisability": "Avoid Outdoors",
            "practice_recommended": False,
            "health_message": (
                "Poor winter air quality poses health risks for everyone. Avoid outdoor physical exertion."
            ),
            "tips": [
                "Cancel outdoor sports and keep windows closed indoors.",
                "Use an N95 mask for essential outdoor travel.",
            ],
        }
    return {
        "category": "Hazardous",
        "color": "#dc2626",
        "advisability": "Stay Indoors",
        "practice_recommended": False,
        "health_message": (
            "Hazardous air quality conditions. Stay indoors and avoid outdoor sports or walks."
        ),
        "tips": [
            "Move all classes, sports, and student activities indoors.",
            "Seek medical advice if experiencing coughing or shortness of breath.",
        ],
    }


def _http_get_json(url: str, timeout: float = HTTP_TIMEOUT_SECONDS) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "FogSafe-ClearAir/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            if status >= 400:
                raise AirQualityServiceError(f"Air Quality API returned HTTP {status}")
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise AirQualityServiceError(
            f"Air Quality API HTTP error {exc.code}: {exc.reason}"
        ) from exc
    except urllib.error.URLError as exc:
        raise AirQualityServiceError(f"Air Quality API unreachable: {exc.reason}") from exc
    except (TimeoutError, json.JSONDecodeError) as exc:
        raise AirQualityServiceError(
            f"Air Quality API invalid or timed-out response: {exc}"
        ) from exc


def generate_nearby_spots(center: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Generate center + 4 surrounding nearby spots (~10 km N/E/S/W) for comparison."""
    lat = float(center["lat"])
    lon = float(center["lon"])
    name = center.get("name") or "Selected Area"
    d_lat = 0.09  # ~10 km
    d_lon = 0.09 / max(0.2, math.cos(math.radians(lat)))

    return [
        {"name": f"{name} (Center)", "lat": round(lat, 4), "lon": round(lon, 4)},
        {"name": f"{name} North (~10 km)", "lat": round(lat + d_lat, 4), "lon": round(lon, 4)},
        {"name": f"{name} East (~10 km)", "lat": round(lat, 4), "lon": round(lon + d_lon, 4)},
        {"name": f"{name} South (~10 km)", "lat": round(lat - d_lat, 4), "lon": round(lon, 4)},
        {"name": f"{name} West (~10 km)", "lat": round(lat, 4), "lon": round(lon - d_lon, 4)},
    ]


def fetch_air_quality_for_locations(
    locations: List[Dict[str, Any]],
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Fetch AQI, PM2.5, PM10, freshness, and outdoor activity guidance for locations."""
    if not locations:
        raise ValueError("Provide at least one location to check air quality.")

    coords: List[Tuple[float, float]] = [
        (float(loc["lat"]), float(loc["lon"])) for loc in locations
    ]
    lat_str = ",".join(f"{lat:.5f}" for lat, _ in coords)
    lon_str = ",".join(f"{lon:.5f}" for _, lon in coords)

    params = urllib.parse.urlencode(
        {
            "latitude": lat_str,
            "longitude": lon_str,
            "current": "us_aqi,european_aqi,pm2_5,pm10",
            "timezone": "GMT",
        }
    )
    url = f"{OPEN_METEO_AIR_QUALITY_URL}?{params}"
    payload = _http_get_json(url)
    items = payload if isinstance(payload, list) else [payload]

    ref_now = now_utc or datetime.now(timezone.utc)
    evaluated: List[Dict[str, Any]] = []

    for idx, loc in enumerate(locations):
        raw = items[idx] if idx < len(items) else items[-1]
        if not isinstance(raw, dict) or raw.get("error"):
            reason = raw.get("reason") if isinstance(raw, dict) else "Invalid response"
            raise AirQualityServiceError(f"Air Quality API error: {reason}")

        current = raw.get("current") or {}
        updated_at = current.get("time")
        freshness = evaluate_freshness(updated_at, now_utc=ref_now)

        us_aqi = current.get("us_aqi")
        eu_aqi = current.get("european_aqi")
        pm2_5 = current.get("pm2_5")
        pm10 = current.get("pm10")

        assessment = categorize_aqi(us_aqi)
        tips = list(assessment["tips"])
        if freshness["is_stale"]:
            tips.insert(
                0,
                "Reading is stale/old — verify fresh air quality before starting outdoor practice.",
            )

        evaluated.append(
            {
                "name": loc.get("name") or f"Location {idx + 1}",
                "lat": loc["lat"],
                "lon": loc["lon"],
                "us_aqi": round(float(us_aqi)) if _is_valid_metric(us_aqi) else None,
                "european_aqi": round(float(eu_aqi)) if _is_valid_metric(eu_aqi) else None,
                "pm2_5": round(float(pm2_5), 1) if _is_valid_metric(pm2_5) else None,
                "pm10": round(float(pm10), 1) if _is_valid_metric(pm10) else None,
                "updated_at": freshness.get("timestamp") or updated_at,
                "freshness": freshness,
                "category": assessment["category"],
                "color": assessment["color"],
                "advisability": assessment["advisability"],
                "practice_recommended": assessment["practice_recommended"],
                "health_message": assessment["health_message"],
                "tips": tips,
            }
        )

    # Sort best (lowest AQI) first; unavailable goes to the bottom
    ranked = sorted(
        evaluated,
        key=lambda item: (
            item["us_aqi"] is None,
            item["us_aqi"] if item["us_aqi"] is not None else 999999,
        ),
    )
    for rank_idx, item in enumerate(ranked, start=1):
        item["rank"] = rank_idx

    best = ranked[0]
    any_stale = any(item["freshness"]["is_stale"] for item in ranked)

    return {
        "source": "Open-Meteo Air Quality",
        "fetched_at": ref_now.isoformat(),
        "locations": ranked,
        "best_location": best,
        "any_stale": any_stale,
        "disclaimer": AQI_DISCLAIMER,
    }

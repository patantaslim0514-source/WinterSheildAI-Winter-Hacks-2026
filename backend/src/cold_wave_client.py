"""Cold Wave Assistance logic: temperature monitoring, clothing advice, check-ins, and nearby shelters."""

from datetime import datetime, timezone
import json
import math
from typing import Any, Dict, List, Optional
import urllib.error
import urllib.parse
import urllib.request

from .config import HTTP_TIMEOUT_SECONDS, OPEN_METEO_WEATHER_URL, OVERPASS_API_URL
from .fog_risk import describe_weather_code, evaluate_freshness
from .routing_client import haversine_km


class ColdWaveServiceError(Exception):
    """Raised when weather data for cold-wave monitoring is unavailable."""


COLD_WAVE_DISCLAIMER = (
    "Cold-weather guidance uses Open-Meteo temperature estimates and OpenStreetMap shelter data. "
    "Always contact local emergency services if someone shows signs of hypothermia or severe cold exposure."
)


def _is_valid_temp(val: Any) -> bool:
    if val is None or isinstance(val, bool):
        return False
    try:
        num = float(val)
    except (TypeError, ValueError):
        return False
    return not math.isnan(num) and not math.isinf(num)


def classify_cold_alert(
    temp_c: Any,
    feels_like_c: Any = None,
    min_24h_c: Any = None,
) -> Dict[str, Any]:
    """Classify cold-weather alert severity using temperature and feels-like chill."""
    if not _is_valid_temp(temp_c):
        return {
            "alert_level": "Unavailable",
            "color": "#94a3b8",
            "summary": "Temperature data is unavailable; cold-weather risk cannot be evaluated.",
            "requires_precaution": None,
        }

    t = float(temp_c)
    fl = float(feels_like_c) if _is_valid_temp(feels_like_c) else t
    effective_min = min(t, fl, float(min_24h_c) if _is_valid_temp(min_24h_c) else t)

    if effective_min <= 0.0:
        return {
            "alert_level": "Severe Cold Wave",
            "color": "#ef4444",
            "summary": (
                f"Freezing or sub-zero conditions expected (effective min {effective_min:.1f} °C). "
                "High risk of hypothermia and cold stress."
            ),
            "requires_precaution": True,
        }
    if effective_min <= 5.0:
        return {
            "alert_level": "Cold Wave Alert",
            "color": "#f97316",
            "summary": (
                f"Cold wave conditions (effective min {effective_min:.1f} °C). "
                "Extra winter layers, heated shelter access, and vulnerable-person check-ins advised."
            ),
            "requires_precaution": True,
        }
    if effective_min <= 12.0:
        return {
            "alert_level": "Chilly / Precaution",
            "color": "#f59e0b",
            "summary": (
                f"Chilly winter weather (effective min {effective_min:.1f} °C). "
                "Wear warm outer layers, especially during early morning and night hours."
            ),
            "requires_precaution": True,
        }
    return {
        "alert_level": "Normal / Mild",
        "color": "#22c55e",
        "summary": (
            f"Temperatures remain mild ({t:.1f} °C). Standard seasonal clothing is sufficient."
        ),
        "requires_precaution": False,
    }


def build_clothing_recommendations(
    temp_c: Any,
    feels_like_c: Any = None,
    wind_kmh: Any = None,
) -> List[Dict[str, str]]:
    """Generate layered winter clothing recommendations."""
    if not _is_valid_temp(temp_c):
        return [
            {
                "item": "Check local thermometer before stepping out",
                "detail": "Live temperature is unavailable; keep a warm jacket ready during winter.",
            }
        ]

    effective = float(feels_like_c) if _is_valid_temp(feels_like_c) else float(temp_c)
    windy = _is_valid_temp(wind_kmh) and float(wind_kmh) >= 18

    items: List[Dict[str, str]] = []
    if effective <= 5.0:
        items.extend(
            [
                {
                    "item": "Thermal base layer",
                    "detail": "Wear moisture-wicking thermal top and bottoms under regular clothes.",
                },
                {
                    "item": "Insulated winter coat",
                    "detail": "Use a heavy padded or down jacket to trap body heat.",
                },
                {
                    "item": "Wool cap, scarf, and insulated gloves",
                    "detail": "Cover ears, neck, and fingers to prevent heat loss and frostbite.",
                },
                {
                    "item": "Thick wool socks and closed waterproof shoes",
                    "detail": "Keep feet dry and insulated from cold pavement.",
                },
            ]
        )
    elif effective <= 12.0:
        items.extend(
            [
                {
                    "item": "Warm sweater or fleece mid-layer",
                    "detail": "Layer a sweater or fleece over a long-sleeve shirt.",
                },
                {
                    "item": "Wind-resistant jacket",
                    "detail": "Protects against chilly morning and evening breezes.",
                },
                {
                    "item": "Light cap or scarf for night travel",
                    "detail": "Temperatures drop sharply after sunset.",
                },
            ]
        )
    else:
        items.append(
            {
                "item": "Light jacket or breathable layers",
                "detail": "Comfortable for mild weather; carry a light layer for evening cooling.",
            }
        )

    if windy:
        items.append(
            {
                "item": "Windproof outer shell",
                "detail": f"Wind speed ({round(float(wind_kmh))} km/h) increases wind chill; block cold drafts.",
            }
        )

    return items


def build_vulnerable_checkin_reminders(alert_level: str) -> List[Dict[str, str]]:
    """Build actionable check-in reminders for elderly, infants, and vulnerable people."""
    if alert_level in ("Severe Cold Wave", "Cold Wave Alert"):
        cadence = "Every 2–4 hours" if alert_level == "Severe Cold Wave" else "Every 4–6 hours"
        return [
            {
                "group": "Elderly relatives & neighbors living alone",
                "cadence": cadence,
                "action": "Call or visit to confirm indoor heating, warm blankets, and hot meals.",
            },
            {
                "group": "Infants, young children & asthma patients",
                "cadence": cadence,
                "action": "Keep sleeping rooms safely heated and check breathing comfort.",
            },
            {
                "group": "Outdoor workers & unhoused community members",
                "cadence": "Before nightfall",
                "action": "Share warm clothing and direct anyone in need to the nearest winter shelter.",
            },
        ]
    if alert_level == "Chilly / Precaution":
        return [
            {
                "group": "Elderly & medically vulnerable individuals",
                "cadence": "Evening & early morning",
                "action": "Check in once before bedtime to ensure warm bedding and closed drafts.",
            }
        ]
    return [
        {
            "group": "General community check-in",
            "cadence": "As needed",
            "action": "No severe cold wave detected; maintain normal winter wellness habits.",
        }
    ]


def _http_get_json(url: str, timeout: float = HTTP_TIMEOUT_SECONDS) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "FogSafe-ColdWave/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise ColdWaveServiceError(str(exc)) from exc


def fetch_nearby_shelters(lat: float, lon: float, radius_m: int = 8000) -> Dict[str, Any]:
    """Query OpenStreetMap Overpass API for nearby winter shelters, community centers, or hospitals."""
    query = (
        f"[out:json][timeout:8];"
        f"("
        f'node["social_facility"="shelter"](around:{radius_m},{lat},{lon});'
        f'node["amenity"="shelter"](around:{radius_m},{lat},{lon});'
        f'node["amenity"="community_centre"](around:{radius_m},{lat},{lon});'
        f'way["amenity"="community_centre"](around:{radius_m},{lat},{lon});'
        f'node["amenity"="hospital"](around:{radius_m},{lat},{lon});'
        f");"
        f"out center 12;"
    )
    url = f"{OVERPASS_API_URL}?data={urllib.parse.quote(query)}"
    try:
        data = _http_get_json(url, timeout=8.0)
        elements = data.get("elements") or []
    except ColdWaveServiceError:
        return {
            "source": "OpenStreetMap Overpass",
            "available": False,
            "shelters": [],
            "note": (
                "Live shelter directory is temporarily unreachable. Contact local municipal "
                "emergency services for immediate warming shelter locations."
            ),
        }

    shelters: List[Dict[str, Any]] = []
    seen_names = set()
    for el in elements:
        tags = el.get("tags") or {}
        s_lat = el.get("lat") or (el.get("center") or {}).get("lat")
        s_lon = el.get("lon") or (el.get("center") or {}).get("lon")
        if s_lat is None or s_lon is None:
            continue

        amenity = tags.get("social_facility") or tags.get("amenity") or "support_center"
        kind_label = (
            "Night / Emergency Shelter"
            if amenity == "shelter"
            else "Community Warming Center"
            if amenity == "community_centre"
            else "Hospital / Medical Aid"
            if amenity == "hospital"
            else "Support Facility"
        )
        name = tags.get("name") or kind_label
        if name in seen_names:
            continue
        seen_names.add(name)

        addr_parts = [tags.get("addr:street"), tags.get("addr:suburb"), tags.get("addr:city")]
        address = ", ".join(p for p in addr_parts if p) or f"{float(s_lat):.4f}, {float(s_lon):.4f}"
        dist = round(haversine_km(float(lat), float(lon), float(s_lat), float(s_lon)), 2)

        shelters.append(
            {
                "name": name,
                "type": kind_label,
                "address": address,
                "distance_km": dist,
                "lat": float(s_lat),
                "lon": float(s_lon),
                "phone": tags.get("phone") or tags.get("contact:phone"),
                "map_url": f"https://www.openstreetmap.org/?mlat={s_lat}&mlon={s_lon}#map=16/{s_lat}/{s_lon}",
            }
        )

    shelters.sort(key=lambda s: s["distance_km"])
    shelters = shelters[:8]

    return {
        "source": "OpenStreetMap Overpass",
        "available": True,
        "shelters": shelters,
        "note": (
            None
            if shelters
            else "No mapped shelters found in OpenStreetMap within 8 km. Check local municipal winter helpline."
        ),
    }


def fetch_cold_wave_status(
    location: Dict[str, Any],
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Fetch temperature monitoring, cold-wave alert, clothing, check-ins, and nearby shelters."""
    lat = float(location["lat"])
    lon = float(location["lon"])

    params = urllib.parse.urlencode(
        {
            "latitude": f"{lat:.5f}",
            "longitude": f"{lon:.5f}",
            "current": "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
            "hourly": "temperature_2m,apparent_temperature",
            "forecast_days": 1,
            "timezone": "GMT",
        }
    )
    url = f"{OPEN_METEO_WEATHER_URL}?{params}"
    payload = _http_get_json(url)
    if not isinstance(payload, dict) or payload.get("error"):
        raise ColdWaveServiceError("Weather provider returned an invalid cold-wave response.")

    ref_now = now_utc or datetime.now(timezone.utc)
    current = payload.get("current") or {}
    updated_at = current.get("time")
    freshness = evaluate_freshness(updated_at, now_utc=ref_now)

    temp_c = current.get("temperature_2m")
    feels_like_c = current.get("apparent_temperature")
    humidity_pct = current.get("relative_humidity_2m")
    wind_kmh = current.get("wind_speed_10m")
    weather_code = current.get("weather_code")

    hourly = payload.get("hourly") or {}
    hourly_temps = [t for t in (hourly.get("temperature_2m") or []) if _is_valid_temp(t)]
    hourly_feels = [t for t in (hourly.get("apparent_temperature") or []) if _is_valid_temp(t)]
    min_24h_c = round(min(hourly_temps), 1) if hourly_temps else None
    max_24h_c = round(max(hourly_temps), 1) if hourly_temps else None
    min_feels_24h_c = round(min(hourly_feels), 1) if hourly_feels else None

    alert = classify_cold_alert(temp_c, feels_like_c, min_24h_c)
    clothing = build_clothing_recommendations(temp_c, feels_like_c, wind_kmh)
    checkin_reminders = build_vulnerable_checkin_reminders(alert["alert_level"])
    shelter_info = fetch_nearby_shelters(lat, lon)

    return {
        "source": "Open-Meteo",
        "location": location,
        "updated_at": freshness.get("timestamp") or updated_at,
        "freshness": freshness,
        "temperature": {
            "current_c": temp_c,
            "feels_like_c": feels_like_c,
            "min_24h_c": min_24h_c,
            "max_24h_c": max_24h_c,
            "min_feels_24h_c": min_feels_24h_c,
            "humidity_pct": humidity_pct,
            "wind_speed_kmh": wind_kmh,
            "condition": describe_weather_code(weather_code),
        },
        "alert": alert,
        "clothing_recommendations": clothing,
        "vulnerable_checkins": checkin_reminders,
        "shelters": shelter_info,
        "disclaimer": COLD_WAVE_DISCLAIMER,
    }

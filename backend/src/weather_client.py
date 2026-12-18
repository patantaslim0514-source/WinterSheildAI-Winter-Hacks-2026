"""Open-Meteo weather and forecast client for FogSafe."""

from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

from .config import HTTP_TIMEOUT_SECONDS, OPEN_METEO_WEATHER_URL
from .fog_risk import (
    build_safety_recommendations,
    calculate_fog_risk,
    describe_weather_code,
    evaluate_freshness,
    parse_utc_timestamp,
)


class WeatherServiceError(Exception):
    """Raised when the upstream weather provider is unavailable or invalid."""


def _http_get_json(url: str, timeout: float = HTTP_TIMEOUT_SECONDS) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "FogSafe/1.0 (Smart Fog & Travel Safety Assistant)",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            if status >= 400:
                raise WeatherServiceError(f"Weather API returned HTTP {status}")
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        raise WeatherServiceError(f"Weather API HTTP error {exc.code}: {exc.reason}") from exc
    except urllib.error.URLError as exc:
        raise WeatherServiceError(f"Weather API unreachable: {exc.reason}") from exc
    except (TimeoutError, json.JSONDecodeError) as exc:
        raise WeatherServiceError(f"Weather API invalid or timed-out response: {exc}") from exc


def _extract_current_payload(raw_item: Dict[str, Any], now_utc: datetime) -> Dict[str, Any]:
    current = raw_item.get("current") or {}
    updated_at = current.get("time")
    freshness = evaluate_freshness(updated_at, now_utc=now_utc)

    visibility_m = current.get("visibility")
    humidity_pct = current.get("relative_humidity_2m")
    weather_code = current.get("weather_code")
    temperature_c = current.get("temperature_2m")
    wind_speed_kmh = current.get("wind_speed_10m")

    risk = calculate_fog_risk(
        visibility_m=visibility_m,
        humidity_pct=humidity_pct,
        weather_code=weather_code,
        forecast_time=freshness.get("timestamp") or updated_at,
        is_stale=freshness["is_stale"],
    )

    recommendations = build_safety_recommendations(
        risk_level=risk["risk_level"],
        humidity_pct=humidity_pct,
        weather_code=weather_code,
        is_stale=freshness["is_stale"],
    )

    return {
        "source": "Open-Meteo",
        "latitude": raw_item.get("latitude"),
        "longitude": raw_item.get("longitude"),
        "updated_at": freshness.get("timestamp") or updated_at,
        "fetched_at": now_utc.isoformat(),
        "freshness": freshness,
        "current": {
            "temperature_c": temperature_c,
            "humidity_pct": humidity_pct,
            "wind_speed_kmh": wind_speed_kmh,
            "weather_code": weather_code,
            "condition": describe_weather_code(weather_code),
            "visibility_m": visibility_m,
        },
        "risk": risk,
        "recommendations": recommendations,
    }


def _extract_hourly_forecast(
    raw_item: Dict[str, Any],
    hours: int = 24,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    hourly = raw_item.get("hourly") or {}
    times: List[str] = hourly.get("time") or []
    temps: List[Any] = hourly.get("temperature_2m") or []
    humidities: List[Any] = hourly.get("relative_humidity_2m") or []
    visibilities: List[Any] = hourly.get("visibility") or []
    codes: List[Any] = hourly.get("weather_code") or []
    winds: List[Any] = hourly.get("wind_speed_10m") or []

    ref_now = now_utc or datetime.now(timezone.utc)
    entries: List[Dict[str, Any]] = []

    for idx, t_str in enumerate(times):
        parsed_dt = parse_utc_timestamp(t_str)
        # Keep entries from the current hour onward (allow 59m past for current hour bucket)
        if parsed_dt is not None and (ref_now - parsed_dt).total_seconds() > 3600:
            continue

        vis = visibilities[idx] if idx < len(visibilities) else None
        hum = humidities[idx] if idx < len(humidities) else None
        code = codes[idx] if idx < len(codes) else None
        temp = temps[idx] if idx < len(temps) else None
        wind = winds[idx] if idx < len(winds) else None

        risk = calculate_fog_risk(
            visibility_m=vis,
            humidity_pct=hum,
            weather_code=code,
            forecast_time=parsed_dt.isoformat() if parsed_dt else t_str,
        )

        entries.append(
            {
                "time": parsed_dt.isoformat() if parsed_dt else t_str,
                "temperature_c": temp,
                "humidity_pct": hum,
                "wind_speed_kmh": wind,
                "weather_code": code,
                "condition": describe_weather_code(code),
                "visibility_m": vis,
                "risk_level": risk["risk_level"],
                "risk_color": risk["color"],
                "visibility_available": risk["visibility_available"],
            }
        )
        if len(entries) >= hours:
            break

    # Detect risk transitions during the forecast window
    transitions: List[Dict[str, Any]] = []
    prev_level: Optional[str] = None
    for entry in entries:
        lvl = entry["risk_level"]
        if prev_level is not None and lvl != prev_level:
            transitions.append(
                {
                    "time": entry["time"],
                    "from_risk": prev_level,
                    "to_risk": lvl,
                    "condition": entry["condition"],
                    "visibility_m": entry["visibility_m"],
                }
            )
        prev_level = lvl

    return {
        "hourly": entries,
        "risk_changes": transitions,
    }


def fetch_weather_and_forecast(
    lat: float,
    lon: float,
    hours: int = 24,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Fetch current weather and hourly forecast for a single coordinate."""
    results = fetch_weather_batch([(lat, lon)], hours=hours, now_utc=now_utc)
    return results[0]


def fetch_weather_batch(
    coords: List[Tuple[float, float]],
    hours: int = 24,
    now_utc: Optional[datetime] = None,
) -> List[Dict[str, Any]]:
    """Fetch current weather and hourly forecast for one or more coordinates."""
    if not coords:
        return []

    lat_str = ",".join(f"{float(lat):.5f}" for lat, _ in coords)
    lon_str = ",".join(f"{float(lon):.5f}" for _, lon in coords)

    params = urllib.parse.urlencode(
        {
            "latitude": lat_str,
            "longitude": lon_str,
            "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,visibility",
            "hourly": "temperature_2m,relative_humidity_2m,visibility,weather_code,wind_speed_10m",
            "forecast_days": 2,
            "timezone": "GMT",
        }
    )
    url = f"{OPEN_METEO_WEATHER_URL}?{params}"
    payload = _http_get_json(url)

    # Open-Meteo returns a dict for 1 coordinate, or a list of dicts for multiple
    items = payload if isinstance(payload, list) else [payload]
    if len(items) == 0:
        raise WeatherServiceError("Weather API returned an empty payload")

    ref_now = now_utc or datetime.now(timezone.utc)
    parsed_results: List[Dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict) or item.get("error"):
            reason = item.get("reason") if isinstance(item, dict) else "Invalid response"
            raise WeatherServiceError(f"Weather API error: {reason}")
        current_data = _extract_current_payload(item, now_utc=ref_now)
        forecast_data = _extract_hourly_forecast(item, hours=hours, now_utc=ref_now)
        current_data["forecast"] = forecast_data
        parsed_results.append(current_data)

    return parsed_results

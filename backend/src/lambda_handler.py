"""AWS Lambda HTTP API handler for FogSafe."""

from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional, Tuple

from .air_quality_client import (
    AirQualityServiceError,
    fetch_air_quality_for_locations,
    generate_nearby_spots,
)
from .cold_wave_client import ColdWaveServiceError, fetch_cold_wave_status
from .fog_risk import build_safety_recommendations, summarize_route_risk
from .routing_client import RoutingServiceError, fetch_route, geocode_location
from .storage import FogSafeStorage
from .weather_client import WeatherServiceError, fetch_weather_and_forecast, fetch_weather_batch

CORS_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Amz-Date,X-Api-Key",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
}


def _response(status_code: int, body: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": CORS_HEADERS,
        "body": json.dumps(body),
    }


def _extract_method_and_path(event: Dict[str, Any]) -> Tuple[str, str]:
    http_ctx = (event.get("requestContext") or {}).get("http") or {}
    method = (
        http_ctx.get("method")
        or event.get("httpMethod")
        or "GET"
    ).upper()

    raw_path = event.get("rawPath") or event.get("path") or "/"
    # Normalize stage prefix if present (e.g. /prod/health -> /health)
    known_routes = {
        "/health",
        "/weather",
        "/analyze-route",
        "/forecast",
        "/save-route",
        "/alerts",
        "/saved-routes",
        "/air-quality",
        "/air-quality/compare",
        "/cold-wave",
        "/cold-wave/checkins",
    }
    if raw_path not in known_routes:
        parts = [p for p in raw_path.split("/") if p]
        if len(parts) >= 2 and f"/{parts[-1]}" in known_routes:
            raw_path = f"/{parts[-1]}"
        elif len(parts) >= 3 and f"/{parts[-2]}/{parts[-1]}" in known_routes:
            raw_path = f"/{parts[-2]}/{parts[-1]}"
    return method, raw_path


def _parse_body(event: Dict[str, Any]) -> Dict[str, Any]:
    raw_body = event.get("body")
    if not raw_body:
        return {}
    if isinstance(raw_body, dict):
        return raw_body
    if event.get("isBase64Encoded"):
        import base64

        raw_body = base64.b64decode(raw_body).decode("utf-8")
    try:
        parsed = json.loads(raw_body)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        raise ValueError("Request body must be valid JSON.")


def _resolve_point(point_input: Any, label: str) -> Dict[str, Any]:
    """Resolve either a location string or a {name, lat, lon} object."""
    if isinstance(point_input, dict):
        lat = point_input.get("lat")
        lon = point_input.get("lon")
        name = str(point_input.get("name") or "").strip()
        if lat is not None and lon is not None:
            return {
                "name": name or f"{lat}, {lon}",
                "display_name": point_input.get("display_name") or name or f"{lat}, {lon}",
                "lat": float(lat),
                "lon": float(lon),
            }
        if name:
            return geocode_location(name)
        raise ValueError(f"{label} location is required.")

    if isinstance(point_input, str):
        cleaned = point_input.strip()
        if not cleaned:
            raise ValueError(f"{label} location is required.")
        return geocode_location(cleaned)

    raise ValueError(f"{label} location is required.")


def _resolve_query_location(params: Dict[str, Any]) -> Dict[str, Any]:
    lat = params.get("lat")
    lon = params.get("lon")
    location = params.get("location") or params.get("q")
    if lat is not None and lon is not None:
        try:
            return {
                "name": str(location or f"{lat}, {lon}"),
                "display_name": str(location or f"{lat}, {lon}"),
                "lat": float(lat),
                "lon": float(lon),
            }
        except (TypeError, ValueError) as exc:
            raise ValueError("Invalid lat/lon coordinates.") from exc

    if location and str(location).strip():
        return geocode_location(str(location).strip())

    raise ValueError("Provide either 'location' or both 'lat' and 'lon' query parameters.")


def handle_health(storage: FogSafeStorage) -> Dict[str, Any]:
    return _response(
        200,
        {
            "status": "ok",
            "service": "WinterShield AI API",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "storage_mode": "aws-dynamodb" if storage.using_aws_dynamodb else "local-json",
            "sns_enabled": storage.using_aws_sns,
        },
    )


def handle_weather(params: Dict[str, Any]) -> Dict[str, Any]:
    point = _resolve_query_location(params)
    weather = fetch_weather_and_forecast(point["lat"], point["lon"], hours=12)
    return _response(
        200,
        {
            "location": point,
            "source": weather["source"],
            "updated_at": weather["updated_at"],
            "fetched_at": weather["fetched_at"],
            "freshness": weather["freshness"],
            "current": weather["current"],
            "risk": weather["risk"],
            "recommendations": weather["recommendations"],
        },
    )


def handle_forecast(params: Dict[str, Any]) -> Dict[str, Any]:
    point = _resolve_query_location(params)
    try:
        hours = min(48, max(1, int(params.get("hours", 24))))
    except (TypeError, ValueError):
        hours = 24
    weather = fetch_weather_and_forecast(point["lat"], point["lon"], hours=hours)
    return _response(
        200,
        {
            "location": point,
            "source": weather["source"],
            "updated_at": weather["updated_at"],
            "freshness": weather["freshness"],
            "hourly": weather["forecast"]["hourly"],
            "risk_changes": weather["forecast"]["risk_changes"],
        },
    )


def handle_analyze_route(body: Dict[str, Any]) -> Dict[str, Any]:
    start_input = body.get("start") or body.get("origin")
    dest_input = body.get("destination") or body.get("end")

    if not start_input or (isinstance(start_input, str) and not start_input.strip()):
        raise ValueError("Please enter a starting location.")
    if not dest_input or (isinstance(dest_input, str) and not dest_input.strip()):
        raise ValueError("Please enter a destination.")

    start_point = _resolve_point(start_input, "Starting")
    dest_point = _resolve_point(dest_input, "Destination")

    route = fetch_route(start_point, dest_point)
    checkpoints = route["checkpoints"]
    coords = [(cp["lat"], cp["lon"]) for cp in checkpoints]

    weather_list = fetch_weather_batch(coords, hours=24)

    enriched_checkpoints: List[Dict[str, Any]] = []
    for idx, cp in enumerate(checkpoints):
        w = weather_list[idx] if idx < len(weather_list) else weather_list[-1]
        enriched_checkpoints.append(
            {
                **cp,
                "updated_at": w["updated_at"],
                "freshness": w["freshness"],
                "weather": w["current"],
                "risk": w["risk"],
            }
        )

    overall_risk = summarize_route_risk(enriched_checkpoints)
    worst_idx = 0
    for idx, cp in enumerate(enriched_checkpoints):
        if cp["name"] == overall_risk.get("worst_checkpoint"):
            worst_idx = idx
            break

    worst_weather = weather_list[worst_idx] if worst_idx < len(weather_list) else weather_list[0]
    start_weather = weather_list[0]
    recommendations = build_safety_recommendations(
        risk_level=overall_risk["risk_level"],
        humidity_pct=worst_weather["current"].get("humidity_pct"),
        weather_code=worst_weather["current"].get("weather_code"),
        is_stale=overall_risk.get("is_stale", False),
    )

    any_stale = any(cp["freshness"]["is_stale"] for cp in enriched_checkpoints)
    stale_warnings = [
        cp["freshness"]["warning"]
        for cp in enriched_checkpoints
        if cp["freshness"].get("warning")
    ]

    return _response(
        200,
        {
            "start": start_point,
            "destination": dest_point,
            "route": {
                "provider": route["provider"],
                "fallback_used": route["fallback_used"],
                "distance_km": route["distance_km"],
                "duration_min": route["duration_min"],
                "geometry": route["geometry"],
            },
            "checkpoints": enriched_checkpoints,
            "current_weather": start_weather["current"],
            "overall_risk": overall_risk,
            "recommendations": recommendations,
            "forecast": {
                "location_name": enriched_checkpoints[worst_idx]["name"],
                "hourly": worst_weather["forecast"]["hourly"],
                "risk_changes": worst_weather["forecast"]["risk_changes"],
            },
            "data_freshness": {
                "source": "Open-Meteo",
                "updated_at": start_weather["updated_at"],
                "fetched_at": start_weather["fetched_at"],
                "is_stale": any_stale,
                "status": "stale" if any_stale else start_weather["freshness"]["status"],
                "age_minutes": start_weather["freshness"]["age_minutes"],
                "warning": stale_warnings[0] if stale_warnings else None,
            },
        },
    )


def handle_save_route(body: Dict[str, Any], storage: FogSafeStorage) -> Dict[str, Any]:
    start_name = str(body.get("start_name") or body.get("start") or "").strip()
    dest_name = str(body.get("destination_name") or body.get("destination") or "").strip()
    if not start_name or not dest_name:
        raise ValueError("Both start_name and destination_name are required to save a route.")

    saved = storage.save_route(
        {
            "start_name": start_name,
            "destination_name": dest_name,
            "start_lat": body.get("start_lat"),
            "start_lon": body.get("start_lon"),
            "dest_lat": body.get("dest_lat"),
            "dest_lon": body.get("dest_lon"),
            "distance_km": body.get("distance_km"),
            "last_risk_level": body.get("last_risk_level", "Unknown"),
            "last_visibility_m": body.get("last_visibility_m"),
            "notify_on_risk": body.get("notify_on_risk", "High"),
        }
    )

    created_alert: Optional[Dict[str, Any]] = None
    risk_level = saved["last_risk_level"]
    if risk_level in ("High", "Very High"):
        created_alert = storage.create_alert(
            route_id=saved["route_id"],
            route_label=f"{saved['start_name']} → {saved['destination_name']}",
            risk_level=risk_level,
            visibility_m=saved.get("last_visibility_m"),
            message=(
                f"Saved route currently has {risk_level} fog risk. "
                "Consider delaying travel or driving with extreme caution."
            ),
            publish_sns=True,
        )

    return _response(
        201,
        {
            "message": "Route saved for fog monitoring.",
            "route": saved,
            "alert": created_alert,
        },
    )


def handle_alerts(storage: FogSafeStorage) -> Dict[str, Any]:
    alerts = storage.list_alerts()
    routes = storage.list_routes()
    return _response(
        200,
        {
            "alerts": alerts,
            "saved_routes": routes,
            "storage_mode": "aws-dynamodb" if storage.using_aws_dynamodb else "local-json",
            "sns_enabled": storage.using_aws_sns,
        },
    )


def handle_air_quality(params: Dict[str, Any]) -> Dict[str, Any]:
    center = _resolve_query_location(params)
    spots = generate_nearby_spots(center)
    result = fetch_air_quality_for_locations(spots)
    return _response(200, result)


def handle_air_quality_compare(body: Dict[str, Any]) -> Dict[str, Any]:
    raw_locations = body.get("locations")
    if isinstance(raw_locations, str):
        raw_locations = [item.strip() for item in raw_locations.split(",") if item.strip()]

    if not isinstance(raw_locations, list) or len(raw_locations) == 0:
        raise ValueError("Please enter at least one location to check air quality.")

    cleaned = raw_locations[:6]
    resolved = [_resolve_point(loc, f"Location {idx + 1}") for idx, loc in enumerate(cleaned)]

    # If user enters a single campus/city, compare surrounding nearby zones automatically
    if len(resolved) == 1:
        resolved = generate_nearby_spots(resolved[0])

    result = fetch_air_quality_for_locations(resolved)
    return _response(200, result)


def handle_cold_wave(params: Dict[str, Any]) -> Dict[str, Any]:
    location = _resolve_query_location(params)
    result = fetch_cold_wave_status(location)
    return _response(200, result)


def handle_save_cold_checkin(body: Dict[str, Any], storage: FogSafeStorage) -> Dict[str, Any]:
    person_label = str(body.get("person_label") or "").strip()
    location_name = str(body.get("location_name") or "").strip()
    if not person_label:
        raise ValueError("Please enter a person or group label for the check-in reminder.")
    if not location_name:
        raise ValueError("Please enter a location name for the check-in reminder.")

    saved = storage.save_cold_checkin(
        {
            "person_label": person_label,
            "location_name": location_name,
            "temp_threshold_c": float(body.get("temp_threshold_c", 5.0)),
            "check_interval_hours": int(body.get("check_interval_hours", 4)),
            "current_temp_c": body.get("current_temp_c"),
            "alert_level": body.get("alert_level", "Cold Wave Alert"),
        }
    )
    return _response(
        201,
        {
            "message": "Vulnerable-person check-in reminder saved.",
            "checkin": saved,
        },
    )


def handle_list_cold_checkins(storage: FogSafeStorage) -> Dict[str, Any]:
    return _response(
        200,
        {
            "checkins": storage.list_cold_checkins(),
            "storage_mode": "aws-dynamodb" if storage.using_cold_wave_dynamodb else "local-json",
            "sns_enabled": storage.using_aws_sns,
        },
    )


def lambda_handler(event: Dict[str, Any], context: Any = None) -> Dict[str, Any]:
    """Main AWS Lambda entry point for FogSafe API Gateway requests."""
    event = event or {}
    method, path = _extract_method_and_path(event)

    if method == "OPTIONS":
        return _response(204, {})

    params = event.get("queryStringParameters") or {}
    storage = FogSafeStorage()

    try:
        if method == "GET" and path == "/health":
            return handle_health(storage)
        if method == "GET" and path == "/weather":
            return handle_weather(params)
        if method == "GET" and path == "/forecast":
            return handle_forecast(params)
        if method == "POST" and path == "/analyze-route":
            body = _parse_body(event)
            return handle_analyze_route(body)
        if method == "POST" and path == "/save-route":
            body = _parse_body(event)
            return handle_save_route(body, storage)
        if method == "GET" and path in ("/alerts", "/saved-routes"):
            return handle_alerts(storage)
        if method == "GET" and path == "/air-quality":
            return handle_air_quality(params)
        if method == "POST" and path == "/air-quality/compare":
            body = _parse_body(event)
            return handle_air_quality_compare(body)
        if method == "GET" and path == "/cold-wave":
            return handle_cold_wave(params)
        if method == "POST" and path == "/cold-wave/checkins":
            body = _parse_body(event)
            return handle_save_cold_checkin(body, storage)
        if method == "GET" and path == "/cold-wave/checkins":
            return handle_list_cold_checkins(storage)

        return _response(
            404,
            {"error": "Not found", "message": f"Unsupported route: {method} {path}"},
        )
    except ValueError as exc:
        return _response(400, {"error": "Validation error", "message": str(exc)})
    except RoutingServiceError as exc:
        return _response(404, {"error": "Location or routing error", "message": str(exc)})
    except AirQualityServiceError as exc:
        return _response(502, {"error": "Air Quality API unavailable", "message": str(exc)})
    except ColdWaveServiceError as exc:
        return _response(502, {"error": "Cold Wave weather API unavailable", "message": str(exc)})
    except WeatherServiceError as exc:
        return _response(502, {"error": "Weather API unavailable", "message": str(exc)})
    except Exception as exc:  # pragma: no cover - defensive fallback
        return _response(
            500,
            {"error": "Internal server error", "message": "Unexpected error processing request."},
        )

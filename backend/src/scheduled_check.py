"""Amazon EventBridge scheduled Lambda for periodic fog checks on saved routes."""

from datetime import datetime, timezone
from typing import Any, Dict, List

from .config import RISK_ORDER
from .storage import FogSafeStorage
from .weather_client import WeatherServiceError, fetch_weather_batch


def lambda_handler(event: Dict[str, Any], context: Any = None) -> Dict[str, Any]:
    """Periodically check saved routes and emit SNS + DynamoDB alerts on high fog risk."""
    storage = FogSafeStorage()
    routes = storage.list_routes()

    checked = 0
    alerts_created: List[Dict[str, Any]] = []
    errors: List[str] = []

    valid_routes = [
        r
        for r in routes
        if r.get("start_lat") is not None
        and r.get("start_lon") is not None
        and r.get("dest_lat") is not None
        and r.get("dest_lon") is not None
    ]

    if not valid_routes:
        return {
            "status": "ok",
            "checked_routes": 0,
            "alerts_created": 0,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    coords = []
    for route in valid_routes:
        coords.append((float(route["start_lat"]), float(route["start_lon"])))
        coords.append((float(route["dest_lat"]), float(route["dest_lon"])))

    try:
        weather_results = fetch_weather_batch(coords, hours=6)
    except WeatherServiceError as exc:
        return {
            "status": "weather_unavailable",
            "error": str(exc),
            "checked_routes": 0,
            "alerts_created": 0,
        }

    for idx, route in enumerate(valid_routes):
        checked += 1
        start_w = weather_results[idx * 2]
        dest_w = weather_results[idx * 2 + 1]
        candidates = [start_w, dest_w]

        worst = max(
            candidates,
            key=lambda w: RISK_ORDER.get(w["risk"]["risk_level"], 0),
        )
        risk_level = worst["risk"]["risk_level"]
        threshold = route.get("notify_on_risk", "High")

        if RISK_ORDER.get(risk_level, 0) >= RISK_ORDER.get(threshold, 3):
            route_label = f"{route.get('start_name')} → {route.get('destination_name')}"
            try:
                alert = storage.create_alert(
                    route_id=route["route_id"],
                    route_label=route_label,
                    risk_level=risk_level,
                    visibility_m=worst["risk"].get("visibility_m"),
                    message=(
                        f"Scheduled check detected {risk_level} fog risk "
                        f"({worst['risk'].get('summary', '')})."
                    ),
                    publish_sns=True,
                )
                alerts_created.append(alert)
            except Exception as exc:  # pragma: no cover
                errors.append(str(exc))

    return {
        "status": "ok",
        "checked_routes": checked,
        "alerts_created": len(alerts_created),
        "errors": errors,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

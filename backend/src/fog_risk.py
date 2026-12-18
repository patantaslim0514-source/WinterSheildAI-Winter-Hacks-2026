"""Fog risk calculation, data freshness evaluation, and safety recommendations."""

from datetime import datetime, timezone
import math
from typing import Any, Dict, List, Optional

from .config import (
    RISK_COLORS,
    RISK_ORDER,
    RISK_THRESHOLDS_METRES,
    STALE_DATA_MINUTES,
    WMO_WEATHER_CODES,
)

THRESHOLDS_DISCLAIMER = (
    "Risk levels use initial WinterShield AI project-design visibility thresholds and "
    "weather model estimates, not official road-safety standards or live roadside sensors."
)


def describe_weather_code(weather_code: Optional[int]) -> str:
    """Return a human-readable weather condition for a WMO code."""
    if weather_code is None:
        return "Unavailable"
    try:
        code_int = int(weather_code)
    except (TypeError, ValueError):
        return "Unavailable"
    return WMO_WEATHER_CODES.get(code_int, f"Weather code {code_int}")


def parse_utc_timestamp(timestamp_str: Optional[str]) -> Optional[datetime]:
    """Parse an ISO-8601 timestamp string into an aware UTC datetime."""
    if not timestamp_str or not isinstance(timestamp_str, str):
        return None
    cleaned = timestamp_str.strip()
    if not cleaned:
        return None
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt


def evaluate_freshness(
    timestamp_str: Optional[str],
    now_utc: Optional[datetime] = None,
    stale_minutes: int = STALE_DATA_MINUTES,
) -> Dict[str, Any]:
    """Evaluate whether a weather observation timestamp is fresh or stale."""
    reference_now = now_utc or datetime.now(timezone.utc)
    parsed = parse_utc_timestamp(timestamp_str)

    if parsed is None:
        return {
            "timestamp": timestamp_str,
            "age_minutes": None,
            "is_stale": True,
            "status": "unknown",
            "warning": (
                "Weather update timestamp is unavailable; data freshness cannot be verified."
            ),
        }

    age_seconds = (reference_now - parsed).total_seconds()
    age_minutes = max(0, int(round(age_seconds / 60.0)))
    is_stale = age_minutes > stale_minutes

    if is_stale:
        warning = (
            f"Weather data is stale ({age_minutes} minutes old, threshold {stale_minutes} min). "
            "Conditions may have changed since the last update."
        )
        status = "stale"
    else:
        warning = None
        status = "fresh"

    return {
        "timestamp": parsed.isoformat(),
        "age_minutes": age_minutes,
        "is_stale": is_stale,
        "status": status,
        "warning": warning,
    }


def _is_valid_number(value: Any) -> bool:
    if value is None or isinstance(value, bool):
        return False
    try:
        num = float(value)
    except (TypeError, ValueError):
        return False
    return not math.isnan(num) and not math.isinf(num) and num >= 0


def calculate_fog_risk(
    visibility_m: Any,
    humidity_pct: Optional[float] = None,
    weather_code: Optional[int] = None,
    forecast_time: Optional[str] = None,
    is_stale: bool = False,
) -> Dict[str, Any]:
    """Calculate fog risk category from visibility and supporting weather context.

    Visibility thresholds (initial project-design thresholds):
      - > 2,000 m: Low
      - 1,000 - 2,000 m: Moderate
      - 500 - 1,000 m: High
      - < 500 m: Very High
      - Missing / invalid: Unavailable (never invents a risk result)
    """
    if not _is_valid_number(visibility_m):
        return {
            "risk_level": "Unavailable",
            "color": RISK_COLORS["Unavailable"],
            "visibility_m": None,
            "visibility_available": False,
            "summary": (
                "Visibility data is unavailable from the weather provider. "
                "Cannot calculate a reliable fog-risk rating."
            ),
            "factors": ["Visibility measurement missing or unavailable"],
            "forecast_time": forecast_time,
            "is_stale": is_stale,
            "disclaimer": THRESHOLDS_DISCLAIMER,
        }

    vis = float(visibility_m)
    if vis > RISK_THRESHOLDS_METRES["low_min"]:
        risk_level = "Low"
        summary = "Good visibility (> 2,000 m). Minimal fog risk expected."
    elif vis >= RISK_THRESHOLDS_METRES["moderate_min"]:
        risk_level = "Moderate"
        summary = "Reduced visibility (1,000–2,000 m). Light fog or mist possible."
    elif vis >= RISK_THRESHOLDS_METRES["high_min"]:
        risk_level = "High"
        summary = "Poor visibility (500–1,000 m). Significant fog risk along route."
    else:
        risk_level = "Very High"
        summary = "Severe low visibility (< 500 m). Dense fog hazard; consider delaying travel."

    factors: List[str] = [f"Visibility: {int(round(vis)):,} m"]

    if _is_valid_number(humidity_pct):
        hum = float(humidity_pct)
        if hum >= 90:
            factors.append(f"High relative humidity ({round(hum)}%) favors fog persistence")
        elif hum >= 80:
            factors.append(f"Elevated humidity ({round(hum)}%)")

    if weather_code is not None:
        try:
            code_int = int(weather_code)
            condition_label = describe_weather_code(code_int)
            if code_int in (45, 48):
                factors.append(f"Weather condition actively reports {condition_label.lower()}")
            elif code_int in (51, 53, 55, 56, 57, 61, 63, 65):
                factors.append(f"Precipitation ({condition_label.lower()}) may further reduce visibility")
        except (TypeError, ValueError):
            pass

    if forecast_time:
        factors.append(f"Evaluated for time: {forecast_time}")

    if is_stale:
        factors.append("Warning: based on stale weather data")

    return {
        "risk_level": risk_level,
        "color": RISK_COLORS[risk_level],
        "visibility_m": round(vis, 1),
        "visibility_available": True,
        "summary": summary,
        "factors": factors,
        "forecast_time": forecast_time,
        "is_stale": is_stale,
        "disclaimer": THRESHOLDS_DISCLAIMER,
    }


def build_safety_recommendations(
    risk_level: str,
    humidity_pct: Optional[float] = None,
    weather_code: Optional[int] = None,
    is_stale: bool = False,
) -> List[Dict[str, str]]:
    """Return structured driving safety recommendations for the given fog risk level."""
    recommendations: List[Dict[str, str]] = []

    if risk_level == "Unavailable":
        recommendations.extend(
            [
                {
                    "title": "Verify local visibility before departure",
                    "detail": (
                        "Visibility data is currently unavailable. Check local traffic advisories "
                        "and visual conditions outside before starting your trip."
                    ),
                    "priority": "high",
                },
                {
                    "title": "Prepare for changing weather",
                    "detail": (
                        "Ensure headlights, fog lights, wipers, and defrosters are working properly."
                    ),
                    "priority": "medium",
                },
            ]
        )
    elif risk_level == "Very High":
        recommendations.extend(
            [
                {
                    "title": "Consider delaying travel",
                    "detail": (
                        "Estimated visibility is below 500 m. Postpone non-essential travel until "
                        "conditions improve."
                    ),
                    "priority": "critical",
                },
                {
                    "title": "Reduce speed significantly",
                    "detail": (
                        "Drive well below the posted speed limit so you can stop within the "
                        "distance you can clearly see ahead."
                    ),
                    "priority": "critical",
                },
                {
                    "title": "Use low-beam headlights and fog lights",
                    "detail": (
                        "Avoid high beams, which reflect off fog droplets and worsen glare."
                    ),
                    "priority": "high",
                },
                {
                    "title": "Increase following distance and avoid sudden braking",
                    "detail": (
                        "Leave extra stopping room and brake smoothly early to prevent chain-reaction collisions."
                    ),
                    "priority": "high",
                },
            ]
        )
    elif risk_level == "High":
        recommendations.extend(
            [
                {
                    "title": "Reduce speed in poor visibility",
                    "detail": (
                        "Visibility between 500 m and 1,000 m leaves less reaction time; slow down "
                        "especially near intersections and curves."
                    ),
                    "priority": "high",
                },
                {
                    "title": "Use appropriate vehicle lights",
                    "detail": (
                        "Turn on low-beam headlights and fog lights if equipped. Do not use high beams."
                    ),
                    "priority": "high",
                },
                {
                    "title": "Maintain a safe following distance",
                    "detail": (
                        "Double your normal following gap and watch road edge markings."
                    ),
                    "priority": "high",
                },
                {
                    "title": "Avoid sudden braking or lane changes",
                    "detail": (
                        "Signal early and decelerate gradually; consider delaying travel if visibility worsens."
                    ),
                    "priority": "medium",
                },
            ]
        )
    elif risk_level == "Moderate":
        recommendations.extend(
            [
                {
                    "title": "Reduce speed in patchy mist or fog",
                    "detail": (
                        "Visibility is between 1,000 m and 2,000 m and can drop suddenly in low-lying areas."
                    ),
                    "priority": "medium",
                },
                {
                    "title": "Maintain a safe following distance",
                    "detail": "Keep extra space behind vehicles ahead and avoid tailgating.",
                    "priority": "medium",
                },
                {
                    "title": "Use low-beam headlights",
                    "detail": "Keep low-beams on so oncoming drivers can spot your vehicle early.",
                    "priority": "medium",
                },
                {
                    "title": "Avoid sudden braking",
                    "detail": "Scan ahead for brake lights and anticipate slower traffic.",
                    "priority": "low",
                },
            ]
        )
    else:  # Low
        recommendations.extend(
            [
                {
                    "title": "Maintain standard safe driving habits",
                    "detail": (
                        "Estimated visibility is above 2,000 m, but localized ground fog can still "
                        "form near rivers, valleys, or open fields."
                    ),
                    "priority": "low",
                },
                {
                    "title": "Keep headlights ready and maintain safe spacing",
                    "detail": "Use headlights at dusk/dawn and avoid sudden braking.",
                    "priority": "low",
                },
            ]
        )

    if _is_valid_number(humidity_pct) and float(humidity_pct) >= 92 and risk_level in ("Low", "Moderate"):
        recommendations.append(
            {
                "title": "Watch for rapid fog formation",
                "detail": (
                    f"Relative humidity is very high ({round(float(humidity_pct))}%). "
                    "Visibility could drop quickly during cooling hours."
                ),
                "priority": "medium",
            }
        )

    if weather_code is not None:
        try:
            if int(weather_code) in (51, 53, 55, 56, 57, 61, 63, 65, 80, 81, 82):
                recommendations.append(
                    {
                        "title": "Account for wet roads and spray",
                        "detail": (
                            "Wet pavement increases stopping distance. Avoid sudden braking and use defrosters."
                        ),
                        "priority": "medium",
                    }
                )
        except (TypeError, ValueError):
            pass

    if is_stale:
        recommendations.insert(
            0,
            {
                "title": "Refresh weather data before traveling",
                "detail": (
                    "The latest weather observation is stale. Re-check conditions closer to departure."
                ),
                "priority": "high",
            },
        )

    return recommendations


def summarize_route_risk(checkpoints: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Determine overall route fog risk from evaluated checkpoints."""
    if not checkpoints:
        return calculate_fog_risk(None)

    available = [
        cp for cp in checkpoints if cp.get("risk", {}).get("visibility_available") is True
    ]
    if not available:
        return calculate_fog_risk(None, is_stale=any(cp.get("freshness", {}).get("is_stale") for cp in checkpoints))

    # Overall route risk reflects the highest-risk checkpoint on the route
    worst = max(
        available,
        key=lambda cp: (
            RISK_ORDER.get(cp["risk"]["risk_level"], 0),
            -(cp["risk"].get("visibility_m") or 0),
        ),
    )
    worst_risk = dict(worst["risk"])
    risky_names = [
        cp["name"]
        for cp in available
        if cp["risk"]["risk_level"] in ("Moderate", "High", "Very High")
    ]
    unavailable_count = len(checkpoints) - len(available)
    any_stale = any(cp.get("freshness", {}).get("is_stale") for cp in checkpoints)

    worst_risk["worst_checkpoint"] = worst["name"]
    worst_risk["risky_checkpoints"] = risky_names
    worst_risk["unavailable_checkpoints"] = unavailable_count
    worst_risk["is_stale"] = any_stale
    if unavailable_count > 0:
        worst_risk["factors"] = list(worst_risk.get("factors", [])) + [
            f"{unavailable_count} checkpoint(s) had unavailable visibility data"
        ]
    return worst_risk

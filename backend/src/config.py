"""Configuration constants and environment settings for FogSafe backend."""

import os

OPEN_METEO_WEATHER_URL = os.environ.get(
    "OPEN_METEO_WEATHER_URL", "https://api.open-meteo.com/v1/forecast"
)
OPEN_METEO_AIR_QUALITY_URL = os.environ.get(
    "OPEN_METEO_AIR_QUALITY_URL", "https://air-quality-api.open-meteo.com/v1/air-quality"
)
OPEN_METEO_GEOCODING_URL = os.environ.get(
    "OPEN_METEO_GEOCODING_URL", "https://geocoding-api.open-meteo.com/v1/search"
)
NOMINATIM_SEARCH_URL = os.environ.get(
    "NOMINATIM_SEARCH_URL", "https://nominatim.openstreetmap.org/search"
)
OSRM_ROUTE_URL = os.environ.get(
    "OSRM_ROUTE_URL", "https://router.project-osrm.org/route/v1/driving"
)
OVERPASS_API_URL = os.environ.get(
    "OVERPASS_API_URL", "https://overpass-api.de/api/interpreter"
)

HTTP_TIMEOUT_SECONDS = float(os.environ.get("FOGSAFE_HTTP_TIMEOUT", "10"))
STALE_DATA_MINUTES = int(os.environ.get("FOGSAFE_STALE_MINUTES", "90"))
MAX_ROUTE_CHECKPOINTS = int(os.environ.get("FOGSAFE_MAX_CHECKPOINTS", "5"))

# AWS resources (configured by SAM / environment variables)
SAVED_ROUTES_TABLE = os.environ.get("SAVED_ROUTES_TABLE", "")
ALERTS_TABLE = os.environ.get("ALERTS_TABLE", "")
COLD_WAVE_TABLE = os.environ.get("COLD_WAVE_TABLE", "")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")
AWS_REGION = os.environ.get("AWS_REGION", "us-east-1")
LOCAL_STORAGE_PATH = os.environ.get(
    "FOGSAFE_LOCAL_STORAGE_PATH",
    "/tmp/wintershield_data.json"
    if os.environ.get("VERCEL")
    else os.path.join(os.path.dirname(os.path.dirname(__file__)), ".local_data.json"),
)

# Initial project-design fog risk thresholds (metres).
# Note: These are initial project-design thresholds, not official road-safety standards.
RISK_THRESHOLDS_METRES = {
    "low_min": 2000,       # > 2000m => Low
    "moderate_min": 1000,  # 1000 - 2000m => Moderate
    "high_min": 500,       # 500 - 1000m => High
                           # < 500m => Very High
}

RISK_ORDER = {
    "Unavailable": 0,
    "Low": 1,
    "Moderate": 2,
    "High": 3,
    "Very High": 4,
}

RISK_COLORS = {
    "Low": "#16a34a",
    "Moderate": "#d97706",
    "High": "#ea580c",
    "Very High": "#dc2626",
    "Unavailable": "#64748b",
}

WMO_WEATHER_CODES = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}

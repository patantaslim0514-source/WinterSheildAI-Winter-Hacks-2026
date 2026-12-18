"""Geocoding (Nominatim / Open-Meteo) and routing (OSRM) helpers for FogSafe."""

import json
import math
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

from .config import (
    HTTP_TIMEOUT_SECONDS,
    MAX_ROUTE_CHECKPOINTS,
    NOMINATIM_SEARCH_URL,
    OPEN_METEO_GEOCODING_URL,
    OSRM_ROUTE_URL,
)


class RoutingServiceError(Exception):
    """Raised when geocoding or routing fails."""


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
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise RoutingServiceError(str(exc)) from exc


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometres between two coordinates."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def geocode_location(query: str) -> Dict[str, Any]:
    """Resolve a place name or address to {name, display_name, lat, lon}."""
    cleaned = (query or "").strip()
    if not cleaned:
        raise RoutingServiceError("Location name cannot be empty.")

    # Try Open-Meteo Geocoding first (fast and reliable for cities/towns),
    # then fall back to Nominatim for street addresses/landmarks.
    try:
        params = urllib.parse.urlencode(
            {"name": cleaned, "count": 1, "language": "en", "format": "json"}
        )
        data = _http_get_json(f"{OPEN_METEO_GEOCODING_URL}?{params}")
        results = data.get("results") if isinstance(data, dict) else None
        if results:
            top = results[0]
            parts = [top.get("name"), top.get("admin1"), top.get("country")]
            display_name = ", ".join(p for p in parts if p)
            return {
                "name": top.get("name") or cleaned,
                "display_name": display_name or cleaned,
                "lat": float(top["latitude"]),
                "lon": float(top["longitude"]),
            }
    except RoutingServiceError:
        pass

    try:
        params = urllib.parse.urlencode({"q": cleaned, "format": "json", "limit": 1})
        data = _http_get_json(f"{NOMINATIM_SEARCH_URL}?{params}")
        if isinstance(data, list) and len(data) > 0:
            top = data[0]
            display = top.get("display_name") or cleaned
            short = display.split(",")[0].strip() or cleaned
            return {
                "name": short,
                "display_name": display,
                "lat": float(top["lat"]),
                "lon": float(top["lon"]),
            }
    except RoutingServiceError as exc:
        raise RoutingServiceError(f"Could not geocode '{cleaned}': {exc}") from exc

    raise RoutingServiceError(f"Location '{cleaned}' could not be found. Try a nearby city or fuller address.")


def reverse_label(lat: float, lon: float, fallback: str) -> str:
    """Return a concise checkpoint label."""
    return fallback


def fetch_route(
    start: Dict[str, Any],
    destination: Dict[str, Any],
    max_checkpoints: int = MAX_ROUTE_CHECKPOINTS,
) -> Dict[str, Any]:
    """Fetch driving route geometry, distance, duration, and sampled checkpoints via OSRM."""
    s_lat, s_lon = float(start["lat"]), float(start["lon"])
    d_lat, d_lon = float(destination["lat"]), float(destination["lon"])

    url = (
        f"{OSRM_ROUTE_URL}/{s_lon:.6f},{s_lat:.6f};{d_lon:.6f},{d_lat:.6f}"
        "?overview=full&geometries=geojson&steps=false"
    )

    geometry_latlon: List[List[float]] = []
    distance_km: Optional[float] = None
    duration_min: Optional[float] = None
    routing_provider = "OSRM (OpenStreetMap)"
    routing_fallback_used = False

    try:
        data = _http_get_json(url)
        routes = data.get("routes") if isinstance(data, dict) else None
        if routes:
            top = routes[0]
            distance_m = top.get("distance")
            duration_s = top.get("duration")
            distance_km = round(float(distance_m) / 1000.0, 2) if distance_m is not None else None
            duration_min = round(float(duration_s) / 60.0, 1) if duration_s is not None else None
            coords = (top.get("geometry") or {}).get("coordinates") or []
            # Convert GeoJSON [lon, lat] to Leaflet [lat, lon]
            geometry_latlon = [[float(c[1]), float(c[0])] for c in coords if len(c) >= 2]
    except RoutingServiceError:
        routing_fallback_used = True

    if not geometry_latlon:
        # Straight-line fallback if OSRM is unreachable or no driving route exists (e.g. across sea)
        routing_provider = "Direct path estimate (OSRM unavailable)"
        routing_fallback_used = True
        steps = max(2, max_checkpoints)
        geometry_latlon = [
            [
                s_lat + (d_lat - s_lat) * i / (steps - 1),
                s_lon + (d_lon - s_lon) * i / (steps - 1),
            ]
            for i in range(steps)
        ]
        if distance_km is None:
            distance_km = round(haversine_km(s_lat, s_lon, d_lat, d_lon), 2)

    checkpoints = sample_checkpoints(
        geometry_latlon=geometry_latlon,
        start_name=start.get("name", "Start"),
        dest_name=destination.get("name", "Destination"),
        count=max_checkpoints,
    )

    return {
        "provider": routing_provider,
        "fallback_used": routing_fallback_used,
        "distance_km": distance_km,
        "duration_min": duration_min,
        "geometry": geometry_latlon,
        "checkpoints": checkpoints,
    }


def sample_checkpoints(
    geometry_latlon: List[List[float]],
    start_name: str,
    dest_name: str,
    count: int = MAX_ROUTE_CHECKPOINTS,
) -> List[Dict[str, Any]]:
    """Sample evenly spaced checkpoints along route geometry."""
    if not geometry_latlon:
        return []
    if len(geometry_latlon) == 1:
        return [
            {
                "index": 0,
                "name": start_name,
                "role": "start",
                "lat": geometry_latlon[0][0],
                "lon": geometry_latlon[0][1],
            }
        ]

    n = min(max(2, count), len(geometry_latlon))
    last_idx = len(geometry_latlon) - 1
    indices: List[int] = []
    for i in range(n):
        idx = round(i * last_idx / (n - 1))
        if idx not in indices:
            indices.append(idx)

    checkpoints: List[Dict[str, Any]] = []
    total = len(indices)
    for pos, idx in enumerate(indices):
        lat, lon = geometry_latlon[idx]
        if pos == 0:
            name = f"Start: {start_name}"
            role = "start"
        elif pos == total - 1:
            name = f"Destination: {dest_name}"
            role = "destination"
        else:
            pct = round(pos * 100 / (total - 1))
            name = f"Checkpoint {pos} ({pct}% of route)"
            role = "waypoint"
        checkpoints.append(
            {
                "index": pos,
                "name": name,
                "role": role,
                "lat": round(lat, 5),
                "lon": round(lon, 5),
            }
        )
    return checkpoints

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export class FogSafeApiError extends Error {
  constructor(message, { kind = 'unknown', status = null } = {}) {
    super(message);
    this.name = 'FogSafeApiError';
    this.kind = kind;
    this.status = status;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (err) {
    throw new FogSafeApiError(
      'Unable to connect to the WinterShield AI AWS / Backend API. Please check your connection or try again shortly.',
      { kind: 'api_unavailable', status: null }
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const serverMsg = data?.message || data?.error || `Request failed with status ${response.status}`;
    if (response.status === 502 || (data?.error && data.error.toLowerCase().includes('weather api'))) {
      throw new FogSafeApiError(serverMsg, {
        kind: 'weather_unavailable',
        status: response.status,
      });
    }
    if (response.status >= 500) {
      throw new FogSafeApiError(
        `WinterShield AI AWS / Backend service returned an error (${response.status}). ${serverMsg}`,
        { kind: 'api_unavailable', status: response.status }
      );
    }
    throw new FogSafeApiError(serverMsg, {
      kind: response.status === 400 ? 'validation' : 'not_found',
      status: response.status,
    });
  }

  return data;
}

export function checkHealth() {
  return request('/health');
}

export function fetchWeather({ location, lat, lon }) {
  const qs = new URLSearchParams();
  if (location) qs.set('location', location);
  if (lat !== undefined && lon !== undefined) {
    qs.set('lat', String(lat));
    qs.set('lon', String(lon));
  }
  return request(`/weather?${qs.toString()}`);
}

export function analyzeRoute(start, destination) {
  return request('/analyze-route', {
    method: 'POST',
    body: JSON.stringify({ start, destination }),
  });
}

export function fetchForecast({ location, lat, lon, hours = 24 }) {
  const qs = new URLSearchParams({ hours: String(hours) });
  if (location) qs.set('location', location);
  if (lat !== undefined && lon !== undefined) {
    qs.set('lat', String(lat));
    qs.set('lon', String(lon));
  }
  return request(`/forecast?${qs.toString()}`);
}

export function saveRoute(routePayload) {
  return request('/save-route', {
    method: 'POST',
    body: JSON.stringify(routePayload),
  });
}

export function fetchAlerts() {
  return request('/alerts');
}

export function fetchAirQuality({ location, lat, lon }) {
  const qs = new URLSearchParams();
  if (location) qs.set('location', location);
  if (lat !== undefined && lon !== undefined) {
    qs.set('lat', String(lat));
    qs.set('lon', String(lon));
  }
  return request(`/air-quality?${qs.toString()}`);
}

export function compareAirQuality(locations) {
  return request('/air-quality/compare', {
    method: 'POST',
    body: JSON.stringify({ locations }),
  });
}

export function fetchColdWave({ location, lat, lon }) {
  const qs = new URLSearchParams();
  if (location) qs.set('location', location);
  if (lat !== undefined && lon !== undefined) {
    qs.set('lat', String(lat));
    qs.set('lon', String(lon));
  }
  return request(`/cold-wave?${qs.toString()}`);
}

export function saveColdWaveCheckin(payload) {
  return request('/cold-wave/checkins', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchColdWaveCheckins() {
  return request('/cold-wave/checkins');
}

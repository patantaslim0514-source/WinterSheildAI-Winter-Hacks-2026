import React from 'react';
import {
  Clock,
  CloudFog,
  Droplets,
  Thermometer,
  Wind,
} from 'lucide-react';
import { formatTimestamp } from '../utils/fogRiskUtils';

export default function WeatherSummaryCard({
  weather,
  freshness,
  locationName,
}) {
  const temp =
    weather?.temperature_c !== null && weather?.temperature_c !== undefined
      ? `${weather.temperature_c} °C`
      : 'Unavailable';
  const humidity =
    weather?.humidity_pct !== null && weather?.humidity_pct !== undefined
      ? `${weather.humidity_pct}%`
      : 'Unavailable';
  const wind =
    weather?.wind_speed_kmh !== null && weather?.wind_speed_kmh !== undefined
      ? `${weather.wind_speed_kmh} km/h`
      : 'Unavailable';
  const condition = weather?.condition || 'Unavailable';

  const freshnessStatus = freshness?.status || 'unknown';
  const freshnessLabel =
    freshnessStatus === 'fresh'
      ? `Fresh (${freshness?.age_minutes ?? 0}m ago)`
      : freshnessStatus === 'stale'
      ? `Stale (${freshness?.age_minutes ?? '?'}m old)`
      : 'Freshness Unknown';

  return (
    <article className="card" aria-label="Current weather summary">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <CloudFog size={18} />
          </div>
          <div>
            <h3 className="card-title">Current Weather Summary</h3>
            <div className="card-meta">
              {locationName ? `Origin: ${locationName}` : 'Origin weather'} ·{' '}
              {freshness?.source || 'Open-Meteo'}
            </div>
          </div>
        </div>
        <span className={`freshness-pill ${freshnessStatus}`}>
          {freshnessLabel}
        </span>
      </div>

      <div className="weather-metrics-grid">
        <div className="stat-box">
          <div className="stat-label-row">
            <Thermometer size={12} color="#38bdf8" />
            <span>Temperature</span>
          </div>
          <div className="stat-value">{temp}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label-row">
            <Droplets size={12} color="#38bdf8" />
            <span>Humidity</span>
          </div>
          <div className="stat-value">{humidity}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label-row">
            <Wind size={12} color="#38bdf8" />
            <span>Wind Speed</span>
          </div>
          <div className="stat-value">{wind}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label-row">
            <CloudFog size={12} color="#38bdf8" />
            <span>Condition</span>
          </div>
          <div
            className="stat-value"
            style={{ fontFamily: 'var(--font-sans)', fontSize: '0.95rem' }}
          >
            {condition}
          </div>
        </div>
      </div>

      <div className="card-meta" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        <Clock size={13} color="#38bdf8" />
        <span>
          Last updated: <strong style={{ color: '#e2e8f0' }}>{formatTimestamp(freshness?.updated_at)}</strong>
        </span>
      </div>
    </article>
  );
}

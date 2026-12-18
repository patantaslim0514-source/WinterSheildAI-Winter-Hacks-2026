import React from 'react';
import {
  Bookmark,
  Clock,
  Route,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { formatDuration, getRiskStyle } from '../utils/fogRiskUtils';

export default function FogRiskCard({
  risk,
  routeInfo,
  onSaveRoute,
  savingRoute,
  saveStatusMessage,
}) {
  const level = risk?.risk_level || 'Unavailable';
  const style = getRiskStyle(level);

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - (style.gaugePct || 0) / 100);
  const Icon = level === 'Low' ? ShieldCheck : ShieldAlert;

  return (
    <article
      className="card risk-hero-card"
      aria-label="Fog risk status"
      style={{
        borderTop: `3px solid ${style.color}`,
      }}
    >
      <div className="card-header">
        <div className="card-title-group">
          <div
            className="card-icon-badge"
            style={{
              backgroundColor: style.bg,
              borderColor: style.border,
              color: style.color,
            }}
          >
            <Icon size={18} />
          </div>
          <div>
            <h3 className="card-title">Fog-Risk Status</h3>
            <div className="card-meta">
              {routeInfo?.provider || 'Route risk assessment'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onSaveRoute}
          disabled={savingRoute}
          style={{ padding: '0.48rem 0.85rem', fontSize: '0.82rem' }}
        >
          <Bookmark size={14} />
          <span>{savingRoute ? 'Saving...' : 'Save Route'}</span>
        </button>
      </div>

      <div className="risk-gauge-layout">
        <div className="risk-ring-wrap" aria-hidden="true">
          <svg className="risk-ring-svg" viewBox="0 0 112 112">
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth="9"
            />
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke={style.color}
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="risk-ring-progress"
            />
          </svg>
          <div className="risk-ring-center">
            <span
              className="risk-beacon"
              style={{
                backgroundColor: style.color,
                '--pulse-color': style.glow,
              }}
            />
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: style.text,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              Risk Index
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div className="risk-level-large" style={{ color: style.color }}>
            {level}
          </div>
          <span
            className="risk-badge"
            style={{
              backgroundColor: style.bg,
              borderColor: style.border,
              color: style.text,
              alignSelf: 'flex-start',
            }}
          >
            <span
              className="risk-badge-dot"
              style={{
                backgroundColor: style.color,
                '--pulse-color': style.glow,
              }}
            />
            <span>{style.label}</span>
          </span>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            {risk?.summary}
          </p>
        </div>
      </div>

      <div className="route-stats">
        <div className="stat-box">
          <div className="stat-label-row">
            <Route size={12} color="#38bdf8" />
            <span>Route Distance</span>
          </div>
          <div className="stat-value">
            {routeInfo?.distance_km !== null && routeInfo?.distance_km !== undefined
              ? `${routeInfo.distance_km} km`
              : 'Unavailable'}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label-row">
            <Clock size={12} color="#38bdf8" />
            <span>Est. Travel Time</span>
          </div>
          <div className="stat-value">
            {formatDuration(routeInfo?.duration_min)}
          </div>
        </div>
      </div>

      {risk?.factors?.length > 0 && (
        <ul className="factor-list">
          {risk.factors.map((factor, idx) => (
            <li key={idx}>{factor}</li>
          ))}
        </ul>
      )}

      {saveStatusMessage && (
        <div className="banner banner-info" role="status">
          <div>{saveStatusMessage}</div>
        </div>
      )}

      <div className="disclaimer-note">
        {risk?.disclaimer ||
          'Initial WinterShield AI project-design thresholds, not official road-safety standards.'}
      </div>
    </article>
  );
}

import React from 'react';
import { MapPin } from 'lucide-react';
import { formatVisibility, getRiskStyle } from '../utils/fogRiskUtils';

export default function CheckpointsList({ checkpoints }) {
  if (!checkpoints || checkpoints.length === 0) return null;

  return (
    <article className="card" aria-label="Route checkpoints breakdown">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <MapPin size={18} />
          </div>
          <div>
            <h3 className="card-title">Route Checkpoints</h3>
            <div className="card-meta">
              Weather &amp; visibility across {checkpoints.length} sampled corridor points
            </div>
          </div>
        </div>
      </div>

      <div className="checkpoints-list">
        {checkpoints.map((cp) => {
          const level = cp.risk?.risk_level || 'Unavailable';
          const style = getRiskStyle(level);
          return (
            <div
              key={`${cp.index}-${cp.name}`}
              className="checkpoint-item"
              style={{ borderLeftColor: style.color }}
            >
              <div className="checkpoint-top">
                <span className="checkpoint-name">{cp.name}</span>
                <span
                  className="risk-badge"
                  style={{
                    backgroundColor: style.bg,
                    borderColor: style.border,
                    color: style.text,
                    fontSize: '0.73rem',
                    padding: '0.18rem 0.58rem',
                  }}
                >
                  <span
                    className="risk-badge-dot"
                    style={{
                      backgroundColor: style.color,
                      '--pulse-color': style.glow,
                    }}
                  />
                  <span>{level}</span>
                </span>
              </div>
              <div className="checkpoint-meta">
                <span>Visibility: {formatVisibility(cp.weather?.visibility_m)}</span>
                <span>
                  Temp:{' '}
                  {cp.weather?.temperature_c !== null &&
                  cp.weather?.temperature_c !== undefined
                    ? `${cp.weather.temperature_c} °C`
                    : 'N/A'}
                </span>
                <span>
                  Humidity:{' '}
                  {cp.weather?.humidity_pct !== null &&
                  cp.weather?.humidity_pct !== undefined
                    ? `${cp.weather.humidity_pct}%`
                    : 'N/A'}
                </span>
                <span>{cp.weather?.condition || 'Unavailable'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

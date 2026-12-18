import React from 'react';
import { AlertTriangle, Eye } from 'lucide-react';
import { formatVisibility, getRiskStyle } from '../utils/fogRiskUtils';

export default function VisibilityCard({ risk }) {
  const available = risk?.visibility_available === true;
  const visMetres = risk?.visibility_m;
  const riskStyle = getRiskStyle(risk?.risk_level);

  const pct =
    available && visMetres !== null && visMetres !== undefined
      ? Math.max(2, Math.min(98, (Number(visMetres) / 4000) * 100))
      : null;

  return (
    <article className="card" aria-label="Visibility indicator">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <Eye size={18} />
          </div>
          <div>
            <h3 className="card-title">Visibility Indicator</h3>
            <div className="card-meta">
              {risk?.worst_checkpoint
                ? `Lowest: ${risk.worst_checkpoint}`
                : 'Estimated atmospheric visibility'}
            </div>
          </div>
        </div>
        <span
          className="risk-badge"
          style={{
            backgroundColor: riskStyle.bg,
            borderColor: riskStyle.border,
            color: riskStyle.text,
          }}
        >
          {risk?.risk_level || 'Unavailable'}
        </span>
      </div>

      {available ? (
        <div className="visibility-meter-wrap">
          <div className="visibility-readout" style={{ color: riskStyle.color }}>
            {formatVisibility(visMetres)}
          </div>
          <div
            className="visibility-bar-track"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={4000}
            aria-valuenow={Math.round(Number(visMetres))}
            aria-label="Visibility distance meter"
          >
            {pct !== null && (
              <div
                className="visibility-bar-marker"
                style={{ left: `${pct}%` }}
              />
            )}
          </div>
          <div className="visibility-scale">
            <span>0 m</span>
            <span>500 m</span>
            <span>1,000 m</span>
            <span>2,000 m</span>
            <span>4,000+ m</span>
          </div>
        </div>
      ) : (
        <div className="banner banner-warning" role="status">
          <div className="banner-content">
            <AlertTriangle size={18} />
            <div>
              <div className="banner-title">Visibility Data Unavailable</div>
              <div>
                Weather provider did not report visibility for this location. WinterShield AI will not guess or invent a visibility value.
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="disclaimer-note">
        Model-estimated atmospheric visibility — not a live roadside visibility sensor.
      </div>
    </article>
  );
}

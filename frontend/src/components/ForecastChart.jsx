import React, { useState } from 'react';
import { Activity, TrendingUp } from 'lucide-react';
import {
  formatHourLabel,
  formatVisibility,
  getRiskStyle,
} from '../utils/fogRiskUtils';

export default function ForecastChart({ forecast }) {
  const hourly = forecast?.hourly?.slice(0, 18) || [];
  const riskChanges = forecast?.risk_changes || [];
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (hourly.length === 0) {
    return (
      <article className="card" aria-label="Hourly weather forecast">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge">
              <Activity size={18} />
            </div>
            <h3 className="card-title">Hourly Visibility &amp; Temperature Forecast</h3>
          </div>
        </div>
        <p className="card-meta">Hourly forecast data is currently unavailable.</p>
      </article>
    );
  }

  const activePoint = hourly[Math.min(selectedIdx, hourly.length - 1)];
  const activeStyle = getRiskStyle(activePoint.risk_level);

  const width = 640;
  const height = 228;
  const padLeft = 50;
  const padRight = 44;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const visValues = hourly
    .map((h) => h.visibility_m)
    .filter((v) => typeof v === 'number' && !Number.isNaN(v));
  const maxVis = Math.max(3000, ...(visValues.length ? visValues : [3000]));

  const temps = hourly
    .map((h) => h.temperature_c)
    .filter((t) => typeof t === 'number' && !Number.isNaN(t));
  const minTemp = temps.length ? Math.floor(Math.min(...temps) - 2) : 0;
  const maxTemp = temps.length ? Math.ceil(Math.max(...temps) + 2) : 30;
  const tempSpan = Math.max(1, maxTemp - minTemp);

  const barStep = plotW / hourly.length;
  const barWidth = Math.max(10, barStep * 0.56);

  const tempCoords = hourly
    .map((item, idx) => {
      if (typeof item.temperature_c !== 'number') return null;
      const x = padLeft + idx * barStep + barStep / 2;
      const y =
        padTop + plotH - ((item.temperature_c - minTemp) / tempSpan) * plotH;
      return { x, y };
    })
    .filter(Boolean);

  const tempPoints = tempCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    tempCoords.length > 1
      ? `M ${tempCoords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        tempCoords.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ` L ${tempCoords[tempCoords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  return (
    <article className="card" aria-label="Hourly weather forecast">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <Activity size={18} />
          </div>
          <div>
            <h3 className="card-title">Hourly Visibility &amp; Temperature Forecast</h3>
            <div className="card-meta">
              {forecast?.location_name
                ? `Monitoring: ${forecast.location_name}`
                : 'Upcoming hourly outlook'}
            </div>
          </div>
        </div>
        <div className="map-legend" style={{ fontSize: '0.74rem' }}>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: '#22c55e', borderRadius: 3 }} />
            Visibility (m)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: '#2563eb' }} />
            Temperature (°C)
          </span>
        </div>
      </div>

      <div className="chart-tooltip-bar">
        <span>
          <strong>{formatHourLabel(activePoint.time)}</strong> · {activePoint.condition}
        </span>
        <span>
          Visibility:{' '}
          <strong style={{ fontFamily: 'var(--font-mono)' }}>
            {formatVisibility(activePoint.visibility_m)}
          </strong>
        </span>
        <span>
          Temp:{' '}
          <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
            {activePoint.temperature_c !== null &&
            activePoint.temperature_c !== undefined
              ? `${activePoint.temperature_c} °C`
              : 'N/A'}
          </strong>
        </span>
        <span
          className="risk-badge"
          style={{
            backgroundColor: activeStyle.bg,
            borderColor: activeStyle.border,
            color: activeStyle.text,
            padding: '0.15rem 0.55rem',
            fontSize: '0.73rem',
          }}
        >
          {activePoint.risk_level}
        </span>
      </div>

      <div className="chart-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: '480px', height: 'auto' }}
          role="img"
          aria-label="Hourly visibility and temperature chart"
        >
          <defs>
            <linearGradient id="tempAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + plotH * (1 - ratio);
            const val = Math.round(maxVis * ratio);
            const tVal = Math.round(minTemp + tempSpan * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.22)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : `${val}m`}
                </text>
                <text
                  x={width - padRight + 8}
                  y={y + 4}
                  textAnchor="start"
                  fontSize="10"
                  fill="#2563eb"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tVal}°C
                </text>
              </g>
            );
          })}

          {hourly.map((item, idx) => {
            const x = padLeft + idx * barStep + (barStep - barWidth) / 2;
            const vis =
              typeof item.visibility_m === 'number'
                ? Math.min(maxVis, Math.max(0, item.visibility_m))
                : 0;
            const barH = item.visibility_available
              ? Math.max(6, (vis / maxVis) * plotH)
              : 0;
            const y = padTop + plotH - barH;
            const barColor = getRiskStyle(item.risk_level).color;
            const isSelected = idx === selectedIdx;

            return (
              <g
                key={item.time}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => setSelectedIdx(idx)}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="4"
                  fill={barColor}
                  opacity={isSelected ? 0.9 : 0.52}
                  stroke={isSelected ? '#0f172a' : 'none'}
                  strokeWidth="1.2"
                />
                {idx % 3 === 0 && (
                  <text
                    x={x + barWidth / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatHourLabel(item.time)}
                  </text>
                )}
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#tempAreaGrad)" />}

          {tempPoints && (
            <polyline
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={tempPoints}
            />
          )}

          {hourly.map((item, idx) => {
            if (typeof item.temperature_c !== 'number') return null;
            const x = padLeft + idx * barStep + barStep / 2;
            const y =
              padTop + plotH - ((item.temperature_c - minTemp) / tempSpan) * plotH;
            return (
              <circle
                key={`dot-${item.time}`}
                cx={x}
                cy={y}
                r={idx === selectedIdx ? 4.5 : 2.8}
                fill="#ffffff"
                stroke="#2563eb"
                strokeWidth="2"
              />
            );
          })}
        </svg>
      </div>

      <div>
        <div
          style={{
            fontSize: '0.82rem',
            fontWeight: 700,
            marginBottom: '0.45rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <TrendingUp size={14} color="var(--accent)" />
          <span>Expected Fog-Risk Changes</span>
        </div>
        {riskChanges.length === 0 ? (
          <div className="risk-change-pill">
            Fog risk level is expected to remain steady ({hourly[0].risk_level}) across this forecast window.
          </div>
        ) : (
          <div className="risk-changes-list">
            {riskChanges.slice(0, 4).map((change, idx) => (
              <div key={idx} className="risk-change-pill">
                <strong style={{ color: 'var(--text-primary)' }}>
                  {formatHourLabel(change.time)}
                </strong>
                : {change.from_risk} →{' '}
                <strong style={{ color: getRiskStyle(change.to_risk).color }}>
                  {change.to_risk}
                </strong>{' '}
                ({change.condition}, {formatVisibility(change.visibility_m)})
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

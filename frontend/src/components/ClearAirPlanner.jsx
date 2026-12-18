import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  FlaskConical,
  HeartPulse,
  MapPin,
  Radio,
  Search,
  Sparkles,
  Wind,
  XCircle,
} from 'lucide-react';
import { compareAirQuality } from '../api/fogsafeApi';
import { formatTimestamp } from '../utils/fogRiskUtils';
import {
  buildSimulatedAirQuality,
  CLEARAIR_SIM_SCENARIOS,
} from '../utils/simulationPresets';

const QUICK_COMPARISONS = [
  {
    label: 'Delhi NCR Spots (Delhi, Noida, Gurugram, Faridabad)',
    query: 'New Delhi, Noida, Gurugram, Faridabad',
  },
  {
    label: 'Nearby Delhi Surroundings',
    query: 'New Delhi',
  },
  {
    label: 'Bengaluru Areas (Bengaluru, Whitefield, Yelahanka)',
    query: 'Bengaluru, Whitefield, Yelahanka',
  },
];

function formatMetric(value, unit = '') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'Unavailable';
  }
  return unit ? `${value} ${unit}` : String(value);
}

export default function ClearAirPlanner({
  dataMode,
  onDataModeChange,
}) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [liveData, setLiveData] = useState(null);
  const [simScenario, setSimScenario] = useState('mixed_campus');
  const [simData, setSimData] = useState(() => buildSimulatedAirQuality('mixed_campus'));

  const handleSearch = async (rawInput) => {
    const cleaned = (rawInput ?? query).trim();
    setValidationError('');
    setApiError('');

    if (!cleaned) {
      setValidationError(
        'Please enter a city/campus name or comma-separated locations to compare.'
      );
      return;
    }

    const parts = cleaned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onDataModeChange('live');
    setLoading(true);
    try {
      const resp = await compareAirQuality(parts);
      setLiveData(resp);
    } catch (err) {
      setApiError(
        err.message ||
          'Unable to fetch air quality readings right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSimScenario = (id) => {
    setSimScenario(id);
    onDataModeChange('simulation');
    setApiError('');
    setValidationError('');
    setSimData(buildSimulatedAirQuality(id));
  };

  const activeData = dataMode === 'simulation' ? simData : liveData;
  const locations = activeData?.locations || [];
  const best = activeData?.best_location || null;
  const maxAqi = Math.max(
    150,
    ...locations.map((l) => (typeof l.us_aqi === 'number' ? l.us_aqi : 0))
  );

  return (
    <section
      aria-label="ClearAir winter air quality planner"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      {/* Search & Mode Bar */}
      <div className="search-card">
        <div className="search-header">
          <div>
            <h2>
              <Wind size={20} color="#38bdf8" />
              <span>ClearAir – Smart Winter Air Quality &amp; Outdoor Activity Planner</span>
            </h2>
            <p className="search-subtitle">
              Compare nearby locations, check AQI, PM2.5 &amp; PM10 freshness, and decide if outdoor sports or walks are safe.
            </p>
          </div>

          <div className="mode-switch-bar" role="group" aria-label="ClearAir data mode">
            <button
              type="button"
              className={`mode-switch-btn ${dataMode === 'live' ? 'active' : ''}`}
              onClick={() => onDataModeChange('live')}
            >
              <Radio size={14} />
              <span>Live AQI</span>
            </button>
            <button
              type="button"
              className={`mode-switch-btn ${dataMode === 'simulation' ? 'active' : ''}`}
              onClick={() => {
                onDataModeChange('simulation');
                setSimData(buildSimulatedAirQuality(simScenario));
              }}
            >
              <FlaskConical size={14} />
              <span>Simulation Mode</span>
            </button>
          </div>
        </div>

        <form
          className="search-form"
          style={{ gridTemplateColumns: '1fr auto' }}
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query);
          }}
          noValidate
        >
          <div className="input-group">
            <label htmlFor="clearair-locations">
              Location or Comma-Separated Nearby Locations
            </label>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <MapPin size={16} />
              </span>
              <input
                id="clearair-locations"
                type="text"
                className="text-input"
                placeholder="e.g. New Delhi, Noida, Gurugram (or single city for nearby N/E/S/W scan)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={16} />
            <span>{loading ? 'Checking Air Quality...' : 'Check & Compare Air Quality'}</span>
          </button>
        </form>

        {validationError && (
          <div className="banner banner-warning" role="alert" style={{ marginTop: '0.9rem' }}>
            <div className="banner-content">
              <AlertTriangle size={18} />
              <div>
                <div className="banner-title">Missing Location</div>
                <div>{validationError}</div>
              </div>
            </div>
          </div>
        )}

        {dataMode === 'live' ? (
          <div className="quick-routes">
            <span className="quick-label">Quick comparisons:</span>
            {QUICK_COMPARISONS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setQuery(preset.query);
                  handleSearch(preset.query);
                }}
                disabled={loading}
              >
                <Sparkles size={12} color="#38bdf8" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="sim-scenarios-bar" role="group" aria-label="ClearAir simulation scenarios">
            <span className="quick-label">Preview air quality scenario:</span>
            {CLEARAIR_SIM_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="chip-btn"
                onClick={() => handleSimScenario(sc.id)}
                style={
                  simScenario === sc.id
                    ? { borderColor: sc.color, backgroundColor: 'rgba(56,189,248,0.18)', fontWeight: 700 }
                    : undefined
                }
              >
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: sc.color, width: 8, height: 8 }}
                />
                <span>{sc.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {dataMode === 'simulation' && (
        <div className="banner banner-info" role="status">
          <div className="banner-content">
            <FlaskConical size={20} />
            <div>
              <div className="banner-title">ClearAir Simulation Mode Active</div>
              <div>
                Previewing sample campus air quality scenarios. Switch to <strong>Live AQI</strong> to fetch real Open-Meteo readings.
              </div>
            </div>
          </div>
        </div>
      )}

      {apiError && (
        <div className="banner banner-error" role="alert">
          <div className="banner-content">
            <AlertTriangle size={20} />
            <div>
              <div className="banner-title">Air Quality Data Unavailable</div>
              <div>{apiError}</div>
            </div>
          </div>
        </div>
      )}

      {activeData?.any_stale && (
        <div className="banner banner-warning" role="status">
          <div className="banner-content">
            <AlertTriangle size={20} />
            <div>
              <div className="banner-title">Stale or Unreliable AQI Reading Warning</div>
              <div>
                One or more air quality readings are older than the freshness threshold or unavailable. Verify current local conditions before strenuous outdoor sports.
              </div>
            </div>
          </div>
        </div>
      )}

      {!activeData && !loading && !apiError && (
        <div className="welcome-hero">
          <h3 style={{ fontSize: '1.2rem' }}>Plan Safer Outdoor Sports &amp; Campus Walks</h3>
          <p style={{ maxWidth: '620px', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Enter one city to auto-compare 5 nearby N/E/S/W spots, enter comma-separated locations to compare directly, or switch to <strong>Simulation Mode</strong> to preview Clean vs Winter Smog scenarios.
          </p>
        </div>
      )}

      {activeData && best && (
        <>
          {/* Outdoor Practice Advisability & Health Message Hero */}
          <div className="dashboard-bottom-grid">
            <article
              className="card"
              style={{ borderTop: `3px solid ${best.color}` }}
              aria-label="Outdoor practice recommendation"
            >
              <div className="card-header">
                <div className="card-title-group">
                  <div
                    className="card-icon-badge"
                    style={{
                      color: best.color,
                      borderColor: best.color,
                      backgroundColor: 'rgba(56, 189, 248, 0.08)',
                    }}
                  >
                    {best.practice_recommended ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <XCircle size={18} />
                    )}
                  </div>
                  <div>
                    <h3 className="card-title">Outdoor Practice Recommendation</h3>
                    <div className="card-meta">
                      Cleanest nearby option: <strong style={{ color: 'var(--text-primary)' }}>{best.name}</strong>
                    </div>
                  </div>
                </div>
                <span
                  className="risk-badge"
                  style={{
                    borderColor: best.color,
                    color: best.color,
                    backgroundColor: 'var(--bg-subtle)',
                  }}
                >
                  {best.advisability}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.85rem', flexWrap: 'wrap' }}>
                <span className="risk-level-large" style={{ color: best.color }}>
                  {best.us_aqi !== null && best.us_aqi !== undefined
                    ? `US AQI ${best.us_aqi}`
                    : 'AQI Unavailable'}
                </span>
                <span className="card-meta" style={{ fontSize: '0.9rem' }}>
                  Category: <strong style={{ color: best.color }}>{best.category}</strong>
                </span>
              </div>

              <div className="rec-item priority-medium" style={{ borderLeftColor: best.color }}>
                <HeartPulse size={18} color={best.color} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div className="rec-title">Student Health &amp; Safety Message</div>
                  <div className="rec-detail">{best.health_message}</div>
                </div>
              </div>

              {best.tips?.length > 0 && (
                <ul className="factor-list">
                  {best.tips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              )}
            </article>

            {/* Visual AQI Comparison Chart */}
            <article className="card" aria-label="Air quality location comparison chart">
              <div className="card-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <Activity size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Location Air Quality Comparison</h3>
                    <div className="card-meta">
                      Ranked from cleanest air (#1) to highest pollution
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {locations.map((loc) => {
                  const pct =
                    typeof loc.us_aqi === 'number'
                      ? Math.max(6, Math.min(100, (loc.us_aqi / maxAqi) * 100))
                      : 0;
                  return (
                    <div key={loc.name} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 600 }}>
                          #{loc.rank} {loc.name}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: loc.color, fontWeight: 700 }}>
                          {loc.us_aqi !== null ? `AQI ${loc.us_aqi} (${loc.category})` : 'Unavailable'}
                        </span>
                      </div>
                      <div
                        style={{
                          height: '10px',
                          borderRadius: '999px',
                          background: 'rgba(148, 163, 184, 0.16)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            backgroundColor: loc.color,
                            borderRadius: '999px',
                            transition: 'width 0.5s ease',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="disclaimer-note">{activeData.disclaimer}</div>
            </article>
          </div>

          {/* Detailed Nearby Location Cards */}
          <div className="dashboard-top-grid">
            {locations.map((loc) => {
              const freshnessStatus = loc.freshness?.status || 'unknown';
              const freshnessLabel =
                freshnessStatus === 'fresh'
                  ? `Fresh (${loc.freshness?.age_minutes ?? 0}m ago)`
                  : freshnessStatus === 'stale'
                  ? `Stale (${loc.freshness?.age_minutes ?? '?'}m old)`
                  : 'Time Unknown';

              return (
                <article
                  key={`card-${loc.name}`}
                  className="card"
                  style={{ borderTop: `3px solid ${loc.color}` }}
                >
                  <div className="card-header">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        {loc.rank === 1 && <Award size={16} color="#22c55e" />}
                        <h3 className="card-title">{loc.name}</h3>
                      </div>
                      <div className="card-meta">
                        Rank #{loc.rank} · {loc.advisability}
                      </div>
                    </div>
                    <span className={`freshness-pill ${freshnessStatus}`}>
                      {freshnessLabel}
                    </span>
                  </div>

                  <div className="weather-metrics-grid">
                    <div className="stat-box">
                      <div className="stat-label-row">US AQI</div>
                      <div className="stat-value" style={{ color: loc.color }}>
                        {formatMetric(loc.us_aqi)}
                      </div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label-row">Category</div>
                      <div className="stat-value" style={{ fontSize: '0.88rem', fontFamily: 'var(--font-sans)' }}>
                        {loc.category}
                      </div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label-row">PM2.5</div>
                      <div className="stat-value">{formatMetric(loc.pm2_5, 'µg/m³')}</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-label-row">PM10</div>
                      <div className="stat-value">{formatMetric(loc.pm10, 'µg/m³')}</div>
                    </div>
                  </div>

                  <div className="card-meta" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Clock size={13} color="#38bdf8" />
                    <span>Updated: {formatTimestamp(loc.updated_at)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

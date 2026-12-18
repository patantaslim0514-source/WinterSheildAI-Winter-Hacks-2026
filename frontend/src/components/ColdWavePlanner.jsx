import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  Building2,
  Clock,
  ExternalLink,
  FlaskConical,
  HeartHandshake,
  MapPin,
  Radio,
  Search,
  Shirt,
  Snowflake,
  Sparkles,
  ThermometerSnowflake,
  Users,
  Wind,
} from 'lucide-react';
import {
  fetchColdWave,
  fetchColdWaveCheckins,
  saveColdWaveCheckin,
} from '../api/fogsafeApi';
import { formatTimestamp } from '../utils/fogRiskUtils';
import {
  buildSimulatedColdWave,
  COLD_WAVE_SIM_SCENARIOS,
} from '../utils/simulationPresets';

const QUICK_CITIES = ['Shimla', 'New Delhi', 'Manali', 'London'];

export default function ColdWavePlanner({ dataMode, onDataModeChange }) {
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [liveData, setLiveData] = useState(null);
  const [simScenario, setSimScenario] = useState('cold_alert');
  const [simData, setSimData] = useState(() => buildSimulatedColdWave('cold_alert'));

  // Vulnerable-person check-in reminder form state
  const [personLabel, setPersonLabel] = useState('');
  const [thresholdC, setThresholdC] = useState('5');
  const [intervalHours, setIntervalHours] = useState('4');
  const [savingCheckin, setSavingCheckin] = useState(false);
  const [checkinMsg, setCheckinMsg] = useState('');
  const [savedCheckins, setSavedCheckins] = useState([]);

  useEffect(() => {
    fetchColdWaveCheckins()
      .then((res) => setSavedCheckins(res.checkins || []))
      .catch(() => {
        // Non-blocking if backend is unavailable
      });
  }, []);

  const handleSearch = async (targetCity) => {
    const cleaned = (targetCity ?? city).trim();
    setValidationError('');
    setApiError('');

    if (!cleaned) {
      setValidationError('Please enter a city or town to check cold-wave conditions.');
      return;
    }

    onDataModeChange('live');
    setLoading(true);
    try {
      const resp = await fetchColdWave({ location: cleaned });
      setLiveData(resp);
    } catch (err) {
      setApiError(err.message || 'Unable to load cold-wave telemetry right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSimSelect = (id) => {
    setSimScenario(id);
    onDataModeChange('simulation');
    setValidationError('');
    setApiError('');
    setSimData(buildSimulatedColdWave(id));
  };

  const activeData = dataMode === 'simulation' ? simData : liveData;

  const handleSaveCheckin = async (e) => {
    e.preventDefault();
    setCheckinMsg('');
    const label = personLabel.trim();
    if (!label) {
      setCheckinMsg('Please enter a person or group label (e.g. Grandparents).');
      return;
    }

    setSavingCheckin(true);
    try {
      const resp = await saveColdWaveCheckin({
        person_label: label,
        location_name: activeData?.location?.name || city || 'My Area',
        temp_threshold_c: Number(thresholdC) || 5,
        check_interval_hours: Number(intervalHours) || 4,
        current_temp_c: activeData?.temperature?.current_c ?? null,
        alert_level: activeData?.alert?.alert_level || 'Cold Wave Alert',
      });
      setSavedCheckins((prev) => [resp.checkin, ...prev]);
      setPersonLabel('');
      setCheckinMsg(
        resp.checkin?.sns_notified
          ? 'Check-in reminder saved in DynamoDB and SNS alert triggered!'
          : 'Vulnerable-person check-in reminder saved.'
      );
    } catch (err) {
      setCheckinMsg(`Could not save check-in: ${err.message || 'Backend unavailable'}`);
    } finally {
      setSavingCheckin(false);
    }
  };

  const alert = activeData?.alert;
  const temp = activeData?.temperature;
  const shelters = activeData?.shelters;

  return (
    <section
      aria-label="Cold Wave Assistance"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      {/* Search & Mode Dock */}
      <div className="search-card">
        <div className="search-header">
          <div>
            <h2>
              <Snowflake size={20} color="#38bdf8" />
              <span>Cold Wave Assistance – Winter Safety &amp; Shelter Planner</span>
            </h2>
            <p className="search-subtitle">
              Monitor cold-weather alerts, layered clothing guidance, vulnerable-person check-in reminders, and nearby shelters.
            </p>
          </div>

          <div className="mode-switch-bar" role="group" aria-label="Cold Wave data mode">
            <button
              type="button"
              className={`mode-switch-btn ${dataMode === 'live' ? 'active' : ''}`}
              onClick={() => onDataModeChange('live')}
            >
              <Radio size={14} />
              <span>Live Weather</span>
            </button>
            <button
              type="button"
              className={`mode-switch-btn ${dataMode === 'simulation' ? 'active' : ''}`}
              onClick={() => {
                onDataModeChange('simulation');
                setSimData(buildSimulatedColdWave(simScenario));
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
            handleSearch(city);
          }}
          noValidate
        >
          <div className="input-group">
            <label htmlFor="coldwave-location">City or Neighborhood</label>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <MapPin size={16} />
              </span>
              <input
                id="coldwave-location"
                type="text"
                className="text-input"
                placeholder="e.g. Shimla, New Delhi, or Manali"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={16} />
            <span>{loading ? 'Checking Cold Wave...' : 'Check Cold Wave Status'}</span>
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
            <span className="quick-label">Quick examples:</span>
            {QUICK_CITIES.map((q) => (
              <button
                key={q}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setCity(q);
                  handleSearch(q);
                }}
                disabled={loading}
              >
                <Sparkles size={12} color="#38bdf8" />
                <span>{q}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="sim-scenarios-bar" role="group" aria-label="Cold Wave simulation scenarios">
            <span className="quick-label">Preview cold wave condition:</span>
            {COLD_WAVE_SIM_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="chip-btn"
                onClick={() => handleSimSelect(sc.id)}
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
              <div className="banner-title">Cold Wave Simulation Mode Active</div>
              <div>
                Previewing winter cold-wave alert scenarios. Switch to <strong>Live Weather</strong> for real Open-Meteo temperatures and OpenStreetMap shelters.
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
              <div className="banner-title">Cold Wave Service Unavailable</div>
              <div>{apiError}</div>
            </div>
          </div>
        </div>
      )}

      {activeData?.freshness?.is_stale && (
        <div className="banner banner-warning" role="status">
          <div className="banner-content">
            <AlertTriangle size={20} />
            <div>
              <div className="banner-title">Stale Temperature Warning</div>
              <div>{activeData.freshness.warning}</div>
            </div>
          </div>
        </div>
      )}

      {!activeData && !loading && !apiError && (
        <div className="welcome-hero">
          <h3 style={{ fontSize: '1.2rem' }}>Stay Prepared During Winter Cold Waves</h3>
          <p style={{ maxWidth: '620px', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Enter a city above to monitor freezing temperatures, get layered clothing advice, set DynamoDB + SNS check-in reminders for vulnerable loved ones, and find nearby shelters.
          </p>
        </div>
      )}

      {activeData && alert && (
        <>
          {/* Top Row: Alert + Temperature Monitoring + Clothing */}
          <div className="dashboard-top-grid">
            <article
              className="card"
              style={{ borderTop: `3px solid ${alert.color}` }}
              aria-label="Cold-weather alert status"
            >
              <div className="card-header">
                <div className="card-title-group">
                  <div
                    className="card-icon-badge"
                    style={{ color: alert.color, borderColor: alert.color }}
                  >
                    <ThermometerSnowflake size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Cold-Weather Alert</h3>
                    <div className="card-meta">{activeData.location?.name}</div>
                  </div>
                </div>
                <span
                  className="risk-badge"
                  style={{
                    borderColor: alert.color,
                    color: alert.color,
                    backgroundColor: 'var(--bg-subtle)',
                  }}
                >
                  <span
                    className="risk-badge-dot"
                    style={{ backgroundColor: alert.color }}
                  />
                  <span>{alert.alert_level}</span>
                </span>
              </div>

              <div className="risk-level-large" style={{ color: alert.color }}>
                {alert.alert_level}
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                {alert.summary}
              </p>

              <div className="card-meta" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Clock size={13} color="#38bdf8" />
                <span>Updated: {formatTimestamp(activeData.updated_at)}</span>
              </div>
              <div className="disclaimer-note">{activeData.disclaimer}</div>
            </article>

            <article className="card" aria-label="Temperature monitoring">
              <div className="card-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <Wind size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Temperature Monitoring</h3>
                    <div className="card-meta">{temp?.condition || 'Current conditions'}</div>
                  </div>
                </div>
              </div>

              <div className="weather-metrics-grid">
                <div className="stat-box">
                  <div className="stat-label-row">Current Temp</div>
                  <div className="stat-value" style={{ color: alert.color }}>
                    {temp?.current_c !== null && temp?.current_c !== undefined
                      ? `${temp.current_c} °C`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label-row">Feels Like</div>
                  <div className="stat-value">
                    {temp?.feels_like_c !== null && temp?.feels_like_c !== undefined
                      ? `${temp.feels_like_c} °C`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label-row">24h Min / Max</div>
                  <div className="stat-value" style={{ fontSize: '0.92rem' }}>
                    {temp?.min_24h_c !== null && temp?.max_24h_c !== null
                      ? `${temp.min_24h_c}° / ${temp.max_24h_c}°C`
                      : 'Unavailable'}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label-row">Wind Chill Speed</div>
                  <div className="stat-value">
                    {temp?.wind_speed_kmh !== null && temp?.wind_speed_kmh !== undefined
                      ? `${temp.wind_speed_kmh} km/h`
                      : 'Unavailable'}
                  </div>
                </div>
              </div>
            </article>

            <article className="card" aria-label="Clothing recommendations">
              <div className="card-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <Shirt size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Clothing Recommendations</h3>
                    <div className="card-meta">Layered winter dressing guide</div>
                  </div>
                </div>
              </div>

              <div className="recommendations-list">
                {(activeData.clothing_recommendations || []).map((c, idx) => (
                  <div key={idx} className="rec-item priority-medium">
                    <div>
                      <div className="rec-title">{c.item}</div>
                      <div className="rec-detail">{c.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          {/* Bottom Row: Vulnerable-Person Check-Ins & Nearby Shelters */}
          <div className="dashboard-bottom-grid">
            <article className="card" aria-label="Vulnerable-person check-in reminders">
              <div className="card-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <HeartHandshake size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Vulnerable-Person Check-In Reminders</h3>
                    <div className="card-meta">
                      Recommended schedule + AWS DynamoDB / SNS reminder registration
                    </div>
                  </div>
                </div>
              </div>

              <div className="recommendations-list">
                {(activeData.vulnerable_checkins || []).map((rem, idx) => (
                  <div key={idx} className="rec-item priority-high">
                    <Users size={18} color="#f97316" style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div className="rec-title">
                        {rem.group} · <span style={{ color: '#38bdf8' }}>{rem.cadence}</span>
                      </div>
                      <div className="rec-detail">{rem.action}</div>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleSaveCheckin}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.3fr 0.7fr 0.7fr auto',
                  gap: '0.6rem',
                  alignItems: 'end',
                  paddingTop: '0.4rem',
                  borderTop: '1px dashed var(--border-glass)',
                }}
              >
                <div className="input-group">
                  <label htmlFor="checkin-person">Save Check-In For</label>
                  <input
                    id="checkin-person"
                    type="text"
                    className="text-input"
                    style={{ paddingLeft: '0.8rem' }}
                    placeholder="e.g. Grandparents"
                    value={personLabel}
                    onChange={(e) => setPersonLabel(e.target.value)}
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="checkin-thresh">Alert &le; °C</label>
                  <input
                    id="checkin-thresh"
                    type="number"
                    className="text-input"
                    style={{ paddingLeft: '0.75rem' }}
                    value={thresholdC}
                    onChange={(e) => setThresholdC(e.target.value)}
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="checkin-interval">Every (hrs)</label>
                  <input
                    id="checkin-interval"
                    type="number"
                    min="1"
                    max="24"
                    className="text-input"
                    style={{ paddingLeft: '0.75rem' }}
                    value={intervalHours}
                    onChange={(e) => setIntervalHours(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-secondary" disabled={savingCheckin}>
                  <BellPlus size={15} />
                  <span>{savingCheckin ? 'Saving...' : 'Save Reminder'}</span>
                </button>
              </form>

              {checkinMsg && (
                <div className="banner banner-info" role="status">
                  <div>{checkinMsg}</div>
                </div>
              )}

              {savedCheckins.length > 0 && (
                <div className="checkpoints-list" style={{ maxHeight: '160px' }}>
                  {savedCheckins.map((item) => (
                    <div key={item.checkin_id} className="checkpoint-item">
                      <div className="checkpoint-top">
                        <span className="checkpoint-name">
                          {item.person_label} ({item.location_name})
                        </span>
                        <span className="card-meta">
                          Every {item.check_interval_hours}h · &le; {item.temp_threshold_c} °C
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="card" aria-label="Nearby shelter information">
              <div className="card-header">
                <div className="card-title-group">
                  <div className="card-icon-badge">
                    <Building2 size={18} />
                  </div>
                  <div>
                    <h3 className="card-title">Nearby Shelter &amp; Support Info</h3>
                    <div className="card-meta">
                      Source: {shelters?.source || 'OpenStreetMap Overpass'}
                    </div>
                  </div>
                </div>
              </div>

              {shelters?.note && (
                <div className="banner banner-warning">
                  <div>{shelters.note}</div>
                </div>
              )}

              {shelters?.shelters?.length > 0 ? (
                <div className="checkpoints-list">
                  {shelters.shelters.map((sh, idx) => (
                    <div
                      key={`${sh.name}-${idx}`}
                      className="checkpoint-item"
                      style={{ borderLeftColor: '#38bdf8' }}
                    >
                      <div className="checkpoint-top">
                        <span className="checkpoint-name">{sh.name}</span>
                        <span className="freshness-pill fresh">{sh.distance_km} km</span>
                      </div>
                      <div className="checkpoint-meta">
                        <span>{sh.type}</span>
                        <span>{sh.address}</span>
                        {sh.phone && <span>Tel: {sh.phone}</span>}
                      </div>
                      {sh.map_url && (
                        <div>
                          <a
                            href={sh.map_url}
                            target="_blank"
                            rel="noreferrer"
                            className="chip-btn"
                            style={{ textDecoration: 'none' }}
                          >
                            <ExternalLink size={12} color="#38bdf8" />
                            <span>Open on Map</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="card-meta">
                  Contact local emergency services or municipal winter shelter helplines if immediate warming assistance is needed.
                </p>
              )}
            </article>
          </div>
        </>
      )}
    </section>
  );
}

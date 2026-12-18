import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CloudFog,
  Compass,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  analyzeRoute,
  checkHealth,
  fetchAlerts,
  saveRoute,
} from './api/fogsafeApi';
import CheckpointsList from './components/CheckpointsList';
import ClearAirPlanner from './components/ClearAirPlanner';
import ColdWavePlanner from './components/ColdWavePlanner';
import FogRiskCard from './components/FogRiskCard';
import ForecastChart from './components/ForecastChart';
import Navbar from './components/Navbar';
import RecommendationsCard from './components/RecommendationsCard';
import RouteMap from './components/RouteMap';
import RouteSearchForm from './components/RouteSearchForm';
import SavedRoutesAlerts from './components/SavedRoutesAlerts';
import VisibilityCard from './components/VisibilityCard';
import WeatherSummaryCard from './components/WeatherSummaryCard';
import { getRiskStyle } from './utils/fogRiskUtils';
import { buildSimulatedAnalysis } from './utils/simulationPresets';

const THRESHOLD_ROWS = [
  {
    visibility: 'Above 2,000 metres',
    risk: 'Low',
    meaning: 'Clear to good visibility; standard safe driving precautions.',
  },
  {
    visibility: '1,000 – 2,000 metres',
    risk: 'Moderate',
    meaning: 'Patchy mist or light fog possible; slow down and increase spacing.',
  },
  {
    visibility: '500 – 1,000 metres',
    risk: 'High',
    meaning: 'Poor visibility; reduce speed, use low beams/fog lights, avoid sudden braking.',
  },
  {
    visibility: 'Below 500 metres',
    risk: 'Very High',
    meaning: 'Dense fog hazard; strongly consider delaying travel.',
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [themeMode, setThemeMode] = useState(() => {
    try {
      return window.localStorage.getItem('wintershield_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [dataMode, setDataMode] = useState('live');
  const [simulationScenario, setSimulationScenario] = useState('high');

  const [backendStatus, setBackendStatus] = useState('checking');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState(null);
  const [liveAnalysis, setLiveAnalysis] = useState(null);
  const [simAnalysis, setSimAnalysis] = useState(null);

  const [savingRoute, setSavingRoute] = useState(false);
  const [saveStatusMessage, setSaveStatusMessage] = useState('');

  const [alertsData, setAlertsData] = useState({
    alerts: [],
    saved_routes: [],
    storage_mode: '',
    sns_enabled: false,
  });
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState('');

  const verifyHealth = useCallback(async () => {
    setBackendStatus('checking');
    try {
      await checkHealth();
      setBackendStatus('ok');
    } catch {
      setBackendStatus('down');
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    setAlertsError('');
    try {
      const data = await fetchAlerts();
      setAlertsData(data);
    } catch (err) {
      setAlertsError(err.message || 'Unable to load saved routes and alerts.');
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  useEffect(() => {
    verifyHealth();
  }, [verifyHealth]);

  useEffect(() => {
    if (activeTab === 'saved') {
      loadAlerts();
    }
  }, [activeTab, loadAlerts]);

  const handleDataModeChange = (nextMode) => {
    setDataMode(nextMode);
    setValidationError('');
    setSaveStatusMessage('');
    if (nextMode === 'simulation') {
      setApiError(null);
      setSimAnalysis(buildSimulatedAnalysis(simulationScenario, liveAnalysis));
    }
  };

  const handleSimulationScenarioChange = (scenarioId) => {
    setSimulationScenario(scenarioId);
    setDataMode('simulation');
    setApiError(null);
    setSaveStatusMessage('');
    setSimAnalysis(buildSimulatedAnalysis(scenarioId, liveAnalysis));
  };

  const handleAnalyze = async (start, destination) => {
    setValidationError('');
    setApiError(null);
    setSaveStatusMessage('');

    if (!start && !destination) {
      setValidationError('Please enter both a starting location and a destination.');
      return;
    }
    if (!start) {
      setValidationError('Please enter a starting location.');
      return;
    }
    if (!destination) {
      setValidationError('Please enter a destination.');
      return;
    }

    setDataMode('live');
    setLoading(true);
    setActiveTab('dashboard');
    try {
      const result = await analyzeRoute(start, destination);
      setLiveAnalysis(result);
      setBackendStatus('ok');
    } catch (err) {
      if (err.kind === 'api_unavailable') {
        setBackendStatus('down');
      }
      setApiError({
        kind: err.kind || 'unknown',
        message:
          err.message ||
          'Unable to analyze route. Please verify your connection and try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const activeAnalysis = dataMode === 'simulation' ? simAnalysis : liveAnalysis;

  const handleSaveRoute = async () => {
    if (!activeAnalysis) return;
    setSavingRoute(true);
    setSaveStatusMessage('');
    try {
      const resp = await saveRoute({
        start_name: activeAnalysis.start?.name,
        destination_name: activeAnalysis.destination?.name,
        start_lat: activeAnalysis.start?.lat,
        start_lon: activeAnalysis.start?.lon,
        dest_lat: activeAnalysis.destination?.lat,
        dest_lon: activeAnalysis.destination?.lon,
        distance_km: activeAnalysis.route?.distance_km,
        last_risk_level: activeAnalysis.overall_risk?.risk_level || 'Unavailable',
        last_visibility_m: activeAnalysis.overall_risk?.visibility_m,
      });
      setSaveStatusMessage(
        resp.alert
          ? 'Route saved! High fog risk alert was logged for monitoring.'
          : 'Route saved for periodic fog monitoring.'
      );
    } catch (err) {
      setSaveStatusMessage(
        `Could not save route: ${err.message || 'Backend unavailable'}`
      );
    } finally {
      setSavingRoute(false);
    }
  };

  const lastUpdated = activeAnalysis?.data_freshness?.updated_at || null;
  const staleWarning = activeAnalysis?.data_freshness?.is_stale
    ? activeAnalysis.data_freshness.warning ||
      'Weather data may be stale. Refresh before departing.'
    : null;

  return (
    <div className="app-shell" data-theme={themeMode}>
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        backendStatus={backendStatus}
        lastUpdated={lastUpdated}
        themeMode={themeMode}
        onToggleTheme={() =>
          setThemeMode((t) => {
            const next = t === 'dark' ? 'light' : 'dark';
            try {
              window.localStorage.setItem('wintershield_theme', next);
            } catch {
              // Ignore storage restrictions
            }
            return next;
          })
        }
      />

      <main className="main-content">
        {activeTab === 'dashboard' && (
          <>
            <RouteSearchForm
              onAnalyze={handleAnalyze}
              loading={loading}
              validationError={validationError}
              dataMode={dataMode}
              onDataModeChange={handleDataModeChange}
              simulationScenario={simulationScenario}
              onSimulationScenarioChange={handleSimulationScenarioChange}
            />

            {dataMode === 'simulation' && (
              <div className="banner banner-info" role="status">
                <div className="banner-content">
                  <FlaskConical size={20} />
                  <div>
                    <div className="banner-title">Simulation Mode Active</div>
                    <div>
                      Previewing synthetic fog conditions for demonstration. Switch back to <strong>Live Weather</strong> for real Open-Meteo data.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleDataModeChange('live')}
                >
                  Return to Live Mode
                </button>
              </div>
            )}

            {loading && (
              <div className="loading-banner" role="status">
                <Activity size={18} />
                <span>
                  Scanning route geometry, checkpoint visibility, and Open-Meteo forecasts...
                </span>
              </div>
            )}

            {apiError && (
              <div className="banner banner-error" role="alert">
                <div className="banner-content">
                  <AlertTriangle size={20} />
                  <div>
                    <div className="banner-title">
                      {apiError.kind === 'weather_unavailable'
                        ? 'Weather Data Unavailable'
                        : apiError.kind === 'api_unavailable'
                        ? 'WinterShield AI AWS / Backend API Unavailable'
                        : 'Route Analysis Error'}
                    </div>
                    <div>{apiError.message}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={verifyHealth}
                >
                  <RefreshCw size={14} />
                  <span>Retry Connection</span>
                </button>
              </div>
            )}

            {staleWarning && (
              <div className="banner banner-warning" role="status">
                <div className="banner-content">
                  <AlertTriangle size={20} />
                  <div>
                    <div className="banner-title">Stale Weather Data Warning</div>
                    <div>{staleWarning}</div>
                  </div>
                </div>
              </div>
            )}

            {!activeAnalysis && !loading && !apiError && (
              <>
                <section className="welcome-hero" aria-label="WinterShield AI mission overview">
                  <div>
                    <h3 style={{ fontSize: '1.25rem', marginBottom: '0.4rem' }}>
                      Ready to Analyze Your Journey
                    </h3>
                    <p style={{ maxWidth: '620px', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
                      Enter your starting location and destination above, pick a quick example, or switch to <strong>Simulation Mode</strong> to preview fog risk levels.
                    </p>
                  </div>

                  <div className="welcome-steps-grid">
                    <div className="welcome-step">
                      <div className="welcome-step-title">
                        <Compass size={17} color="#38bdf8" />
                        <span>1. Corridor Mapping</span>
                      </div>
                      <p className="welcome-step-desc">
                        Computes OpenStreetMap driving geometry, distance, duration, and evenly spaced route checkpoints.
                      </p>
                    </div>
                    <div className="welcome-step">
                      <div className="welcome-step-title">
                        <CloudFog size={17} color="#38bdf8" />
                        <span>2. Visibility Telemetry</span>
                      </div>
                      <p className="welcome-step-desc">
                        Evaluates Open-Meteo visibility metres, humidity, wind, WMO fog codes, and data freshness.
                      </p>
                    </div>
                    <div className="welcome-step">
                      <div className="welcome-step-title">
                        <ShieldCheck size={17} color="#38bdf8" />
                        <span>3. Safety HUD &amp; Alerts</span>
                      </div>
                      <p className="welcome-step-desc">
                        Highlights high-risk segments, forecasts hourly changes, and saves routes for AWS SNS alerts.
                      </p>
                    </div>
                  </div>
                </section>

                <RouteMap geometry={[]} checkpoints={[]} themeMode={themeMode} />
              </>
            )}

            {activeAnalysis && (
              <>
                <section className="dashboard-top-grid" aria-label="Key safety metrics">
                  <FogRiskCard
                    risk={activeAnalysis.overall_risk}
                    routeInfo={activeAnalysis.route}
                    onSaveRoute={handleSaveRoute}
                    savingRoute={savingRoute}
                    saveStatusMessage={saveStatusMessage}
                  />
                  <VisibilityCard risk={activeAnalysis.overall_risk} />
                  <WeatherSummaryCard
                    weather={activeAnalysis.current_weather}
                    freshness={activeAnalysis.data_freshness}
                    locationName={activeAnalysis.start?.name}
                  />
                </section>

                <section className="dashboard-middle-grid" aria-label="Map and checkpoints">
                  <RouteMap
                    geometry={activeAnalysis.route?.geometry}
                    checkpoints={activeAnalysis.checkpoints}
                    themeMode={themeMode}
                  />
                  <CheckpointsList checkpoints={activeAnalysis.checkpoints} />
                </section>

                <section className="dashboard-bottom-grid" aria-label="Forecast and safety guidance">
                  <ForecastChart forecast={activeAnalysis.forecast} />
                  <RecommendationsCard recommendations={activeAnalysis.recommendations} />
                </section>
              </>
            )}
          </>
        )}

        {activeTab === 'clearair' && (
          <ClearAirPlanner
            dataMode={dataMode}
            onDataModeChange={handleDataModeChange}
          />
        )}

        {activeTab === 'coldwave' && (
          <ColdWavePlanner
            dataMode={dataMode}
            onDataModeChange={handleDataModeChange}
          />
        )}

        {activeTab === 'saved' && (
          <SavedRoutesAlerts
            savedRoutes={alertsData.saved_routes || []}
            alerts={alertsData.alerts || []}
            storageMode={alertsData.storage_mode}
            snsEnabled={alertsData.sns_enabled}
            loading={alertsLoading}
            error={alertsError}
            onRefresh={loadAlerts}
            onAnalyzeSaved={(s, d) => handleAnalyze(s, d)}
          />
        )}

        {activeTab === 'thresholds' && (
          <section className="card" aria-label="Fog risk calculation thresholds">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h2 className="card-title">Fog-Risk Threshold Guide</h2>
                  <p className="card-meta">
                    Initial project-design visibility thresholds used by WinterShield AI (not official road-safety standards)
                  </p>
                </div>
              </div>
            </div>

            <table className="thresholds-table">
              <thead>
                <tr>
                  <th>Visibility</th>
                  <th>Estimated Risk</th>
                  <th>Guidance</th>
                </tr>
              </thead>
              <tbody>
                {THRESHOLD_ROWS.map((row) => {
                  const style = getRiskStyle(row.risk);
                  return (
                    <tr key={row.risk}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem' }}>
                        {row.visibility}
                      </td>
                      <td>
                        <span
                          className="risk-badge"
                          style={{
                            backgroundColor: style.bg,
                            borderColor: style.border,
                            color: style.text,
                          }}
                        >
                          <span
                            className="risk-badge-dot"
                            style={{
                              backgroundColor: style.color,
                              '--pulse-color': style.glow,
                            }}
                          />
                          <span>{row.risk}</span>
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{row.meaning}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="disclaimer-note">
              WinterShield AI also evaluates relative humidity, active weather conditions, forecast time, and data freshness. If visibility data is unavailable from Open-Meteo, it clearly reports it as Unavailable instead of inventing a risk level, and makes no claims of live roadside sensor visibility.
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <span>
          <strong>WinterShield AI</strong> – Smart Fog, Air Quality &amp; Cold Wave Safety Platform
        </span>
        <span>
          Weather: Open-Meteo · Map &amp; Routing: OpenStreetMap / OSRM · Backend: AWS Lambda &amp; API Gateway
        </span>
      </footer>
    </div>
  );
}

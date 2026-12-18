import React from 'react';
import { Bell, Bookmark, RefreshCw, Route } from 'lucide-react';
import {
  formatTimestamp,
  formatVisibility,
  getRiskStyle,
} from '../utils/fogRiskUtils';

export default function SavedRoutesAlerts({
  savedRoutes,
  alerts,
  storageMode,
  snsEnabled,
  loading,
  error,
  onRefresh,
  onAnalyzeSaved,
}) {
  return (
    <section
      aria-label="Saved routes and fog alerts"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <div
        className="search-card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bell size={20} color="#38bdf8" />
            <span>Saved Routes &amp; Automated Fog Alerts</span>
          </h2>
          <p className="search-subtitle">
            Storage: <strong style={{ color: '#ffffff' }}>{storageMode || 'unknown'}</strong> ·
            Amazon SNS Notifications:{' '}
            <strong style={{ color: '#ffffff' }}>
              {snsEnabled ? 'Active' : 'Local / Not Configured'}
            </strong>
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>{loading ? 'Refreshing...' : 'Refresh Alerts'}</span>
        </button>
      </div>

      {error && (
        <div className="banner banner-error" role="alert">
          <div>
            <div className="banner-title">Could not load saved routes &amp; alerts</div>
            <div>{error}</div>
          </div>
        </div>
      )}

      <div className="saved-grid">
        <article className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <Bookmark size={18} />
              </div>
              <div>
                <h3 className="card-title">Saved Routes ({savedRoutes.length})</h3>
                <div className="card-meta">Checked periodically via EventBridge</div>
              </div>
            </div>
          </div>

          {savedRoutes.length === 0 ? (
            <p className="card-meta">
              No saved routes yet. Analyze a route on the Dashboard and click &ldquo;Save Route&rdquo; to monitor it.
            </p>
          ) : (
            <div className="checkpoints-list">
              {savedRoutes.map((route) => {
                const style = getRiskStyle(route.last_risk_level);
                return (
                  <div
                    key={route.route_id}
                    className="checkpoint-item"
                    style={{ borderLeftColor: style.color }}
                  >
                    <div className="checkpoint-top">
                      <span className="checkpoint-name">
                        {route.start_name} → {route.destination_name}
                      </span>
                      <span
                        className="risk-badge"
                        style={{
                          backgroundColor: style.bg,
                          borderColor: style.border,
                          color: style.text,
                          fontSize: '0.74rem',
                          padding: '0.18rem 0.55rem',
                        }}
                      >
                        {route.last_risk_level || 'Unknown'}
                      </span>
                    </div>
                    <div className="checkpoint-meta">
                      <span>
                        Distance: {route.distance_km ? `${route.distance_km} km` : 'N/A'}
                      </span>
                      <span>Saved: {formatTimestamp(route.created_at)}</span>
                    </div>
                    <div>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() =>
                          onAnalyzeSaved(route.start_name, route.destination_name)
                        }
                      >
                        <Route size={12} color="#38bdf8" />
                        <span>Re-analyze now</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon-badge">
                <Bell size={18} />
              </div>
              <div>
                <h3 className="card-title">Recent Fog Alerts ({alerts.length})</h3>
                <div className="card-meta">DynamoDB + SNS alert log</div>
              </div>
            </div>
          </div>

          {alerts.length === 0 ? (
            <p className="card-meta">
              No fog alerts recorded yet. Alerts are created when a monitored route has High or Very High fog risk.
            </p>
          ) : (
            <div className="checkpoints-list">
              {alerts.map((alert) => {
                const style = getRiskStyle(alert.risk_level);
                return (
                  <div
                    key={alert.alert_id}
                    className="checkpoint-item"
                    style={{ borderLeftColor: style.color }}
                  >
                    <div className="checkpoint-top">
                      <span className="checkpoint-name">{alert.route_label}</span>
                      <span
                        className="risk-badge"
                        style={{
                          backgroundColor: style.bg,
                          borderColor: style.border,
                          color: style.text,
                          fontSize: '0.74rem',
                          padding: '0.18rem 0.55rem',
                        }}
                      >
                        {alert.risk_level}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {alert.message}
                    </p>
                    <div className="checkpoint-meta">
                      <span>Visibility: {formatVisibility(alert.visibility_m)}</span>
                      <span>{formatTimestamp(alert.created_at)}</span>
                      <span>{alert.sns_notified ? 'SNS Sent' : 'Logged'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </div>
    </section>
  );
}

import React from 'react';
import { Bell, BookOpen, Clock, Compass, Moon, Shield, Snowflake, Sun, Wind } from 'lucide-react';
import { formatTimestamp } from '../utils/fogRiskUtils';

export default function Navbar({
  activeTab,
  onTabChange,
  backendStatus,
  lastUpdated,
  themeMode,
  onToggleTheme,
}) {
  const statusLabel =
    backendStatus === 'ok'
      ? 'AWS / Backend Online'
      : backendStatus === 'down'
      ? 'AWS / Backend Unavailable'
      : 'Checking API...';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Shield size={22} strokeWidth={2.2} />
          </div>
          <div>
            <div className="brand-title-row">
              <div className="brand-title">WinterShield AI</div>
              <span className="brand-badge">Safety HUD</span>
            </div>
            <div className="brand-tagline">
              FogSafe · ClearAir · Cold Wave Assistance
            </div>
          </div>
        </div>

        <div className="nav-controls">
          <nav className="nav-tabs" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => onTabChange('dashboard')}
            >
              <Compass size={15} />
              <span>Route Dashboard</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'clearair' ? 'active' : ''}`}
              onClick={() => onTabChange('clearair')}
            >
              <Wind size={15} />
              <span>ClearAir (AQI)</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'coldwave' ? 'active' : ''}`}
              onClick={() => onTabChange('coldwave')}
            >
              <Snowflake size={15} />
              <span>Cold Wave</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'saved' ? 'active' : ''}`}
              onClick={() => onTabChange('saved')}
            >
              <Bell size={15} />
              <span>Saved Routes &amp; Alerts</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'thresholds' ? 'active' : ''}`}
              onClick={() => onTabChange('thresholds')}
            >
              <BookOpen size={15} />
              <span>Risk Guide</span>
            </button>
          </nav>

          <button
            type="button"
            className="status-pill"
            onClick={onToggleTheme}
            aria-label={`Switch to ${themeMode === 'dark' ? 'Light' : 'Dark'} mode`}
            title="Switch dashboard theme mode"
            style={{ cursor: 'pointer' }}
          >
            {themeMode === 'dark' ? (
              <>
                <Sun size={14} color="#fbbf24" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon size={14} color="#2563eb" />
                <span>Dark Mode</span>
              </>
            )}
          </button>

          <div className="status-pill" title="Backend API status">
            <span
              className={`status-dot ${
                backendStatus === 'ok'
                  ? 'ok'
                  : backendStatus === 'down'
                  ? 'down'
                  : 'checking'
              }`}
            />
            <span>{statusLabel}</span>
          </div>

          {lastUpdated && (
            <div className="status-pill" title="Weather data last updated">
              <Clock size={13} />
              <span>Updated: {formatTimestamp(lastUpdated)}</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

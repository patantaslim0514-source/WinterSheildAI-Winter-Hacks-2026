import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  FlaskConical,
  MapPin,
  Navigation,
  Radio,
  Search,
  Sparkles,
} from 'lucide-react';
import { SIMULATION_SCENARIOS } from '../utils/simulationPresets';

const PRESET_ROUTES = [
  { label: 'New Delhi → Agra', start: 'New Delhi', destination: 'Agra' },
  { label: 'Chandigarh → Shimla', start: 'Chandigarh', destination: 'Shimla' },
  { label: 'London → Oxford', start: 'London', destination: 'Oxford' },
];

export default function RouteSearchForm({
  onAnalyze,
  loading,
  validationError,
  dataMode,
  onDataModeChange,
  simulationScenario,
  onSimulationScenarioChange,
}) {
  const [start, setStart] = useState('');
  const [destination, setDestination] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onAnalyze(start.trim(), destination.trim());
  };

  const handleSwap = () => {
    setStart(destination);
    setDestination(start);
  };

  const applyPreset = (preset) => {
    setStart(preset.start);
    setDestination(preset.destination);
    onAnalyze(preset.start, preset.destination);
  };

  return (
    <section className="search-card" aria-label="Route search">
      <div className="search-header">
        <div>
          <h2>
            <Navigation size={20} color="#38bdf8" />
            <span>Plan Your Fog-Aware Route</span>
          </h2>
          <p className="search-subtitle">
            Analyze live visibility, checkpoint weather telemetry, and hourly fog risk along your journey.
          </p>
        </div>

        <div className="mode-switch-bar" role="group" aria-label="Dashboard data mode">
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
            onClick={() => onDataModeChange('simulation')}
          >
            <FlaskConical size={14} />
            <span>Simulation Mode</span>
          </button>
        </div>
      </div>

      <form className="search-form" onSubmit={handleSubmit} noValidate>
        <div className="input-group">
          <label htmlFor="start-location">Starting Location</label>
          <div className="input-wrap">
            <span className="input-icon" aria-hidden="true">
              <MapPin size={16} />
            </span>
            <input
              id="start-location"
              type="text"
              className="text-input"
              placeholder="e.g. New Delhi"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        <button
          type="button"
          className="btn btn-icon"
          onClick={handleSwap}
          aria-label="Swap starting location and destination"
          title="Swap locations"
          disabled={loading}
        >
          <ArrowLeftRight size={17} />
        </button>

        <div className="input-group">
          <label htmlFor="destination-location">Destination</label>
          <div className="input-wrap">
            <span className="input-icon" aria-hidden="true">
              <Navigation size={16} />
            </span>
            <input
              id="destination-location"
              type="text"
              className="text-input"
              placeholder="e.g. Agra"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          <Search size={16} />
          <span>{loading ? 'Analyzing Route...' : 'Analyze Route'}</span>
        </button>
      </form>

      {validationError && (
        <div className="banner banner-warning" role="alert" style={{ marginTop: '0.9rem' }}>
          <div className="banner-content">
            <AlertTriangle size={18} />
            <div>
              <div className="banner-title">Missing or Invalid Input</div>
              <div>{validationError}</div>
            </div>
          </div>
        </div>
      )}

      {dataMode === 'live' ? (
        <div className="quick-routes">
          <span className="quick-label">Quick examples:</span>
          {PRESET_ROUTES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="chip-btn"
              onClick={() => applyPreset(preset)}
              disabled={loading}
            >
              <Sparkles size={12} color="#38bdf8" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="sim-scenarios-bar" role="group" aria-label="Simulation scenarios">
          <span className="quick-label">Preview fog condition:</span>
          {SIMULATION_SCENARIOS.map((sc) => {
            const active = simulationScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                className="chip-btn"
                onClick={() => onSimulationScenarioChange(sc.id)}
                style={
                  active
                    ? {
                        borderColor: sc.color,
                        backgroundColor: 'rgba(56, 189, 248, 0.18)',
                        fontWeight: 700,
                      }
                    : undefined
                }
              >
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: sc.color, width: 8, height: 8 }}
                />
                <span>{sc.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';

function buildAnalysisPayload({
  riskLevel = 'Low',
  visibilityM = 4500,
  visibilityAvailable = true,
  isStale = false,
} = {}) {
  const updatedAt = isStale
    ? '2026-12-18T01:00:00+00:00'
    : '2026-12-18T05:10:00+00:00';

  return {
    start: { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
    destination: { name: 'Agra', lat: 27.1767, lon: 78.0081 },
    route: {
      provider: 'OSRM (OpenStreetMap)',
      fallback_used: false,
      distance_km: 233.5,
      duration_min: 215,
      geometry: [
        [28.6139, 77.209],
        [27.89, 77.61],
        [27.1767, 78.0081],
      ],
    },
    checkpoints: [
      {
        index: 0,
        name: 'Start: New Delhi',
        role: 'start',
        lat: 28.6139,
        lon: 77.209,
        updated_at: updatedAt,
        freshness: { is_stale: isStale, status: isStale ? 'stale' : 'fresh' },
        weather: {
          temperature_c: 14.2,
          humidity_pct: 91,
          wind_speed_kmh: 6.4,
          condition: riskLevel === 'Low' ? 'Clear sky' : 'Fog',
          visibility_m: visibilityAvailable ? visibilityM : null,
        },
        risk: {
          risk_level: visibilityAvailable ? riskLevel : 'Unavailable',
          visibility_m: visibilityAvailable ? visibilityM : null,
          visibility_available: visibilityAvailable,
        },
      },
      {
        index: 1,
        name: 'Destination: Agra',
        role: 'destination',
        lat: 27.1767,
        lon: 78.0081,
        updated_at: updatedAt,
        freshness: { is_stale: isStale, status: isStale ? 'stale' : 'fresh' },
        weather: {
          temperature_c: 13.1,
          humidity_pct: 95,
          wind_speed_kmh: 4.1,
          condition: riskLevel === 'Low' ? 'Mainly clear' : 'Dense fog',
          visibility_m: visibilityAvailable ? visibilityM : null,
        },
        risk: {
          risk_level: visibilityAvailable ? riskLevel : 'Unavailable',
          visibility_m: visibilityAvailable ? visibilityM : null,
          visibility_available: visibilityAvailable,
        },
      },
    ],
    current_weather: {
      temperature_c: 14.2,
      humidity_pct: 91,
      wind_speed_kmh: 6.4,
      condition: riskLevel === 'Low' ? 'Clear sky' : 'Fog',
      visibility_m: visibilityAvailable ? visibilityM : null,
    },
    overall_risk: {
      risk_level: visibilityAvailable ? riskLevel : 'Unavailable',
      visibility_m: visibilityAvailable ? visibilityM : null,
      visibility_available: visibilityAvailable,
      worst_checkpoint: 'Destination: Agra',
      summary:
        !visibilityAvailable
          ? 'Visibility data is unavailable from the weather provider.'
          : riskLevel === 'Low'
          ? 'Good visibility (> 2,000 m). Minimal fog risk expected.'
          : 'Poor visibility (500–1,000 m). Significant fog risk along route.',
      factors: ['Sample evaluated factor'],
      disclaimer:
        'Initial FogSafe project-design thresholds, not official road-safety standards.',
    },
    recommendations:
      riskLevel === 'High'
        ? [
            {
              title: 'Reduce speed in poor visibility',
              detail: 'Slow down and leave extra reaction time.',
              priority: 'high',
            },
          ]
        : [
            {
              title: 'Maintain standard safe driving habits',
              detail: 'Keep headlights ready and maintain safe spacing.',
              priority: 'low',
            },
          ],
    forecast: {
      location_name: 'Destination: Agra',
      hourly: [
        {
          time: '2026-12-18T06:00:00+00:00',
          temperature_c: 14.2,
          humidity_pct: 91,
          condition: 'Fog',
          visibility_m: visibilityAvailable ? visibilityM : null,
          risk_level: visibilityAvailable ? riskLevel : 'Unavailable',
          visibility_available: visibilityAvailable,
        },
      ],
      risk_changes: [],
    },
    data_freshness: {
      source: 'Open-Meteo',
      updated_at: updatedAt,
      is_stale: isStale,
      status: isStale ? 'stale' : 'fresh',
      age_minutes: isStale ? 180 : 10,
      warning: isStale
        ? 'Weather data is stale (180 minutes old). Conditions may have changed.'
        : null,
    },
  };
}

function mockFetchSequence({ healthOk = true, analyzeResponse }) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const u = String(url);
    if (u.endsWith('/health')) {
      if (!healthOk) throw new TypeError('Failed to fetch');
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'ok', service: 'FogSafe API' }),
      };
    }
    if (u.endsWith('/analyze-route')) {
      return analyzeResponse();
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ alerts: [], saved_routes: [] }),
    };
  });
}

describe('WinterShield AI Dashboard Scenarios', () => {
  it('shows validation message when location is missing', async () => {
    mockFetchSequence({ healthOk: true });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(
      await screen.findByText(/please enter both a starting location and a destination/i)
    ).toBeInTheDocument();
  });

  it('displays route, weather, map, and low-risk status for good visibility', async () => {
    mockFetchSequence({
      analyzeResponse: async () => ({
        ok: true,
        status: 200,
        json: async () => buildAnalysisPayload({ riskLevel: 'Low', visibilityM: 4500 }),
      }),
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(await screen.findByText(/233.5 km/i)).toBeInTheDocument();
    expect(screen.getByText(/low risk/i)).toBeInTheDocument();
    expect(screen.getByTestId('route-map')).toBeInTheDocument();
    expect(screen.getByText(/Start: New Delhi/i)).toBeInTheDocument();
  });

  it('displays high-risk warning for poor visibility', async () => {
    mockFetchSequence({
      analyzeResponse: async () => ({
        ok: true,
        status: 200,
        json: async () => buildAnalysisPayload({ riskLevel: 'High', visibilityM: 650 }),
      }),
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(await screen.findByText(/high risk/i)).toBeInTheDocument();
    expect(screen.getByText(/reduce speed in poor visibility/i)).toBeInTheDocument();
  });

  it('displays stale-data warning when weather data is stale', async () => {
    mockFetchSequence({
      analyzeResponse: async () => ({
        ok: true,
        status: 200,
        json: async () =>
          buildAnalysisPayload({ riskLevel: 'Moderate', visibilityM: 1500, isStale: true }),
      }),
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(await screen.findByText(/stale weather data warning/i)).toBeInTheDocument();
  });

  it('clearly reports unavailable visibility without inventing a risk result', async () => {
    mockFetchSequence({
      analyzeResponse: async () => ({
        ok: true,
        status: 200,
        json: async () => buildAnalysisPayload({ visibilityAvailable: false }),
      }),
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(await screen.findByText(/visibility data unavailable/i)).toBeInTheDocument();
  });

  it('displays error message when Weather API is unavailable', async () => {
    mockFetchSequence({
      analyzeResponse: async () => ({
        ok: false,
        status: 502,
        json: async () => ({
          error: 'Weather API unavailable',
          message: 'Weather API unreachable: timeout',
        }),
      }),
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(await screen.findByText(/weather data unavailable/i)).toBeInTheDocument();
  });

  it('displays friendly error message when AWS / Backend API is unavailable', async () => {
    mockFetchSequence({
      healthOk: false,
      analyzeResponse: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/aws \/ backend unavailable/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/^starting location$/i), 'New Delhi');
    await user.type(screen.getByLabelText(/^destination$/i), 'Agra');
    await user.click(screen.getByRole('button', { name: /analyze route/i }));

    expect(
      await screen.findByText(/unable to connect to the wintershield ai aws \/ backend api/i)
    ).toBeInTheDocument();
  });

  it('switches between Dark HUD / Light Mode and Live / Simulation Mode', async () => {
    mockFetchSequence({ healthOk: true });
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Theme mode toggle (Light mode default -> switches to Dark mode)
    const appShell = container.querySelector('.app-shell');
    expect(appShell).toHaveAttribute('data-theme', 'light');
    await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
    expect(appShell).toHaveAttribute('data-theme', 'dark');

    // Simulation mode toggle + scenario change
    await user.click(screen.getByRole('button', { name: /simulation mode/i }));
    expect(await screen.findByText(/^simulation mode active$/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /very high \(< 500 m\)/i }));
    expect(screen.getByText(/very high risk/i)).toBeInTheDocument();
    expect(screen.getByText(/^consider delaying travel$/i)).toBeInTheDocument();
  });

  it('displays ClearAir location comparison, AQI/PM2.5/PM10, and outdoor practice advice', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/health')) {
        return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
      }
      if (u.endsWith('/air-quality/compare')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            source: 'Open-Meteo Air Quality',
            any_stale: false,
            disclaimer: 'ClearAir model estimates.',
            best_location: {
              rank: 1,
              name: 'Green Campus',
              us_aqi: 42,
              pm2_5: 10.2,
              pm10: 22.0,
              updated_at: '2026-12-18T06:00:00+00:00',
              freshness: { status: 'fresh', age_minutes: 10, is_stale: false },
              category: 'Good',
              color: '#22c55e',
              advisability: 'Advisable',
              practice_recommended: true,
              health_message: 'Air quality is clean. Great conditions for outdoor sports.',
              tips: ['Normal outdoor sports practice and running are safe.'],
            },
            locations: [
              {
                rank: 1,
                name: 'Green Campus',
                us_aqi: 42,
                pm2_5: 10.2,
                pm10: 22.0,
                updated_at: '2026-12-18T06:00:00+00:00',
                freshness: { status: 'fresh', age_minutes: 10, is_stale: false },
                category: 'Good',
                color: '#22c55e',
                advisability: 'Advisable',
                practice_recommended: true,
                health_message: 'Air quality is clean.',
                tips: [],
              },
              {
                rank: 2,
                name: 'Busy Highway',
                us_aqi: 168,
                pm2_5: 82.5,
                pm10: 145.0,
                updated_at: '2026-12-18T06:00:00+00:00',
                freshness: { status: 'fresh', age_minutes: 10, is_stale: false },
                category: 'Unhealthy',
                color: '#ef4444',
                advisability: 'Not Advisable',
                practice_recommended: false,
                health_message: 'Move activities indoors.',
                tips: [],
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /clearair \(aqi\)/i }));
    await user.type(
      screen.getByLabelText(/location or comma-separated nearby locations/i),
      'Green Campus, Busy Highway'
    );
    await user.click(screen.getByRole('button', { name: /check & compare air quality/i }));

    expect(await screen.findByText(/US AQI 42/i)).toBeInTheDocument();
    expect(screen.getByText(/10.2 µg\/m³/i)).toBeInTheDocument();
    expect(screen.getByText(/22 µg\/m³/i)).toBeInTheDocument();
    expect(screen.getByText(/Air quality is clean\. Great conditions for outdoor sports\./i)).toBeInTheDocument();
    expect(screen.getByText(/#2 Busy Highway/i)).toBeInTheDocument();
  });

  it('displays Cold Wave alerts, clothing advice, check-ins, and nearby shelters', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/health')) {
        return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
      }
      if (u.endsWith('/cold-wave/checkins')) {
        return { ok: true, status: 200, json: async () => ({ checkins: [] }) };
      }
      if (u.includes('/cold-wave?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            location: { name: 'Shimla', lat: 31.1, lon: 77.17 },
            updated_at: '2026-12-18T06:00:00+00:00',
            freshness: { status: 'fresh', age_minutes: 5, is_stale: false },
            temperature: {
              current_c: 2.5,
              feels_like_c: -0.5,
              min_24h_c: 0.5,
              max_24h_c: 9.0,
              wind_speed_kmh: 14.0,
              condition: 'Clear sky',
            },
            alert: {
              alert_level: 'Cold Wave Alert',
              color: '#f97316',
              summary: 'Cold wave conditions expected.',
            },
            clothing_recommendations: [
              { item: 'Thermal base layer', detail: 'Wear thermal innerwear.' },
            ],
            vulnerable_checkins: [
              {
                group: 'Elderly relatives & neighbors living alone',
                cadence: 'Every 4–6 hours',
                action: 'Confirm indoor heating.',
              },
            ],
            shelters: {
              source: 'OpenStreetMap Overpass',
              available: true,
              shelters: [
                {
                  name: 'Shimla Winter Night Shelter',
                  type: 'Night / Emergency Shelter',
                  address: 'Mall Road',
                  distance_km: 1.2,
                  map_url: 'https://www.openstreetmap.org/',
                },
              ],
            },
            disclaimer: 'Cold wave guidance.',
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /cold wave/i }));
    await user.type(screen.getByLabelText(/city or neighborhood/i), 'Shimla');
    await user.click(screen.getByRole('button', { name: /check cold wave status/i }));

    expect(await screen.findByText(/2\.5 °C/i)).toBeInTheDocument();
    expect(screen.getByText(/thermal base layer/i)).toBeInTheDocument();
    expect(screen.getByText(/Shimla Winter Night Shelter/i)).toBeInTheDocument();
    expect(screen.getByText(/Elderly relatives & neighbors living alone/i)).toBeInTheDocument();
  });
});

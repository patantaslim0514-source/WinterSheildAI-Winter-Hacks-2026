import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Map as MapIcon } from 'lucide-react';
import { formatVisibility, getRiskStyle } from '../utils/fogRiskUtils';

export default function RouteMap({ geometry, checkpoints, themeMode = 'dark' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const [mapStyle, setMapStyle] = useState(themeMode);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    setMapStyle(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let resizeObserver = null;
    let timerId = null;

    try {
      const map = L.map(el, {
        center: [22.5937, 78.9629],
        zoom: 5,
        scrollWheelZoom: false,
      });

      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      });

      tiles.on('tileerror', () => {
        setTileError(true);
      });
      tiles.on('tileload', () => {
        setTileError(false);
      });

      tiles.addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      // Ensure Leaflet recalculates dimensions after CSS grid / animations settle
      timerId = window.setTimeout(() => {
        map.invalidateSize();
      }, 150);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(el);
      }
    } catch {
      // Non-fatal in jsdom tests
    }

    return () => {
      if (timerId) window.clearTimeout(timerId);
      if (resizeObserver) resizeObserver.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const boundsPoints = [];

    if (Array.isArray(geometry) && geometry.length > 1) {
      L.polyline(geometry, {
        color: mapStyle === 'dark' ? '#38bdf8' : '#2563eb',
        weight: 4,
        opacity: 0.9,
      }).addTo(layerGroup);

      geometry.forEach((pt) => boundsPoints.push(pt));
    }

    if (Array.isArray(checkpoints)) {
      checkpoints.forEach((cp) => {
        if (cp.lat === undefined || cp.lon === undefined) return;
        const riskLevel = cp.risk?.risk_level || 'Unavailable';
        const style = getRiskStyle(riskLevel);
        const isElevated =
          riskLevel === 'High' ||
          riskLevel === 'Very High' ||
          riskLevel === 'Moderate';

        const size = riskLevel === 'High' || riskLevel === 'Very High' ? 18 : 14;
        const icon = L.divIcon({
          className: '',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div class="fog-pulse-marker ${
            isElevated ? 'risk-elevated' : ''
          }" style="width:${size}px;height:${size}px;background:${
            style.color
          };--pulse-color:${style.glow};"></div>`,
        });

        const marker = L.marker([cp.lat, cp.lon], { icon });

        const popupHtml = `
          <div style="min-width:190px;font-family:Inter,sans-serif;font-size:13px;line-height:1.45;">
            <strong style="color:#ffffff;">${cp.name}</strong><br/>
            <span>Risk: <strong style="color:${style.color}">${riskLevel}</strong></span><br/>
            <span>Visibility: <strong>${formatVisibility(cp.weather?.visibility_m)}</strong></span><br/>
            <span>Temp: ${cp.weather?.temperature_c ?? 'N/A'} °C · Humidity: ${cp.weather?.humidity_pct ?? 'N/A'}%</span><br/>
            <span>Condition: ${cp.weather?.condition ?? 'Unavailable'}</span>
          </div>
        `;
        marker.bindPopup(popupHtml).addTo(layerGroup);
        boundsPoints.push([cp.lat, cp.lon]);
      });
    }

    if (boundsPoints.length > 0) {
      try {
        map.invalidateSize();
        map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 12 });
      } catch {
        // Ignore in headless tests
      }
    }
  }, [geometry, checkpoints, mapStyle]);

  const hasRoute = Array.isArray(checkpoints) && checkpoints.length > 0;

  return (
    <article className="card" aria-label="Route risk map">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <MapIcon size={18} />
          </div>
          <div>
            <h3 className="card-title">Interactive Route Risk Map</h3>
            <div className="card-meta">
              {hasRoute
                ? 'Click any pulsed checkpoint marker to inspect local weather & visibility'
                : 'OpenStreetMap corridor view — enter a starting location and destination above to plot your route'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="chip-btn"
          onClick={() => setMapStyle((s) => (s === 'dark' ? 'osm' : 'dark'))}
        >
          <Layers size={13} color="#38bdf8" />
          <span>{mapStyle === 'dark' ? 'Standard OSM' : 'Dark HUD Map'}</span>
        </button>
      </div>

      <div
        ref={containerRef}
        className={`map-container ${mapStyle === 'dark' ? 'map-dark-tiles' : ''}`}
        data-testid="route-map"
      />

      {tileError && (
        <div className="card-meta" style={{ color: '#fde68a' }}>
          OpenStreetMap map tiles could not be loaded (check internet access). Route path and risk checkpoints still render on the map canvas.
        </div>
      )}

      <div className="map-legend">
        {['Low', 'Moderate', 'High', 'Very High', 'Unavailable'].map((lvl) => (
          <span key={lvl} className="legend-item">
            <span
              className="legend-swatch"
              style={{
                backgroundColor: getRiskStyle(lvl).color,
              }}
            />
            {lvl}
          </span>
        ))}
      </div>
    </article>
  );
}

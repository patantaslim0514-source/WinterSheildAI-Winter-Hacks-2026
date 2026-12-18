export const RISK_STYLES = {
  Low: {
    color: '#22c55e',
    glow: 'rgba(34, 197, 94, 0.35)',
    bg: 'rgba(34, 197, 94, 0.14)',
    border: 'rgba(34, 197, 94, 0.42)',
    text: '#86efac',
    label: 'Low Risk',
    gaugePct: 22,
  },
  Moderate: {
    color: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.35)',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.42)',
    text: '#fde68a',
    label: 'Moderate Risk',
    gaugePct: 50,
  },
  High: {
    color: '#f97316',
    glow: 'rgba(249, 115, 22, 0.42)',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.48)',
    text: '#fdba74',
    label: 'High Risk',
    gaugePct: 76,
  },
  'Very High': {
    color: '#ef4444',
    glow: 'rgba(239, 68, 68, 0.48)',
    bg: 'rgba(239, 68, 68, 0.18)',
    border: 'rgba(239, 68, 68, 0.55)',
    text: '#fca5a5',
    label: 'Very High Risk',
    gaugePct: 94,
  },
  Unavailable: {
    color: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.2)',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.3)',
    text: '#cbd5e1',
    label: 'Unavailable',
    gaugePct: 0,
  },
};

export function getRiskStyle(level) {
  return RISK_STYLES[level] || RISK_STYLES.Unavailable;
}

export function formatVisibility(metres) {
  if (metres === null || metres === undefined || Number.isNaN(Number(metres))) {
    return 'Unavailable';
  }
  const val = Number(metres);
  if (val >= 1000) {
    return `${(val / 1000).toFixed(2)} km (${Math.round(val).toLocaleString()} m)`;
  }
  return `${Math.round(val).toLocaleString()} m`;
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return 'Unavailable';
  }
  const mins = Math.round(Number(minutes));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem} min`;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return 'Unavailable';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatHourLabel(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Siren,
} from 'lucide-react';

function PriorityIcon({ priority }) {
  if (priority === 'critical') return <Siren size={18} color="#ef4444" />;
  if (priority === 'high') return <AlertTriangle size={18} color="#f97316" />;
  if (priority === 'medium') return <AlertTriangle size={18} color="#f59e0b" />;
  return <CheckCircle2 size={18} color="#22c55e" />;
}

export default function RecommendationsCard({ recommendations }) {
  const items = recommendations || [];

  return (
    <article className="card" aria-label="Travel safety recommendations">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon-badge">
            <ShieldCheck size={18} />
          </div>
          <div>
            <h3 className="card-title">Safety Recommendations</h3>
            <div className="card-meta">
              Actionable driving precautions tailored to estimated route visibility
            </div>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="card-meta">
          Analyze a route to view tailored fog driving safety recommendations.
        </p>
      ) : (
        <div className="recommendations-list">
          {items.map((rec, idx) => (
            <div
              key={`${rec.title}-${idx}`}
              className={`rec-item priority-${rec.priority || 'low'}`}
            >
              <div style={{ marginTop: '0.1rem', flexShrink: 0 }}>
                <PriorityIcon priority={rec.priority} />
              </div>
              <div>
                <div className="rec-title">{rec.title}</div>
                <div className="rec-detail">{rec.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export function riskTier(score, flagged) {
  if (flagged) return "rude";
  if (score >= 0.35) return "borderline";
  return "fine";
}

export default function ScoreMeter({ score, flagged, label, cutoffLabel = "50% cutoff" }) {
  const clamped = Math.max(0, Math.min(1, Number(score) || 0));
  const pct = Math.round(clamped * 100);
  const tier = riskTier(clamped, flagged);

  return (
    <div className="score-meter-wrap">
      <div
        className={`score-meter is-${tier}`}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label}
      >
        <div className="score-meter-zones" aria-hidden="true">
          <span className="zone-fine" />
          <span className="zone-borderline" />
          <span className="zone-rude" />
        </div>
        <div className="score-meter-fill" style={{ width: `${pct}%` }} aria-hidden="true" />
        <span className="score-meter-cutoff" aria-hidden="true" />
      </div>
      <div className="score-meter-labels" aria-hidden="true">
        <span>0%</span>
        <span className="score-meter-cutoff-label">{cutoffLabel}</span>
        <span>100%</span>
      </div>
    </div>
  );
}

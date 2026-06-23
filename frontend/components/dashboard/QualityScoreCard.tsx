interface QualityScoreCardProps {
  score: number;
  label: string;
  compact?: boolean;
}

export function QualityScoreCard({ score, label, compact = false }: QualityScoreCardProps) {
  const color =
    score >= 90
      ? "var(--color-success)"
      : score >= 75
        ? "var(--color-accent)"
        : score >= 50
          ? "var(--color-warning)"
          : "var(--color-error)";

  return (
    <article className={`panel ${compact ? "p-4" : "p-5"}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase text-app-muted">Score de qualidade</p>
          <strong className="mt-2 block text-xl font-semibold text-app-text">{label}</strong>
        </div>
        <div
          className="grid h-20 w-20 place-items-center rounded-full text-lg font-semibold number-tabular"
          style={{
            color,
            background: `conic-gradient(${color} ${score * 3.6}deg, var(--color-surface) 0deg)`
          }}
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-app-card">{score}</span>
        </div>
      </div>
      {!compact ? (
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-app-surface">
          <div className="h-full rounded-full transition-all" style={{ width: `${score}%`, background: color }} />
        </div>
      ) : null}
    </article>
  );
}

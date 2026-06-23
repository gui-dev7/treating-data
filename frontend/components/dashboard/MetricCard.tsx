import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: string | number;
  detail?: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "warning" | "error";
}

export function MetricCard({ title, value, detail, icon: Icon, tone = "default" }: MetricCardProps) {
  const toneClass = {
    default: "text-app-accent",
    success: "text-app-success",
    warning: "text-app-warning",
    error: "text-app-error"
  }[tone];

  return (
    <article className="panel p-4 transition hover:-translate-y-0.5 hover:border-app-accent/60">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase text-app-muted">{title}</p>
          <strong className="number-tabular mt-2 block text-2xl font-semibold text-app-text">
            {value}
          </strong>
        </div>
        <span className={`surface flex h-10 w-10 shrink-0 items-center justify-center ${toneClass}`}>
          <Icon aria-hidden="true" size={19} />
        </span>
      </div>
      {detail ? <p className="mt-3 text-sm text-app-muted">{detail}</p> : null}
    </article>
  );
}

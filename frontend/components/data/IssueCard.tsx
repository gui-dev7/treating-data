import { AlertTriangle, Eye } from "lucide-react";
import { DataIssue } from "@/lib/types";

interface IssueCardProps {
  issue: DataIssue;
  onViewRows: (issue: DataIssue) => void;
}

export function IssueCard({ issue, onViewRows }: IssueCardProps) {
  const severityClass = {
    Baixa: "text-app-muted",
    Media: "text-app-warning",
    Alta: "text-app-error",
    Critica: "text-app-error"
  }[issue.severity];

  return (
    <article className="panel p-4 transition hover:-translate-y-0.5 hover:border-app-accent/60">
      <div className="flex items-start gap-3">
        <span className={`surface grid h-10 w-10 shrink-0 place-items-center ${severityClass}`}>
          <AlertTriangle aria-hidden="true" size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-app-text">{issue.title}</h3>
            <span className={`rounded-full border border-app-border px-2 py-0.5 text-xs ${severityClass}`}>
              {issue.severity}
            </span>
          </div>
          <p className="mt-2 text-sm text-app-muted">
            Coluna: <span className="text-app-text">{issue.column}</span>
          </p>
          <p className="text-sm text-app-muted">
            Ocorrências: <span className="number-tabular text-app-text">{issue.occurrences}</span>
          </p>
          <p className="mt-3 text-sm text-app-muted">{issue.suggestion}</p>
          <button
            type="button"
            onClick={() => onViewRows(issue)}
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <Eye aria-hidden="true" size={16} />
            Visualizar linhas
          </button>
        </div>
      </div>
    </article>
  );
}

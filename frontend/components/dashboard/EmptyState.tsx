import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="surface flex min-h-64 flex-col items-center justify-center p-8 text-center">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full border border-app-border text-app-accent">
        <Icon aria-hidden="true" size={22} />
      </span>
      <h3 className="text-lg font-semibold text-app-text">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-app-muted">{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 rounded-md bg-app-accent px-4 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

import { Menu, Upload } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

interface HeaderProps {
  title: string;
  subtitle: string;
  theme: "dark" | "light";
  activeFilters: number;
  datasetName?: string;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
  onUpload: () => void;
}

export function Header({
  title,
  subtitle,
  theme,
  activeFilters,
  datasetName,
  onToggleTheme,
  onOpenMenu,
  onUpload
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-app-border bg-app-bg/90 backdrop-blur">
      <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="surface grid h-10 w-10 place-items-center text-app-text lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu aria-hidden="true" size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-app-text sm:text-xl">{title}</h1>
            <p className="truncate text-xs text-app-muted sm:text-sm">{datasetName ? datasetName : subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded-full border border-app-border px-3 py-2 text-xs text-app-muted md:inline-flex">
            {activeFilters} filtros ativos
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button
            type="button"
            onClick={onUpload}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-app-accent px-3 text-sm font-semibold text-black transition hover:bg-app-accentHover"
          >
            <Upload aria-hidden="true" size={16} />
            <span className="hidden sm:inline">Upload</span>
          </button>
        </div>
      </div>
    </header>
  );
}

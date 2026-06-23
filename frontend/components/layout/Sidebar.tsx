import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight, Database, X } from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

interface SidebarProps {
  items: NavItem[];
  active: string;
  open: boolean;
  collapsed: boolean;
  onNavigate: (id: string) => void;
  onClose: () => void;
  onToggleCollapse: () => void;
}

export function Sidebar({ items, active, open, collapsed, onNavigate, onClose, onToggleCollapse }: SidebarProps) {
  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/50 transition lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-app-border bg-app-surface transition-[transform,width] duration-300 lg:static lg:z-auto lg:translate-x-0 ${
          collapsed ? "lg:w-20" : "lg:w-72"
        } ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          className="absolute -right-3 top-6 z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-app-border bg-app-card text-app-muted shadow-soft transition hover:border-app-accent hover:text-app-accent lg:flex"
          aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          title={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          {collapsed ? <ChevronRight aria-hidden="true" size={16} /> : <ChevronLeft aria-hidden="true" size={16} />}
        </button>

        <div className={`flex h-16 items-center justify-between border-b border-app-border ${collapsed ? "lg:justify-center lg:px-2" : "px-5"}`}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="surface flex h-10 w-10 shrink-0 items-center justify-center text-app-accent">
              <Database aria-hidden="true" size={19} />
            </span>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <strong className="block text-base font-semibold text-app-text">Treating Data</strong>
            <span className="text-xs text-app-muted">Análise lógica de planilhas</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-app-muted transition hover:bg-app-card hover:text-app-text lg:hidden"
            aria-label="Fechar menu"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <nav className={`flex-1 space-y-1 overflow-y-auto ${collapsed ? "p-2 lg:px-2" : "p-3"}`}>
          {items.map((item) => {
            const Icon = item.icon;
            const selected = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className={`flex w-full items-center rounded-md py-2.5 text-left text-sm transition ${
                  collapsed ? "lg:justify-center lg:px-0" : "gap-3 px-3"
                } ${
                  selected
                    ? "bg-app-card text-app-accent shadow-soft"
                    : "text-app-muted hover:bg-app-card hover:text-app-text"
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon aria-hidden="true" size={17} />
                <span className={collapsed ? "lg:sr-only" : ""}>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className={`border-t border-app-border p-4 text-xs text-app-muted ${collapsed ? "lg:hidden" : ""}`}>
          Regras, estatística e validações. Nenhuma análise usa IA.
        </div>
      </aside>
    </>
  );
}

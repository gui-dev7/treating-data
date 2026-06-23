"use client";

import { Filter, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { countActiveFilters, defaultFilters } from "@/lib/rule-engine";
import { ColumnProfile, DataRow, GlobalFilterState } from "@/lib/types";

interface GlobalFiltersProps {
  rows: DataRow[];
  columns: ColumnProfile[];
  filters: GlobalFilterState;
  onChange: (filters: GlobalFilterState) => void;
}

export function GlobalFilters({ rows, columns, filters, onChange }: GlobalFiltersProps) {
  const [draft, setDraft] = useState(filters);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setDraft(filters);
  }, [filters]);

  const dateColumns = columns.filter((column) => column.type === "date");
  const categoryColumns = columns.filter((column) => ["category", "text", "email"].includes(column.type));
  const numericColumns = columns.filter((column) => ["number", "currency", "percent"].includes(column.type));
  const categoryValues = useMemo(() => {
    if (!draft.categoryColumn) return [];
    return [...new Set(rows.map((row) => String(row[draft.categoryColumn] ?? "").trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 120);
  }, [rows, draft.categoryColumn]);

  if (columns.length === 0) return null;

  return (
    <section className="surface mb-5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium text-app-text transition hover:bg-app-card"
          aria-expanded={expanded}
        >
          <SlidersHorizontal aria-hidden="true" size={16} />
          Filtros globais
          <span className="rounded-full border border-app-border px-2 py-0.5 text-xs text-app-muted">
            {countActiveFilters(filters)}
          </span>
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onChange(draft);
              setExpanded(false);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-app-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
          >
            <Filter aria-hidden="true" size={15} />
            Aplicar filtros
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(defaultFilters);
              onChange(defaultFilters);
            }}
            className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <RotateCcw aria-hidden="true" size={15} />
            Limpar
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="block">
            <span className="text-xs font-medium uppercase text-app-muted">Período</span>
            <select
              value={draft.dateColumn}
              onChange={(event) => setDraft({ ...draft, dateColumn: event.target.value })}
              className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
            >
              <option value="">Sem filtro de data</option>
              {dateColumns.map((column) => (
                <option key={column.name} value={column.name}>
                  {column.name}
                </option>
              ))}
            </select>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input
                type="date"
                value={draft.dateFrom}
                onChange={(event) => setDraft({ ...draft, dateFrom: event.target.value })}
                className="h-10 rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              />
              <input
                type="date"
                value={draft.dateTo}
                onChange={(event) => setDraft({ ...draft, dateTo: event.target.value })}
                className="h-10 rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              />
            </div>
          </label>

          <label className="block">
            <span className="text-xs font-medium uppercase text-app-muted">Categoria</span>
            <select
              value={draft.categoryColumn}
              onChange={(event) => setDraft({ ...draft, categoryColumn: event.target.value, categoryValue: "" })}
              className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
            >
              <option value="">Sem categoria</option>
              {categoryColumns.map((column) => (
                <option key={column.name} value={column.name}>
                  {column.name}
                </option>
              ))}
            </select>
            <select
              value={draft.categoryValue}
              onChange={(event) => setDraft({ ...draft, categoryValue: event.target.value })}
              className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              disabled={!draft.categoryColumn}
            >
              <option value="">Todos os valores</option>
              {categoryValues.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium uppercase text-app-muted">Número</span>
            <select
              value={draft.numberColumn}
              onChange={(event) => setDraft({ ...draft, numberColumn: event.target.value })}
              className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
            >
              <option value="">Sem filtro numérico</option>
              {numericColumns.map((column) => (
                <option key={column.name} value={column.name}>
                  {column.name}
                </option>
              ))}
            </select>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <select
                value={draft.numberMode}
                onChange={(event) =>
                  setDraft({ ...draft, numberMode: event.target.value as GlobalFilterState["numberMode"] })
                }
                className="h-10 rounded-md border border-app-border bg-app-card px-2 text-sm text-app-text"
              >
                <option value="none">Modo</option>
                <option value="gt">Maior</option>
                <option value="lt">Menor</option>
                <option value="between">Intervalo</option>
                <option value="zero">Zerados</option>
                <option value="negative">Negativos</option>
              </select>
              <input
                value={draft.numberMin}
                onChange={(event) => setDraft({ ...draft, numberMin: event.target.value })}
                placeholder="Min"
                className="h-10 rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              />
              <input
                value={draft.numberMax}
                onChange={(event) => setDraft({ ...draft, numberMax: event.target.value })}
                placeholder="Max"
                className="h-10 rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              />
            </div>
          </label>
        </div>
      ) : null}
    </section>
  );
}

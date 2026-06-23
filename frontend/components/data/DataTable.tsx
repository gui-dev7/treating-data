import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { DataRow } from "@/lib/types";

interface DataTableProps {
  rows: DataRow[];
  columns: string[];
  title: string;
  maxRows?: number;
}

export function DataTable({ rows, columns, title, maxRows = 20 }: DataTableProps) {
  const [query, setQuery] = useState("");
  const visibleColumns = columns.slice(0, 10);
  const filteredRows = useMemo(() => {
    if (!query.trim()) return rows;
    const lower = query.toLowerCase();
    return rows.filter((row) =>
      visibleColumns.some((column) => String(row[column] ?? "").toLowerCase().includes(lower))
    );
  }, [rows, visibleColumns, query]);

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-app-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-app-text">{title}</h3>
          <p className="text-xs text-app-muted">{filteredRows.length} registros encontrados</p>
        </div>
        <label className="surface flex h-10 w-full items-center gap-2 px-3 sm:w-72">
          <Search aria-hidden="true" size={16} className="text-app-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar na tabela"
            className="w-full bg-transparent text-sm text-app-text outline-none placeholder:text-app-muted"
          />
        </label>
      </div>
      <div className="overflow-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-app-surface text-xs uppercase text-app-muted">
            <tr>
              {visibleColumns.map((column) => (
                <th key={column} className="whitespace-nowrap px-4 py-3 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.slice(0, maxRows).map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-app-border">
                {visibleColumns.map((column) => (
                  <td key={column} className="max-w-56 truncate px-4 py-3 text-app-text">
                    {String(row[column] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { DataRow } from "@/lib/types";

interface FilePreviewTableProps {
  rows: DataRow[];
  columns: string[];
  title?: string;
}

export function FilePreviewTable({ rows, columns, title = "Prévia dos dados" }: FilePreviewTableProps) {
  const visibleColumns = columns.slice(0, 8);
  const visibleRows = rows.slice(0, 8);

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
        <h3 className="text-sm font-semibold text-app-text">{title}</h3>
        <span className="text-xs text-app-muted">
          {visibleRows.length} de {rows.length} linhas
        </span>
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
            {visibleRows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-app-border">
                {visibleColumns.map((column) => (
                  <td key={column} className="max-w-52 truncate px-4 py-3 text-app-text">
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

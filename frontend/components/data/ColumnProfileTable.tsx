import { ColumnProfile } from "@/lib/types";

interface ColumnProfileTableProps {
  columns: ColumnProfile[];
}

export function ColumnProfileTable({ columns }: ColumnProfileTableProps) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-app-border px-4 py-3">
        <h3 className="text-sm font-semibold text-app-text">Colunas detectadas</h3>
      </div>
      <div className="overflow-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-app-surface text-xs uppercase text-app-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Tipo</th>
              <th className="px-4 py-3 font-medium">Nulos</th>
              <th className="px-4 py-3 font-medium">Únicos</th>
              <th className="px-4 py-3 font-medium">Predominante</th>
              <th className="px-4 py-3 font-medium">Problemas</th>
              <th className="px-4 py-3 font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.name} className="border-t border-app-border">
                <td className="whitespace-nowrap px-4 py-3 font-medium text-app-text">{column.name}</td>
                <td className="px-4 py-3 text-app-muted">{column.type}</td>
                <td className="px-4 py-3 text-app-muted">{column.nullCount}</td>
                <td className="px-4 py-3 text-app-muted">{column.uniqueCount}</td>
                <td className="px-4 py-3 text-app-muted">{column.predominantType}</td>
                <td className="max-w-64 px-4 py-3 text-app-muted">
                  {column.issues.length > 0 ? column.issues.join(", ") : "Sem problemas"}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full border border-app-border px-2 py-1 text-xs text-app-text">
                    {column.score}/100
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

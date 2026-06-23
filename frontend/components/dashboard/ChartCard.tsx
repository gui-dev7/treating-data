import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { ChartSpec } from "@/lib/types";

interface ChartCardProps {
  chart: ChartSpec;
  onExportData?: (chart: ChartSpec) => void;
  featured?: boolean;
}

const COLORS = ["#f5c542", "#3ddc97", "#ffb020", "#ff4d4d", "#8ab4f8", "#c084fc"];

const CHART_TYPE_LABELS: Record<ChartSpec["type"], string> = {
  line: "Linha",
  bar: "Barras",
  donut: "Donut",
  histogram: "Histograma",
  scatter: "Dispersao",
  horizontalBar: "Barras horizontais"
};

export function ChartCard({ chart, onExportData, featured = false }: ChartCardProps) {
  const yKey = chart.yKey ?? "value";

  return (
    <article className="panel overflow-hidden transition hover:-translate-y-0.5 hover:border-app-accent/60">
      <div className="flex items-start justify-between gap-3 border-b border-app-border px-4 py-3">
        <div className="min-w-0">
          <h3 className={`${featured ? "text-base" : "text-sm"} font-semibold text-app-text`}>{chart.title}</h3>
          <p className={`${featured ? "text-sm" : "text-xs"} mt-1 text-app-muted`}>{chart.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="surface px-2 py-1 text-xs font-medium text-app-accent">{CHART_TYPE_LABELS[chart.type]}</span>
            <span className="surface px-2 py-1 text-xs text-app-muted">{chart.data.length} pontos</span>
            <span className="surface px-2 py-1 text-xs text-app-muted">Eixo: {chart.xKey}</span>
          </div>
        </div>
        {onExportData ? (
          <button
            type="button"
            onClick={() => onExportData(chart)}
            className="rounded-md border border-app-border p-2 text-app-muted transition hover:border-app-accent hover:text-app-accent"
            aria-label={`Exportar dados de ${chart.title}`}
            title="Exportar dados"
          >
            <Download aria-hidden="true" size={16} />
          </button>
        ) : null}
      </div>
      <div className={`${featured ? "h-[28rem] p-4" : "h-80 p-3"}`}>
        {chart.data.length === 0 ? (
          <div className="grid h-full place-items-center text-sm text-app-muted">Sem dados para este gráfico.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {renderChart(chart, yKey)}
          </ResponsiveContainer>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-app-border px-4 py-3 text-xs text-app-muted">
        <span>Medida: {yKey}</span>
        <span>{chart.secondaryKey ? `Serie secundaria: ${chart.secondaryKey}` : "Exportavel em CSV"}</span>
      </div>
    </article>
  );
}

function renderChart(chart: ChartSpec, yKey: string) {
  const axisColor = "var(--color-muted)";
  const gridColor = "var(--color-border)";
  const accent = "var(--color-accent)";
  const tooltipStyle = {
    background: "var(--color-card)",
    border: "1px solid var(--color-border)",
    borderRadius: 8,
    color: "var(--color-text)"
  };

  if (chart.type === "line") {
    return (
      <LineChart data={chart.data}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
        <XAxis dataKey={chart.xKey} stroke={axisColor} tickLine={false} axisLine={false} minTickGap={18} />
        <YAxis stroke={axisColor} tickLine={false} axisLine={false} width={56} />
        <Tooltip contentStyle={tooltipStyle} />
        <Line type="monotone" dataKey={yKey} stroke={accent} strokeWidth={2} dot={false} />
      </LineChart>
    );
  }

  if (chart.type === "donut") {
    return (
      <PieChart>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend iconType="circle" wrapperStyle={{ color: "var(--color-muted)", fontSize: 12 }} />
        <Pie
          data={chart.data}
          dataKey={yKey}
          nameKey={chart.xKey}
          innerRadius={62}
          outerRadius={96}
          paddingAngle={2}
        >
          {chart.data.map((_, index) => (
            <Cell key={index} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
      </PieChart>
    );
  }

  if (chart.type === "scatter") {
    return (
      <ScatterChart>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
        <XAxis dataKey={chart.xKey} stroke={axisColor} tickLine={false} axisLine={false} />
        <YAxis dataKey={yKey} stroke={axisColor} tickLine={false} axisLine={false} width={56} />
        <Tooltip contentStyle={tooltipStyle} />
        <Scatter data={chart.data} fill={accent} />
      </ScatterChart>
    );
  }

  if (chart.type === "horizontalBar") {
    return (
      <BarChart data={chart.data} layout="vertical" margin={{ left: 16, right: 24 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
        <XAxis type="number" stroke={axisColor} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey={chart.xKey} stroke={axisColor} tickLine={false} axisLine={false} width={120} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey={yKey} fill={accent} radius={[0, 4, 4, 0]} />
      </BarChart>
    );
  }

  return (
    <BarChart data={chart.data}>
      <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
      <XAxis dataKey={chart.xKey} stroke={axisColor} tickLine={false} axisLine={false} minTickGap={18} />
      <YAxis stroke={axisColor} tickLine={false} axisLine={false} width={56} />
      <Tooltip contentStyle={tooltipStyle} />
      <Bar dataKey={yKey} fill={accent} radius={[4, 4, 0, 0]} />
    </BarChart>
  );
}

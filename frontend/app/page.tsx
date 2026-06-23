"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  FileText,
  FilterX,
  Gauge,
  GitCompareArrows,
  History,
  Home,
  Layers,
  PieChart,
  Rows3,
  ShieldAlert,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { QualityScoreCard } from "@/components/dashboard/QualityScoreCard";
import { ColumnProfileTable } from "@/components/data/ColumnProfileTable";
import { DataTable } from "@/components/data/DataTable";
import { IssueCard } from "@/components/data/IssueCard";
import { GlobalFilters } from "@/components/layout/GlobalFilters";
import { Header } from "@/components/layout/Header";
import { NavItem, Sidebar } from "@/components/layout/Sidebar";
import { ReportSection } from "@/components/report/ReportSection";
import { FilePreviewTable } from "@/components/upload/FilePreviewTable";
import { UploadDropzone } from "@/components/upload/UploadDropzone";
import {
  analyzeDataset,
  applyGlobalFilters,
  cleanDataset,
  compareDatasets,
  countActiveFilters,
  defaultCleaningOptions,
  defaultFilters,
  formatNumber,
  previewCleaningImpact
} from "@/lib/rule-engine";
import {
  exportAnalysisSummaryCsv,
  exportCleanedCsv,
  exportCleanedXlsx,
  exportComparisonCsv,
  exportComparisonPdf,
  exportComparisonXlsx,
  exportOriginalCsv,
  exportOriginalXlsx,
  exportReportPdf,
  exportRowsToCsv,
  exportRowsToXlsx
} from "@/lib/exporters";
import {
  ChartSpec,
  CleaningOptions,
  DataIssue,
  Dataset,
  GlobalFilterState,
  HistoryEntry
} from "@/lib/types";

const navItems: NavItem[] = [
  { id: "overview", label: "Visão Geral", icon: Home },
  { id: "upload", label: "Upload", icon: Upload },
  { id: "profile", label: "Perfil dos Dados", icon: Database },
  { id: "quality", label: "Qualidade dos Dados", icon: ShieldAlert },
  { id: "cleaning", label: "Limpeza", icon: Wand2 },
  { id: "indicators", label: "Indicadores", icon: Gauge },
  { id: "charts", label: "Gráficos", icon: BarChart3 },
  { id: "report", label: "Relatório", icon: FileText },
  { id: "compare", label: "Comparar Planilhas", icon: GitCompareArrows },
  { id: "guide", label: "Guia", icon: BookOpen },
  { id: "history", label: "Histórico", icon: History }
];

const viewSubtitles: Record<string, string> = {
  overview: "Envie uma planilha para começar",
  upload: "Upload e prévia da planilha",
  profile: "Estrutura, tipos e completude",
  quality: "Problemas detectados por regras",
  cleaning: "Aplique correções controladas",
  indicators: "KPIs calculados sobre dados reais",
  charts: "Visualizações sugeridas por lógica",
  report: "Texto técnico gerado por templates",
  compare: "Compare duas bases reais",
  guide: "Fluxo recomendado de uso",
  history: "Análises recentes"
};

type ChartTypeFilter = "all" | "bars" | "line" | "donut" | "histogram" | "scatter";

const chartFilterOptions: Array<{ id: ChartTypeFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "bars", label: "Barras" },
  { id: "line", label: "Linha" },
  { id: "donut", label: "Donut" },
  { id: "histogram", label: "Histograma" },
  { id: "scatter", label: "Dispersao" }
];

export default function HomePage() {
  const [activeView, setActiveView] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isPreloading, setIsPreloading] = useState(true);
  const [chartTypeFilter, setChartTypeFilter] = useState<ChartTypeFilter>("all");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [filters, setFilters] = useState<GlobalFilterState>(defaultFilters);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [cleaningOptions, setCleaningOptions] = useState<CleaningOptions>(defaultCleaningOptions);
  const [cleaningLog, setCleaningLog] = useState<string[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<DataIssue | null>(null);
  const [compareA, setCompareA] = useState<Dataset | null>(null);
  const [compareB, setCompareB] = useState<Dataset | null>(null);
  const [compareKey, setCompareKey] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setIsPreloading(false), 1200);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem("datalogic_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    }

    const savedHistory = localStorage.getItem("datalogic_history");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory) as HistoryEntry[]);
      } catch {
        setHistory([]);
      }
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("datalogic_theme", theme);
  }, [theme]);

  useEffect(() => {
    const serializable = history.map(({ dataset: _dataset, ...entry }) => entry);
    localStorage.setItem("datalogic_history", JSON.stringify(serializable.slice(0, 20)));
  }, [history]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    return applyGlobalFilters(dataset.rows, filters);
  }, [dataset, filters]);

  const activeDataset = useMemo<Dataset | null>(() => {
    if (!dataset) return null;
    return { ...dataset, rows: filteredRows };
  }, [dataset, filteredRows]);

  const analysis = useMemo(() => (activeDataset ? analyzeDataset(activeDataset) : null), [activeDataset]);
  const cleaningImpacts = useMemo(
    () => (dataset ? previewCleaningImpact(dataset, cleaningOptions) : []),
    [dataset, cleaningOptions]
  );

  const comparison = useMemo(
    () => (compareA && compareB ? compareDatasets(compareA, compareB, compareKey) : null),
    [compareA, compareB, compareKey]
  );

  const compareCommonColumns = useMemo(() => {
    if (!compareA || !compareB) return [];
    return compareA.columns.filter((column) => compareB.columns.includes(column));
  }, [compareA, compareB]);

  useEffect(() => {
    if (compareCommonColumns.length > 0 && (!compareKey || !compareCommonColumns.includes(compareKey))) {
      setCompareKey(compareCommonColumns[0]);
    }
  }, [compareCommonColumns, compareKey]);

  const activeItem = navItems.find((item) => item.id === activeView) ?? navItems[0];

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
  }

  function handleDatasetReady(nextDataset: Dataset) {
    const nextAnalysis = analyzeDataset(nextDataset);
    setDataset(nextDataset);
    setFilters(defaultFilters);
    setCleaningLog([]);
    setActiveView("overview");
    setHistory((current) => [
      {
        id: nextDataset.id,
        name: nextDataset.name,
        createdAt: nextDataset.createdAt,
        rows: nextDataset.rows.length,
        columns: nextDataset.columns.length,
        qualityScore: nextAnalysis.profile.qualityScore,
        status: "Concluída",
        dataset: nextDataset
      },
      ...current.filter((entry) => entry.id !== nextDataset.id)
    ]);
    showToast("success", "Planilha processada com sucesso.");
  }

  function requireDataset() {
    return (
      <EmptyState
        icon={Upload}
        title="Nenhuma planilha analisada ainda"
        description="Envie um arquivo CSV ou XLSX para liberar perfil, qualidade, KPIs, gráficos, limpeza e relatório."
        actionLabel="Ir para upload"
        onAction={() => setActiveView("upload")}
      />
    );
  }

  function exportChartData(chart: ChartSpec) {
    exportRowsToCsv(chart.data, `treating_data_grafico_${chart.id}.csv`);
    showToast("success", "Dados do gráfico exportados em CSV.");
  }

  function applyCleaning() {
    if (!dataset) return;
    const result = cleanDataset(dataset, cleaningOptions);
    setDataset(result.dataset);
    setCleaningLog(result.log);
    setFilters(defaultFilters);
    setHistory((current) => [
      {
        id: result.dataset.id,
        name: result.dataset.name,
        createdAt: result.dataset.createdAt,
        rows: result.dataset.rows.length,
        columns: result.dataset.columns.length,
        qualityScore: analyzeDataset(result.dataset).profile.qualityScore,
        status: "Limpa",
        dataset: result.dataset
      },
      ...current
    ]);
    showToast("success", "Limpeza aplicada e análise recalculada.");
  }

  return (
    <div className="flex min-h-screen bg-app-bg text-app-text">
      <Sidebar
        items={navItems}
        active={activeView}
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onNavigate={setActiveView}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
      />
      <div className="min-w-0 flex-1">
        <Header
          title={activeItem.label}
          subtitle={viewSubtitles[activeView]}
          theme={theme}
          activeFilters={countActiveFilters(filters)}
          datasetName={dataset?.name}
          onToggleTheme={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
          onOpenMenu={() => setSidebarOpen(true)}
          onUpload={() => setActiveView("upload")}
        />
        <main className="mx-auto w-full max-w-[1500px] px-4 py-5 lg:px-6">
          {dataset && analysis && activeView !== "upload" && activeView !== "compare" ? (
            <GlobalFilters rows={dataset.rows} columns={analyzeDataset(dataset).columns} filters={filters} onChange={setFilters} />
          ) : null}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {activeView === "overview" ? renderOverview() : null}
              {activeView === "upload" ? renderUpload() : null}
              {activeView === "profile" ? renderProfile() : null}
              {activeView === "quality" ? renderQuality() : null}
              {activeView === "cleaning" ? renderCleaning() : null}
              {activeView === "indicators" ? renderIndicators() : null}
              {activeView === "charts" ? renderCharts() : null}
              {activeView === "report" ? renderReport() : null}
              {activeView === "compare" ? renderCompare() : null}
              {activeView === "guide" ? renderGuide() : null}
              {activeView === "history" ? renderHistory() : null}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {toast ? (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm shadow-soft ${
            toast.type === "success"
              ? "border-app-success bg-app-card text-app-success"
              : "border-app-error bg-app-card text-app-error"
          }`}
        >
          {toast.message}
        </div>
      ) : null}

      {selectedIssue ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[86vh] w-full max-w-5xl overflow-hidden rounded-lg border border-app-border bg-app-card shadow-soft">
            <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
              <div>
                <h2 className="text-base font-semibold text-app-text">{selectedIssue.title}</h2>
                <p className="text-sm text-app-muted">{selectedIssue.occurrences} ocorrências detectadas</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                Fechar
              </button>
            </div>
            <div className="overflow-auto p-4">
              <DataTable
                title="Linhas afetadas"
                rows={selectedIssue.sampleRows}
                columns={Object.keys(selectedIssue.sampleRows[0] ?? {})}
                maxRows={20}
              />
            </div>
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {isPreloading ? (
          <motion.div
            key="site-preloader"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="preloader-cover fixed inset-0 z-[80] flex items-center justify-center bg-app-bg px-5"
            aria-label="Carregando Treating Data"
          >
            <div className="preloader-watermark" aria-hidden="true">
              <span>CSV XLSX LIMPEZA QUALIDADE RELATORIO</span>
              <span>DADOS FILTROS INDICADORES GRAFICOS EXPORTACAO</span>
              <span>PLANILHAS REGRAS PERFIL COMPARACAO INSIGHTS</span>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="preloader-brand text-center"
            >
              <p className="preloader-kicker">DATA PREPARATION</p>
              <h1 className="preloader-danfo-title mt-4 tracking-normal text-app-text">
                TREATING DATA
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-xs font-semibold uppercase leading-6 text-app-muted">
                CARREGANDO ANALISE, FILTROS E TRATAMENTO DAS INFORMACOES
              </p>

              <div className="preloader-loader mx-auto mt-9">
                <motion.div
                  className="preloader-loader-fill"
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 1.12, ease: "easeInOut" }}
                />
              </div>

              <div className="preloader-terms mt-6" aria-hidden="true">
                <span>CSV</span>
                <span>XLSX</span>
                <span>QUALIDADE</span>
                <span>GRAFICOS</span>
                <span>PDF</span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );

  function renderOverview() {
    if (!dataset || !analysis) {
      return (
        <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
          <UploadDropzone onDatasetReady={handleDatasetReady} onError={(message) => showToast("error", message)} />
          <EmptyState
            icon={Table2}
            title="Painel sem dados"
            description="Assim que uma planilha for enviada, esta tela mostrará última análise, score médio, problemas e atalhos."
          />
        </div>
      );
    }

    const visibleRows = activeDataset?.rows.length ?? dataset.rows.length;
    const activeFilters = countActiveFilters(filters);
    const inconsistentColumns = analysis.columns.filter(
      (column) => column.inconsistentCount > 0 || column.issues.length > 0
    ).length;
    const readiness =
      analysis.profile.qualityScore >= 85
        ? {
            title: "Base pronta para analise",
            detail: "Priorize indicadores, graficos e relatorio para apresentacao.",
            tone: "success" as const
          }
        : analysis.profile.qualityScore >= 65
          ? {
              title: "Base pede revisao pontual",
              detail: "Revise alertas de qualidade antes de compartilhar conclusoes.",
              tone: "warning" as const
            }
          : {
              title: "Base precisa de saneamento",
              detail: "Aplique limpeza e valide problemas criticos antes de exportar.",
              tone: "error" as const
            };
    const topIssues = analysis.issues.slice(0, 3);
    const treatmentSignals = [
      {
        label: "Campos vazios",
        value: analysis.profile.emptyValues,
        detail: `${analysis.profile.completeness}% de completude`,
        icon: AlertTriangle,
        tone: analysis.profile.emptyValues > 0 ? "warning" : "success"
      },
      {
        label: "Duplicados",
        value: analysis.profile.duplicateRows,
        detail: "Linhas repetidas",
        icon: ClipboardList,
        tone: analysis.profile.duplicateRows > 0 ? "warning" : "success"
      },
      {
        label: "Colunas com alerta",
        value: inconsistentColumns,
        detail: "Tipos, vazios ou padroes",
        icon: ShieldAlert,
        tone: inconsistentColumns > 0 ? "warning" : "success"
      },
      {
        label: "Acoes de limpeza",
        value: cleaningImpacts.length,
        detail: "Disponiveis antes de aplicar",
        icon: Wand2,
        tone: "default"
      }
    ] as const;
    const treatmentActions = [
      {
        view: "quality",
        label: "Revisar alertas",
        detail: analysis.issues.length > 0 ? "Priorize problemas de maior impacto." : "A base nao tem alertas relevantes."
      },
      {
        view: "cleaning",
        label: "Simular limpeza",
        detail: cleaningImpacts.length > 0 ? "Veja o impacto antes de alterar a base." : "Sem impacto de limpeza estimado."
      },
      {
        view: "report",
        label: "Gerar entrega",
        detail: "Consolide score, dados e recomendacoes em relatorio."
      }
    ];
    const workflowCards = [
      {
        id: "profile",
        title: "Estrutura",
        detail: `${analysis.profile.totalColumns} colunas mapeadas`,
        icon: Database,
        meta: `${analysis.profile.numericColumns} numericas`
      },
      {
        id: "quality",
        title: "Qualidade",
        detail: `${analysis.issues.length} alertas ativos`,
        icon: ShieldAlert,
        meta: analysis.profile.qualityLabel
      },
      {
        id: "cleaning",
        title: "Limpeza",
        detail: `${analysis.profile.duplicateRows} duplicados`,
        icon: Wand2,
        meta: "Correcoes controladas"
      },
      {
        id: "charts",
        title: "Graficos",
        detail: `${analysis.charts.length} visualizacoes`,
        icon: BarChart3,
        meta: "Exploracao visual"
      },
      {
        id: "report",
        title: "Relatorio",
        detail: `${analysis.report.length} blocos tecnicos`,
        icon: FileText,
        meta: "PDF e resumo"
      }
    ];

    return (
      <div className="space-y-5">
        <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-xs font-medium uppercase text-app-muted">Painel do cliente</p>
                <h2 className="mt-2 text-2xl font-semibold text-app-text">{readiness.title}</h2>
                <p className="mt-2 text-sm leading-6 text-app-muted">{readiness.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView(readiness.tone === "success" ? "report" : "quality")}
                className="inline-flex items-center gap-2 rounded-md bg-app-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
              >
                <Sparkles aria-hidden="true" size={15} />
                {readiness.tone === "success" ? "Gerar relatorio" : "Ver prioridades"}
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard title="Linhas visiveis" value={visibleRows} detail={`${dataset.rows.length} linhas na base`} icon={Rows3} />
              <MetricCard title="Filtros ativos" value={activeFilters} detail="Aplicados no painel" icon={FilterX} />
              <MetricCard title="Completude" value={`${analysis.profile.completeness}%`} detail="Campos preenchidos" icon={CheckCircle2} tone="success" />
              <MetricCard title="Alertas" value={analysis.issues.length} detail="Regras acionadas" icon={AlertTriangle} tone={analysis.issues.length > 0 ? "warning" : "success"} />
            </div>
          </div>

          <div className="panel p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-app-text">Prioridades</h2>
                <p className="mt-1 text-sm text-app-muted">Riscos que mais impactam a leitura da base.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView("quality")}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                Detalhar
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {topIssues.length > 0 ? (
                topIssues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => setSelectedIssue(issue)}
                    className="surface flex w-full items-start justify-between gap-3 p-3 text-left transition hover:border-app-accent/70"
                  >
                    <span>
                      <strong className="block text-sm font-semibold text-app-text">{issue.title}</strong>
                      <span className="mt-1 block text-xs text-app-muted">{issue.column || "Base inteira"}</span>
                    </span>
                    <span className="number-tabular text-sm font-semibold text-app-warning">{issue.occurrences}</span>
                  </button>
                ))
              ) : (
                <div className="surface p-3 text-sm text-app-muted">Nenhum alerta relevante na visao filtrada.</div>
              )}
            </div>
          </div>
        </section>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {workflowCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveView(card.id)}
                className="panel flex min-h-32 flex-col justify-between p-4 text-left transition hover:-translate-y-0.5 hover:border-app-accent/70"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="surface flex h-10 w-10 items-center justify-center text-app-accent">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <span className="text-xs font-medium uppercase text-app-muted">{card.meta}</span>
                </div>
                <div>
                  <strong className="block text-base font-semibold text-app-text">{card.title}</strong>
                  <span className="mt-1 block text-sm text-app-muted">{card.detail}</span>
                </div>
              </button>
            );
          })}
        </section>

        <section className="grid gap-5 xl:grid-cols-[1fr_1fr]">
          <div className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-app-text">Tratamento das informacoes</h2>
                <p className="mt-1 text-sm text-app-muted">Leitura objetiva do que precisa de revisao antes da entrega.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView("cleaning")}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                Ir para limpeza
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {treatmentSignals.map((signal) => (
                <MetricCard
                  key={signal.label}
                  title={signal.label}
                  value={signal.value}
                  detail={signal.detail}
                  icon={signal.icon}
                  tone={signal.tone}
                />
              ))}
            </div>
          </div>

          <div className="panel p-5">
            <div>
              <h2 className="text-lg font-semibold text-app-text">Proximas acoes</h2>
              <p className="mt-1 text-sm text-app-muted">Caminho recomendado para transformar a base em uma entrega confiavel.</p>
            </div>
            <div className="mt-5 space-y-3">
              {treatmentActions.map((action) => (
                <button
                  key={action.view}
                  type="button"
                  onClick={() => setActiveView(action.view)}
                  className="surface flex w-full items-start justify-between gap-3 p-3 text-left transition hover:border-app-accent/70"
                >
                  <span>
                    <strong className="block text-sm font-semibold text-app-text">{action.label}</strong>
                    <span className="mt-1 block text-xs text-app-muted">{action.detail}</span>
                  </span>
                  <span className="text-app-accent">→</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase text-app-muted">Leitura visual principal</p>
              <h2 className="mt-1 text-xl font-semibold text-app-text">Grafico em destaque</h2>
              <p className="mt-1 text-sm text-app-muted">Area ampliada para analisar tendencias, categorias e distribuicoes sem aperto.</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView("charts")}
              className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
            >
              <BarChart3 aria-hidden="true" size={15} />
              Ver todos os graficos
            </button>
          </div>

          {analysis.charts[0] ? (
            <ChartCard chart={analysis.charts[0]} onExportData={exportChartData} featured />
          ) : (
            <EmptyState
              icon={BarChart3}
              title="Nenhum grafico sugerido"
              description="A planilha precisa ter combinacoes de data, categoria ou numero para gerar visualizacoes."
            />
          )}
        </section>

        <div className="hidden">
          <MetricCard title="Linhas analisadas" value={analysis.profile.totalRows} detail="Após filtros ativos" icon={Rows3} />
          <MetricCard title="Colunas" value={analysis.profile.totalColumns} detail="Detectadas automaticamente" icon={Layers} />
          <MetricCard title="Problemas" value={analysis.issues.length} detail="Gerados por regras fixas" icon={AlertTriangle} tone={analysis.issues.length > 0 ? "warning" : "success"} />
          <MetricCard title="Duplicados" value={analysis.profile.duplicateRows} detail="Linhas repetidas" icon={ClipboardList} />
          <QualityScoreCard score={analysis.profile.qualityScore} label={analysis.profile.qualityLabel} compact />
        </div>

        <section className="grid gap-5">
          <div className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-app-text">Última análise</h2>
                <p className="mt-1 text-sm text-app-muted">
                  {dataset.name} · {new Date(dataset.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  ["profile", "Perfil"],
                  ["quality", "Qualidade"],
                  ["cleaning", "Limpeza"],
                  ["report", "Relatório"]
                ].map(([view, label]) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setActiveView(view)}
                    className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-5">
              <FilePreviewTable rows={activeDataset?.rows ?? dataset.rows} columns={dataset.columns} />
            </div>
          </div>

          <div className="hidden">
            {analysis.charts[0] ? (
              <ChartCard chart={analysis.charts[0]} onExportData={exportChartData} />
            ) : (
              <EmptyState
                icon={BarChart3}
                title="Nenhum gráfico sugerido"
                description="A planilha precisa ter combinações de data, categoria ou número para gerar visualizações."
              />
            )}
          </div>
        </section>
      </div>
    );
  }

  function renderUpload() {
    return (
      <div className="space-y-5">
        <UploadDropzone onDatasetReady={handleDatasetReady} onError={(message) => showToast("error", message)} />
        {dataset ? (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportOriginalCsv(dataset);
                  showToast("success", "Planilha original exportada em CSV.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar original CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportOriginalXlsx(dataset);
                  showToast("success", "Planilha original exportada em XLSX.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar original XLSX
              </button>
            </div>
            <FilePreviewTable rows={dataset.rows} columns={dataset.columns} />
          </>
        ) : null}
      </div>
    );
  }

  function renderProfile() {
    if (!dataset || !analysis) return requireDataset();
    return (
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <MetricCard title="Total de linhas" value={analysis.profile.totalRows} icon={Rows3} />
          <MetricCard title="Total de colunas" value={analysis.profile.totalColumns} icon={Layers} />
          <MetricCard title="Colunas numéricas" value={analysis.profile.numericColumns} icon={Gauge} />
          <MetricCard title="Valores vazios" value={analysis.profile.emptyValues} icon={AlertTriangle} tone="warning" />
          <MetricCard title="Completude" value={`${analysis.profile.completeness}%`} icon={CheckCircle2} tone="success" />
        </div>
        <ColumnProfileTable columns={analysis.columns} />
      </div>
    );
  }

  function renderQuality() {
    if (!dataset || !analysis) return requireDataset();
    if (analysis.issues.length === 0) {
      return (
        <EmptyState
          icon={CheckCircle2}
          title="Nenhum problema encontrado"
          description="As regras atuais não detectaram duplicados, valores vazios, formatos inválidos ou outliers relevantes."
        />
      );
    }
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {analysis.issues.map((issue) => (
          <IssueCard key={issue.id} issue={issue} onViewRows={setSelectedIssue} />
        ))}
      </div>
    );
  }

  function renderCleaning() {
    if (!dataset) return requireDataset();
    return (
      <div className="space-y-5">
        <section className="grid gap-5 xl:grid-cols-[0.75fr_1.25fr]">
          <div className="panel p-5">
            <h2 className="text-lg font-semibold text-app-text">Ações de limpeza</h2>
            <div className="mt-4 space-y-3">
              {[
                ["removeDuplicates", "Remover linhas duplicadas"],
                ["trimText", "Remover espaços extras"],
                ["standardizeColumns", "Padronizar nomes de colunas"],
                ["removeEmptyRows", "Remover linhas completamente vazias"]
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-3 rounded-md border border-app-border p-3 text-sm text-app-text">
                  <input
                    type="checkbox"
                    checked={Boolean(cleaningOptions[key as keyof CleaningOptions])}
                    onChange={(event) =>
                      setCleaningOptions({ ...cleaningOptions, [key]: event.target.checked })
                    }
                    className="h-4 w-4 accent-app-accent"
                  />
                  {label}
                </label>
              ))}
              <label className="block">
                <span className="text-xs font-medium uppercase text-app-muted">Substituir vazios</span>
                <select
                  value={cleaningOptions.fillStrategy}
                  onChange={(event) =>
                    setCleaningOptions({
                      ...cleaningOptions,
                      fillStrategy: event.target.value as CleaningOptions["fillStrategy"]
                    })
                  }
                  className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
                >
                  <option value="keep">Manter vazio</option>
                  <option value="zero">Zero</option>
                  <option value="mean">Média</option>
                  <option value="median">Mediana</option>
                  <option value="text">Texto padrão</option>
                </select>
              </label>
              {cleaningOptions.fillStrategy === "text" ? (
                <input
                  value={cleaningOptions.fillText}
                  onChange={(event) => setCleaningOptions({ ...cleaningOptions, fillText: event.target.value })}
                  placeholder="Texto padrão"
                  className="h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
                />
              ) : null}
              <button
                type="button"
                onClick={applyCleaning}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-app-accent px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-app-accentHover"
              >
                <Wand2 aria-hidden="true" size={16} />
                Aplicar limpeza
              </button>
            </div>
          </div>

          <div className="panel p-5">
            <h2 className="text-lg font-semibold text-app-text">Impacto antes de aplicar</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {cleaningImpacts.map((impact) => (
                <div key={impact.action} className="surface p-4">
                  <p className="text-sm font-semibold text-app-text">{impact.action}</p>
                  <p className="mt-2 text-sm text-app-muted">{impact.impact}</p>
                  <p className="mt-3 text-xs text-app-muted">
                    Resultado: {impact.before} → {impact.after}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportCleanedCsv(dataset);
                  showToast("success", "Planilha limpa exportada em CSV.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportCleanedXlsx(dataset, analysis ?? undefined, cleaningLog);
                  showToast("success", "Excel profissional exportado.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar Excel bonito
              </button>
            </div>
          </div>
        </section>

        {cleaningLog.length > 0 ? (
          <section className="panel p-5">
            <h3 className="text-base font-semibold text-app-text">Log das alterações</h3>
            <ul className="mt-3 space-y-2 text-sm text-app-muted">
              {cleaningLog.map((line, index) => (
                <li key={index}>• {line}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <FilePreviewTable rows={dataset.rows} columns={dataset.columns} title="Depois da limpeza ou base atual" />
      </div>
    );
  }

  function renderIndicators() {
    if (!dataset || !analysis) return requireDataset();
    if (analysis.kpis.numeric.length === 0) {
      return (
        <EmptyState
          icon={Gauge}
          title="Nenhuma coluna numérica detectada"
          description="Os indicadores aparecem quando a planilha possui colunas numéricas suficientes."
        />
      );
    }

    return (
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {analysis.kpis.numeric.slice(0, 4).map((kpi) => (
            <MetricCard
              key={kpi.column}
              title={kpi.column}
              value={formatNumber(kpi.sum)}
              detail={`Média ${formatNumber(kpi.average)} · Mediana ${formatNumber(kpi.median)}`}
              icon={Gauge}
            />
          ))}
        </div>
        <section className="panel overflow-hidden">
          <div className="border-b border-app-border px-4 py-3">
            <h3 className="text-sm font-semibold text-app-text">KPIs numéricos</h3>
          </div>
          <div className="overflow-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-app-surface text-xs uppercase text-app-muted">
                <tr>
                  {["Coluna", "Soma", "Média", "Mediana", "Mínimo", "Máximo", "Desvio", "Vazios"].map((header) => (
                    <th key={header} className="px-4 py-3 font-medium">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.kpis.numeric.map((kpi) => (
                  <tr key={kpi.column} className="border-t border-app-border">
                    <td className="px-4 py-3 font-medium text-app-text">{kpi.column}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.sum)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.average)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.median)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.min)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.max)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.stdDev)}</td>
                    <td className="px-4 py-3 text-app-muted">{formatNumber(kpi.missingPct)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <div className="grid gap-5 xl:grid-cols-2">
          {analysis.kpis.temporal ? (
            <ReportSection
              title="Análise temporal"
              paragraphs={[
                `Colunas usadas: ${analysis.kpis.temporal.dateColumn} + ${analysis.kpis.temporal.numericColumn}.`,
                `Melhor período: ${analysis.kpis.temporal.bestPeriod}. Pior período: ${analysis.kpis.temporal.worstPeriod}.`,
                `Crescimento percentual: ${formatNumber(analysis.kpis.temporal.growthPct)}%. Tendência simples: ${analysis.kpis.temporal.trend}.`
              ]}
            />
          ) : null}
          {analysis.kpis.category ? (
            <ReportSection
              title="Ranking por categoria"
              paragraphs={[
                `Categoria mais frequente: ${analysis.kpis.category.mostFrequent}.`,
                `Maior valor acumulado: ${analysis.kpis.category.highestAccumulated}.`,
                `Top 5: ${analysis.kpis.category.topFive.map((entry) => `${entry.name} (${formatNumber(entry.value)})`).join(", ")}.`
              ]}
            />
          ) : null}
        </div>
      </div>
    );
  }

  function renderCharts() {
    if (!dataset || !analysis) return requireDataset();
    const visibleCharts = analysis.charts.filter((chart) => {
      if (chartTypeFilter === "all") return true;
      if (chartTypeFilter === "bars") return chart.type === "bar" || chart.type === "horizontalBar";
      return chart.type === chartTypeFilter;
    });

    if (analysis.charts.length === 0) {
      return (
        <EmptyState
          icon={PieChart}
          title="Nenhum gráfico pode ser gerado"
          description="A regra de gráficos precisa de data + número, categoria + número, categoria isolada ou duas colunas numéricas."
        />
      );
    }
    return (
      <div className="space-y-5">
        <section className="panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase text-app-muted">Exploracao visual</p>
              <h2 className="mt-2 text-xl font-semibold text-app-text">Graficos sugeridos pela estrutura da planilha</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-app-muted">
                Use os filtros para comparar visualizacoes geradas a partir de datas, categorias e campos numericos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                exportRowsToXlsx(activeDataset?.rows ?? dataset.rows, `treating_data_base_graficos_${dataset.id}.xlsx`, "Base graficos");
                showToast("success", "Base dos graficos exportada em XLSX.");
              }}
              className="inline-flex items-center gap-2 rounded-md bg-app-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
            >
              <Download aria-hidden="true" size={15} />
              Exportar base
            </button>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Graficos" value={analysis.charts.length} detail={`${visibleCharts.length} exibidos`} icon={BarChart3} />
            <MetricCard title="Linhas" value={activeDataset?.rows.length ?? dataset.rows.length} detail="Na visao filtrada" icon={Rows3} />
            <MetricCard title="Numericas" value={analysis.profile.numericColumns} detail="Campos para medidas" icon={Gauge} />
            <MetricCard title="Categorias" value={analysis.profile.categoricalColumns} detail="Campos para agrupamento" icon={PieChart} />
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {chartFilterOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setChartTypeFilter(option.id)}
                className={`rounded-md border px-3 py-2 text-sm transition ${
                  chartTypeFilter === option.id
                    ? "border-app-accent bg-app-accent text-black"
                    : "border-app-border text-app-text hover:border-app-accent hover:text-app-accent"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {visibleCharts.length > 0 ? (
          <div className="grid gap-5 xl:grid-cols-2">
            {visibleCharts.map((chart) => (
              <ChartCard key={chart.id} chart={chart} onExportData={exportChartData} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FilterX}
            title="Nenhum grafico neste filtro"
            description="Troque o tipo selecionado para ver outras visualizacoes sugeridas."
            actionLabel="Mostrar todos"
            onAction={() => setChartTypeFilter("all")}
          />
        )}
      </div>
    );
  }

  function renderReport() {
    if (!dataset || !analysis || !activeDataset) return requireDataset();
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              exportReportPdf(activeDataset, analysis, filters);
              showToast("success", "Relatório exportado em PDF.");
            }}
            className="inline-flex items-center gap-2 rounded-md bg-app-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
          >
            <Download aria-hidden="true" size={15} />
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={() => {
              exportAnalysisSummaryCsv(activeDataset, analysis);
              showToast("success", "Resumo exportado em CSV.");
            }}
            className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <Download aria-hidden="true" size={15} />
            Exportar resumo CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportRowsToCsv(activeDataset.rows, `treating_data_dados_filtrados_${activeDataset.id}.csv`);
              showToast("success", "Dados filtrados exportados em CSV.");
            }}
            className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <Download aria-hidden="true" size={15} />
            Exportar filtrados CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportRowsToXlsx(activeDataset.rows, `treating_data_dados_analisados_${activeDataset.id}.xlsx`, "Dados analisados");
              showToast("success", "Dados analisados exportados em XLSX.");
            }}
            className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <Download aria-hidden="true" size={15} />
            Exportar dados XLSX
          </button>
        </div>
        <ReportSection title="Relatório técnico" paragraphs={analysis.report} />
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="Score" value={`${analysis.profile.qualityScore}/100`} icon={Sparkles} />
          <MetricCard title="Problemas" value={analysis.issues.length} icon={AlertTriangle} tone={analysis.issues.length > 0 ? "warning" : "success"} />
          <MetricCard title="KPIs" value={analysis.kpis.numeric.length} icon={Gauge} />
          <MetricCard title="Gráficos" value={analysis.charts.length} icon={BarChart3} />
        </section>
      </div>
    );
  }

  function renderCompare() {
    return (
      <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-2">
          <UploadDropzone
            label="Upload da Planilha A"
            compact
            onDatasetReady={(nextDataset) => {
              setCompareA(nextDataset);
              showToast("success", "Planilha A carregada.");
            }}
            onError={(message) => showToast("error", message)}
          />
          <UploadDropzone
            label="Upload da Planilha B"
            compact
            onDatasetReady={(nextDataset) => {
              setCompareB(nextDataset);
              showToast("success", "Planilha B carregada.");
            }}
            onError={(message) => showToast("error", message)}
          />
        </div>

        {compareA && compareB ? (
          <section className="surface p-4">
            <label className="block max-w-md">
              <span className="text-xs font-medium uppercase text-app-muted">Coluna-chave para comparação</span>
              <select
                value={compareKey}
                onChange={(event) => setCompareKey(event.target.value)}
                className="mt-2 h-10 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-app-text"
              >
                <option value="">Comparar por assinatura da linha</option>
                {compareCommonColumns.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
            </label>
          </section>
        ) : null}

        {comparison ? (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard title="Linhas na Planilha A" value={comparison.rowsA} icon={Rows3} />
              <MetricCard title="Linhas na Planilha B" value={comparison.rowsB} icon={Rows3} />
              <MetricCard title="Novos registros" value={comparison.newRecords} icon={CheckCircle2} tone="success" />
              <MetricCard title="Registros removidos" value={comparison.removedRecords} icon={Trash2} tone="warning" />
              <MetricCard title="Alterados" value={comparison.changedRecords} icon={AlertTriangle} />
              <MetricCard title="Colunas em comum" value={comparison.commonColumns.length} icon={Layers} />
              <MetricCard title="Colunas diferentes" value={comparison.onlyAColumns.length + comparison.onlyBColumns.length} icon={GitCompareArrows} />
              <MetricCard title="Variação de linhas" value={comparison.rowDifference} icon={BarChart3} />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportComparisonPdf(comparison);
                  showToast("success", "Comparação exportada em PDF.");
                }}
                className="inline-flex items-center gap-2 rounded-md bg-app-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover"
              >
                <Download aria-hidden="true" size={15} />
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  exportComparisonCsv(comparison);
                  showToast("success", "Comparação exportada em CSV.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportComparisonXlsx(comparison);
                  showToast("success", "Comparação exportada em XLSX.");
                }}
                className="inline-flex items-center gap-2 rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                <Download aria-hidden="true" size={15} />
                Exportar XLSX
              </button>
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              {comparison.charts.map((chart) => (
                <ChartCard key={chart.id} chart={chart} onExportData={exportChartData} />
              ))}
            </div>

            <ReportSection title="Relatório lógico de comparação" paragraphs={comparison.report} />

            {comparison.numericMetrics.length > 0 ? (
              <DataTable
                title="Comparação de valores numéricos"
                rows={comparison.numericMetrics.map((metric) => ({
                  coluna: metric.column,
                  soma_a: metric.sumA,
                  soma_b: metric.sumB,
                  diferenca_absoluta: metric.absoluteDiff,
                  diferenca_percentual: `${formatNumber(metric.percentageDiff)}%`
                }))}
                columns={["coluna", "soma_a", "soma_b", "diferenca_absoluta", "diferenca_percentual"]}
              />
            ) : null}

            {comparison.changes.length > 0 ? (
              <DataTable title="Tabela de diferenças" rows={comparison.changes} columns={Object.keys(comparison.changes[0])} />
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="Nenhuma diferença de registros detalhada"
                description="Use uma coluna-chave em comum para identificar registros novos, removidos e alterados com mais precisão."
              />
            )}
          </div>
        ) : (
          <EmptyState
            icon={GitCompareArrows}
            title="Carregue duas planilhas"
            description="A comparação será gerada assim que as duas bases forem processadas."
          />
        )}
      </div>
    );
  }

  function renderGuide() {
    const steps = [
      "Envie uma planilha CSV ou XLSX.",
      "Confira a prévia dos dados.",
      "Veja o perfil automático de colunas.",
      "Analise problemas detectados por regras.",
      "Aplique limpezas quando necessário.",
      "Consulte indicadores e gráficos.",
      "Use filtros globais para recalcular as abas.",
      "Exporte relatório, dados limpos ou comparação."
    ];

    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <article key={step} className="panel p-5">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-app-border text-app-accent">
              {index + 1}
            </span>
            <h3 className="mt-4 text-base font-semibold text-app-text">{step}</h3>
            <p className="mt-2 text-sm text-app-muted">
              Etapa objetiva do fluxo de análise. Cada tela recalcula resultados com lógica, estatística e validações.
            </p>
          </article>
        ))}
      </div>
    );
  }

  function renderHistory() {
    if (history.length === 0) {
      return (
        <EmptyState
          icon={History}
          title="Nenhum histórico existe"
          description="As análises processadas nesta sessão aparecerão aqui com score, linhas, colunas e ações."
        />
      );
    }

    return (
      <div className="space-y-3">
        {history.map((entry) => (
          <article key={entry.id} className="panel flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="font-semibold text-app-text">{entry.name}</h3>
              <p className="mt-1 text-sm text-app-muted">
                {new Date(entry.createdAt).toLocaleString("pt-BR")} · {entry.rows} linhas · {entry.columns} colunas · Score {entry.qualityScore}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!entry.dataset) {
                    showToast("error", "Este item foi salvo apenas como resumo. Reenvie o arquivo para abrir.");
                    return;
                  }
                  setDataset(entry.dataset);
                  setActiveView("overview");
                  showToast("success", "Análise aberta.");
                }}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                Abrir
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!entry.dataset) {
                    showToast("error", "Dados completos indisponíveis para exportação.");
                    return;
                  }
                  const entryAnalysis = analyzeDataset(entry.dataset);
                  exportReportPdf(entry.dataset, entryAnalysis, defaultFilters);
                }}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
              >
                Exportar relatório
              </button>
              <button
                type="button"
                onClick={() => setHistory((current) => current.filter((item) => item.id !== entry.id))}
                className="rounded-md border border-app-border px-3 py-2 text-sm text-app-error transition hover:border-app-error"
              >
                Excluir
              </button>
            </div>
          </article>
        ))}
      </div>
    );
  }
}

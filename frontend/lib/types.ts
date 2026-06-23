export type CellValue = string | number | boolean | Date | null;
export type DataRow = Record<string, CellValue>;

export type ColumnType =
  | "number"
  | "currency"
  | "percent"
  | "date"
  | "boolean"
  | "email"
  | "phone"
  | "cpf"
  | "cnpj"
  | "cpf_cnpj"
  | "status"
  | "identifier"
  | "category"
  | "text"
  | "empty";

export type Severity = "Baixa" | "Media" | "Alta" | "Critica";

export interface Dataset {
  id: string;
  name: string;
  size: number;
  createdAt: string;
  rows: DataRow[];
  columns: string[];
}

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  nullCount: number;
  uniqueCount: number;
  predominantType: string;
  issues: string[];
  score: number;
  inconsistentCount: number;
}

export interface DataIssue {
  id: string;
  title: string;
  severity: Severity;
  column: string;
  occurrences: number;
  suggestion: string;
  sampleRows: DataRow[];
}

export interface SheetProfile {
  totalRows: number;
  totalColumns: number;
  numericColumns: number;
  currencyColumns: number;
  percentColumns: number;
  booleanColumns: number;
  textColumns: number;
  dateColumns: number;
  categoricalColumns: number;
  emptyValues: number;
  duplicateRows: number;
  completeness: number;
  qualityScore: number;
  qualityLabel: string;
}

export interface NumericKpi {
  column: string;
  sum: number;
  average: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
  range: number;
  count: number;
  missingPct: number;
  uniquePct: number;
}

export interface TemporalKpi {
  dateColumn: string;
  numericColumn: string;
  bestPeriod: string;
  worstPeriod: string;
  growthPct: number;
  trend: string;
  data: Array<{ period: string; value: number }>;
}

export interface CategoryKpi {
  categoryColumn: string;
  numericColumn: string;
  mostFrequent: string;
  highestAccumulated: string;
  topFive: Array<{ name: string; value: number; share: number }>;
  bottomFive: Array<{ name: string; value: number; share: number }>;
}

export interface KpiResult {
  numeric: NumericKpi[];
  temporal?: TemporalKpi;
  category?: CategoryKpi;
}

export type ChartType =
  | "line"
  | "bar"
  | "donut"
  | "histogram"
  | "scatter"
  | "horizontalBar";

export interface ChartSpec {
  id: string;
  type: ChartType;
  title: string;
  description: string;
  data: Array<Record<string, string | number>>;
  xKey: string;
  yKey?: string;
  secondaryKey?: string;
}

export interface AnalysisResult {
  profile: SheetProfile;
  columns: ColumnProfile[];
  issues: DataIssue[];
  kpis: KpiResult;
  charts: ChartSpec[];
  report: string[];
}

export interface GlobalFilterState {
  dateColumn: string;
  dateFrom: string;
  dateTo: string;
  categoryColumn: string;
  categoryValue: string;
  numberColumn: string;
  numberMode: "none" | "gt" | "lt" | "between" | "zero" | "negative";
  numberMin: string;
  numberMax: string;
}

export interface CleaningOptions {
  removeDuplicates: boolean;
  trimText: boolean;
  standardizeColumns: boolean;
  removeEmptyRows: boolean;
  fillStrategy: "keep" | "zero" | "mean" | "median" | "text";
  fillText: string;
}

export interface CleaningImpact {
  action: string;
  impact: string;
  before: number;
  after: number;
}

export interface CleaningResult {
  dataset: Dataset;
  log: string[];
  impacts: CleaningImpact[];
}

export interface HistoryEntry {
  id: string;
  name: string;
  createdAt: string;
  rows: number;
  columns: number;
  qualityScore: number;
  status: string;
  dataset?: Dataset;
}

export interface ComparisonNumericMetric {
  column: string;
  sumA: number;
  sumB: number;
  absoluteDiff: number;
  percentageDiff: number;
}

export interface ComparisonResult {
  id: string;
  rowsA: number;
  rowsB: number;
  rowDifference: number;
  newRecords: number;
  removedRecords: number;
  changedRecords: number;
  commonColumns: string[];
  onlyAColumns: string[];
  onlyBColumns: string[];
  keyColumn: string;
  numericMetrics: ComparisonNumericMetric[];
  changes: DataRow[];
  charts: ChartSpec[];
  report: string[];
}

import * as XLSX from "xlsx";
import {
  AnalysisResult,
  CellValue,
  ChartSpec,
  CleaningImpact,
  CleaningOptions,
  CleaningResult,
  ColumnProfile,
  ColumnType,
  ComparisonResult,
  DataIssue,
  DataRow,
  Dataset,
  GlobalFilterState,
  KpiResult,
  NumericKpi,
  Severity
} from "./types";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export const defaultFilters: GlobalFilterState = {
  dateColumn: "",
  dateFrom: "",
  dateTo: "",
  categoryColumn: "",
  categoryValue: "",
  numberColumn: "",
  numberMode: "none",
  numberMin: "",
  numberMax: ""
};

export const defaultCleaningOptions: CleaningOptions = {
  removeDuplicates: true,
  trimText: true,
  standardizeColumns: true,
  removeEmptyRows: true,
  fillStrategy: "keep",
  fillText: "N/A"
};

export function isBlank(value: CellValue | unknown): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatNumber(value: number, digits = 2): string {
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: value % 1 === 0 ? 0 : Math.min(2, digits)
  }).format(Number.isFinite(value) ? value : 0);
}

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export async function readSpreadsheet(file: File): Promise<Dataset> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !["csv", "xlsx"].includes(extension)) {
    throw new Error("Formato inválido. Envie um arquivo CSV ou XLSX.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Arquivo acima do limite de 10 MB para o MVP.");
  }

  let workbook: XLSX.WorkBook;
  if (extension === "csv") {
    const text = stripBom(await file.text());
    workbook = XLSX.read(text, {
      type: "string",
      raw: true,
      FS: detectCsvDelimiter(text)
    });
  } else {
    workbook = XLSX.read(await file.arrayBuffer(), {
      type: "array",
      cellDates: true,
      raw: true
    });
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("A planilha não possui abas válidas.");
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(
    workbook.Sheets[firstSheetName],
    {
      header: 1,
      defval: null,
      blankrows: false,
      raw: true
    }
  );

  if (matrix.length < 2) {
    throw new Error("A planilha precisa ter cabeçalho e pelo menos uma linha de dados.");
  }

  const columns = normalizeHeaders(matrix[0] ?? []);
  const rows = matrix
    .slice(1)
    .map((line) => {
      const row: DataRow = {};
      columns.forEach((column, index) => {
        row[column] = coerceCellValue(line[index]);
      });
      return row;
    })
    .filter((row) => columns.some((column) => !isBlank(row[column])));

  if (rows.length === 0) {
    throw new Error("Nenhuma linha com dados foi encontrada.");
  }

  return {
    id: createId("file"),
    name: file.name,
    size: file.size,
    createdAt: new Date().toISOString(),
    rows,
    columns
  };
}

function normalizeHeaders(headerRow: unknown[]): string[] {
  const seen = new Map<string, number>();
  return headerRow.map((value, index) => {
    const raw = cleanText(String(value ?? "")) || `coluna_${index + 1}`;
    const base = raw.replace(/\s+/g, " ");
    const key = stripDiacritics(base).toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function coerceCellValue(value: unknown): CellValue {
  if (value instanceof Date) return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value;
  if (value === null || value === undefined) return null;
  const text = cleanText(String(value));
  return text === "" ? null : text;
}

function stripBom(value: string): string {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

function detectCsvDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 10);
  const candidates = [";", ",", "\t", "|"];
  const scores = candidates.map((delimiter) => {
    const counts = sample.map((line) => splitCsvLine(line, delimiter).length);
    const average = counts.reduce((total, count) => total + count, 0) / Math.max(counts.length, 1);
    const consistent = new Set(counts.filter((count) => count > 1)).size <= 1 ? 1 : 0;
    return { delimiter, score: average + consistent };
  });
  return scores.sort((a, b) => b.score - a.score)[0]?.delimiter ?? ";";
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

export function analyzeDataset(dataset: Dataset): AnalysisResult {
  const columns = buildColumnProfiles(dataset.rows, dataset.columns);
  const duplicateRows = countDuplicateRows(dataset.rows, dataset.columns);
  const emptyValues = dataset.rows.reduce(
    (total, row) =>
      total + dataset.columns.filter((column) => isBlank(row[column])).length,
    0
  );

  const issues = detectIssues(dataset.rows, dataset.columns, columns, duplicateRows);
  const totalCells = Math.max(dataset.rows.length * dataset.columns.length, 1);
  const missingRatio = emptyValues / totalCells;
  const duplicateRatio = duplicateRows / Math.max(dataset.rows.length, 1);
  const invalidValues = issues
    .filter((issue) =>
      ["E-mails inválidos", "Telefones inválidos", "CPFs inválidos", "CNPJs inválidos", "Datas inválidas"].includes(issue.title)
    )
    .reduce((total, issue) => total + issue.occurrences, 0);
  const outlierValues = issues
    .filter((issue) => issue.title === "Valores extremos")
    .reduce((total, issue) => total + issue.occurrences, 0);
  const inconsistentValues = columns.reduce((total, column) => total + column.inconsistentCount, 0);
  const invalidRatio = invalidValues / totalCells;
  const outlierRatio = outlierValues / totalCells;
  const inconsistentTypeRatio = inconsistentValues / totalCells;
  const qualityScore = clamp(
    Math.round(
      100 -
        missingRatio * 35 -
        duplicateRatio * 20 -
        invalidRatio * 25 -
        outlierRatio * 10 -
        inconsistentTypeRatio * 10
    ),
    0,
    100
  );

  const profile = {
    totalRows: dataset.rows.length,
    totalColumns: dataset.columns.length,
    numericColumns: columns.filter((column) => column.type === "number").length,
    currencyColumns: columns.filter((column) => column.type === "currency").length,
    percentColumns: columns.filter((column) => column.type === "percent").length,
    booleanColumns: columns.filter((column) => column.type === "boolean").length,
    textColumns: columns.filter((column) => column.type === "text").length,
    dateColumns: columns.filter((column) => column.type === "date").length,
    categoricalColumns: columns.filter((column) => ["category", "status"].includes(column.type)).length,
    emptyValues,
    duplicateRows,
    completeness: Math.round((100 - missingRatio * 100) * 10) / 10,
    qualityScore,
    qualityLabel: classifyQuality(qualityScore)
  };

  const kpis = calculateKpis(dataset.rows, columns);
  const charts = suggestCharts(dataset.rows, columns, kpis);
  const report = buildReport(dataset, profile, issues, kpis);

  return {
    profile,
    columns,
    issues,
    kpis,
    charts,
    report
  };
}

function buildColumnProfiles(rows: DataRow[], columns: string[]): ColumnProfile[] {
  return columns.map((name) => {
    const values = rows.map((row) => row[name]);
    const nonBlankValues = values.filter((value) => !isBlank(value));
    const type = inferColumnType(name, nonBlankValues);
    const nullCount = values.length - nonBlankValues.length;
    const uniqueCount = new Set(nonBlankValues.map((value) => normalizedValue(value))).size;
    const invalidCount = countInvalidValues(type, nonBlankValues);
    const missingPct = (nullCount / Math.max(values.length, 1)) * 100;
    const invalidPct = (invalidCount / Math.max(nonBlankValues.length, 1)) * 100;
    const issues: string[] = [];

    if (nullCount > 0) issues.push("Valores ausentes");
    if (missingPct >= 30) issues.push("Alta ausência");
    if (invalidCount > 0) issues.push("Valores fora do padrão");
    if (hasExtraSpaces(nonBlankValues)) issues.push("Espaços extras");
    if (hasCaseVariants(nonBlankValues)) issues.push("Categorias com variação de escrita");

    return {
      name,
      type,
      nullCount,
      uniqueCount,
      predominantType: columnTypeLabel(type),
      issues,
      score: clamp(Math.round(100 - missingPct * 0.45 - invalidPct * 0.4), 0, 100),
      inconsistentCount: invalidCount
    };
  });
}

function inferColumnType(name: string, values: CellValue[]): ColumnType {
  if (values.length === 0) return "empty";

  const lowerName = stripDiacritics(name).toLowerCase();
  const numberRatio = ratio(values, (value) => toNumber(value) !== null);
  const currencyRatio = ratio(values, (value) => toCurrency(value) !== null);
  const percentRatio = ratio(values, (value) => toPercent(value) !== null);
  const dateRatio = ratio(values, (value) => parseDateValue(value) !== null);
  const booleanRatio = ratio(values, (value) => toBoolean(value) !== null);
  const emailRatio = ratio(values, (value) => isValidEmail(String(value ?? "")));
  const phoneRatio = ratio(values, (value) => isValidPhone(String(value ?? "")));
  const cpfRatio = ratio(values, (value) => isValidCpf(String(value ?? "")));
  const cnpjRatio = ratio(values, (value) => isValidCnpj(String(value ?? "")));
  const uniqueCount = new Set(values.map((value) => normalizedValue(value))).size;
  const categoryLimit = Math.max(2, Math.min(30, Math.ceil(values.length * 0.25)));
  const textValues = values.map((value) => String(value ?? "").trim()).filter(Boolean);
  const statusRatio = ratio(values, (value) => isStatusValue(String(value ?? "")));
  const identifierRatio = ratio(values, (value) => isIdentifierValue(String(value ?? "")));

  if (emailRatio >= 0.7 || (lowerName.includes("email") && emailRatio >= 0.5)) return "email";
  if (cpfRatio >= 0.7 || (lowerName.includes("cpf") && cpfRatio >= 0.5)) return "cpf";
  if (cnpjRatio >= 0.7 || (lowerName.includes("cnpj") && cnpjRatio >= 0.5)) return "cnpj";
  if (phoneRatio >= 0.75 || ((lowerName.includes("telefone") || lowerName.includes("celular")) && phoneRatio >= 0.5)) {
    return "phone";
  }
  if (currencyRatio >= 0.8 || ((lowerName.includes("valor") || lowerName.includes("preco") || lowerName.includes("receita")) && currencyRatio >= 0.6)) return "currency";
  if (percentRatio >= 0.8 || ((lowerName.includes("percent") || lowerName.includes("margem") || lowerName.includes("taxa")) && percentRatio >= 0.6)) return "percent";
  if (booleanRatio >= 0.8) return "boolean";
  if (identifierRatio >= 0.8 || ((lowerName === "id" || lowerName.includes("_id") || lowerName.includes("codigo") || lowerName.includes("cliente")) && uniqueCount / Math.max(values.length, 1) >= 0.8)) return "identifier";
  if (numberRatio >= 0.8) return "number";
  if (dateRatio >= 0.8) return "date";
  if (statusRatio >= 0.7 || (lowerName.includes("status") && uniqueCount <= Math.max(10, categoryLimit))) return "status";
  if (uniqueCount <= categoryLimit) return "category";
  if (textValues.length > 0 && uniqueCount === textValues.length && textValues.length >= 10 && averageTextLength(textValues) <= 32) return "identifier";
  return "text";
}

function detectIssues(
  rows: DataRow[],
  columns: string[],
  profiles: ColumnProfile[],
  duplicateRows: number
): DataIssue[] {
  const issues: DataIssue[] = [];

  if (duplicateRows > 0) {
    issues.push(createIssue("Linhas duplicadas", "Alta", "Todas", duplicateRows, rows, columns));
  }

  profiles.forEach((profile) => {
    const values = rows.map((row) => row[profile.name]);
    const nonBlankRows = rows.filter((row) => !isBlank(row[profile.name]));
    const nullRows = rows.filter((row) => isBlank(row[profile.name]));
    const missingPct = (profile.nullCount / Math.max(rows.length, 1)) * 100;

    if (profile.nullCount > 0) {
      issues.push(
        createIssue(
          "Valores vazios",
          missingPct >= 30 ? "Alta" : "Media",
          profile.name,
          profile.nullCount,
          nullRows,
          columns
        )
      );
    }

    if (missingPct >= 30) {
      issues.push(
        createIssue(
          "Coluna com muitos dados ausentes",
          "Alta",
          profile.name,
          profile.nullCount,
          nullRows,
          columns
        )
      );
    }

    if (profile.type === "email") {
      const invalid = nonBlankRows.filter((row) => !isValidEmail(String(row[profile.name] ?? "")));
      if (invalid.length > 0) {
        issues.push(createIssue("E-mails inválidos", "Media", profile.name, invalid.length, invalid, columns));
      }
    }

    if (profile.type === "phone") {
      const invalid = nonBlankRows.filter((row) => !isValidPhone(String(row[profile.name] ?? "")));
      if (invalid.length > 0) {
        issues.push(createIssue("Telefones inválidos", "Media", profile.name, invalid.length, invalid, columns));
      }
    }

    if (profile.type === "cpf") {
      const invalid = nonBlankRows.filter((row) => !isValidCpf(String(row[profile.name] ?? "")));
      if (invalid.length > 0) {
        issues.push(createIssue("CPFs inválidos", "Alta", profile.name, invalid.length, invalid, columns));
      }
    }

    if (profile.type === "cnpj") {
      const invalid = nonBlankRows.filter((row) => !isValidCnpj(String(row[profile.name] ?? "")));
      if (invalid.length > 0) {
        issues.push(createIssue("CNPJs inválidos", "Alta", profile.name, invalid.length, invalid, columns));
      }
    }

    if (profile.type === "date") {
      const invalid = nonBlankRows.filter((row) => parseDateValue(row[profile.name]) === null);
      if (invalid.length > 0) {
        issues.push(createIssue("Datas inválidas", "Media", profile.name, invalid.length, invalid, columns));
      }
    }

    if (isQuantitativeType(profile.type)) {
      const numericRows = rows
        .map((row) => ({ row, value: toNumber(row[profile.name]) }))
        .filter((entry): entry is { row: DataRow; value: number } => entry.value !== null);
      const negatives = numericRows.filter((entry) => entry.value < 0).map((entry) => entry.row);
      if (negatives.length > 0) {
        issues.push(
          createIssue("Valores numéricos negativos suspeitos", "Media", profile.name, negatives.length, negatives, columns)
        );
      }

      const valuesOnly = numericRows.map((entry) => entry.value);
      const mean = average(valuesOnly);
      const sd = standardDeviation(valuesOnly);
      if (sd > 0) {
        const outliers = numericRows
          .filter((entry) => Math.abs(entry.value - mean) > 2 * sd)
          .map((entry) => entry.row);
        if (outliers.length > 0) {
          issues.push(createIssue("Valores extremos", "Alta", profile.name, outliers.length, outliers, columns));
        }
      }
    }

    if (["text", "category", "status", "email", "phone", "cpf", "cnpj", "cpf_cnpj", "identifier"].includes(profile.type)) {
      const extraSpaces = rows.filter((row) => {
        const value = row[profile.name];
        return typeof value === "string" && value !== value.trim();
      });
      if (extraSpaces.length > 0) {
        issues.push(createIssue("Espaços extras em textos", "Baixa", profile.name, extraSpaces.length, extraSpaces, columns));
      }

      const variants = countCaseVariantRows(values);
      if (variants > 0) {
        issues.push(
          createIssue("Categorias duplicadas por escrita diferente", "Baixa", profile.name, variants, rows, columns)
        );
      }
    }
  });

  return issues;
}

function createIssue(
  title: string,
  severity: Severity,
  column: string,
  occurrences: number,
  sampleRows: DataRow[],
  columns: string[]
): DataIssue {
  return {
    id: createId("issue"),
    title,
    severity,
    column,
    occurrences,
    suggestion: issueSuggestion(title),
    sampleRows: sampleRows.slice(0, 20).map((row) => projectRow(row, columns))
  };
}

function issueSuggestion(title: string): string {
  const suggestions: Record<string, string> = {
    "Linhas duplicadas": "Remover registros com todos os campos repetidos antes de exportar a base limpa.",
    "Valores vazios": "Preencher valores ausentes com regra definida ou manter vazio quando a ausência for esperada.",
    "Coluna com muitos dados ausentes": "Revisar a origem da coluna ou removê-la se não for útil para análise.",
    "E-mails inválidos": "Corrigir valores que não seguem o formato nome@dominio.com.",
    "Telefones inválidos": "Padronizar telefones para 10 ou 11 dígitos numéricos.",
    "CPFs inválidos": "Validar dígitos verificadores e remover caracteres incorretos.",
    "CNPJs inválidos": "Validar dígitos verificadores e remover caracteres incorretos.",
    "Datas inválidas": "Converter datas para um formato consistente antes de agrupar por período.",
    "Valores numéricos negativos suspeitos": "Confirmar se números negativos são permitidos para esta métrica.",
    "Valores extremos": "Revisar registros acima ou abaixo de 2 desvios padrão da média.",
    "Espaços extras em textos": "Remover espaços no início, fim e duplicados no meio do texto.",
    "Categorias duplicadas por escrita diferente": "Padronizar capitalização e escrita das categorias."
  };
  return suggestions[title] ?? "Revisar registros afetados com uma regra definida.";
}

function projectRow(row: DataRow, columns: string[]): DataRow {
  return columns.slice(0, 12).reduce<DataRow>((result, column) => {
    result[column] = row[column];
    return result;
  }, {});
}

export function calculateKpis(rows: DataRow[], profiles: ColumnProfile[]): KpiResult {
  const numericProfiles = profiles.filter((profile) => isQuantitativeType(profile.type));
  const dateProfile = profiles.find((profile) => profile.type === "date");
  const categoryProfile = profiles.find((profile) => profile.type === "category");
  const numeric = numericProfiles.map((profile) => calculateNumericKpi(rows, profile.name));
  const firstNumeric = numericProfiles[0];
  const result: KpiResult = { numeric };

  if (dateProfile && firstNumeric) {
    const grouped = groupByMonth(rows, dateProfile.name, firstNumeric.name);
    if (grouped.length > 0) {
      const values = grouped.map((entry) => entry.value);
      const first = values[0] ?? 0;
      const last = values[values.length - 1] ?? 0;
      const best = grouped.reduce((winner, entry) => (entry.value > winner.value ? entry : winner), grouped[0]);
      const worst = grouped.reduce((winner, entry) => (entry.value < winner.value ? entry : winner), grouped[0]);
      result.temporal = {
        dateColumn: dateProfile.name,
        numericColumn: firstNumeric.name,
        bestPeriod: best.period,
        worstPeriod: worst.period,
        growthPct: first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100,
        trend: last >= first ? "Alta" : "Queda",
        data: grouped
      };
    }
  }

  if (categoryProfile && firstNumeric) {
    const grouped = groupCategory(rows, categoryProfile.name, firstNumeric.name);
    if (grouped.length > 0) {
      const total = grouped.reduce((sum, entry) => sum + entry.value, 0);
      const sorted = [...grouped].sort((a, b) => b.value - a.value);
      const frequency = categoryFrequency(rows, categoryProfile.name);
      result.category = {
        categoryColumn: categoryProfile.name,
        numericColumn: firstNumeric.name,
        mostFrequent: frequency[0]?.name ?? "-",
        highestAccumulated: sorted[0]?.name ?? "-",
        topFive: sorted.slice(0, 5).map((entry) => ({
          ...entry,
          share: total === 0 ? 0 : (entry.value / total) * 100
        })),
        bottomFive: sorted.slice(-5).reverse().map((entry) => ({
          ...entry,
          share: total === 0 ? 0 : (entry.value / total) * 100
        }))
      };
    }
  }

  return result;
}

function calculateNumericKpi(rows: DataRow[], column: string): NumericKpi {
  const values = rows
    .map((row) => toNumber(row[column]))
    .filter((value): value is number => value !== null);
  const allValues = rows.map((row) => row[column]);
  const unique = new Set(values.map((value) => String(value))).size;

  return {
    column,
    sum: sum(values),
    average: average(values),
    median: median(values),
    min: values.length > 0 ? Math.min(...values) : 0,
    max: values.length > 0 ? Math.max(...values) : 0,
    stdDev: standardDeviation(values),
    range: values.length > 0 ? Math.max(...values) - Math.min(...values) : 0,
    count: values.length,
    missingPct: (allValues.filter(isBlank).length / Math.max(allValues.length, 1)) * 100,
    uniquePct: (unique / Math.max(values.length, 1)) * 100
  };
}

export function suggestCharts(rows: DataRow[], profiles: ColumnProfile[], kpis: KpiResult): ChartSpec[] {
  const charts: ChartSpec[] = [];
  const numericColumns = profiles.filter((profile) => isQuantitativeType(profile.type));
  const categoryColumn = profiles.find((profile) => profile.type === "category");

  if (kpis.temporal) {
    charts.push({
      id: "chart_temporal",
      type: "line",
      title: `Evolução de ${kpis.temporal.numericColumn}`,
      description: `Total por mês usando ${kpis.temporal.dateColumn}.`,
      data: kpis.temporal.data,
      xKey: "period",
      yKey: "value"
    });
  }

  if (kpis.category) {
    charts.push({
      id: "chart_category_sum",
      type: "bar",
      title: `Ranking por ${kpis.category.categoryColumn}`,
      description: `Top categorias por ${kpis.category.numericColumn}.`,
      data: kpis.category.topFive.map((entry) => ({ name: entry.name, value: entry.value })),
      xKey: "name",
      yKey: "value"
    });
  }

  if (categoryColumn) {
    charts.push({
      id: "chart_category_count",
      type: "donut",
      title: `Distribuição de ${categoryColumn.name}`,
      description: "Participação por frequência de categoria.",
      data: categoryFrequency(rows, categoryColumn.name).slice(0, 6),
      xKey: "name",
      yKey: "value"
    });
  }

  if (numericColumns[0]) {
    charts.push({
      id: "chart_histogram",
      type: "histogram",
      title: `Distribuição de ${numericColumns[0].name}`,
      description: "Histograma em faixas automáticas.",
      data: histogram(rows, numericColumns[0].name),
      xKey: "range",
      yKey: "value"
    });
  }

  if (numericColumns.length >= 2) {
    charts.push({
      id: "chart_scatter",
      type: "scatter",
      title: `${numericColumns[0].name} x ${numericColumns[1].name}`,
      description: "Dispersão entre duas colunas numéricas.",
      data: rows
        .map((row) => ({
          x: toNumber(row[numericColumns[0].name]) ?? 0,
          y: toNumber(row[numericColumns[1].name]) ?? 0
        }))
        .slice(0, 400),
      xKey: "x",
      yKey: "y"
    });
  }

  return charts.slice(0, 6);
}

export function applyGlobalFilters(rows: DataRow[], filters: GlobalFilterState): DataRow[] {
  return rows.filter((row) => {
    if (filters.dateColumn) {
      const parsed = parseDateValue(row[filters.dateColumn]);
      if (!parsed) return false;
      if (filters.dateFrom && parsed < new Date(`${filters.dateFrom}T00:00:00`)) return false;
      if (filters.dateTo && parsed > new Date(`${filters.dateTo}T23:59:59`)) return false;
    }

    if (filters.categoryColumn && filters.categoryValue) {
      if (String(row[filters.categoryColumn] ?? "") !== filters.categoryValue) return false;
    }

    if (filters.numberColumn && filters.numberMode !== "none") {
      const value = toNumber(row[filters.numberColumn]);
      if (value === null) return false;
      const min = toNumber(filters.numberMin);
      const max = toNumber(filters.numberMax);
      if (filters.numberMode === "gt" && min !== null && value <= min) return false;
      if (filters.numberMode === "lt" && max !== null && value >= max) return false;
      if (filters.numberMode === "between") {
        if (min !== null && value < min) return false;
        if (max !== null && value > max) return false;
      }
      if (filters.numberMode === "zero" && value !== 0) return false;
      if (filters.numberMode === "negative" && value >= 0) return false;
    }

    return true;
  });
}

export function countActiveFilters(filters: GlobalFilterState): number {
  let count = 0;
  if (filters.dateColumn && (filters.dateFrom || filters.dateTo)) count += 1;
  if (filters.categoryColumn && filters.categoryValue) count += 1;
  if (filters.numberColumn && filters.numberMode !== "none") count += 1;
  return count;
}

export function previewCleaningImpact(dataset: Dataset, options: CleaningOptions): CleaningImpact[] {
  return cleanDataset(dataset, options, false).impacts;
}

export function cleanDataset(
  dataset: Dataset,
  options: CleaningOptions,
  updateId = true
): CleaningResult {
  let columns = [...dataset.columns];
  let rows = dataset.rows.map((row) => ({ ...row }));
  const impacts: CleaningImpact[] = [];
  const log: string[] = [];

  if (options.trimText) {
    rows = rows.map((row) => {
      const cleaned: DataRow = {};
      columns.forEach((column) => {
        const value = row[column];
        cleaned[column] = typeof value === "string" ? cleanText(value) : value;
      });
      return cleaned;
    });
    impacts.push({ action: "Remover espaços extras", impact: "Textos foram aparados e normalizados.", before: rows.length, after: rows.length });
    log.push("Espaços extras removidos de campos textuais.");
  }

  const detectedProfiles = buildColumnProfiles(rows, columns);
  let convertedCells = 0;
  rows = rows.map((row) => {
    const next = { ...row };
    detectedProfiles.forEach((profile) => {
      const value = next[profile.name];
      if (isBlank(value)) return;
      if (profile.type === "date") {
        const parsed = parseDateValue(value);
        if (parsed) {
          next[profile.name] = parsed;
          convertedCells += value instanceof Date ? 0 : 1;
        }
      }
      if (profile.type === "number" || profile.type === "currency") {
        const parsed = toNumber(value);
        if (parsed !== null) {
          next[profile.name] = parsed;
          convertedCells += typeof value === "number" ? 0 : 1;
        }
      }
      if (profile.type === "percent") {
        const parsed = toPercent(value) ?? toNumber(value);
        if (parsed !== null) {
          next[profile.name] = parsed;
          convertedCells += typeof value === "number" ? 0 : 1;
        }
      }
      if (profile.type === "boolean") {
        const parsed = toBoolean(value);
        if (parsed !== null) {
          next[profile.name] = parsed;
          convertedCells += typeof value === "boolean" ? 0 : 1;
        }
      }
    });
    return next;
  });
  if (convertedCells > 0) {
    impacts.push({ action: "Converter tipos", impact: `${convertedCells} células serão convertidas para tipos utilizáveis no Excel.`, before: rows.length, after: rows.length });
    log.push(`${convertedCells} células convertidas para data, número, percentual ou booleano.`);
  }

  if (options.removeEmptyRows) {
    const before = rows.length;
    rows = rows.filter((row) => columns.some((column) => !isBlank(row[column])));
    impacts.push({ action: "Remover linhas vazias", impact: `${before - rows.length} linhas vazias serão removidas.`, before, after: rows.length });
    if (before !== rows.length) log.push(`${before - rows.length} linhas completamente vazias removidas.`);
  }

  if (options.removeDuplicates) {
    const before = rows.length;
    const seen = new Set<string>();
    rows = rows.filter((row) => {
      const signature = rowSignature(row, columns);
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    impacts.push({ action: "Remover duplicados", impact: `${before - rows.length} linhas duplicadas serão removidas.`, before, after: rows.length });
    if (before !== rows.length) log.push(`${before - rows.length} linhas duplicadas removidas.`);
  }

  if (options.fillStrategy !== "keep") {
    const profiles = buildColumnProfiles(rows, columns);
    let filled = 0;
    rows = rows.map((row) => {
      const next = { ...row };
      profiles.forEach((profile) => {
        if (!isBlank(next[profile.name])) return;
        const values = rows
          .map((sourceRow) => toNumber(sourceRow[profile.name]))
          .filter((value): value is number => value !== null);
        if (options.fillStrategy === "zero") {
          next[profile.name] = profile.type === "number" ? 0 : "0";
          filled += 1;
        }
        if (options.fillStrategy === "mean" && isQuantitativeType(profile.type)) {
          next[profile.name] = average(values);
          filled += 1;
        }
        if (options.fillStrategy === "median" && isQuantitativeType(profile.type)) {
          next[profile.name] = median(values);
          filled += 1;
        }
        if (options.fillStrategy === "text") {
          next[profile.name] = options.fillText || "N/A";
          filled += 1;
        }
      });
      return next;
    });
    impacts.push({ action: "Substituir valores vazios", impact: `${filled} células vazias serão preenchidas.`, before: dataset.rows.length, after: rows.length });
    if (filled > 0) log.push(`${filled} valores vazios preenchidos com a estratégia selecionada.`);
  }

  if (options.standardizeColumns) {
    const newColumns = columns.map(standardizeColumnName);
    rows = rows.map((row) => {
      const next: DataRow = {};
      columns.forEach((column, index) => {
        next[newColumns[index]] = row[column];
      });
      return next;
    });
    columns = newColumns;
    impacts.push({ action: "Padronizar colunas", impact: "Cabeçalhos serão convertidos para snake_case.", before: dataset.columns.length, after: columns.length });
    log.push("Nomes de colunas padronizados para snake_case.");
  }

  return {
    dataset: {
      ...dataset,
      id: updateId ? createId("cleaned") : dataset.id,
      name: dataset.name.replace(/(\.csv|\.xlsx)$/i, "_limpa$1"),
      rows,
      columns,
      createdAt: new Date().toISOString()
    },
    log,
    impacts
  };
}

export function compareDatasets(datasetA: Dataset, datasetB: Dataset, keyColumn: string): ComparisonResult {
  const commonColumns = datasetA.columns.filter((column) => datasetB.columns.includes(column));
  const onlyAColumns = datasetA.columns.filter((column) => !datasetB.columns.includes(column));
  const onlyBColumns = datasetB.columns.filter((column) => !datasetA.columns.includes(column));
  const columnsForSignature = commonColumns.length > 0 ? commonColumns : datasetA.columns;
  let newRecords = Math.max(datasetB.rows.length - datasetA.rows.length, 0);
  let removedRecords = Math.max(datasetA.rows.length - datasetB.rows.length, 0);
  let changedRecords = 0;
  const changes: DataRow[] = [];

  if (keyColumn && commonColumns.includes(keyColumn)) {
    const groupsA = groupRowsByKey(datasetA.rows, keyColumn);
    const groupsB = groupRowsByKey(datasetB.rows, keyColumn);
    const allKeys = new Set([...groupsA.keys(), ...groupsB.keys()]);
    newRecords = 0;
    removedRecords = 0;
    changedRecords = 0;

    allKeys.forEach((key) => {
      const rowsA = groupsA.get(key) ?? [];
      const rowsB = groupsB.get(key) ?? [];
      if (rowsA.length === 0) {
        newRecords += rowsB.length;
        rowsB.forEach((row) => changes.push({ tipo: "Novo", chave: key, ...projectRow(row, commonColumns) }));
        return;
      }
      if (rowsB.length === 0) {
        removedRecords += rowsA.length;
        rowsA.forEach((row) => changes.push({ tipo: "Removido", chave: key, ...projectRow(row, commonColumns) }));
        return;
      }

      const diff = diffRowMultiset(rowsA, rowsB, commonColumns);
      const changed = Math.min(diff.removed.length, diff.added.length);
      changedRecords += changed;
      newRecords += diff.added.length - changed;
      removedRecords += diff.removed.length - changed;

      for (let index = 0; index < changed; index += 1) {
        const before = diff.removed[index]!;
        const after = diff.added[index]!;
        const changedColumns = commonColumns.filter(
          (column) => normalizedValue(before[column]) !== normalizedValue(after[column])
        );
        changes.push({
          tipo: "Alterado",
          chave: key,
          colunas_alteradas: changedColumns.join(", "),
          ...projectRow(after, commonColumns)
        });
      }

      diff.added.slice(changed).forEach((row) => changes.push({ tipo: "Novo", chave: key, ...projectRow(row, commonColumns) }));
      diff.removed.slice(changed).forEach((row) => changes.push({ tipo: "Removido", chave: key, ...projectRow(row, commonColumns) }));
    });
  } else if (commonColumns.length > 0) {
    const diff = diffRowMultiset(datasetA.rows, datasetB.rows, columnsForSignature);
    newRecords = diff.added.length;
    removedRecords = diff.removed.length;
  }

  const profilesA = buildColumnProfiles(datasetA.rows, datasetA.columns);
  const profilesB = buildColumnProfiles(datasetB.rows, datasetB.columns);
  const numericColumns = commonColumns.filter((column) => {
    return (
      isQuantitativeType(profilesA.find((profile) => profile.name === column)?.type) &&
      isQuantitativeType(profilesB.find((profile) => profile.name === column)?.type)
    );
  });

  const numericMetrics = numericColumns.map((column) => {
    const sumA = sum(datasetA.rows.map((row) => toNumber(row[column])).filter((value): value is number => value !== null));
    const sumB = sum(datasetB.rows.map((row) => toNumber(row[column])).filter((value): value is number => value !== null));
    return {
      column,
      sumA,
      sumB,
      absoluteDiff: sumB - sumA,
      percentageDiff: sumA === 0 ? 0 : ((sumB - sumA) / Math.abs(sumA)) * 100
    };
  });

  const firstMetric = numericMetrics[0];
  const charts: ChartSpec[] = [
    {
      id: "comparison_rows",
      type: "bar",
      title: "Linhas por planilha",
      description: "Comparação direta do volume de registros.",
      data: [
        { name: "Planilha A", value: datasetA.rows.length },
        { name: "Planilha B", value: datasetB.rows.length }
      ],
      xKey: "name",
      yKey: "value"
    }
  ];

  if (firstMetric) {
    charts.push({
      id: "comparison_numeric",
      type: "bar",
      title: `Soma de ${firstMetric.column}`,
      description: "Diferença absoluta entre as duas bases.",
      data: [
        { name: "Planilha A", value: firstMetric.sumA },
        { name: "Planilha B", value: firstMetric.sumB }
      ],
      xKey: "name",
      yKey: "value"
    });
  }

  const report = [
    `A Planilha A possui ${datasetA.rows.length} registros, enquanto a Planilha B possui ${datasetB.rows.length} registros.`,
    `A diferença total é de ${Math.abs(datasetB.rows.length - datasetA.rows.length)} registros.`,
    `Foram identificados ${newRecords} novos registros e ${removedRecords} registros removidos.`,
    firstMetric
      ? `A coluna "${firstMetric.column}" apresentou variação de ${formatNumber(firstMetric.percentageDiff)}% entre as duas bases.`
      : "Não foi possível calcular variação numérica porque não há colunas numéricas em comum."
  ];

  return {
    id: createId("comparison"),
    rowsA: datasetA.rows.length,
    rowsB: datasetB.rows.length,
    rowDifference: datasetB.rows.length - datasetA.rows.length,
    newRecords,
    removedRecords,
    changedRecords,
    commonColumns,
    onlyAColumns,
    onlyBColumns,
    keyColumn,
    numericMetrics,
    changes: changes.slice(0, 500),
    charts,
    report
  };
}

function buildReport(
  dataset: Dataset,
  profile: AnalysisResult["profile"],
  issues: DataIssue[],
  kpis: KpiResult
): string[] {
  const mostMissing = dataset.columns
    .map((column) => ({
      column,
      missing: dataset.rows.filter((row) => isBlank(row[column])).length
    }))
    .sort((a, b) => b.missing - a.missing)[0];
  const firstNumeric = kpis.numeric[0];
  const issueCount = issues.reduce((total, issue) => total + issue.occurrences, 0);

  return [
    `A planilha "${dataset.name}" possui ${profile.totalRows} registros distribuídos em ${profile.totalColumns} colunas.`,
    `Foram identificados ${profile.duplicateRows} registros duplicados e ${profile.emptyValues} valores ausentes.`,
    `O score geral de qualidade dos dados é ${profile.qualityScore}/100, classificado como ${profile.qualityLabel}.`,
    `A coluna com maior quantidade de valores ausentes é "${mostMissing?.column ?? "-"}".`,
    `Foram detectadas ${issueCount} ocorrências de valores fora do padrão ou pontos de atenção.`,
    firstNumeric
      ? `Na coluna "${firstNumeric.column}", o maior valor encontrado foi ${formatNumber(firstNumeric.max)}, enquanto o menor valor foi ${formatNumber(firstNumeric.min)}.`
      : "Nenhuma coluna numérica suficiente foi detectada para cálculo de mínimo e máximo.",
    kpis.temporal
      ? `A análise temporal indica tendência de ${kpis.temporal.trend.toLowerCase()} entre o primeiro e o último período.`
      : "Nenhuma análise temporal foi gerada porque faltam colunas de data e número em conjunto."
  ];
}

function groupByMonth(rows: DataRow[], dateColumn: string, numberColumn: string): Array<{ period: string; value: number }> {
  const grouped = new Map<string, number>();
  rows.forEach((row) => {
    const date = parseDateValue(row[dateColumn]);
    const value = toNumber(row[numberColumn]);
    if (!date || value === null) return;
    const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    grouped.set(period, (grouped.get(period) ?? 0) + value);
  });
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, value]) => ({ period, value }));
}

function groupCategory(rows: DataRow[], categoryColumn: string, numberColumn: string): Array<{ name: string; value: number }> {
  const grouped = new Map<string, number>();
  rows.forEach((row) => {
    const category = String(row[categoryColumn] ?? "Sem categoria").trim() || "Sem categoria";
    const value = toNumber(row[numberColumn]);
    if (value === null) return;
    grouped.set(category, (grouped.get(category) ?? 0) + value);
  });
  return [...grouped.entries()].map(([name, value]) => ({ name, value }));
}

function categoryFrequency(rows: DataRow[], column: string): Array<{ name: string; value: number }> {
  const grouped = new Map<string, number>();
  rows.forEach((row) => {
    const category = String(row[column] ?? "Sem categoria").trim() || "Sem categoria";
    grouped.set(category, (grouped.get(category) ?? 0) + 1);
  });
  return [...grouped.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

function histogram(rows: DataRow[], column: string): Array<{ range: string; value: number }> {
  const values = rows
    .map((row) => toNumber(row[column]))
    .filter((value): value is number => value !== null);
  if (values.length === 0) return [];

  const min = Math.min(...values);
  const max = Math.max(...values);
  const bucketCount = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(values.length))));
  const width = (max - min) / bucketCount || 1;
  const buckets = Array.from({ length: bucketCount }, (_, index) => ({
    start: min + width * index,
    end: min + width * (index + 1),
    value: 0
  }));

  values.forEach((value) => {
    const index = Math.min(bucketCount - 1, Math.floor((value - min) / width));
    buckets[index].value += 1;
  });

  return buckets.map((bucket) => ({
    range: `${formatNumber(bucket.start, 0)}-${formatNumber(bucket.end, 0)}`,
    value: bucket.value
  }));
}

function countDuplicateRows(rows: DataRow[], columns: string[]): number {
  const seen = new Set<string>();
  let duplicates = 0;
  rows.forEach((row) => {
    const signature = rowSignature(row, columns);
    if (seen.has(signature)) {
      duplicates += 1;
      return;
    }
    seen.add(signature);
  });
  return duplicates;
}

function rowSignature(row: DataRow, columns: string[]): string {
  return columns.map((column) => normalizedValue(row[column])).join("||");
}

function groupRowsByKey(rows: DataRow[], keyColumn: string): Map<string, DataRow[]> {
  const groups = new Map<string, DataRow[]>();
  rows.forEach((row) => {
    const key = normalizedValue(row[keyColumn]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  });
  return groups;
}

function diffRowMultiset(rowsA: DataRow[], rowsB: DataRow[], columns: string[]): { added: DataRow[]; removed: DataRow[] } {
  const bucketsA = new Map<string, DataRow[]>();
  const bucketsB = new Map<string, DataRow[]>();

  rowsA.forEach((row) => {
    const signature = rowSignature(row, columns);
    const bucket = bucketsA.get(signature) ?? [];
    bucket.push(row);
    bucketsA.set(signature, bucket);
  });
  rowsB.forEach((row) => {
    const signature = rowSignature(row, columns);
    const bucket = bucketsB.get(signature) ?? [];
    bucket.push(row);
    bucketsB.set(signature, bucket);
  });

  const signatures = new Set([...bucketsA.keys(), ...bucketsB.keys()]);
  const added: DataRow[] = [];
  const removed: DataRow[] = [];
  signatures.forEach((signature) => {
    const bucketA = bucketsA.get(signature) ?? [];
    const bucketB = bucketsB.get(signature) ?? [];
    const matched = Math.min(bucketA.length, bucketB.length);
    removed.push(...bucketA.slice(matched));
    added.push(...bucketB.slice(matched));
  });

  return { added, removed };
}

function normalizedValue(value: CellValue | unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? "").trim();
}

export function toNumber(value: CellValue | string): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value === null || value === undefined || value instanceof Date || typeof value === "boolean") return null;
  let text = String(value).trim();
  if (text === "") return null;
  if (/[A-Za-z]/.test(text) && !/[R$€£¥]|(?:^|\s)(BRL|USD|EUR)(?:\s|$)/i.test(text)) return null;
  if (/%$/.test(text)) return toPercent(text);
  text = text.replace(/[^\d,.-]/g, "");
  if (text === "" || text === "-" || text === "," || text === ".") return null;

  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    const decimalSeparator = lastComma > lastDot ? "," : ".";
    const thousandSeparator = decimalSeparator === "," ? "." : ",";
    text = text.replaceAll(thousandSeparator, "").replace(decimalSeparator, ".");
  } else if (lastComma > -1) {
    text = text.replace(",", ".");
  } else {
    const parts = text.split(".");
    if (parts.length > 2) {
      const decimal = parts.pop() ?? "";
      text = `${parts.join("")}.${decimal}`;
    }
  }

  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function toCurrency(value: CellValue | unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return null;
  if (value === null || value === undefined || value instanceof Date || typeof value === "boolean") return null;
  const text = String(value).trim();
  if (!/[R$€£¥]|(?:^|\s)(BRL|USD|EUR)(?:\s|$)/i.test(text)) return null;
  return toNumber(text);
}

export function toPercent(value: CellValue | unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return null;
  if (value === null || value === undefined || value instanceof Date || typeof value === "boolean") return null;
  const text = String(value).trim();
  if (!text.includes("%")) return null;
  const numeric = toNumber(text.replace("%", ""));
  return numeric === null ? null : numeric / 100;
}

function toBoolean(value: CellValue | unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === null || value === undefined || value instanceof Date) return null;
  const normalized = stripDiacritics(String(value).trim().toLowerCase());
  if (["sim", "s", "true", "verdadeiro", "yes", "y", "1", "ativo", "aprovado"].includes(normalized)) return true;
  if (["nao", "n", "false", "falso", "no", "0", "inativo", "reprovado"].includes(normalized)) return false;
  return null;
}

function parseDateValue(value: CellValue | unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "number" && value > 25569) {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (value === null || value === undefined || typeof value === "boolean") return null;
  const text = String(value).trim();
  if (!text) return null;

  const brMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]) - 1;
    const year = Number(brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3]);
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function countInvalidValues(type: ColumnType, values: CellValue[]): number {
  if (type === "number") return values.filter((value) => toNumber(value) === null).length;
  if (type === "currency") return values.filter((value) => toNumber(value) === null).length;
  if (type === "percent") return values.filter((value) => toPercent(value) === null && toNumber(value) === null).length;
  if (type === "boolean") return values.filter((value) => toBoolean(value) === null).length;
  if (type === "date") return values.filter((value) => parseDateValue(value) === null).length;
  if (type === "email") return values.filter((value) => !isValidEmail(String(value ?? ""))).length;
  if (type === "phone") return values.filter((value) => !isValidPhone(String(value ?? ""))).length;
  if (type === "cpf") return values.filter((value) => !isValidCpf(String(value ?? ""))).length;
  if (type === "cnpj") return values.filter((value) => !isValidCnpj(String(value ?? ""))).length;
  if (type === "cpf_cnpj") return values.filter((value) => !isValidCpfCnpj(String(value ?? ""))).length;
  return 0;
}

function ratio(values: CellValue[], predicate: (value: CellValue) => boolean): number {
  if (values.length === 0) return 0;
  return values.filter(predicate).length / values.length;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 13;
}

function isValidCpfCnpj(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (/^(\d)\1+$/.test(digits)) return false;
  if (digits.length === 11) return validateCpf(digits);
  if (digits.length === 14) return validateCnpj(digits);
  return false;
}

function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 && !/^(\d)\1+$/.test(digits) && validateCpf(digits);
}

function isValidCnpj(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length === 14 && !/^(\d)\1+$/.test(digits) && validateCnpj(digits);
}

function validateCpf(digits: string): boolean {
  const calc = (length: number) => {
    let sumValue = 0;
    for (let index = 0; index < length; index += 1) {
      sumValue += Number(digits[index]) * (length + 1 - index);
    }
    const rest = (sumValue * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
}

function validateCnpj(digits: string): boolean {
  const calc = (base: string, weights: number[]) => {
    const total = base
      .split("")
      .reduce((acc, digit, index) => acc + Number(digit) * weights[index], 0);
    const rest = total % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = calc(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(digits[12]) && second === Number(digits[13]);
}

function hasExtraSpaces(values: CellValue[]): boolean {
  return values.some((value) => typeof value === "string" && value !== value.trim());
}

function hasCaseVariants(values: CellValue[]): boolean {
  return countCaseVariantRows(values) > 0;
}

function countCaseVariantRows(values: CellValue[]): number {
  const groups = new Map<string, Set<string>>();
  values.forEach((value) => {
    if (isBlank(value)) return;
    const original = String(value).trim();
    const normalized = stripDiacritics(original).toLowerCase();
    const group = groups.get(normalized) ?? new Set<string>();
    group.add(original);
    groups.set(normalized, group);
  });
  return [...groups.values()].filter((group) => group.size > 1).length;
}

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function cleanText(value: string): string {
  return stripBom(value)
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isStatusValue(value: string): boolean {
  const normalized = stripDiacritics(value.trim().toLowerCase());
  return [
    "ativo",
    "inativo",
    "pendente",
    "concluido",
    "cancelado",
    "aprovado",
    "reprovado",
    "aberto",
    "fechado",
    "em andamento",
    "finalizado"
  ].includes(normalized);
}

function isIdentifierValue(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  if (isValidEmail(text) || isValidPhone(text) || isValidCpfCnpj(text)) return false;
  if (toCurrency(text) !== null || toPercent(text) !== null || parseDateValue(text) !== null) return false;
  return /^[A-Za-z]*[-_./]?\d+[A-Za-z0-9._/-]*$/.test(text) || /^[A-Za-z0-9_-]{4,}$/.test(text);
}

function averageTextLength(values: string[]): number {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value.length, 0) / values.length;
}

function isQuantitativeType(type?: ColumnType): boolean {
  return type === "number" || type === "currency" || type === "percent";
}

function standardizeColumnName(value: string): string {
  return stripDiacritics(value)
    .toLowerCase()
    .trim()
    .replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_") || "coluna";
}

function columnTypeLabel(type: ColumnType): string {
  const labels: Record<ColumnType, string> = {
    number: "Numérica",
    currency: "Moeda",
    percent: "Percentual",
    date: "Data",
    boolean: "Booleano",
    email: "E-mail",
    phone: "Telefone",
    cpf: "CPF",
    cnpj: "CNPJ",
    cpf_cnpj: "CPF/CNPJ",
    status: "Status",
    identifier: "Identificador",
    category: "Categórica",
    text: "Textual",
    empty: "Vazia"
  };
  return labels[type];
}

function classifyQuality(score: number): string {
  if (score >= 90) return "Excelente";
  if (score >= 75) return "Bom";
  if (score >= 50) return "Atenção";
  return "Crítico";
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : sum(values) / values.length;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  }
  return sorted[middle] ?? 0;
}

function standardDeviation(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = average(values);
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

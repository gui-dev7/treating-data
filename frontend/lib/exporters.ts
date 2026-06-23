import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import {
  AnalysisResult,
  CellValue,
  ColumnProfile,
  ComparisonResult,
  DataRow,
  Dataset,
  GlobalFilterState
} from "./types";
import { countActiveFilters, formatNumber } from "./rule-engine";

const PRODUCT_SLUG = "treating_data";
const PRODUCT_NAME = "Treating Data";

const professionalStyles = {
  default: 0,
  title: 1,
  subtitle: 2,
  section: 3,
  kpiLabel: 4,
  kpiValue: 5,
  tableHeader: 6,
  text: 7,
  textAlt: 8,
  number: 9,
  date: 10,
  currency: 11,
  percent: 12,
  success: 13,
  warning: 14,
  error: 15
} as const;

function safeFileName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

export function serializeRowsToCsv(rows: DataRow[], separator = ";"): string {
  if (rows.length === 0) return "\ufeff";
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const csv = [
    headers.map((header) => escapeCsvValue(header, separator)).join(separator),
    ...rows.map((row) =>
      headers
        .map((header) => {
          return escapeCsvValue(formatExportValue(row[header]), separator);
        })
        .join(separator)
    )
  ].join("\n");
  return `\ufeff${csv}`;
}

export function exportRowsToCsv(rows: DataRow[], filename: string): void {
  if (rows.length === 0) return;
  saveAs(new Blob([serializeRowsToCsv(rows)], { type: "text/csv;charset=utf-8" }), filename);
}

export function exportRowsToXlsx(rows: DataRow[], filename: string, sheetName = "Dados"): void {
  const workbook = XLSX.utils.book_new();
  appendRowsSheet(workbook, sheetName.slice(0, 31), rows);
  XLSX.writeFile(workbook, filename);
}

export function createAnalysisWorkbook(
  dataset: Dataset,
  analysis?: AnalysisResult,
  cleaningLog: string[] = []
): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  appendRowsSheet(workbook, "Dados Tratados", dataset.rows);

  const summaryRows: DataRow[] = [
    { indicador: "Arquivo", valor: dataset.name },
    { indicador: "Data da análise", valor: new Date().toISOString().slice(0, 10) },
    { indicador: "Linhas", valor: analysis?.profile.totalRows ?? dataset.rows.length },
    { indicador: "Colunas", valor: analysis?.profile.totalColumns ?? dataset.columns.length },
    { indicador: "Score de qualidade", valor: analysis?.profile.qualityScore ?? "" },
    { indicador: "Classificação", valor: analysis?.profile.qualityLabel ?? "" },
    { indicador: "Valores ausentes", valor: analysis?.profile.emptyValues ?? "" },
    { indicador: "Duplicados", valor: analysis?.profile.duplicateRows ?? "" }
  ];
  appendRowsSheet(workbook, "Resumo", summaryRows);

  const issueRows: DataRow[] =
    analysis?.issues.map((issue) => ({
      problema: issue.title,
      gravidade: issue.severity,
      coluna: issue.column,
      ocorrencias: issue.occurrences,
      sugestao: issue.suggestion
    })) ?? [];
  appendRowsSheet(workbook, "Problemas Encontrados", issueRows.length > 0 ? issueRows : [{ status: "Nenhum problema encontrado" }]);

  appendRowsSheet(
    workbook,
    "Log de Limpeza",
    cleaningLog.length > 0
      ? cleaningLog.map((item, index) => ({ ordem: index + 1, acao: item }))
      : [{ status: "Nenhuma limpeza aplicada" }]
  );

  return workbook;
}

export function exportAnalysisSummaryCsv(dataset: Dataset, analysis: AnalysisResult): void {
  const rows: DataRow[] = [
    { indicador: "Arquivo", valor: dataset.name },
    { indicador: "Linhas", valor: analysis.profile.totalRows },
    { indicador: "Colunas", valor: analysis.profile.totalColumns },
    { indicador: "Score", valor: analysis.profile.qualityScore },
    { indicador: "Duplicados", valor: analysis.profile.duplicateRows },
    { indicador: "Valores ausentes", valor: analysis.profile.emptyValues },
    { indicador: "Problemas", valor: analysis.issues.length }
  ];
  exportRowsToCsv(rows, `${PRODUCT_SLUG}_resumo_${safeFileName(dataset.name)}.csv`);
}

export function exportReportPdf(
  dataset: Dataset,
  analysis: AnalysisResult,
  filters: GlobalFilterState
): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 48;
  const left = 44;
  const width = 508;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(`${PRODUCT_NAME} - Relatório técnico`, left, y);
  y += 26;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Arquivo: ${dataset.name}`, left, y);
  y += 16;
  doc.text(`Data da análise: ${new Date().toLocaleString("pt-BR")}`, left, y);
  y += 16;
  doc.text(`Filtros ativos: ${countActiveFilters(filters)}`, left, y);
  y += 26;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Resumo geral", left, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  [
    `Linhas: ${analysis.profile.totalRows}`,
    `Colunas: ${analysis.profile.totalColumns}`,
    `Score de qualidade: ${analysis.profile.qualityScore}/100 (${analysis.profile.qualityLabel})`,
    `Problemas encontrados: ${analysis.issues.length}`,
    `Valores ausentes: ${analysis.profile.emptyValues}`,
    `Duplicados: ${analysis.profile.duplicateRows}`
  ].forEach((line) => {
    doc.text(line, left, y);
    y += 15;
  });

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Conclusão técnica baseada em regras", left, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  analysis.report.forEach((paragraph) => {
    const lines = doc.splitTextToSize(paragraph, width) as string[];
    lines.forEach((line) => {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      doc.text(line, left, y);
      y += 14;
    });
    y += 6;
  });

  if (analysis.kpis.numeric.length > 0) {
    y += 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("KPIs numéricos", left, y);
    y += 18;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    analysis.kpis.numeric.slice(0, 8).forEach((kpi) => {
      const line = `${kpi.column}: soma ${formatNumber(kpi.sum)}, média ${formatNumber(kpi.average)}, mediana ${formatNumber(kpi.median)}`;
      const lines = doc.splitTextToSize(line, width) as string[];
      lines.forEach((item) => {
        if (y > 760) {
          doc.addPage();
          y = 48;
        }
        doc.text(item, left, y);
        y += 14;
      });
    });
  }

  doc.save(`${PRODUCT_SLUG}_relatorio_${safeFileName(dataset.name)}.pdf`);
}

export function exportComparisonCsv(comparison: ComparisonResult): void {
  const rows: DataRow[] = [
    { indicador: "Linhas Planilha A", valor: comparison.rowsA },
    { indicador: "Linhas Planilha B", valor: comparison.rowsB },
    { indicador: "Diferença de registros", valor: comparison.rowDifference },
    { indicador: "Novos registros", valor: comparison.newRecords },
    { indicador: "Registros removidos", valor: comparison.removedRecords },
    { indicador: "Registros alterados", valor: comparison.changedRecords },
    { indicador: "Colunas em comum", valor: comparison.commonColumns.length },
    { indicador: "Colunas diferentes", valor: comparison.onlyAColumns.length + comparison.onlyBColumns.length }
  ];
  exportRowsToCsv(rows, `${PRODUCT_SLUG}_comparacao_${comparison.id}.csv`);
}

export function exportComparisonXlsx(comparison: ComparisonResult): void {
  const workbook = XLSX.utils.book_new();
  appendRowsSheet(
    workbook,
    "Resumo",
    [
      { indicador: "Linhas Planilha A", valor: comparison.rowsA },
      { indicador: "Linhas Planilha B", valor: comparison.rowsB },
      { indicador: "Novos registros", valor: comparison.newRecords },
      { indicador: "Registros removidos", valor: comparison.removedRecords },
      { indicador: "Registros alterados", valor: comparison.changedRecords }
    ]
  );
  appendRowsSheet(workbook, "Numericos", comparison.numericMetrics.map((metric) => ({ ...metric })));
  appendRowsSheet(workbook, "Diferencas", comparison.changes.length > 0 ? comparison.changes : [{ status: "Nenhuma diferença detalhada" }]);
  XLSX.writeFile(workbook, `${PRODUCT_SLUG}_comparacao_${comparison.id}.xlsx`);
}

export function exportComparisonPdf(comparison: ComparisonResult): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 48;
  const left = 44;
  const width = 508;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(`${PRODUCT_NAME} - Comparação de planilhas`, left, y);
  y += 28;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  comparison.report.forEach((paragraph) => {
    const lines = doc.splitTextToSize(paragraph, width) as string[];
    lines.forEach((line) => {
      doc.text(line, left, y);
      y += 15;
    });
    y += 5;
  });

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.text("Indicadores", left, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  [
    `Linhas A: ${comparison.rowsA}`,
    `Linhas B: ${comparison.rowsB}`,
    `Novos: ${comparison.newRecords}`,
    `Removidos: ${comparison.removedRecords}`,
    `Alterados: ${comparison.changedRecords}`,
    `Colunas em comum: ${comparison.commonColumns.length}`
  ].forEach((line) => {
    doc.text(line, left, y);
    y += 14;
  });

  doc.save(`${PRODUCT_SLUG}_comparacao_${comparison.id}.pdf`);
}

export function exportCleanedCsv(dataset: Dataset): void {
  exportRowsToCsv(dataset.rows, `${PRODUCT_SLUG}_planilha_limpa_${safeFileName(dataset.name)}.csv`);
}

export function exportCleanedXlsx(dataset: Dataset, analysis?: AnalysisResult, cleaningLog: string[] = []): void {
  saveAs(
    createProfessionalWorkbookBlob(dataset, analysis, cleaningLog),
    `${PRODUCT_SLUG}_planilha_pronta_${safeFileName(dataset.name)}.xlsx`
  );
}

export function exportOriginalCsv(dataset: Dataset): void {
  exportRowsToCsv(dataset.rows, `${PRODUCT_SLUG}_original_${safeFileName(dataset.name)}.csv`);
}

export function exportOriginalXlsx(dataset: Dataset): void {
  exportRowsToXlsx(dataset.rows, `${PRODUCT_SLUG}_original_${safeFileName(dataset.name)}.xlsx`, "Original");
}

export function createProfessionalWorkbookBlob(dataset: Dataset, analysis?: AnalysisResult, cleaningLog: string[] = []): Blob {
  const sheets = [
    {
      name: "01_Dashboard",
      xml: buildDashboardSheetXml(dataset, analysis, cleaningLog)
    },
    {
      name: "02_Dados_Tratados",
      xml: buildObjectSheetXml(dataset.columns, dataset.rows, { freezeHeader: true, autoFilter: true })
    },
    {
      name: "03_Qualidade",
      xml: buildObjectSheetXml(
        ["problema", "gravidade", "coluna", "ocorrencias", "sugestao"],
        analysis?.issues.length
          ? analysis.issues.map((issue) => ({
              problema: issue.title,
              gravidade: issue.severity,
              coluna: issue.column || "Base inteira",
              ocorrencias: issue.occurrences,
              sugestao: issue.suggestion
            }))
          : [{ problema: "Nenhum problema encontrado", gravidade: "", coluna: "", ocorrencias: 0, sugestao: "Base pronta para uso." }],
        { freezeHeader: true, autoFilter: true, severityColumn: "gravidade" }
      )
    },
    {
      name: "04_Log_Limpeza",
      xml: buildObjectSheetXml(
        ["ordem", "acao"],
        cleaningLog.length
          ? cleaningLog.map((acao, index) => ({ ordem: index + 1, acao }))
          : [{ ordem: 1, acao: "Nenhuma limpeza aplicada nesta exportacao." }],
        { freezeHeader: true, autoFilter: true }
      )
    },
    {
      name: "05_Dicionario_Dados",
      xml: buildObjectSheetXml(
        ["coluna", "tipo", "vazios", "unicos", "inconsistencias", "score", "observacoes"],
        buildDictionaryRows(analysis?.columns ?? [], dataset.columns),
        { freezeHeader: true, autoFilter: true }
      )
    }
  ];

  const bytes = buildXlsxZip(sheets);
  const content = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([content], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
}

function buildDashboardSheetXml(dataset: Dataset, analysis?: AnalysisResult, cleaningLog: string[] = []): string {
  const profile = analysis?.profile;
  const score = profile?.qualityScore ?? "";
  const label = profile?.qualityLabel ?? "";
  const issueCount = analysis?.issues.length ?? 0;
  const report = analysis?.report.slice(0, 4) ?? ["Planilha tratada e estruturada para analise."];
  const topIssues = analysis?.issues.slice(0, 6) ?? [];

  const rows: SheetRow[] = [
    row(1, [cell(`${PRODUCT_NAME}`, professionalStyles.title)], 34),
    row(2, [cell("PLANILHA TRATADA E PRONTA PARA USO", professionalStyles.subtitle)], 24),
    row(4, [
      cell("ARQUIVO", professionalStyles.kpiLabel),
      cell("", professionalStyles.kpiLabel),
      cell("LINHAS", professionalStyles.kpiLabel),
      cell("", professionalStyles.kpiLabel),
      cell("COLUNAS", professionalStyles.kpiLabel),
      cell("", professionalStyles.kpiLabel),
      cell("SCORE", professionalStyles.kpiLabel),
      cell("", professionalStyles.kpiLabel)
    ], 22),
    row(5, [
      cell(dataset.name, professionalStyles.kpiValue),
      cell("", professionalStyles.kpiValue),
      cell(profile?.totalRows ?? dataset.rows.length, professionalStyles.kpiValue),
      cell("", professionalStyles.kpiValue),
      cell(profile?.totalColumns ?? dataset.columns.length, professionalStyles.kpiValue),
      cell("", professionalStyles.kpiValue),
      cell(score, scoreStyle(profile?.qualityScore), "n"),
      cell("", scoreStyle(profile?.qualityScore))
    ], 30),
    row(7, [cell("RESUMO EXECUTIVO", professionalStyles.section)], 22),
    ...report.map((paragraph, index) =>
      row(8 + index, [cell(paragraph, professionalStyles.text)], 34)
    ),
    row(13, [
      cell("QUALIDADE", professionalStyles.tableHeader),
      cell("VALOR", professionalStyles.tableHeader),
      cell("OBSERVACAO", professionalStyles.tableHeader),
      cell("", professionalStyles.tableHeader)
    ], 22),
    row(14, [
      cell("Classificacao", professionalStyles.textAlt),
      cell(label, scoreStyle(profile?.qualityScore)),
      cell("Resultado calculado por regras fixas do Treating Data.", professionalStyles.textAlt)
    ]),
    row(15, [
      cell("Problemas", professionalStyles.text),
      cell(issueCount, issueCount > 0 ? professionalStyles.warning : professionalStyles.success, "n"),
      cell(issueCount > 0 ? "Revise a aba 03_Qualidade." : "Nenhum alerta relevante.", professionalStyles.text)
    ]),
    row(16, [
      cell("Valores ausentes", professionalStyles.textAlt),
      cell(profile?.emptyValues ?? "", profile?.emptyValues ? professionalStyles.warning : professionalStyles.success, "n"),
      cell("Campos vazios impactam analises e filtros.", professionalStyles.textAlt)
    ]),
    row(17, [
      cell("Duplicados", professionalStyles.text),
      cell(profile?.duplicateRows ?? "", profile?.duplicateRows ? professionalStyles.warning : professionalStyles.success, "n"),
      cell("Linhas duplicadas podem inflar indicadores.", professionalStyles.text)
    ]),
    row(19, [cell("PRINCIPAIS ALERTAS", professionalStyles.section)], 22),
    row(20, [
      cell("PROBLEMA", professionalStyles.tableHeader),
      cell("GRAVIDADE", professionalStyles.tableHeader),
      cell("COLUNA", professionalStyles.tableHeader),
      cell("OCORRENCIAS", professionalStyles.tableHeader),
      cell("SUGESTAO", professionalStyles.tableHeader)
    ], 22),
    ...(topIssues.length
      ? topIssues.map((issue, index) =>
          row(21 + index, [
            cell(issue.title, index % 2 ? professionalStyles.textAlt : professionalStyles.text),
            cell(issue.severity, severityStyle(issue.severity)),
            cell(issue.column || "Base inteira", index % 2 ? professionalStyles.textAlt : professionalStyles.text),
            cell(issue.occurrences, professionalStyles.number, "n"),
            cell(issue.suggestion, index % 2 ? professionalStyles.textAlt : professionalStyles.text)
          ])
        )
      : [row(21, [cell("Nenhum alerta encontrado", professionalStyles.success), cell("", professionalStyles.success), cell("", professionalStyles.success), cell("", professionalStyles.success), cell("Base pronta para uso.", professionalStyles.success)])]),
    row(29, [cell("LOG DE ENTREGA", professionalStyles.section)], 22),
    row(30, [cell(`Gerado em ${new Date().toLocaleString("pt-BR")}`, professionalStyles.text)]),
    row(31, [cell(`${cleaningLog.length} acao(oes) de limpeza registrada(s).`, professionalStyles.textAlt)])
  ];

  return buildWorksheetXml({
    rows,
    columns: [24, 20, 16, 14, 16, 14, 14, 14],
    merges: [
      "A1:H1",
      "A2:H2",
      "A4:B4",
      "C4:D4",
      "E4:F4",
      "G4:H4",
      "A5:B5",
      "C5:D5",
      "E5:F5",
      "G5:H5",
      "A7:H7",
      ...report.map((_, index) => `A${8 + index}:H${8 + index}`),
      "A19:H19",
      "A29:H29",
      "A30:H30",
      "A31:H31"
    ],
    showGridLines: false
  });
}

function buildDictionaryRows(columns: ColumnProfile[], fallbackColumns: string[]): DataRow[] {
  if (columns.length > 0) {
    return columns.map((column) => ({
      coluna: column.name,
      tipo: column.type,
      vazios: column.nullCount,
      unicos: column.uniqueCount,
      inconsistencias: column.inconsistentCount,
      score: column.score,
      observacoes: column.issues.join("; ") || "Sem observacoes"
    }));
  }
  return fallbackColumns.map((column) => ({
    coluna: column,
    tipo: "",
    vazios: "",
    unicos: "",
    inconsistencias: "",
    score: "",
    observacoes: "Dicionario gerado sem perfil detalhado"
  }));
}

function buildObjectSheetXml(
  headers: string[],
  rows: DataRow[],
  options: { freezeHeader?: boolean; autoFilter?: boolean; severityColumn?: string } = {}
): string {
  const sheetRows: SheetRow[] = [
    row(1, headers.map((header) => cell(toLabel(header), professionalStyles.tableHeader)), 24),
    ...rows.map((item, rowIndex) => {
      const style = rowIndex % 2 ? professionalStyles.textAlt : professionalStyles.text;
      return row(
        rowIndex + 2,
        headers.map((header) => {
          const value = item[header] ?? "";
          if (options.severityColumn === header && typeof value === "string") {
            return cell(value, severityStyle(value));
          }
          return cell(value, styleForValue(header, value, style), kindForValue(value));
        })
      );
    })
  ];

  return buildWorksheetXml({
    rows: sheetRows,
    columns: headers.map((header) => columnWidth(header, rows)),
    freezeHeader: options.freezeHeader,
    autoFilter: options.autoFilter ? `A1:${columnName(headers.length)}${Math.max(rows.length + 1, 1)}` : undefined,
    showGridLines: false
  });
}

type SheetCell = {
  value: CellValue | string;
  style?: number;
  kind?: "s" | "n" | "b" | "d";
};

type SheetRow = {
  index: number;
  cells: SheetCell[];
  height?: number;
};

function row(index: number, cells: SheetCell[], height?: number): SheetRow {
  return { index, cells, height };
}

function cell(value: CellValue | string, style: number = professionalStyles.text, kind?: "s" | "n" | "b" | "d"): SheetCell {
  return { value, style, kind };
}

function buildWorksheetXml(config: {
  rows: SheetRow[];
  columns: number[];
  merges?: string[];
  autoFilter?: string;
  freezeHeader?: boolean;
  showGridLines?: boolean;
}): string {
  const maxRow = Math.max(...config.rows.map((item) => item.index), 1);
  const maxCol = Math.max(config.columns.length, ...config.rows.map((item) => item.cells.length), 1);
  const dimension = `A1:${columnName(maxCol)}${maxRow}`;
  const colsXml = config.columns
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
    .join("");
  const rowsXml = config.rows
    .map((item) => {
      const height = item.height ? ` ht="${item.height}" customHeight="1"` : "";
      const cellsXml = item.cells
        .map((itemCell, columnIndex) => buildCellXml(itemCell, item.index, columnIndex + 1))
        .join("");
      return `<row r="${item.index}"${height}>${cellsXml}</row>`;
    })
    .join("");
  const freezePane = config.freezeHeader
    ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>'
    : "";
  const mergesXml = config.merges?.length
    ? `<mergeCells count="${config.merges.length}">${config.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
    : "";
  const autoFilterXml = config.autoFilter ? `<autoFilter ref="${config.autoFilter}"/>` : "";

  return xmlHeader(
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <dimension ref="${dimension}"/>
      <sheetViews><sheetView workbookViewId="0" showGridLines="${config.showGridLines === false ? 0 : 1}">${freezePane}</sheetView></sheetViews>
      <sheetFormatPr defaultRowHeight="18"/>
      <cols>${colsXml}</cols>
      <sheetData>${rowsXml}</sheetData>
      ${mergesXml}
      ${autoFilterXml}
      <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
    </worksheet>`
  );
}

function buildCellXml(itemCell: SheetCell, rowIndex: number, columnIndex: number): string {
  const ref = `${columnName(columnIndex)}${rowIndex}`;
  const style = itemCell.style ?? professionalStyles.text;
  const value = itemCell.value;
  const kind = itemCell.kind ?? kindForValue(value);

  if (value === null || value === undefined || value === "") {
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t></t></is></c>`;
  }
  if (kind === "n" && typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  if (kind === "b" && typeof value === "boolean") {
    return `<c r="${ref}" s="${style}" t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  if (value instanceof Date) {
    return `<c r="${ref}" s="${professionalStyles.date}"><v>${dateToExcelSerial(value)}</v></c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${escapeXml(formatExportValue(value))}</t></is></c>`;
}

function buildXlsxZip(sheets: Array<{ name: string; xml: string }>): Uint8Array {
  const entries: ZipEntryInput[] = [
    { path: "[Content_Types].xml", data: buildContentTypesXml(sheets.length) },
    { path: "_rels/.rels", data: buildRootRelsXml() },
    { path: "docProps/core.xml", data: buildCorePropsXml() },
    { path: "docProps/app.xml", data: buildAppPropsXml(sheets.map((sheet) => sheet.name)) },
    { path: "xl/workbook.xml", data: buildWorkbookXml(sheets.map((sheet) => sheet.name)) },
    { path: "xl/_rels/workbook.xml.rels", data: buildWorkbookRelsXml(sheets.length) },
    { path: "xl/styles.xml", data: buildStylesXml() },
    ...sheets.map((sheet, index) => ({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      data: sheet.xml
    }))
  ];
  return zipStore(entries);
}

function buildContentTypesXml(sheetCount: number): string {
  return xmlHeader(
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
      <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
      <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
      ${Array.from({ length: sheetCount }, (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
    </Types>`
  );
}

function buildRootRelsXml(): string {
  return xmlHeader(
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
      <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
      <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
    </Relationships>`
  );
}

function buildWorkbookXml(sheetNames: string[]): string {
  return xmlHeader(
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <bookViews><workbookView activeTab="0"/></bookViews>
      <sheets>${sheetNames.map((name, index) => `<sheet name="${escapeXml(name.slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets>
    </workbook>`
  );
}

function buildWorkbookRelsXml(sheetCount: number): string {
  return xmlHeader(
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      ${Array.from({ length: sheetCount }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}
      <Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    </Relationships>`
  );
}

function buildCorePropsXml(): string {
  const now = new Date().toISOString();
  return xmlHeader(
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
      <dc:creator>${PRODUCT_NAME}</dc:creator>
      <cp:lastModifiedBy>${PRODUCT_NAME}</cp:lastModifiedBy>
      <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
      <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
    </cp:coreProperties>`
  );
}

function buildAppPropsXml(sheetNames: string[]): string {
  return xmlHeader(
    `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
      <Application>${PRODUCT_NAME}</Application>
      <TitlesOfParts><vt:vector size="${sheetNames.length}" baseType="lpstr">${sheetNames.map((name) => `<vt:lpstr>${escapeXml(name)}</vt:lpstr>`).join("")}</vt:vector></TitlesOfParts>
    </Properties>`
  );
}

function buildStylesXml(): string {
  return xmlHeader(
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <numFmts count="3">
        <numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>
        <numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00"/>
        <numFmt numFmtId="166" formatCode="0.00%"/>
      </numFmts>
      <fonts count="6">
        <font><sz val="11"/><color rgb="FF111111"/><name val="Calibri"/></font>
        <font><b/><sz val="22"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
        <font><b/><sz val="11"/><color rgb="FFF5C542"/><name val="Calibri"/></font>
        <font><b/><sz val="18"/><color rgb="FF111111"/><name val="Calibri"/></font>
        <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
        <font><b/><sz val="11"/><color rgb="FF111111"/><name val="Calibri"/></font>
      </fonts>
      <fills count="8">
        <fill><patternFill patternType="none"/></fill>
        <fill><patternFill patternType="gray125"/></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF111111"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FFF5C542"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FFF7F7F7"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF3DDC97"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FFFFB020"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FFFF4D4D"/></patternFill></fill>
      </fills>
      <borders count="2">
        <border><left/><right/><top/><bottom/><diagonal/></border>
        <border><left style="thin"><color rgb="FFE5E5E5"/></left><right style="thin"><color rgb="FFE5E5E5"/></right><top style="thin"><color rgb="FFE5E5E5"/></top><bottom style="thin"><color rgb="FFE5E5E5"/></bottom></border>
      </borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="16">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
        <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
        <xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf>
      </cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
      <dxfs count="0"/>
      <tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleMedium4"/>
    </styleSheet>`
  );
}

function styleForValue(header: string, value: unknown, fallbackStyle: number): number {
  if (value instanceof Date) return professionalStyles.date;
  if (typeof value !== "number" || !Number.isFinite(value)) return fallbackStyle;
  const normalized = header.toLowerCase();
  if (normalized.includes("percent") || normalized.includes("margem") || normalized.includes("taxa")) {
    return professionalStyles.percent;
  }
  if (normalized.includes("valor") || normalized.includes("preco") || normalized.includes("receita") || normalized.includes("custo")) {
    return professionalStyles.currency;
  }
  return professionalStyles.number;
}

function kindForValue(value: unknown): "s" | "n" | "b" | "d" {
  if (value instanceof Date) return "d";
  if (typeof value === "number" && Number.isFinite(value)) return "n";
  if (typeof value === "boolean") return "b";
  return "s";
}

function severityStyle(severity: string): number {
  if (severity === "Critica" || severity === "Alta") return professionalStyles.error;
  if (severity === "Media") return professionalStyles.warning;
  if (severity === "Baixa") return professionalStyles.success;
  return professionalStyles.text;
}

function scoreStyle(score?: number): number {
  if (typeof score !== "number") return professionalStyles.kpiValue;
  if (score >= 85) return professionalStyles.success;
  if (score >= 65) return professionalStyles.warning;
  return professionalStyles.error;
}

function columnWidth(header: string, rows: DataRow[]): number {
  const maxLength = Math.max(
    toLabel(header).length,
    ...rows.slice(0, 200).map((row) => formatExportValue(row[header]).length)
  );
  return Math.min(Math.max(maxLength + 3, 12), 44);
}

function toLabel(value: string): string {
  return value
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateToExcelSerial(date: Date): number {
  const epoch = Date.UTC(1899, 11, 30);
  const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.round((current - epoch) / 86400000);
}

function columnName(index: number): string {
  let name = "";
  let current = index;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    current = Math.floor((current - remainder - 1) / 26);
  }
  return name;
}

function xmlHeader(xml: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml.replace(/>\s+</g, "><").trim()}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

type ZipEntryInput = {
  path: string;
  data: string;
};

function zipStore(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  entries.forEach((entry) => {
    const fileName = encoder.encode(entry.path);
    const data = encoder.encode(entry.data);
    const crc = crc32(data);
    const localHeader = createZipLocalHeader(fileName, data.length, crc);
    localParts.push(localHeader, data);
    centralParts.push(createZipCentralHeader(fileName, data.length, crc, offset));
    offset += localHeader.length + data.length;
  });

  const centralDirectory = concatBytes(centralParts);
  const endRecord = createZipEndRecord(entries.length, centralDirectory.length, offset);
  return concatBytes([...localParts, centralDirectory, endRecord]);
}

function createZipLocalHeader(fileName: Uint8Array, size: number, crc: number): Uint8Array {
  const header = new Uint8Array(30 + fileName.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, fileName.length, true);
  header.set(fileName, 30);
  return header;
}

function createZipCentralHeader(fileName: Uint8Array, size: number, crc: number, offset: number): Uint8Array {
  const header = new Uint8Array(46 + fileName.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint16(14, 0, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, fileName.length, true);
  view.setUint32(42, offset, true);
  header.set(fileName, 46);
  return header;
}

function createZipEndRecord(entryCount: number, centralSize: number, centralOffset: number): Uint8Array {
  const record = new Uint8Array(22);
  const view = new DataView(record.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, centralOffset, true);
  return record;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    output.set(part, offset);
    offset += part.length;
  });
  return output;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) {
    crc ^= data[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function appendRowsSheet(workbook: XLSX.WorkBook, sheetName: string, rows: DataRow[]): void {
  const safeRows = rows.length > 0 ? rows : [{ status: "Sem dados" }];
  const worksheet = XLSX.utils.json_to_sheet(safeRows, { cellDates: true });
  applyWorksheetDefaults(worksheet, safeRows);
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
}

function applyWorksheetDefaults(worksheet: XLSX.WorkSheet, rows: DataRow[]): void {
  const headers = Object.keys(rows[0] ?? {});
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1");
  worksheet["!autofilter"] = { ref: XLSX.utils.encode_range(range) };
  worksheet["!freeze"] = { xSplit: 0, ySplit: 1 };
  worksheet["!cols"] = headers.map((header) => {
    const maxLength = Math.max(
      header.length,
      ...rows.slice(0, 200).map((row) => formatExportValue(row[header]).length)
    );
    return { wch: Math.min(Math.max(maxLength + 2, 12), 42) };
  });

  headers.forEach((_, columnIndex) => {
    const cell = worksheet[XLSX.utils.encode_cell({ r: 0, c: columnIndex })];
    if (cell) {
      cell.s = {
        font: { bold: true },
        fill: { fgColor: { rgb: "F5C542" } }
      };
    }
  });

  for (let rowIndex = 1; rowIndex <= range.e.r; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex <= range.e.c; columnIndex += 1) {
      const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
      if (!cell) continue;
      if (cell.v instanceof Date || cell.t === "d") {
        cell.t = "d";
        cell.z = "yyyy-mm-dd";
      }
      if (cell.t === "n") {
        const header = headers[columnIndex]?.toLowerCase() ?? "";
        if (header.includes("percent") || header.includes("margem") || header.includes("taxa")) {
          cell.z = "0.00%";
        } else if (header.includes("valor") || header.includes("preco") || header.includes("receita")) {
          cell.z = '"R$" #,##0.00';
        } else {
          cell.z = "#,##0.00";
        }
      }
    }
  }
}

function formatExportValue(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value ?? "").replace(/\r?\n/g, " ").trim();
}

function escapeCsvValue(value: string, separator: string): string {
  const needsQuotes = value.includes(separator) || value.includes('"') || value.includes("\n");
  const escaped = value.replaceAll('"', '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

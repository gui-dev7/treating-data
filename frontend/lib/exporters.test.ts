import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { createAnalysisWorkbook, createProfessionalWorkbookBlob, serializeRowsToCsv } from "./exporters";
import { AnalysisResult, Dataset } from "./types";

describe("exports", () => {
  it("serializes CSV for Excel with UTF-8 BOM, semicolon separator, dates and escaped quotes", () => {
    const csv = serializeRowsToCsv([
      { nome: 'João "Teste"', data: new Date("2026-01-31T12:00:00.000Z"), valor: 1234.56 }
    ]);

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("nome;data;valor");
    expect(csv).toContain('"João ""Teste"""');
    expect(csv).toContain("2026-01-31");
    expect(csv).toContain("1234.56");
  });

  it("creates a workbook with treated data, summary, problems and cleaning log sheets", () => {
    const dataset: Dataset = {
      id: "file_test",
      name: "teste.xlsx",
      size: 100,
      createdAt: "2026-01-01T00:00:00.000Z",
      rows: [{ data: new Date("2026-01-31T00:00:00.000Z"), valor: 1234.56 }],
      columns: ["data", "valor"]
    };
    const analysis: AnalysisResult = {
      profile: {
        totalRows: 1,
        totalColumns: 2,
        numericColumns: 1,
        currencyColumns: 0,
        percentColumns: 0,
        booleanColumns: 0,
        textColumns: 0,
        dateColumns: 1,
        categoricalColumns: 0,
        emptyValues: 0,
        duplicateRows: 0,
        completeness: 100,
        qualityScore: 98,
        qualityLabel: "Excelente"
      },
      columns: [],
      issues: [],
      kpis: { numeric: [] },
      charts: [],
      report: ["Relatório lógico"]
    };

    const workbook = createAnalysisWorkbook(dataset, analysis, ["Limpeza aplicada"]);

    expect(workbook.SheetNames).toEqual([
      "Dados Tratados",
      "Resumo",
      "Problemas Encontrados",
      "Log de Limpeza"
    ]);
    const cell = workbook.Sheets["Dados Tratados"].B2;
    expect(cell.t).toBe("n");
    expect(XLSX.utils.sheet_to_json(workbook.Sheets.Resumo)[0]).toMatchObject({
      indicador: "Arquivo",
      valor: "teste.xlsx"
    });
  });

  it("creates a professional styled XLSX package for cleaned data", async () => {
    const dataset: Dataset = {
      id: "file_test",
      name: "teste.xlsx",
      size: 100,
      createdAt: "2026-01-01T00:00:00.000Z",
      rows: [
        { data: new Date("2026-01-31T00:00:00.000Z"), valor: 1234.56, categoria: "A" },
        { data: new Date("2026-02-01T00:00:00.000Z"), valor: 2000, categoria: "B" }
      ],
      columns: ["data", "valor", "categoria"]
    };
    const analysis: AnalysisResult = {
      profile: {
        totalRows: 2,
        totalColumns: 3,
        numericColumns: 1,
        currencyColumns: 0,
        percentColumns: 0,
        booleanColumns: 0,
        textColumns: 1,
        dateColumns: 1,
        categoricalColumns: 1,
        emptyValues: 0,
        duplicateRows: 0,
        completeness: 100,
        qualityScore: 92,
        qualityLabel: "Excelente"
      },
      columns: [
        {
          name: "valor",
          type: "currency",
          nullCount: 0,
          uniqueCount: 2,
          predominantType: "number",
          issues: [],
          score: 100,
          inconsistentCount: 0
        }
      ],
      issues: [],
      kpis: { numeric: [] },
      charts: [],
      report: ["Planilha pronta para uso."]
    };

    const blob = createProfessionalWorkbookBlob(dataset, analysis, ["Limpeza aplicada"]);
    const workbook = XLSX.read(await blob.arrayBuffer(), { type: "array" });

    expect(workbook.SheetNames).toEqual([
      "01_Dashboard",
      "02_Dados_Tratados",
      "03_Qualidade",
      "04_Log_Limpeza",
      "05_Dicionario_Dados"
    ]);
    expect(XLSX.utils.sheet_to_json(workbook.Sheets["02_Dados_Tratados"])[0]).toMatchObject({
      Data: 46053,
      Valor: 1234.56,
      Categoria: "A"
    });
  });
});

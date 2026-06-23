import { describe, expect, it } from "vitest";
import {
  analyzeDataset,
  compareDatasets,
  readSpreadsheet,
  toNumber,
  toPercent
} from "./rule-engine";
import { Dataset } from "./types";

function dataset(rows: Dataset["rows"], columns = Object.keys(rows[0] ?? {})): Dataset {
  return {
    id: "file_test",
    name: "teste.csv",
    size: 100,
    createdAt: "2026-01-01T00:00:00.000Z",
    rows,
    columns
  };
}

describe("spreadsheet parsing and typing", () => {
  it("parses semicolon CSV with accents and comma decimals", async () => {
    const file = new File(
      ["Cliente;Valor;Data\nJoão;R$ 1.234,56;31/01/2026\nMaria;12,5%;2026-02-01"],
      "vendas.csv",
      { type: "text/csv" }
    );

    const parsed = await readSpreadsheet(file);

    expect(parsed.columns).toEqual(["Cliente", "Valor", "Data"]);
    expect(parsed.rows[0].Cliente).toBe("João");
    expect(parsed.rows[0].Valor).toBe("R$ 1.234,56");
  });

  it("normalizes localized numbers and percentages", () => {
    expect(toNumber("R$ 1.234,56")).toBe(1234.56);
    expect(toNumber("1,234.56")).toBe(1234.56);
    expect(toNumber("texto")).toBeNull();
    expect(toPercent("12,5%")).toBe(0.125);
  });

  it("detects richer column types from values", () => {
    const analysis = analyzeDataset(
      dataset([
        {
          id_cliente: "C-001",
          valor: "R$ 1.234,56",
          margem: "12,5%",
          ativo: "Sim",
          email: "cliente@empresa.com",
          cpf: "529.982.247-25",
          cnpj: "04.252.011/0001-10",
          status: "Concluído"
        },
        {
          id_cliente: "C-002",
          valor: "R$ 2.000,00",
          margem: "8%",
          ativo: "Não",
          email: "outro@empresa.com",
          cpf: "111.444.777-35",
          cnpj: "40.688.134/0001-61",
          status: "Pendente"
        }
      ])
    );

    const typeByColumn = Object.fromEntries(analysis.columns.map((column) => [column.name, column.type]));

    expect(typeByColumn.id_cliente).toBe("identifier");
    expect(typeByColumn.valor).toBe("currency");
    expect(typeByColumn.margem).toBe("percent");
    expect(typeByColumn.ativo).toBe("boolean");
    expect(typeByColumn.email).toBe("email");
    expect(typeByColumn.cpf).toBe("cpf");
    expect(typeByColumn.cnpj).toBe("cnpj");
    expect(typeByColumn.status).toBe("status");
  });
});

describe("comparison", () => {
  it("does not lose records when the comparison key is repeated", () => {
    const first = dataset(
      [
        { id: "1", valor: 10 },
        { id: "1", valor: 20 }
      ],
      ["id", "valor"]
    );
    const second = dataset([{ id: "1", valor: 10 }], ["id", "valor"]);

    const comparison = compareDatasets(first, second, "id");

    expect(comparison.removedRecords).toBe(1);
    expect(comparison.changedRecords).toBe(0);
  });
});

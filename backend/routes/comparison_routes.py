from uuid import uuid4

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
import pandas as pd

from models.analysis import ComparisonRequest
from services.csv_exporter import export_csv
from services.pdf_generator import report_to_pdf_bytes
from services.store import COMPARISONS, get_dataset
from services.xlsx_exporter import export_xlsx
from utils.statistics import numeric_series

router = APIRouter(tags=["comparison"])


@router.post("/compare")
def compare(request: ComparisonRequest) -> dict[str, object]:
    try:
        first = get_dataset(request.file_a_id)
        second = get_dataset(request.file_b_id)
        result = compare_dataframes(first.dataframe, second.dataframe, request.key_column or "")
        comparison_id = f"comparison_{uuid4()}"
        result["comparison_id"] = comparison_id
        COMPARISONS[comparison_id] = result
        return result
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


def compare_dataframes(df_a: pd.DataFrame, df_b: pd.DataFrame, key_column: str) -> dict[str, object]:
    common_columns = [column for column in df_a.columns if column in df_b.columns]
    only_a = [column for column in df_a.columns if column not in df_b.columns]
    only_b = [column for column in df_b.columns if column not in df_a.columns]
    new_records = max(len(df_b) - len(df_a), 0)
    removed_records = max(len(df_a) - len(df_b), 0)
    changed_records = 0

    if key_column and key_column in common_columns:
        groups_a = _group_by_key(df_a, key_column)
        groups_b = _group_by_key(df_b, key_column)
        all_keys = set(groups_a) | set(groups_b)
        new_records = 0
        removed_records = 0
        changed_records = 0

        for key in all_keys:
            rows_a = groups_a.get(key, [])
            rows_b = groups_b.get(key, [])
            if not rows_a:
                new_records += len(rows_b)
                continue
            if not rows_b:
                removed_records += len(rows_a)
                continue

            removed, added = _diff_row_multiset(rows_a, rows_b, common_columns)
            changed = min(len(removed), len(added))
            changed_records += changed
            removed_records += len(removed) - changed
            new_records += len(added) - changed

    numeric_metrics = []
    for column in common_columns:
        values_a = numeric_series(df_a[column]).dropna()
        values_b = numeric_series(df_b[column]).dropna()
        if values_a.empty and values_b.empty:
            continue
        sum_a = float(values_a.sum())
        sum_b = float(values_b.sum())
        numeric_metrics.append(
            {
                "column": column,
                "sum_a": sum_a,
                "sum_b": sum_b,
                "absolute_diff": sum_b - sum_a,
                "percentage_diff": 0 if sum_a == 0 else (sum_b - sum_a) / abs(sum_a) * 100,
            }
        )

    report = [
        f"A Planilha A possui {len(df_a)} registros, enquanto a Planilha B possui {len(df_b)} registros.",
        f"A diferença total é de {abs(len(df_b) - len(df_a))} registros.",
        f"Foram identificados {new_records} novos registros e {removed_records} registros removidos.",
        f"{changed_records} registros foram marcados como alterados pela coluna-chave.",
    ]

    return {
        "rows_a": int(len(df_a)),
        "rows_b": int(len(df_b)),
        "row_difference": int(len(df_b) - len(df_a)),
        "new_records": int(new_records),
        "removed_records": int(removed_records),
        "changed_records": int(changed_records),
        "common_columns": common_columns,
        "only_a_columns": only_a,
        "only_b_columns": only_b,
        "numeric_metrics": numeric_metrics,
        "report": report,
    }


@router.get("/export/comparison/pdf/{comparison_id}")
def export_comparison_pdf(comparison_id: str) -> Response:
    comparison = _get_comparison(comparison_id)
    pdf = report_to_pdf_bytes("Treating Data - Comparação de planilhas", comparison["report"])
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="treating_data_comparacao_{comparison_id}.pdf"'},
    )


@router.get("/export/comparison/csv/{comparison_id}")
def export_comparison_csv(comparison_id: str) -> Response:
    comparison = _get_comparison(comparison_id)
    return Response(
        content=export_csv(pd.DataFrame(comparison["numeric_metrics"])),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="treating_data_comparacao_{comparison_id}.csv"'},
    )


@router.get("/export/comparison/xlsx/{comparison_id}")
def export_comparison_xlsx(comparison_id: str) -> Response:
    comparison = _get_comparison(comparison_id)
    return Response(
        content=export_xlsx(pd.DataFrame(comparison["numeric_metrics"])),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="treating_data_comparacao_{comparison_id}.xlsx"'},
    )


def _get_comparison(comparison_id: str) -> dict[str, object]:
    if comparison_id not in COMPARISONS:
        raise HTTPException(status_code=404, detail="Comparação não encontrada.")
    return COMPARISONS[comparison_id]


def _group_by_key(df: pd.DataFrame, key_column: str) -> dict[str, list[dict[str, object]]]:
    groups: dict[str, list[dict[str, object]]] = {}
    for row in df.to_dict(orient="records"):
        key = str(row.get(key_column, "")).strip()
        groups.setdefault(key, []).append(row)
    return groups


def _diff_row_multiset(
    rows_a: list[dict[str, object]],
    rows_b: list[dict[str, object]],
    columns: list[str],
) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    buckets_a: dict[str, list[dict[str, object]]] = {}
    buckets_b: dict[str, list[dict[str, object]]] = {}
    for row in rows_a:
        buckets_a.setdefault(_row_signature(row, columns), []).append(row)
    for row in rows_b:
        buckets_b.setdefault(_row_signature(row, columns), []).append(row)

    removed: list[dict[str, object]] = []
    added: list[dict[str, object]] = []
    for signature in set(buckets_a) | set(buckets_b):
        first = buckets_a.get(signature, [])
        second = buckets_b.get(signature, [])
        matched = min(len(first), len(second))
        removed.extend(first[matched:])
        added.extend(second[matched:])
    return removed, added


def _row_signature(row: dict[str, object], columns: list[str]) -> str:
    return "||".join(str(row.get(column, "")).strip() for column in columns)

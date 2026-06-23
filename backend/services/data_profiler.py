from typing import Any

import pandas as pd

from services.rule_engine import infer_column_type
from utils.statistics import quality_label


def profile_dataframe(df: pd.DataFrame, issues: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    columns = column_profiles(df)
    total_cells = max(int(df.shape[0] * df.shape[1]), 1)
    empty_values = int(df.isna().sum().sum())
    duplicate_rows = int(df.duplicated().sum())
    invalid_values = sum(
        int(issue["occurrences"])
        for issue in issues or []
        if issue["title"] in {"E-mails inválidos", "Telefones inválidos", "CPFs inválidos", "CNPJs inválidos", "Datas inválidas"}
    )
    outlier_values = sum(int(issue["occurrences"]) for issue in issues or [] if issue["title"] == "Valores extremos")
    inconsistent_values = sum(int(column.get("inconsistent_count", 0)) for column in columns)
    missing_ratio = empty_values / total_cells
    duplicate_ratio = duplicate_rows / max(len(df), 1)
    invalid_ratio = invalid_values / total_cells
    outlier_ratio = outlier_values / total_cells
    inconsistent_type_ratio = inconsistent_values / total_cells
    score = max(
        0,
        min(
            100,
            round(
                100
                - missing_ratio * 35
                - duplicate_ratio * 20
                - invalid_ratio * 25
                - outlier_ratio * 10
                - inconsistent_type_ratio * 10
            ),
        ),
    )

    return {
        "total_rows": int(df.shape[0]),
        "total_columns": int(df.shape[1]),
        "numeric_columns": sum(1 for column in columns if column["type"] == "number"),
        "currency_columns": sum(1 for column in columns if column["type"] == "currency"),
        "percent_columns": sum(1 for column in columns if column["type"] == "percent"),
        "boolean_columns": sum(1 for column in columns if column["type"] == "boolean"),
        "text_columns": sum(1 for column in columns if column["type"] == "text"),
        "date_columns": sum(1 for column in columns if column["type"] == "date"),
        "categorical_columns": sum(1 for column in columns if column["type"] in {"category", "status"}),
        "empty_values": empty_values,
        "duplicate_rows": duplicate_rows,
        "completeness": round(100 - missing_ratio * 100, 1),
        "quality_score": score,
        "quality_label": quality_label(score),
    }


def column_profiles(df: pd.DataFrame) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for name in df.columns:
        series = df[name]
        column_type = infer_column_type(series)
        null_count = int(series.isna().sum())
        unique_count = int(series.dropna().astype(str).str.strip().nunique())
        missing_pct = null_count / max(len(df), 1) * 100
        inconsistent_count = _count_inconsistent_values(series, column_type)
        result.append(
            {
                "name": str(name),
                "type": column_type,
                "null_count": null_count,
                "unique_count": unique_count,
                "predominant_type": column_type,
                "issues": ["Valores ausentes"] if null_count else [],
                "score": max(0, min(100, round(100 - missing_pct * 0.45 - inconsistent_count / max(len(df), 1) * 40))),
                "inconsistent_count": inconsistent_count,
            }
        )
    return result


def _count_inconsistent_values(series: pd.Series, column_type: str) -> int:
    from services.rule_engine import infer_column_type

    non_null = series.dropna()
    if non_null.empty:
        return 0
    return int(sum(1 for value in non_null if infer_column_type(pd.Series([value])) not in {column_type, "category", "text"}))

from typing import Any

import pandas as pd

from utils.statistics import numeric_series


def calculate_kpis(df: pd.DataFrame, columns: list[dict[str, Any]]) -> dict[str, Any]:
    numeric_columns = [column["name"] for column in columns if column["type"] == "number"]
    numeric = []
    for column in numeric_columns:
        series = numeric_series(df[column]).dropna()
        numeric.append(
            {
                "column": column,
                "sum": float(series.sum()) if not series.empty else 0,
                "average": float(series.mean()) if not series.empty else 0,
                "median": float(series.median()) if not series.empty else 0,
                "min": float(series.min()) if not series.empty else 0,
                "max": float(series.max()) if not series.empty else 0,
                "std_dev": float(series.std()) if len(series) > 1 else 0,
                "count": int(series.count()),
                "missing_pct": float(df[column].isna().mean() * 100),
                "unique_pct": float(series.nunique() / max(series.count(), 1) * 100),
            }
        )
    return {"numeric": numeric}

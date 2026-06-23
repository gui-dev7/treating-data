from typing import Any

import pandas as pd

from utils.statistics import numeric_series


def suggest_charts(df: pd.DataFrame, columns: list[dict[str, Any]]) -> list[dict[str, Any]]:
    charts: list[dict[str, Any]] = []
    numeric = [column["name"] for column in columns if column["type"] == "number"]
    category = next((column["name"] for column in columns if column["type"] == "category"), None)

    if category and numeric:
        grouped = (
            df.assign(_value=numeric_series(df[numeric[0]]))
            .groupby(category, dropna=False)["_value"]
            .sum()
            .sort_values(ascending=False)
            .head(8)
            .reset_index()
        )
        charts.append(
            {
                "type": "bar",
                "title": f"Ranking por {category}",
                "description": f"Soma de {numeric[0]} por categoria.",
                "data": grouped.rename(columns={category: "name", "_value": "value"}).to_dict(orient="records"),
                "x_key": "name",
                "y_key": "value",
            }
        )

    if category:
        counts = df[category].fillna("Sem categoria").astype(str).value_counts().head(8).reset_index()
        counts.columns = ["name", "value"]
        charts.append(
            {
                "type": "donut",
                "title": f"Distribuição de {category}",
                "description": "Frequência por categoria.",
                "data": counts.to_dict(orient="records"),
                "x_key": "name",
                "y_key": "value",
            }
        )

    return charts

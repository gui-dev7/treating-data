import re
import unicodedata

import pandas as pd


def standardize_column_name(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", ascii_text.lower()).strip("_")
    return cleaned or "coluna"


def make_unique_columns(columns: list[str]) -> list[str]:
    seen: dict[str, int] = {}
    result: list[str] = []
    for index, column in enumerate(columns):
        base = column or f"coluna_{index + 1}"
        count = seen.get(base, 0)
        seen[base] = count + 1
        result.append(base if count == 0 else f"{base}_{count + 1}")
    return result


def dataframe_preview(df: pd.DataFrame, limit: int = 20) -> list[dict[str, object]]:
    return df.head(limit).where(pd.notna(df), None).to_dict(orient="records")

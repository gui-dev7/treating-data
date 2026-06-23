import pandas as pd


def parse_number(value: object) -> float | None:
    if value is None or pd.isna(value):
        return None
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)

    text = str(value).strip()
    if not text:
        return None
    if any(char.isalpha() for char in text) and not any(token in text.upper() for token in ["R$", "$", "€", "£", "BRL", "USD", "EUR"]):
        return None

    is_percent = text.endswith("%")
    text = text.replace("%", "")
    text = pd.Series([text]).str.replace(r"[^\d,.\-]", "", regex=True).iloc[0]
    if text in {"", "-", ",", "."}:
        return None

    last_comma = text.rfind(",")
    last_dot = text.rfind(".")
    if last_comma > -1 and last_dot > -1:
        decimal_separator = "," if last_comma > last_dot else "."
        thousand_separator = "." if decimal_separator == "," else ","
        text = text.replace(thousand_separator, "").replace(decimal_separator, ".")
    elif last_comma > -1:
        text = text.replace(",", ".")
    elif text.count(".") > 1:
        parts = text.split(".")
        decimal = parts.pop()
        text = f"{''.join(parts)}.{decimal}"

    try:
        parsed = float(text)
    except ValueError:
        return None
    return parsed / 100 if is_percent else parsed


def numeric_series(series: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce")
    return series.map(parse_number).astype("float64")


def quality_label(score: int) -> str:
    if score >= 90:
        return "Excelente"
    if score >= 75:
        return "Bom"
    if score >= 50:
        return "Atenção"
    return "Crítico"

from typing import Any

import pandas as pd

from models.analysis import CleanRequest
from utils.formatters import make_unique_columns, standardize_column_name
from utils.statistics import numeric_series


def clean_dataframe(df: pd.DataFrame, request: CleanRequest) -> tuple[pd.DataFrame, list[str]]:
    result = df.copy()
    log: list[str] = []

    if request.trim_text:
        text_columns = result.select_dtypes(include=["object"]).columns
        for column in text_columns:
            result[column] = result[column].where(
                result[column].isna(),
                result[column]
                .astype(str)
                .str.replace(r"[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e]", " ", regex=True)
                .str.strip()
                .str.replace(r"\s+", " ", regex=True),
            )
        log.append("Espaços extras removidos de campos textuais.")

    if request.remove_empty_rows:
        before = len(result)
        result = result.dropna(how="all")
        log.append(f"{before - len(result)} linhas vazias removidas.")

    if request.remove_duplicates:
        before = len(result)
        result = result.drop_duplicates()
        log.append(f"{before - len(result)} linhas duplicadas removidas.")

    if request.fill_strategy != "keep":
        for column in result.columns:
            if request.fill_strategy == "zero":
                result[column] = result[column].fillna(0)
            elif request.fill_strategy in {"mean", "median"}:
                numeric = numeric_series(result[column])
                fill_value = numeric.mean() if request.fill_strategy == "mean" else numeric.median()
                if pd.notna(fill_value):
                    result[column] = result[column].fillna(fill_value)
            elif request.fill_strategy == "text":
                result[column] = result[column].fillna(request.fill_text)
        log.append(f"Valores ausentes preenchidos usando estratégia {request.fill_strategy}.")

    if request.standardize_columns:
        result.columns = make_unique_columns([standardize_column_name(str(column)) for column in result.columns])
        log.append("Nomes de colunas padronizados para snake_case.")

    return result, log

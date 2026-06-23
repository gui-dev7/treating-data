import csv
from io import BytesIO, StringIO

import pandas as pd
from fastapi import UploadFile

MAX_FILE_SIZE = 10 * 1024 * 1024


async def read_upload(file: UploadFile) -> tuple[pd.DataFrame, int]:
    name = file.filename or "planilha"
    extension = name.rsplit(".", 1)[-1].lower()
    if extension not in {"csv", "xlsx"}:
        raise ValueError("Formato inválido. Envie CSV ou XLSX.")

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise ValueError("Arquivo acima do limite de 10 MB.")

    if extension == "csv":
        text = decode_csv_content(content)
        delimiter = detect_csv_delimiter(text)
        dataframe = pd.read_csv(StringIO(text), sep=delimiter)
    else:
        dataframe = pd.read_excel(BytesIO(content), engine="openpyxl")

    dataframe = dataframe.dropna(how="all")
    dataframe.columns = normalize_columns(dataframe.columns)
    if dataframe.empty:
        raise ValueError("Nenhuma linha com dados foi encontrada.")
    return dataframe, len(content)


def decode_csv_content(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ValueError("Não foi possível detectar o encoding do CSV.")


def detect_csv_delimiter(text: str) -> str:
    sample = "\n".join(line for line in text.splitlines()[:20] if line.strip())
    if not sample:
        raise ValueError("CSV vazio ou sem linhas válidas.")
    try:
        return csv.Sniffer().sniff(sample, delimiters=";,\t|").delimiter
    except csv.Error:
        counts = {delimiter: sample.count(delimiter) for delimiter in [";", ",", "\t", "|"]}
        delimiter, count = max(counts.items(), key=lambda item: item[1])
        if count == 0:
            raise ValueError("Não foi possível detectar o separador do CSV.")
        return delimiter


def normalize_columns(columns: pd.Index) -> list[str]:
    seen: dict[str, int] = {}
    normalized: list[str] = []
    for index, column in enumerate(columns):
        base = " ".join(str(column if column is not None else "").replace("\ufeff", "").split())
        if not base or base.lower().startswith("unnamed:"):
            base = f"coluna_{index + 1}"
        key = base.lower()
        count = seen.get(key, 0)
        seen[key] = count + 1
        normalized.append(base if count == 0 else f"{base}_{count + 1}")
    return normalized

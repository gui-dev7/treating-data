import asyncio
from io import BytesIO

import pandas as pd
from fastapi import UploadFile

from routes.comparison_routes import compare_dataframes
from services.export_service import dataframe_to_csv_bytes
from services.file_reader import read_upload
from utils.statistics import numeric_series


def test_numeric_series_handles_locale_currency_and_percent_values():
    parsed = numeric_series(pd.Series(["1,234.56", "R$ 1.234,56", "12,5%", "texto"]))

    assert parsed.iloc[0] == 1234.56
    assert parsed.iloc[1] == 1234.56
    assert parsed.iloc[2] == 0.125
    assert pd.isna(parsed.iloc[3])


def test_csv_reader_detects_semicolon_delimiter_and_preserves_accents():
    upload = UploadFile(
        filename="vendas.csv",
        file=BytesIO("Cliente;Valor;Data\nJoão;R$ 1.234,56;31/01/2026".encode("utf-8-sig")),
    )

    dataframe, size = asyncio.run(read_upload(upload))

    assert size > 0
    assert list(dataframe.columns) == ["Cliente", "Valor", "Data"]
    assert dataframe.iloc[0]["Cliente"] == "João"


def test_csv_export_uses_utf8_bom_and_semicolon_separator():
    content = dataframe_to_csv_bytes(pd.DataFrame([{"nome": "João", "valor": 1234.56}]))

    assert content.startswith(b"\xef\xbb\xbf")
    assert "nome;valor" in content.decode("utf-8-sig")


def test_comparison_does_not_drop_repeated_keys():
    first = pd.DataFrame([{"id": "1", "valor": 10}, {"id": "1", "valor": 20}])
    second = pd.DataFrame([{"id": "1", "valor": 10}])

    comparison = compare_dataframes(first, second, "id")

    assert comparison["removed_records"] == 1
    assert comparison["changed_records"] == 0

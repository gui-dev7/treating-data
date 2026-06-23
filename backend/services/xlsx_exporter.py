import pandas as pd

from services.export_service import dataframe_to_xlsx_bytes


def export_xlsx(df: pd.DataFrame) -> bytes:
    return dataframe_to_xlsx_bytes(df)

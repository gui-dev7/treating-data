import pandas as pd

from services.export_service import dataframe_to_csv_bytes


def export_csv(df: pd.DataFrame) -> bytes:
    return dataframe_to_csv_bytes(df)

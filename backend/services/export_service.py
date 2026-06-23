from io import BytesIO

import pandas as pd
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


def dataframe_to_csv_bytes(df: pd.DataFrame) -> bytes:
    return df.to_csv(index=False, sep=";", encoding="utf-8-sig", lineterminator="\n").encode("utf-8-sig")


def dataframe_to_xlsx_bytes(df: pd.DataFrame) -> bytes:
    output = BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Dados Tratados")
        workbook = writer.book
        worksheet = workbook["Dados Tratados"]
        style_worksheet(worksheet, df)
    output.seek(0)
    return output.read()


def style_worksheet(worksheet, df: pd.DataFrame) -> None:
    worksheet.freeze_panes = "A2"
    if worksheet.max_row >= 1 and worksheet.max_column >= 1:
        worksheet.auto_filter.ref = worksheet.dimensions

    header_fill = PatternFill("solid", fgColor="F5C542")
    for cell in worksheet[1]:
        cell.font = Font(bold=True, color="111111")
        cell.fill = header_fill

    for index, column in enumerate(df.columns, start=1):
        series = df[column]
        width = min(max(len(str(column)) + 2, 12), 42)
        if not series.empty:
            width = min(max(width, int(series.astype(str).str.len().head(200).max()) + 2), 42)
        worksheet.column_dimensions[get_column_letter(index)].width = width

        lower_name = str(column).lower()
        for row in range(2, worksheet.max_row + 1):
            cell = worksheet.cell(row=row, column=index)
            if pd.api.types.is_datetime64_any_dtype(series):
                cell.number_format = "yyyy-mm-dd"
            elif pd.api.types.is_numeric_dtype(series):
                if "percent" in lower_name or "margem" in lower_name or "taxa" in lower_name:
                    cell.number_format = "0.00%"
                elif "valor" in lower_name or "preco" in lower_name or "receita" in lower_name:
                    cell.number_format = '"R$" #,##0.00'
                else:
                    cell.number_format = "#,##0.00"

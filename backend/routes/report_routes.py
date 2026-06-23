from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from routes.analysis_routes import build_analysis
from services.csv_exporter import export_csv
from services.pdf_generator import report_to_pdf_bytes
from services.store import get_dataset
from services.xlsx_exporter import export_xlsx

router = APIRouter(tags=["report-export"])


@router.get("/report/{file_id}")
def report(file_id: str) -> list[str]:
    try:
        return build_analysis(file_id).report
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/export/csv/{file_id}")
def export_csv_route(file_id: str) -> Response:
    try:
        stored = get_dataset(file_id)
        return Response(
            content=export_csv(stored.dataframe),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="treating_data_{stored.file_id}.csv"'},
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/export/xlsx/{file_id}")
def export_xlsx_route(file_id: str) -> Response:
    try:
        stored = get_dataset(file_id)
        return Response(
            content=export_xlsx(stored.dataframe),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="treating_data_{stored.file_id}.xlsx"'},
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/export/pdf/{file_id}")
@router.get("/export/report/{file_id}")
def export_pdf_route(file_id: str) -> Response:
    try:
        stored = get_dataset(file_id)
        analysis = build_analysis(file_id)
        pdf = report_to_pdf_bytes("Treating Data - Relatório técnico", analysis.report)
        return Response(
            content=pdf,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="treating_data_relatorio_{stored.file_id}.pdf"'},
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/export/cleaned/csv/{file_id}")
def export_cleaned_csv_route(file_id: str) -> Response:
    return export_csv_route(file_id)


@router.get("/export/cleaned/xlsx/{file_id}")
def export_cleaned_xlsx_route(file_id: str) -> Response:
    return export_xlsx_route(file_id)

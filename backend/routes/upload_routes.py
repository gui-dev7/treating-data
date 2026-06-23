from fastapi import APIRouter, HTTPException, UploadFile

from models.file import FileSummary
from services.data_profiler import column_profiles, profile_dataframe
from services.file_reader import read_upload
from services.rule_engine import detect_issues
from services.store import add_history, get_dataset, save_dataset
from utils.formatters import dataframe_preview

router = APIRouter(tags=["upload"])


@router.post("/upload", response_model=FileSummary)
async def upload(file: UploadFile) -> FileSummary:
    try:
        dataframe, size = await read_upload(file)
        stored = save_dataset(file.filename or "planilha", size, dataframe)
        columns = column_profiles(dataframe)
        issues = detect_issues(dataframe, columns)
        profile = profile_dataframe(dataframe, issues)
        add_history(stored, int(profile["quality_score"]))
        return FileSummary(
            file_id=stored.file_id,
            name=stored.name,
            rows=int(dataframe.shape[0]),
            columns=int(dataframe.shape[1]),
            size=size,
            status=stored.status,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/preview/{file_id}")
def preview(file_id: str) -> dict[str, object]:
    try:
        stored = get_dataset(file_id)
        return {
            "file_id": file_id,
            "columns": list(stored.dataframe.columns),
            "rows": dataframe_preview(stored.dataframe),
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

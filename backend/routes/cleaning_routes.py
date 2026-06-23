from fastapi import APIRouter, HTTPException

from models.analysis import CleanRequest
from services.data_cleaner import clean_dataframe
from services.data_profiler import column_profiles, profile_dataframe
from services.rule_engine import detect_issues
from services.store import add_history, get_dataset, save_dataset

router = APIRouter(tags=["cleaning"])


@router.post("/clean/{file_id}")
def clean(file_id: str, request: CleanRequest) -> dict[str, object]:
    try:
        stored = get_dataset(file_id)
        cleaned, log = clean_dataframe(stored.dataframe, request)
        cleaned_name = stored.name.replace(".csv", "_limpa.csv").replace(".xlsx", "_limpa.xlsx")
        cleaned_stored = save_dataset(cleaned_name, stored.size, cleaned)
        columns = column_profiles(cleaned)
        issues = detect_issues(cleaned, columns)
        profile = profile_dataframe(cleaned, issues)
        add_history(cleaned_stored, int(profile["quality_score"]))
        return {
            "file_id": cleaned_stored.file_id,
            "name": cleaned_stored.name,
            "rows": int(cleaned.shape[0]),
            "columns": int(cleaned.shape[1]),
            "log": log,
            "profile": profile,
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

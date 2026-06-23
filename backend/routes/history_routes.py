from fastapi import APIRouter, HTTPException

from services.store import HISTORY

router = APIRouter(tags=["history"])


@router.get("/history")
def history() -> list[dict[str, object]]:
    return HISTORY


@router.delete("/history/{analysis_id}")
def delete_history(analysis_id: str) -> dict[str, str]:
    index = next((position for position, item in enumerate(HISTORY) if item["analysis_id"] == analysis_id), None)
    if index is None:
        raise HTTPException(status_code=404, detail="Histórico não encontrado.")
    HISTORY.pop(index)
    return {"status": "deleted"}

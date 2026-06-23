from pydantic import BaseModel


class HistoryItem(BaseModel):
    analysis_id: str
    file_id: str
    name: str
    created_at: str
    rows: int
    columns: int
    quality_score: int
    status: str

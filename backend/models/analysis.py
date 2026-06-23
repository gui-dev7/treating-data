from typing import Any

from pydantic import BaseModel


class CleanRequest(BaseModel):
    remove_duplicates: bool = True
    trim_text: bool = True
    standardize_columns: bool = True
    remove_empty_rows: bool = True
    fill_strategy: str = "keep"
    fill_text: str = "N/A"


class ComparisonRequest(BaseModel):
    file_a_id: str
    file_b_id: str
    key_column: str | None = None


class AnalysisResponse(BaseModel):
    profile: dict[str, Any]
    columns: list[dict[str, Any]]
    issues: list[dict[str, Any]]
    kpis: dict[str, Any]
    charts: list[dict[str, Any]]
    report: list[str]

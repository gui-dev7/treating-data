from pydantic import BaseModel


class FileSummary(BaseModel):
    file_id: str
    name: str
    rows: int
    columns: int
    size: int
    status: str

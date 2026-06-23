from dataclasses import dataclass
from datetime import datetime
from uuid import uuid4

import pandas as pd


@dataclass
class StoredDataset:
    file_id: str
    name: str
    size: int
    dataframe: pd.DataFrame
    created_at: str
    status: str = "Concluída"


DATASETS: dict[str, StoredDataset] = {}
HISTORY: list[dict[str, object]] = []
COMPARISONS: dict[str, dict[str, object]] = {}


def save_dataset(name: str, size: int, dataframe: pd.DataFrame) -> StoredDataset:
    file_id = f"file_{uuid4()}"
    stored = StoredDataset(
        file_id=file_id,
        name=name,
        size=size,
        dataframe=dataframe,
        created_at=datetime.utcnow().isoformat(),
    )
    DATASETS[file_id] = stored
    return stored


def get_dataset(file_id: str) -> StoredDataset:
    if file_id not in DATASETS:
        raise KeyError(f"Arquivo {file_id} não encontrado.")
    return DATASETS[file_id]


def add_history(stored: StoredDataset, quality_score: int) -> dict[str, object]:
    item = {
        "analysis_id": f"analysis_{uuid4()}",
        "file_id": stored.file_id,
        "name": stored.name,
        "created_at": stored.created_at,
        "rows": int(stored.dataframe.shape[0]),
        "columns": int(stored.dataframe.shape[1]),
        "quality_score": int(quality_score),
        "status": stored.status,
    }
    HISTORY.insert(0, item)
    return item

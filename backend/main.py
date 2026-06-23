from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.analysis_routes import router as analysis_router
from routes.cleaning_routes import router as cleaning_router
from routes.comparison_routes import router as comparison_router
from routes.history_routes import router as history_router
from routes.report_routes import router as report_router
from routes.upload_routes import router as upload_router

app = FastAPI(title="Treating Data API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(upload_router)
app.include_router(analysis_router)
app.include_router(cleaning_router)
app.include_router(report_router)
app.include_router(history_router)
app.include_router(comparison_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

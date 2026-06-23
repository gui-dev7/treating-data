from fastapi import APIRouter, HTTPException

from models.analysis import AnalysisResponse
from services.chart_engine import suggest_charts
from services.data_profiler import column_profiles, profile_dataframe
from services.kpi_engine import calculate_kpis
from services.report_generator import generate_report
from services.rule_engine import detect_issues
from services.store import get_dataset

router = APIRouter(tags=["analysis"])


def build_analysis(file_id: str) -> AnalysisResponse:
    stored = get_dataset(file_id)
    columns = column_profiles(stored.dataframe)
    issues = detect_issues(stored.dataframe, columns)
    profile = profile_dataframe(stored.dataframe, issues)
    kpis = calculate_kpis(stored.dataframe, columns)
    charts = suggest_charts(stored.dataframe, columns)
    report = generate_report(stored.name, profile, issues, kpis)
    return AnalysisResponse(
        profile=profile,
        columns=columns,
        issues=issues,
        kpis=kpis,
        charts=charts,
        report=report,
    )


@router.get("/analysis/{file_id}", response_model=AnalysisResponse)
def analysis(file_id: str) -> AnalysisResponse:
    try:
        return build_analysis(file_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/profile/{file_id}")
def profile(file_id: str) -> dict[str, object]:
    return analysis(file_id).profile


@router.get("/quality/{file_id}")
def quality(file_id: str) -> list[dict[str, object]]:
    return analysis(file_id).issues


@router.get("/kpis/{file_id}")
def kpis(file_id: str) -> dict[str, object]:
    return analysis(file_id).kpis


@router.get("/charts/{file_id}")
def charts(file_id: str) -> list[dict[str, object]]:
    return analysis(file_id).charts

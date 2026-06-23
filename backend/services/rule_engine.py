from typing import Any

import pandas as pd

from utils.statistics import numeric_series, parse_number
from utils.validators import is_valid_cnpj, is_valid_cpf, is_valid_email, is_valid_phone


def infer_column_type(series: pd.Series) -> str:
    non_null = series.dropna()
    if non_null.empty:
        return "empty"

    as_number = numeric_series(non_null)
    as_date = pd.to_datetime(non_null, errors="coerce", dayfirst=True)
    number_ratio = as_number.notna().mean()
    date_ratio = as_date.notna().mean()
    email_ratio = non_null.astype(str).map(is_valid_email).mean()
    cpf_ratio = non_null.astype(str).map(is_valid_cpf).mean()
    cnpj_ratio = non_null.astype(str).map(is_valid_cnpj).mean()
    phone_ratio = non_null.astype(str).map(is_valid_phone).mean()
    currency_ratio = non_null.astype(str).map(_looks_like_currency).mean()
    percent_ratio = non_null.astype(str).map(_looks_like_percent).mean()
    boolean_ratio = non_null.astype(str).map(_looks_like_boolean).mean()
    status_ratio = non_null.astype(str).map(_looks_like_status).mean()
    identifier_ratio = non_null.astype(str).map(_looks_like_identifier).mean()
    unique_count = non_null.astype(str).str.strip().nunique()
    category_limit = max(2, min(30, int(len(non_null) * 0.25)))

    if email_ratio >= 0.7:
        return "email"
    if cpf_ratio >= 0.7:
        return "cpf"
    if cnpj_ratio >= 0.7:
        return "cnpj"
    if phone_ratio >= 0.75:
        return "phone"
    if currency_ratio >= 0.8:
        return "currency"
    if percent_ratio >= 0.8:
        return "percent"
    if boolean_ratio >= 0.8:
        return "boolean"
    if identifier_ratio >= 0.8:
        return "identifier"
    if number_ratio >= 0.8:
        return "number"
    if date_ratio >= 0.8:
        return "date"
    if status_ratio >= 0.7:
        return "status"
    if unique_count <= category_limit:
        return "category"
    return "text"


def detect_issues(df: pd.DataFrame, columns: list[dict[str, Any]]) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    duplicate_rows = int(df.duplicated().sum())
    if duplicate_rows:
        issues.append(_issue("Linhas duplicadas", "Alta", "Todas", duplicate_rows, "Remover registros repetidos."))

    for column in columns:
        name = str(column["name"])
        series = df[name]
        null_count = int(series.isna().sum())
        if null_count:
            issues.append(_issue("Valores vazios", "Media", name, null_count, "Preencher, remover ou manter vazio com regra definida."))
        if null_count / max(len(df), 1) >= 0.3:
            issues.append(_issue("Coluna com muitos dados ausentes", "Alta", name, null_count, "Revisar origem ou remover coluna sem utilidade."))

        if column["type"] == "email":
            invalid = int((~series.dropna().astype(str).map(is_valid_email)).sum())
            if invalid:
                issues.append(_issue("E-mails inválidos", "Media", name, invalid, "Corrigir valores fora do formato nome@dominio.com."))

        if column["type"] == "phone":
            invalid = int((~series.dropna().astype(str).map(is_valid_phone)).sum())
            if invalid:
                issues.append(_issue("Telefones inválidos", "Media", name, invalid, "Padronizar telefones para 10 ou 11 dígitos."))

        if column["type"] in {"number", "currency", "percent"}:
            numeric = numeric_series(series)
            negative = int((numeric < 0).sum())
            if negative:
                issues.append(_issue("Valores numéricos negativos suspeitos", "Media", name, negative, "Confirmar se negativos são válidos para esta métrica."))
            mean = numeric.mean()
            std = numeric.std()
            if pd.notna(std) and std > 0:
                outliers = int(((numeric > mean + 2 * std) | (numeric < mean - 2 * std)).sum())
                if outliers:
                    issues.append(_issue("Valores extremos", "Alta", name, outliers, "Revisar valores fora de 2 desvios padrão."))

    return issues


def _issue(title: str, severity: str, column: str, occurrences: int, suggestion: str) -> dict[str, Any]:
    return {
        "title": title,
        "severity": severity,
        "column": column,
        "occurrences": occurrences,
        "suggestion": suggestion,
    }


def _looks_like_currency(value: str) -> bool:
    return any(token in value for token in ["R$", "$", "€", "£"]) and parse_number(value) is not None


def _looks_like_percent(value: str) -> bool:
    return "%" in value and parse_number(value) is not None


def _looks_like_boolean(value: str) -> bool:
    normalized = _normalize(value)
    return normalized in {"sim", "nao", "true", "false", "verdadeiro", "falso", "yes", "no", "1", "0", "ativo", "inativo"}


def _looks_like_status(value: str) -> bool:
    normalized = _normalize(value)
    return normalized in {"ativo", "inativo", "pendente", "concluido", "cancelado", "aprovado", "reprovado", "aberto", "fechado", "finalizado"}


def _looks_like_identifier(value: str) -> bool:
    text = value.strip()
    if not text or parse_number(text) is not None or _looks_like_percent(text) or _looks_like_currency(text):
        return False
    return bool(pd.Series([text]).str.match(r"^[A-Za-z]*[-_./]?\d+[A-Za-z0-9._/-]*$").iloc[0])


def _normalize(value: str) -> str:
    return (
        value.strip()
        .lower()
        .replace("ã", "a")
        .replace("á", "a")
        .replace("à", "a")
        .replace("â", "a")
        .replace("é", "e")
        .replace("ê", "e")
        .replace("í", "i")
        .replace("ó", "o")
        .replace("ô", "o")
        .replace("õ", "o")
        .replace("ú", "u")
        .replace("ç", "c")
    )

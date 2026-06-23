from typing import Any


def generate_report(name: str, profile: dict[str, Any], issues: list[dict[str, Any]], kpis: dict[str, Any]) -> list[str]:
    first_numeric = (kpis.get("numeric") or [None])[0]
    return [
        f'A planilha "{name}" possui {profile["total_rows"]} registros distribuídos em {profile["total_columns"]} colunas.',
        f'Foram identificados {profile["duplicate_rows"]} registros duplicados e {profile["empty_values"]} valores ausentes.',
        f'O score geral de qualidade dos dados é {profile["quality_score"]}/100, classificado como {profile["quality_label"]}.',
        f"Foram detectados {len(issues)} tipos de problemas por regras fixas.",
        (
            f'A coluna numérica "{first_numeric["column"]}" tem média {first_numeric["average"]:.2f} e soma {first_numeric["sum"]:.2f}.'
            if first_numeric
            else "Nenhuma coluna numérica suficiente foi detectada."
        ),
    ]

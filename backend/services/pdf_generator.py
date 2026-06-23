from io import BytesIO

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def report_to_pdf_bytes(title: str, paragraphs: list[str]) -> bytes:
    output = BytesIO()
    pdf = canvas.Canvas(output, pagesize=A4)
    width, height = A4
    y = height - 48
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(44, y, title)
    y -= 32
    pdf.setFont("Helvetica", 10)
    for paragraph in paragraphs:
        for line in _wrap(paragraph, 92):
            if y < 56:
                pdf.showPage()
                y = height - 48
                pdf.setFont("Helvetica", 10)
            pdf.drawString(44, y, line)
            y -= 14
        y -= 6
    pdf.save()
    output.seek(0)
    return output.read()


def _wrap(text: str, limit: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        if len(f"{current} {word}".strip()) > limit:
            lines.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    if current:
        lines.append(current)
    return lines

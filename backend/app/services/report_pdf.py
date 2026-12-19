"""Resident's own PDF copy of a report (D-013).

Includes: reference, dates, area, description, the resident's photo (re-encoded,
EXIF stripped), the saved AI assessment if any, and truthful handoff statuses.
Never includes: the report access token, the report UUID, contact details,
storage paths, or anything claiming a complaint was sent or resolved by us.
"""

import io
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

from fpdf import FPDF
from PIL import Image
from pydantic import ValidationError

from app.core.errors import AppError
from app.core.jurisdictions import state_name
from app.core.settings import Settings
from app.schemas.analysis import IncidentAnalysisResult
from app.schemas.handoff import SubmissionSummary
from app.services.handoff import list_submissions
from app.services.report_access import authorize_report_for_access


IST = timezone(timedelta(hours=5, minutes=30), "IST")
MAX_IMAGE_PX = 1400
DISCLAIMER = (
    "Nigrani AI is an independent citizen reporting tool. It is not affiliated with or "
    "endorsed by any government body. This document is the resident's own copy of their "
    "report; it is not an official acknowledgement."
)
AI_NOTE = (
    "AI findings describe only what is visible in the photo. They are preliminary, may be "
    "wrong, and do not prove a cause, source, culprit, legal violation or health impact."
)
REPORT_STATUS = {
    "RECEIVED": "Received",
    "ANALYSIS_PENDING": "AI assessment in progress",
    "ANALYSIS_READY": "AI assessment ready",
    "NEEDS_REVIEW": "Needs review",
    "DRAFT_READY": "Complaint draft ready",
    "CLOSED": "Closed",
}
HANDOFF_STATUS = {
    "COMPOSE_OPENED": "Email compose opened - not confirmed as sent",
    "PORTAL_OPENED": "Official portal opened - not confirmed as submitted",
    "USER_CONFIRMED_SENT": "Resident reported: email sent",
    "USER_CONFIRMED_SUBMITTED": "Resident reported: complaint submitted",
}
_PUNCTUATION = str.maketrans(
    {"\u2014": "-", "\u2013": "-", "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
     "\u2026": "...", "\u2022": "-", "\u20b9": "Rs ", "\u00a0": " "}
)


class ReportPdfError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REPORT_PDF_FAILED",
            message="The report PDF could not be created right now. Please try again.",
            status_code=503,
        )


@dataclass
class ReportPdfData:
    reference: str
    submitted_at: datetime
    status: str
    description: str
    locality: str
    landmark: str | None = None
    state: str | None = None
    city: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    photo_jpeg: bytes | None = None
    analysis: IncidentAnalysisResult | None = None
    submissions: list[SubmissionSummary] = field(default_factory=list)
    generated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


def pdf_text(value: object) -> str:
    """Core PDF fonts are Latin-1 only; unsupported characters become '?'."""
    text = str(value).translate(_PUNCTUATION)
    return text.encode("latin-1", errors="replace").decode("latin-1")


def _when(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(IST).strftime("%d %b %Y, %H:%M IST")


def safe_photo_jpeg(raw: bytes) -> bytes | None:
    """Re-encode to a bounded RGB JPEG; drops EXIF (including any GPS tags)."""
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.thumbnail((MAX_IMAGE_PX, MAX_IMAGE_PX))
            out = io.BytesIO()
            img.convert("RGB").save(out, format="JPEG", quality=85)
            return out.getvalue()
    except Exception:
        return None


class _Pdf(FPDF):
    def footer(self) -> None:
        self.set_y(-14)
        self.set_font("Helvetica", size=7)
        self.set_text_color(110, 110, 110)
        self.cell(0, 5, pdf_text(f"Nigrani AI - independent citizen tool - page {self.page_no()}/{{nb}}"),
                  align="C")


def render_report_pdf(data: ReportPdfData) -> bytes:
    pdf = _Pdf(format="A4")
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.set_margins(16, 16, 16)
    pdf.add_page()

    def heading(text: str) -> None:
        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 8, pdf_text(text), new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(16, 185, 129)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
        pdf.ln(2)

    def para(text: str, size: float = 10, style: str = "") -> None:
        pdf.set_font("Helvetica", style, size)
        pdf.set_text_color(30, 41, 59)
        pdf.multi_cell(0, 5.2, pdf_text(text), new_x="LMARGIN", new_y="NEXT")

    def row(label: str, value: str | None) -> None:
        if not value:
            return
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(38, 6, pdf_text(label))
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(15, 23, 42)
        pdf.multi_cell(0, 6, pdf_text(value), new_x="LMARGIN", new_y="NEXT")

    def bullets(items: list[str]) -> None:
        for item in items:
            para(f"- {item}")

    # Title
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 10, "Citizen incident report", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(0, 5, pdf_text(f"Reference {data.reference} - generated {_when(data.generated_at)}"),
             new_x="LMARGIN", new_y="NEXT")

    heading("Report")
    row("Reference", data.reference)
    row("Submitted", _when(data.submitted_at))
    row("Status", REPORT_STATUS.get(data.status, data.status))
    row("State", data.state)
    row("City", data.city)
    row("Locality", data.locality)
    row("Landmark", data.landmark)
    if data.latitude is not None and data.longitude is not None:
        row("GPS (shared)", f"{data.latitude:.5f}, {data.longitude:.5f}")

    heading("Description")
    para(data.description)

    if data.photo_jpeg:
        heading("Photo evidence")
        with Image.open(io.BytesIO(data.photo_jpeg)) as img:
            w_px, h_px = img.size
        max_w = pdf.w - pdf.l_margin - pdf.r_margin
        max_h = 120.0
        scale = min(max_w / w_px, max_h / h_px)
        width, height = w_px * scale, h_px * scale
        if pdf.get_y() + height > pdf.h - 20:
            pdf.add_page()
        pdf.image(io.BytesIO(data.photo_jpeg), x=pdf.l_margin, w=width, h=height)
        pdf.ln(2)

    if data.analysis:
        a = data.analysis
        heading("AI-assisted assessment (preliminary)")
        row("Category", a.incident_category.value.replace("_", " ").capitalize())
        row("Confidence", a.confidence_level.value.capitalize())
        para(a.factual_summary)
        pdf.ln(1)
        para("Visual observations", style="B")
        bullets([str(o) for o in a.visual_observations])
        para("Visible evidence", style="B")
        bullets([str(o) for o in a.visible_evidence])
        para("Uncertainties", style="B")
        bullets([str(o) for o in a.uncertainties])
        pdf.ln(1)
        para(AI_NOTE, size=8, style="I")

    heading("Complaint handoffs")
    if data.submissions:
        for s in data.submissions:
            who = s.authority_name or ("Email" if s.kind == "EMAIL" else "Official portal")
            line = f"{who}: {HANDOFF_STATUS.get(s.status, s.status)} ({_when(s.created_at)})"
            if s.acknowledgement_reference:
                line += f". Complaint number reported by resident: {s.acknowledgement_reference}"
            para(f"- {line}")
        para("Nigrani AI never sends complaints itself. Statuses above reflect only what the "
             "resident opened or reported.", size=8, style="I")
    else:
        para("No complaint has been opened from Nigrani AI yet.")

    pdf.ln(4)
    para(DISCLAIMER, size=8, style="I")
    return bytes(pdf.output())


def _load_analysis(repository: Any, report_id: str) -> IncidentAnalysisResult | None:
    try:
        row = repository.get_analysis_by_report_id(report_id)
    except Exception:
        return None
    if not row or row.get("analysis_status") != "COMPLETED" or not isinstance(row.get("result"), dict):
        return None
    try:
        return IncidentAnalysisResult.model_validate(row["result"])
    except ValidationError:
        return None


def build_report_pdf(
    *,
    report_id: str,
    access_token: str,
    settings: Settings,
    repository: Any,
    storage: Any,
    now: datetime | None = None,
) -> tuple[str, bytes]:
    """Authorize first, then assemble. Returns (reference, pdf bytes)."""
    report = authorize_report_for_access(
        report_id=report_id,
        access_token=access_token,
        repository=repository,
        token_ttl_days=settings.report_access_token_ttl_days,
        now=now,
    )
    rid = str(report["id"])

    photo = None
    key = report.get("image_storage_key")
    if isinstance(key, str) and key:
        try:
            photo = safe_photo_jpeg(storage.download(key))
        except Exception:
            photo = None  # still produce the PDF without the photo

    submissions = list_submissions(
        report_id=rid, access_token=access_token, settings=settings, repository=repository, now=now
    ).submissions

    try:
        submitted_raw = str(report["created_at"]).replace("Z", "+00:00")
        data = ReportPdfData(
            reference=str(report["reference"]),
            submitted_at=datetime.fromisoformat(submitted_raw),
            status=str(report.get("status") or "RECEIVED"),
            description=str(report["user_description"]),
            locality=str(report["locality"]),
            landmark=report.get("landmark") or None,
            state=state_name(report.get("state_code")),
            city=report.get("city") or None,
            latitude=report.get("latitude"),
            longitude=report.get("longitude"),
            photo_jpeg=photo,
            analysis=_load_analysis(repository, rid),
            submissions=submissions,
            generated_at=now or datetime.now(timezone.utc),
        )
        return data.reference, render_report_pdf(data)
    except AppError:
        raise
    except Exception as exc:
        raise ReportPdfError() from exc

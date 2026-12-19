"""D-013 resident PDF copy: content, privacy, auth, photo handling and HTTP."""

import io
import zlib
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.api.routes import reports as reports_routes
from app.core.errors import ReportAccessDeniedError
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.services.report_pdf import build_report_pdf, pdf_text, safe_photo_jpeg


REPORT_ID = "11111111-1111-4111-8111-111111111111"
NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)
ANALYSIS = {
    "incident_category": "garbage_accumulation",
    "factual_summary": "A pile of mixed refuse beside a road.",
    "visual_observations": ["Mixed refuse on unpaved ground."],
    "visible_evidence": ["Plastic bags in the pile."],
    "uncertainties": ["Origin is not visible."],
    "confidence_level": "medium",
    "requires_human_review": True,
}


def settings() -> Settings:
    return Settings(_env_file=None, app_env="test")


def make_report(token: str) -> dict[str, Any]:
    return {
        "id": REPORT_ID,
        "reference": "NG-2026-PDF234",
        "access_token_hash": hash_report_access_token(token),
        "status": "DRAFT_READY",
        "user_description": "Garbage pile near the roadside \u2014 smells bad.",
        "locality": "Bhalswa Dairy",
        "landmark": "Near the bus stop",
        "state_code": "DL",
        "city": "Delhi",
        "latitude": 28.7623,
        "longitude": 77.1673,
        "contact_name": "Asha Resident",
        "contact_phone": "9876543210",
        "contact_email": "asha@example.test",
        "image_storage_key": f"{REPORT_ID}/opaque.png",
        "image_mime_type": "image/png",
        "image_size_bytes": 1234,
        "created_at": "2026-12-19T09:00:00Z",
    }


def png_bytes() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (120, 140, 90)).save(out, format="PNG")
    return out.getvalue()


class FakeRepo:
    def __init__(self, report: dict[str, Any], analysis: dict[str, Any] | None = None,
                 submissions: list[dict[str, Any]] | None = None) -> None:
        self.report = report
        self.analysis = analysis
        self.submissions = submissions or []

    def get_by_id(self, report_id: str) -> dict[str, Any] | None:
        return self.report if report_id == self.report["id"] else None

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None:
        return self.analysis

    def list_submissions(self, report_id: str) -> list[dict[str, Any]]:
        return self.submissions


class FakeStorage:
    def __init__(self, data: bytes | None = None, fail: bool = False) -> None:
        self.data = data if data is not None else png_bytes()
        self.fail = fail

    def download(self, object_path: str) -> bytes:
        if self.fail:
            raise RuntimeError("storage down")
        return self.data


def pdf_plain_text(pdf: bytes) -> str:
    """Decompress fpdf2 content streams so tests can search the visible text."""
    chunks: list[str] = []
    start = 0
    while True:
        s = pdf.find(b"stream\n", start)
        if s == -1:
            break
        e = pdf.find(b"endstream", s)
        raw = pdf[s + 7 : e].rstrip(b"\r\n")
        try:
            chunks.append(zlib.decompress(raw).decode("latin-1"))
        except zlib.error:
            pass
        start = e + 9
    return "\n".join(chunks)


SUBMISSION = {
    "id": "22222222-2222-4222-8222-222222222222",
    "report_id": REPORT_ID,
    "channel": "EMAIL",
    "authority_name": "MCD",
    "status": "COMPOSE_OPENED",
    "self_reported": False,
    "acknowledgement_reference": None,
    "acknowledgement_reference_source": None,
    "created_at": "2026-12-19T09:30:00Z",
    "confirmed_at": None,
}


def build(token: str, repo: FakeRepo, storage: FakeStorage | None = None) -> tuple[str, bytes]:
    return build_report_pdf(report_id=REPORT_ID, access_token=token, settings=settings(),
                            repository=repo, storage=storage or FakeStorage(), now=NOW)


def test_pdf_contains_report_analysis_and_truthful_status_but_no_secrets() -> None:
    token = generate_report_access_token()
    repo = FakeRepo(make_report(token), {"analysis_status": "COMPLETED", "result": ANALYSIS}, [SUBMISSION])

    reference, pdf = build(token, repo)
    text = pdf_plain_text(pdf)

    assert reference == "NG-2026-PDF234"
    assert pdf.startswith(b"%PDF")
    for expected in ("NG-2026-PDF234", "Bhalswa Dairy", "Delhi", "Garbage pile near the roadside - smells bad.",
                     "Mixed refuse on unpaved ground.", "Origin is not visible.",
                     "not confirmed as sent", "independent citizen reporting tool"):
        assert expected in text, expected
    for forbidden in (token, REPORT_ID, "Asha", "9876543210", "asha@example.test", "opaque.png"):
        assert forbidden not in text, forbidden
        assert forbidden.encode() not in pdf, forbidden
    assert b"/Subtype /Image" in pdf


def test_pdf_still_builds_without_photo_or_analysis() -> None:
    token = generate_report_access_token()
    report = make_report(token)
    report["latitude"] = report["longitude"] = None

    _ref, pdf = build(token, FakeRepo(report), FakeStorage(fail=True))
    text = pdf_plain_text(pdf)

    assert b"/Subtype /Image" not in pdf
    assert "GPS" not in text
    assert "No complaint has been opened" in text


def test_wrong_token_is_denied_before_reading_storage() -> None:
    token = generate_report_access_token()
    storage = FakeStorage()
    storage.download = lambda _p: pytest.fail("storage read before authorization")  # type: ignore[method-assign]

    with pytest.raises(ReportAccessDeniedError):
        build(generate_report_access_token(), FakeRepo(make_report(token)), storage)


def test_photo_is_reencoded_without_exif() -> None:
    img = Image.new("RGB", (3000, 2000), (10, 20, 30))
    exif = Image.Exif()
    exif[0x8825] = {2: (28, 45, 0)}  # GPS IFD
    raw = io.BytesIO()
    img.save(raw, format="JPEG", exif=exif.tobytes())

    out = safe_photo_jpeg(raw.getvalue())

    assert out is not None
    with Image.open(io.BytesIO(out)) as cleaned:
        assert max(cleaned.size) <= 1400
        assert not cleaned.getexif()
    assert safe_photo_jpeg(b"not an image") is None


def test_unsupported_characters_are_replaced_not_crashing() -> None:
    assert pdf_text("\u0915\u091a\u0930\u093e \u2014 \u20b9100") == "???? - Rs 100"


def make_client(monkeypatch: pytest.MonkeyPatch, repo: FakeRepo) -> TestClient:
    app = create_app(settings())
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    monkeypatch.setattr(reports_routes, "SupabaseReportRepository", lambda client: repo)
    monkeypatch.setattr(reports_routes, "SupabaseEvidenceStorage", lambda client, bucket: FakeStorage())
    return TestClient(app)


def test_http_pdf_download(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    client = make_client(monkeypatch, FakeRepo(make_report(token)))

    ok = client.get(f"/api/v1/reports/{REPORT_ID}/pdf", headers={"X-Report-Access-Token": token})
    assert ok.status_code == 200
    assert ok.headers["content-type"] == "application/pdf"
    assert ok.headers["content-disposition"] == 'attachment; filename="nigrani-report-NG-2026-PDF234.pdf"'
    assert ok.headers["cache-control"] == "no-store"

    missing = client.get(f"/api/v1/reports/{REPORT_ID}/pdf")
    assert missing.status_code == 401
    wrong = client.get(f"/api/v1/reports/{REPORT_ID}/pdf",
                       headers={"X-Report-Access-Token": generate_report_access_token()})
    assert wrong.status_code == 404

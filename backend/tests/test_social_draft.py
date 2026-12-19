"""M4.1/M4.2 social draft tests: separate consent, privacy filtering, no publishing."""

from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.routes import reports as reports_routes
from app.core.errors import (
    PublicSharingConsentRequiredError,
    ReportAccessDeniedError,
    ReviewRequiredError,
    SocialDraftPersistenceError,
)
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.schemas.social import SocialDraftRequest
from app.services.social_draft import (
    X_CHARACTER_LIMIT,
    broad_locality,
    create_social_draft,
    scrub_public_text,
)


REPORT_ID = "11111111-1111-4111-8111-111111111111"
NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)
CONTACT = {
    "contact_name": "Asha Verma",
    "contact_email": "asha@example.test",
    "contact_phone": "+91 98765 43210",
}
SUMMARY = "Mixed waste is piled beside the road next to a water body."


def make_report(token: str, **overrides: Any) -> dict[str, object]:
    row: dict[str, object] = {
        "id": REPORT_ID,
        "reference": "NG-2026-ABC234",
        "access_token_hash": hash_report_access_token(token),
        "status": "DRAFT_READY",
        "user_description": "Garbage near the road.",
        "locality": "H.No 42, Bhalswa Dairy, North West Delhi 110042",
        "landmark": "Near Sharma General Store",
        "latitude": 28.76237,
        "longitude": 77.1673,
        "image_storage_key": f"{REPORT_ID}/opaque.png",
        "image_mime_type": "image/png",
        "image_size_bytes": 1234,
        "created_at": "2026-12-19T09:00:00Z",
    }
    row.update(overrides)
    return row


class FakeRepository:
    def __init__(self, report: dict[str, object], *, summary: str | None = SUMMARY,
                 category: str | None = "garbage_accumulation", fail_insert: bool = False) -> None:
        self.report = report
        self.context = {"resident_description": summary, **CONTACT}
        self.category = category
        self.fail_insert = fail_insert
        self.submissions: list[dict[str, Any]] = []
        self.events: list[dict[str, Any]] = []
        self.consent_marks: list[str] = []

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        return self.report if report_id == REPORT_ID else None

    def get_social_context(self, report_id: str) -> dict[str, Any] | None:
        return self.context

    def get_latest_reviewed_category(self, report_id: str) -> str | None:
        return self.category

    def insert_submission(self, record: dict[str, Any]) -> dict[str, Any]:
        if self.fail_insert:
            raise RuntimeError("db detail")
        row = {**record, "id": "bbbbbbbb-bbbb-4bbb-8bbb-000000000001"}
        self.submissions.append(row)
        return row

    def mark_public_sharing_consent(self, report_id: str, at: str) -> None:
        self.consent_marks.append(at)

    def insert_event(self, event: dict[str, Any]) -> None:
        self.events.append(event)


def draft(token: str, repo: FakeRepository, platform: str = "X", consent: bool = True):
    return create_social_draft(
        report_id=REPORT_ID, access_token=token,
        request=SocialDraftRequest(platform=platform, consent_public_sharing=consent),  # type: ignore[arg-type]
        settings=Settings(_env_file=None), repository=repo, now=NOW,  # type: ignore[arg-type]
    )


PRIVATE_STRINGS = [
    "Asha", "Verma", "asha@example.test", "98765", "43210", "28.76237", "77.1673",
    "Sharma General Store", "H.No 42", "110042", "NG-2026-ABC234",
]


# --- Privacy helpers -------------------------------------------------------------


def test_scrub_removes_contacts_emails_phones_urls_and_coordinates() -> None:
    text = (
        "Call Asha Verma on +91 98765 43210 or asha@example.test, see https://maps.example/x "
        "at 28.76237, 77.1673. Bin number 12 is full."
    )
    scrubbed, changed = scrub_public_text(text, list(CONTACT.values()))

    assert changed is True
    for value in ("Asha Verma", "98765", "asha@example.test", "https://", "28.76237", "77.1673"):
        assert value not in scrubbed
    assert "Bin number 12 is full." in scrubbed  # short numbers are kept


def test_scrub_leaves_clean_text_unchanged() -> None:
    scrubbed, changed = scrub_public_text(SUMMARY, list(CONTACT.values()))
    assert scrubbed == SUMMARY and changed is False


def test_broad_locality_drops_parts_with_digits() -> None:
    assert broad_locality("H.No 42, Bhalswa Dairy, North West Delhi 110042", []) == "Bhalswa Dairy"
    assert broad_locality("Flat 7B 2nd floor", []) == "Delhi"
    assert broad_locality("Bhalswa, asha@example.test", []) == "Bhalswa"


# --- Service -------------------------------------------------------------------------


def test_x_draft_is_cautious_private_and_within_limit() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = draft(token, repo, "X")

    assert response.status == "SOCIAL_READY"
    assert response.channel == "CPCB_SOCIAL_X"
    assert response.character_limit == X_CHARACTER_LIMIT
    assert response.character_count == len(response.text) <= X_CHARACTER_LIMIT
    assert response.public_locality == "Bhalswa Dairy"
    assert "possible garbage accumulation" in response.text
    assert "please verify" in response.text
    assert "not a government body" in response.text
    assert response.image_included is False
    assert "Not published" in response.publishing_note
    for value in PRIVATE_STRINGS:
        assert value not in response.text


def test_facebook_draft_has_full_disclaimers() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = draft(token, repo, "FACEBOOK")

    assert response.channel == "CPCB_SOCIAL_FACEBOOK"
    assert response.character_limit is None
    assert SUMMARY in response.text
    assert "does not establish the source or cause" in response.text
    assert "not affiliated with any government authority" in response.text
    for value in PRIVATE_STRINGS:
        assert value not in response.text


def test_long_summary_is_truncated_for_x() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token), summary="Waste pile beside the drain. " * 40)

    response = draft(token, repo, "X")

    assert len(response.text) <= X_CHARACTER_LIMIT
    assert "…" in response.text


def test_pii_in_reviewed_summary_is_removed_and_noted() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token), summary="Asha Verma (+91 98765 43210) saw burning near Sharma General Store.")

    response = draft(token, repo, "FACEBOOK")

    for value in ("Asha", "98765", "Sharma General Store"):
        assert value not in response.text
    assert "removed" in response.privacy_notes[0]


def test_separate_public_consent_is_required() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    with pytest.raises(PublicSharingConsentRequiredError):
        draft(token, repo, consent=False)
    assert repo.submissions == [] and repo.consent_marks == []


@pytest.mark.parametrize(("summary", "category"), [(None, "other"), ("  ", "other"), (SUMMARY, None), (SUMMARY, "made_up")])
def test_reviewed_summary_and_category_are_required(summary: str | None, category: str | None) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token), summary=summary, category=category)

    with pytest.raises(ReviewRequiredError):
        draft(token, repo)


def test_wrong_token_is_denied() -> None:
    token = generate_report_access_token()
    with pytest.raises(ReportAccessDeniedError):
        draft(generate_report_access_token(), FakeRepository(make_report(token)))


def test_records_social_ready_consent_and_safe_event() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = draft(token, repo, "X")

    stored = repo.submissions[0]
    assert stored["channel"] == "CPCB_SOCIAL_X"
    assert stored["status"] == "SOCIAL_READY"
    assert stored["recipient_or_url"] is None
    assert stored["body"] == response.text
    assert repo.consent_marks == [NOW.isoformat()]
    event = repo.events[0]
    assert event["event_type"] == "SOCIAL_DRAFT_READY"
    assert "Not published" in event["message_safe"]
    assert response.text not in str(event)


def test_persistence_failure_is_safe() -> None:
    token = generate_report_access_token()
    with pytest.raises(SocialDraftPersistenceError):
        draft(token, FakeRepository(make_report(token), fail_insert=True))


@pytest.mark.parametrize(
    "payload",
    [
        {"platform": "INSTAGRAM", "consent_public_sharing": True},
        {"platform": "X", "consent_public_sharing": "yes"},
        {"platform": "X", "consent_public_sharing": True, "text": "custom"},
        {"platform": "X", "consent_public_sharing": True, "publish": True},
    ],
)
def test_request_schema_is_strict(payload: dict[str, Any]) -> None:
    with pytest.raises(Exception):
        SocialDraftRequest.model_validate(payload)


# --- HTTP ----------------------------------------------------------------------------


def test_http_social_draft(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    app = create_app(Settings(_env_file=None, app_env="test"))
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    monkeypatch.setattr(reports_routes, "SupabaseReportRepository", lambda client: repo)
    client = TestClient(app)
    url = f"/api/v1/reports/{REPORT_ID}/social-drafts"

    ok = client.post(url, headers={"X-Report-Access-Token": token},
                     json={"platform": "X", "consent_public_sharing": True})
    assert ok.status_code == 200
    assert ok.json()["status"] == "SOCIAL_READY"
    assert token not in ok.text

    assert client.post(url, json={"platform": "X", "consent_public_sharing": True}).status_code == 401

    no_consent = client.post(url, headers={"X-Report-Access-Token": token},
                             json={"platform": "X", "consent_public_sharing": False})
    assert no_consent.status_code == 422
    assert no_consent.json()["error"]["code"] == "PUBLIC_SHARING_CONSENT_REQUIRED"

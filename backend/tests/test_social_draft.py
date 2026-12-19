"""Social draft tests: separate consent, privacy filtering, verified tags, resident posts."""

from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any
from urllib.parse import unquote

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
from tests.contacts_fixture import CONTACT_ROWS, MCD_X_ID, rows_for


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
        "state_code": "DL",
        "city": None,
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
                 category: str | None = "garbage_accumulation", fail_insert: bool = False,
                 contacts: list[dict[str, Any]] | None = None) -> None:
        self.report = report
        self.contacts = CONTACT_ROWS if contacts is None else contacts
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

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]:
        return rows_for(state_codes, self.contacts)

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
    assert broad_locality("Flat 7B 2nd floor", []) == "the reported area"
    assert broad_locality("Flat 7B 2nd floor", [], fallback="") == ""
    assert broad_locality("Bhalswa, asha@example.test", []) == "Bhalswa"


# --- Service -------------------------------------------------------------------------


def test_x_draft_tags_verified_handle_and_returns_share_link() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = draft(token, repo, "X")

    assert response.status == "SOCIAL_READY"
    assert response.channel == "SOCIAL_X"
    assert response.character_limit == X_CHARACTER_LIMIT
    assert response.character_count == len(response.text) <= X_CHARACTER_LIMIT
    assert response.public_locality == "Bhalswa Dairy, Delhi"
    assert "Possible garbage accumulation" in response.text
    assert "@MCD_Test please check and take action." in response.text
    assert "independent citizen tool" in response.text
    assert [t.handle for t in response.authority_tags] == ["MCD_Test"]
    assert response.share_url is not None
    assert response.share_url.startswith("https://x.com/intent/tweet?text=")
    assert unquote(response.share_url.split("text=", 1)[1]) == response.text
    assert response.image_included is False
    assert "Nothing is posted automatically" in response.posting_note
    assert "press Post yourself" in response.posting_note
    for value in PRIVATE_STRINGS:
        assert value not in response.text


def test_facebook_draft_has_full_disclaimers_and_page_link_but_no_share_link() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = draft(token, repo, "FACEBOOK")

    assert response.channel == "SOCIAL_FACEBOOK"
    assert response.character_limit is None
    assert response.share_url is None
    assert response.authority_tags[0].profile_url == "https://facebook.example.test/mcd"
    assert "Test Municipal Corporation, please verify" in response.text
    assert SUMMARY in response.text
    assert "does not establish the source or cause" in response.text
    assert "not affiliated with any government authority" in response.text
    for value in PRIVATE_STRINGS:
        assert value not in response.text


def test_instagram_draft_mentions_handle() -> None:
    token = generate_report_access_token()
    response = draft(token, FakeRepository(make_report(token)), "INSTAGRAM")

    assert response.channel == "SOCIAL_INSTAGRAM"
    assert "@mcd_test" in response.text
    assert response.share_url is None


def test_no_tag_when_no_verified_handle_for_category_or_area() -> None:
    token = generate_report_access_token()
    sewage = draft(token, FakeRepository(make_report(token), category="sewage_or_stagnant_water"), "X")
    assert sewage.authority_tags == []
    assert "Concerned authorities" in sewage.text
    assert any("no one is tagged" in n for n in sewage.privacy_notes)

    other_state = draft(token, FakeRepository(make_report(token, state_code="PB")), "X")
    assert other_state.authority_tags == []
    assert "@MCD_Test" not in other_state.text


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
    assert stored["channel"] == "SOCIAL_X"
    assert stored["authority_contact_id"] == MCD_X_ID
    assert stored["status"] == "SOCIAL_READY"
    assert stored["recipient_or_url"] is None
    assert stored["body"] == response.text
    assert repo.consent_marks == [NOW.isoformat()]
    event = repo.events[0]
    assert event["event_type"] == "SOCIAL_DRAFT_READY"
    assert "Nothing was posted" in event["message_safe"]
    assert response.text not in str(event)


def test_persistence_failure_is_safe() -> None:
    token = generate_report_access_token()
    with pytest.raises(SocialDraftPersistenceError):
        draft(token, FakeRepository(make_report(token), fail_insert=True))


@pytest.mark.parametrize(
    "payload",
    [
        {"platform": "WHATSAPP", "consent_public_sharing": True},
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

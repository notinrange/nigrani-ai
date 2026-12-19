"""M3.4–M3.6 handoff, self-reported confirmation and status listing tests."""

from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any
from urllib.parse import parse_qs, unquote, urlsplit

import pytest
from fastapi.testclient import TestClient

from app.api.routes import reports as reports_routes
from app.core.errors import (
    ChannelNotAvailableError,
    ComplaintDraftRequiredError,
    HandoffPersistenceError,
    ReportAccessDeniedError,
    SubmissionNotConfirmableError,
    SubmissionNotFoundError,
    UserApprovalRequiredError,
)
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.schemas.handoff import HandoffRequest, SubmissionConfirmationRequest
from app.services.handoff import (
    confirm_submission,
    create_handoff,
    gmail_compose_url,
    list_submissions,
    mailto_url,
)
from tests.contacts_fixture import (
    AMC_EMAIL_ID,
    CM_PORTAL_ID,
    CONTACT_ROWS,
    INACTIVE_ID,
    MCD_EMAIL_ID,
    MCD_X_ID,
    rows_for,
)


REPORT_ID = "11111111-1111-4111-8111-111111111111"
OTHER_SUBMISSION = "99999999-9999-4999-8999-999999999999"
NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)
CPCB = "mcd@example.test"  # email destination of the fixture's Delhi email contact
CM = "https://cm.example.test/onlineComplaint"
SUBJECT = "Resident report NG-2026-ABC234: garbage accumulation at Bhalswa Dairy"
BODY = "Dear Sir/Madam,\n\nMixed waste is piled beside the road & near a drain.\n\nRegards,\nA resident"


def make_settings(**overrides: Any) -> Settings:
    return Settings(_env_file=None, **overrides)


def make_report(token: str, status: str = "DRAFT_READY") -> dict[str, object]:
    return {
        "id": REPORT_ID,
        "reference": "NG-2026-ABC234",
        "access_token_hash": hash_report_access_token(token),
        "status": status,
        "user_description": "Garbage pile near the roadside.",
        "locality": "Bhalswa Dairy",
        "state_code": "DL",
        "city": None,
        "image_storage_key": f"{REPORT_ID}/opaque.png",
        "image_mime_type": "image/png",
        "image_size_bytes": 1234,
        "created_at": "2026-12-19T09:00:00Z",
    }


class FakeRepository:
    def __init__(self, report: dict[str, object], *, fail_insert: bool = False,
                 contacts: list[dict[str, Any]] | None = None) -> None:
        self.report = report
        self.contacts = CONTACT_ROWS if contacts is None else contacts
        self.fail_insert = fail_insert
        self.submissions: dict[str, dict[str, Any]] = {}
        self.events: list[dict[str, Any]] = []
        self.consent_marks: list[str] = []
        self._n = 0

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        return self.report if report_id == REPORT_ID else None

    def insert_submission(self, record: dict[str, Any]) -> dict[str, Any]:
        if self.fail_insert:
            raise RuntimeError("postgrest: secret internal detail")
        self._n += 1
        sid = f"aaaaaaaa-aaaa-4aaa-8aaa-{self._n:012d}"
        row = {**record, "id": sid, "created_at": NOW.isoformat(), "completed_at": None,
               "acknowledgement_reference": None}
        self.submissions[sid] = row
        return row

    def mark_private_handoff_consent(self, report_id: str, at: str) -> None:
        self.consent_marks.append(at)

    def insert_event(self, event: dict[str, Any]) -> None:
        self.events.append(event)

    def get_submission(self, report_id: str, submission_id: str) -> dict[str, Any] | None:
        row = self.submissions.get(submission_id)
        return row if row and row["report_id"] == report_id else None

    def confirm_submission(self, *, submission_id: str, status: str,
                           acknowledgement_reference: str | None, completed_at: str) -> dict[str, Any]:
        row = self.submissions[submission_id]
        row.update(status=status, acknowledgement_reference=acknowledgement_reference,
                   completed_at=completed_at)
        return row

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]:
        return rows_for(state_codes, self.contacts)

    def list_submissions(self, report_id: str) -> list[dict[str, Any]]:
        return [row for row in self.submissions.values() if row["report_id"] == report_id]


def handoff_request(**overrides: Any) -> HandoffRequest:
    payload: dict[str, Any] = {
        "contact_id": MCD_EMAIL_ID, "subject": SUBJECT, "body": BODY, "user_approved": True,
    }
    payload.update(overrides)
    return HandoffRequest.model_validate(payload)


def do_handoff(token: str, repo: FakeRepository, request: HandoffRequest | None = None):
    return create_handoff(
        report_id=REPORT_ID, access_token=token, request=request or handoff_request(),
        settings=make_settings(), repository=repo, now=NOW,  # type: ignore[arg-type]
    )


def do_confirm(token: str, repo: FakeRepository, submission_id: str, ack: str | None = None):
    return confirm_submission(
        report_id=REPORT_ID, access_token=token,
        request=SubmissionConfirmationRequest(submission_id=submission_id, acknowledgement_reference=ack),
        settings=make_settings(), repository=repo, now=NOW,  # type: ignore[arg-type]
    )


# --- URL builders ----------------------------------------------------------------


def test_gmail_compose_url_encodes_all_fields() -> None:
    url = gmail_compose_url(CPCB, SUBJECT, BODY)
    parts = urlsplit(url)
    query = parse_qs(parts.query)

    assert url.startswith("https://mail.google.com/mail/?")
    assert query["view"] == ["cm"] and query["fs"] == ["1"]
    assert query["to"] == [CPCB]
    assert query["su"] == [SUBJECT]
    assert query["body"] == [BODY]
    assert " " not in url and "\n" not in url


def test_mailto_uses_crlf_and_percent_encoding() -> None:
    url = mailto_url(CPCB, SUBJECT, BODY)

    assert url.startswith(f"mailto:{CPCB}?subject=")
    assert "%0D%0A" in url
    assert "&" not in url.split("&body=", 1)[1]  # body '&' is encoded
    assert unquote(url.split("&body=", 1)[1]) == BODY.replace("\n", "\r\n")


# --- Handoff ---------------------------------------------------------------------


def test_email_handoff_returns_compose_urls_and_records_opened_not_sent() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    response = do_handoff(token, repo)

    assert response.status == "COMPOSE_OPENED"
    assert response.kind == "EMAIL"
    assert response.destination == CPCB
    assert response.compose_url and response.compose_url.startswith("https://mail.google.com/")
    assert response.fallback_url and response.fallback_url.startswith("mailto:")
    assert response.official_url is None
    assert response.copy_text == f"{SUBJECT}\n\n{BODY}"
    assert "not sent until you do" in response.next_step
    assert "Attach the original incident photo" in response.attachment_instruction

    stored = repo.submissions[str(response.submission_id)]
    assert stored["status"] == "COMPOSE_OPENED"
    assert stored["recipient_or_url"] == CPCB  # from the contacts table, never from the request
    assert stored["channel"] == "EMAIL"
    assert stored["authority_contact_id"] == MCD_EMAIL_ID
    assert stored["authority_name"] == "Test Municipal Corporation"
    assert response.authority_name == "Test Municipal Corporation"
    assert str(response.contact_id) == MCD_EMAIL_ID
    assert stored["body"] == BODY
    assert repo.consent_marks == [NOW.isoformat()]
    assert repo.events[-1]["event_type"] == "HANDOFF_COMPOSE_OPENED"
    assert "Not sent" in repo.events[-1]["message_safe"]
    assert BODY not in str(repo.events) and CPCB not in str(repo.events)


def test_portal_handoff_returns_official_url_and_copy_text() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    url = CM

    response = do_handoff(token, repo, handoff_request(contact_id=CM_PORTAL_ID))

    assert response.status == "PORTAL_OPENED"
    assert response.kind == "PORTAL"
    assert response.official_url == url
    assert response.compose_url is None and response.fallback_url is None
    assert "not submitted until you do" in response.next_step
    assert repo.events[-1]["event_type"] == "HANDOFF_PORTAL_OPENED"


def test_user_approval_is_required() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    with pytest.raises(UserApprovalRequiredError):
        do_handoff(token, repo, handoff_request(user_approved=False))
    assert repo.submissions == {}


@pytest.mark.parametrize("status", ["RECEIVED", "NEEDS_REVIEW", "CLOSED"])
def test_draft_must_exist_first(status: str) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token, status=status))

    with pytest.raises(ComplaintDraftRequiredError):
        do_handoff(token, repo)


@pytest.mark.parametrize(
    "contact_id",
    [
        INACTIVE_ID,  # inactive row
        AMC_EMAIL_ID,  # another state's contact
        MCD_X_ID,  # social channel, not a private complaint channel
        "e0000000-0000-4000-8000-000000000000",  # unknown
    ],
)
def test_unavailable_contact_is_rejected(contact_id: str) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    with pytest.raises(ChannelNotAvailableError):
        do_handoff(token, repo, handoff_request(contact_id=contact_id))
    assert repo.submissions == {}


def test_wrong_token_is_denied() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    with pytest.raises(ReportAccessDeniedError):
        do_handoff(generate_report_access_token(), repo)


def test_handoff_persistence_failure_is_safe() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token), fail_insert=True)

    with pytest.raises(HandoffPersistenceError):
        do_handoff(token, repo)


@pytest.mark.parametrize(
    "overrides",
    [
        {"contact_id": "not-a-uuid"},
        {"channel": "CPCB_EMAIL"},
        {"subject": ""},
        {"body": "too short"},
        {"user_approved": "true"},
        {"recipient": "attacker@example.test"},
        {"destination": "https://evil.example.test"},
    ],
)
def test_handoff_request_rejects_bad_or_extra_fields(overrides: dict[str, Any]) -> None:
    payload = {"contact_id": MCD_EMAIL_ID, "subject": SUBJECT, "body": BODY, "user_approved": True}
    payload.update(overrides)
    with pytest.raises(Exception):
        HandoffRequest.model_validate(payload)


# --- Confirmation ------------------------------------------------------------------


def test_email_confirmation_is_self_reported_sent() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    sid = str(do_handoff(token, repo).submission_id)

    summary = do_confirm(token, repo, sid)

    assert summary.status == "USER_CONFIRMED_SENT"
    assert summary.self_reported is True
    assert summary.acknowledgement_reference is None
    assert summary.confirmed_at == NOW
    assert repo.events[-1]["event_type"] == "USER_CONFIRMED_SENT"
    assert "self-reported" in repo.events[-1]["message_safe"]


def test_portal_confirmation_with_resident_acknowledgement_number() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    sid = str(do_handoff(token, repo, handoff_request(contact_id=CM_PORTAL_ID)).submission_id)

    summary = do_confirm(token, repo, sid, ack="MCD/2026/12345")

    assert summary.status == "USER_CONFIRMED_SUBMITTED"
    assert summary.acknowledgement_reference == "MCD/2026/12345"
    assert summary.acknowledgement_reference_source == "RESIDENT"
    assert "MCD/2026/12345" not in str(repo.events)


def test_reconfirming_adds_ack_without_duplicate_event_or_new_time() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    sid = str(do_handoff(token, repo, handoff_request(contact_id=CM_PORTAL_ID)).submission_id)
    do_confirm(token, repo, sid)
    event_count = len(repo.events)

    later = confirm_submission(
        report_id=REPORT_ID, access_token=token,
        request=SubmissionConfirmationRequest(submission_id=sid, acknowledgement_reference="ACK-77"),
        settings=make_settings(), repository=repo,  # type: ignore[arg-type]
        now=datetime(2026, 12, 20, tzinfo=timezone.utc),
    )

    assert later.acknowledgement_reference == "ACK-77"
    assert later.confirmed_at == NOW
    assert len(repo.events) == event_count


def test_confirming_unknown_or_other_reports_submission_fails() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))

    with pytest.raises(SubmissionNotFoundError):
        do_confirm(token, repo, OTHER_SUBMISSION)

    repo.submissions[OTHER_SUBMISSION] = {
        "id": OTHER_SUBMISSION, "report_id": "22222222-2222-4222-8222-222222222222",
        "channel": "CPCB_EMAIL", "status": "COMPOSE_OPENED", "created_at": NOW.isoformat(),
    }
    with pytest.raises(SubmissionNotFoundError):
        do_confirm(token, repo, OTHER_SUBMISSION)


@pytest.mark.parametrize("status", ["ACKNOWLEDGED", "RESOLVED", "CANCELLED", "SOCIAL_READY"])
def test_only_opened_or_confirmed_states_can_be_confirmed(status: str) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    sid = str(do_handoff(token, repo).submission_id)
    repo.submissions[sid]["status"] = status

    with pytest.raises(SubmissionNotConfirmableError):
        do_confirm(token, repo, sid)


@pytest.mark.parametrize("ack", ["", "<script>", "a" * 101, "-starts-with-symbol"])
def test_acknowledgement_reference_is_validated(ack: str) -> None:
    with pytest.raises(Exception):
        SubmissionConfirmationRequest(submission_id=OTHER_SUBMISSION, acknowledgement_reference=ack)


def test_acknowledgement_reference_is_trimmed() -> None:
    request = SubmissionConfirmationRequest(
        submission_id=OTHER_SUBMISSION, acknowledgement_reference="  CMJS/123  "
    )
    assert request.acknowledgement_reference == "CMJS/123"


# --- Listing -------------------------------------------------------------------------


def test_list_returns_safe_per_channel_statuses() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    email = str(do_handoff(token, repo).submission_id)
    do_handoff(token, repo, handoff_request(contact_id=CM_PORTAL_ID))
    do_confirm(token, repo, email)

    response = list_submissions(
        report_id=REPORT_ID, access_token=token, settings=make_settings(), repository=repo,  # type: ignore[arg-type]
        now=NOW,
    )

    statuses = {(s.kind, s.authority_name): s.status for s in response.submissions}
    assert statuses == {
        ("EMAIL", "Test Municipal Corporation"): "USER_CONFIRMED_SENT",
        ("PORTAL", "Test CM Portal"): "PORTAL_OPENED",
    }
    dumped = response.model_dump_json()
    assert BODY not in dumped and CPCB not in dumped and SUBJECT not in dumped


# --- HTTP ----------------------------------------------------------------------------


def make_client(monkeypatch: pytest.MonkeyPatch, repo: FakeRepository) -> TestClient:
    app = create_app(make_settings(app_env="test"))
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    monkeypatch.setattr(reports_routes, "SupabaseReportRepository", lambda client: repo)
    return TestClient(app)


def test_http_handoff_confirm_and_list(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    client = make_client(monkeypatch, repo)
    headers = {"X-Report-Access-Token": token}
    base = f"/api/v1/reports/{REPORT_ID}"

    opened = client.post(f"{base}/handoff", headers=headers, json={
        "contact_id": MCD_EMAIL_ID, "subject": SUBJECT, "body": BODY, "user_approved": True})
    assert opened.status_code == 200
    data = opened.json()
    assert data["status"] == "COMPOSE_OPENED"
    assert token not in opened.text

    confirmed = client.post(f"{base}/submission-confirmation", headers=headers,
                            json={"submission_id": data["submission_id"]})
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "USER_CONFIRMED_SENT"
    assert confirmed.json()["self_reported"] is True

    listed = client.get(f"{base}/submissions", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["submissions"][0]["status"] == "USER_CONFIRMED_SENT"


def test_http_error_envelopes(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    base = f"/api/v1/reports/{REPORT_ID}"
    good = {"contact_id": MCD_EMAIL_ID, "subject": SUBJECT, "body": BODY, "user_approved": True}

    client = make_client(monkeypatch, FakeRepository(make_report(token)))
    assert client.post(f"{base}/handoff", json=good).status_code == 401
    assert client.get(f"{base}/submissions").status_code == 401

    not_approved = client.post(f"{base}/handoff", headers={"X-Report-Access-Token": token},
                               json={**good, "user_approved": False})
    assert not_approved.status_code == 422
    assert not_approved.json()["error"]["code"] == "USER_APPROVAL_REQUIRED"

    no_draft = make_client(monkeypatch, FakeRepository(make_report(token, status="NEEDS_REVIEW"))).post(
        f"{base}/handoff", headers={"X-Report-Access-Token": token}, json=good)
    assert no_draft.status_code == 409
    assert no_draft.json()["error"]["code"] == "COMPLAINT_DRAFT_REQUIRED"

    missing = make_client(monkeypatch, FakeRepository(make_report(token))).post(
        f"{base}/submission-confirmation", headers={"X-Report-Access-Token": token},
        json={"submission_id": OTHER_SUBMISSION})
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "SUBMISSION_NOT_FOUND"


def test_legacy_channel_rows_still_list_and_confirm() -> None:
    token = generate_report_access_token()
    repo = FakeRepository(make_report(token))
    legacy = "bbbbbbbb-bbbb-4bbb-8bbb-000000000099"
    repo.submissions[legacy] = {
        "id": legacy, "report_id": REPORT_ID, "channel": "MCD_GUIDED", "status": "PORTAL_OPENED",
        "created_at": NOW.isoformat(), "completed_at": None, "acknowledgement_reference": None,
    }

    summary = do_confirm(token, repo, legacy)

    assert summary.kind == "PORTAL" and summary.authority_name is None
    assert summary.status == "USER_CONFIRMED_SUBMITTED"

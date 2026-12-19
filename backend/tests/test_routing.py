"""Deterministic routing from authority_contacts rows."""

from typing import Any

import pytest

from app.schemas.analysis import IncidentCategory
from app.services.routing import (
    contacts_for_area,
    list_jurisdictions,
    parse_contacts,
    route_complaint,
)
from tests.contacts_fixture import (
    AMC_EMAIL_ID,
    CM_PORTAL_ID,
    CONTACT_ROWS,
    CPCB_EMAIL_ID,
    GJ_STATE_EMAIL_ID,
    MCD_EMAIL_ID,
    row,
)


def decide(category: IncidentCategory, state: str | None = "DL", city: str | None = None,
           rows: list[dict[str, Any]] | None = None):
    contacts = parse_contacts(CONTACT_ROWS if rows is None else rows)
    return route_complaint(
        category=category, area_contacts=contacts_for_area(contacts, state, city), state_code=state
    )


@pytest.mark.parametrize(
    ("category", "expected"),
    [
        (IncidentCategory.garbage_accumulation, MCD_EMAIL_ID),
        (IncidentCategory.suspected_open_waste_burning, CPCB_EMAIL_ID),
        (IncidentCategory.visible_smoke_or_haze, CPCB_EMAIL_ID),
        (IncidentCategory.sewage_or_stagnant_water, CM_PORTAL_ID),
        (IncidentCategory.construction_dust_or_debris, CM_PORTAL_ID),
        (IncidentCategory.other, CM_PORTAL_ID),
    ],
)
def test_delhi_category_rules(category: IncidentCategory, expected: str) -> None:
    decision = decide(category)

    assert decision.route.status == "SUGGESTED"
    assert str(decision.route.recommended_contact_id) == expected
    assert str(decision.channels[0].contact_id) == expected
    assert [c.recommended for c in decision.channels].count(True) == 1


def test_unclear_category_has_no_suggestion_but_lists_options() -> None:
    decision = decide(IncidentCategory.unclear)

    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert decision.route.recommended_contact_id is None
    assert not any(c.recommended for c in decision.channels)
    assert {str(c.contact_id) for c in decision.channels} == {MCD_EMAIL_ID, CM_PORTAL_ID, CPCB_EMAIL_ID}


def test_only_private_channels_are_offered_for_complaints() -> None:
    decision = decide(IncidentCategory.garbage_accumulation)

    assert {c.kind for c in decision.channels} <= {"EMAIL", "PORTAL"}
    assert all("example.test" in c.destination for c in decision.channels)
    assert decision.channels[0].label == "Test Municipal Corporation (email)"


def test_inactive_and_malformed_rows_are_never_offered() -> None:
    rows = [
        row("d0000000-0000-4000-8000-000000000001", "DL", "Bad Email", "EMAIL", "not-an-email"),
        row("d0000000-0000-4000-8000-000000000002", "DL", "Plain HTTP", "PORTAL", "http://insecure.example.test"),
        row("d0000000-0000-4000-8000-000000000003", "DL", "Off", "EMAIL", "off@example.test", active=False),
        {"id": "broken"},
    ]
    decision = decide(IncidentCategory.other, rows=rows)

    assert decision.channels == []
    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert "No verified authority contacts" in decision.route.reason


def test_no_contact_for_category_lists_others_with_manual_review() -> None:
    rows = [r for r in CONTACT_ROWS if r["id"] != MCD_EMAIL_ID]
    decision = decide(IncidentCategory.garbage_accumulation, rows=rows)

    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert "No verified contact for this category" in decision.route.reason
    assert decision.channels


def test_city_match_beats_state_and_other_cities_are_excluded() -> None:
    ahmedabad = decide(IncidentCategory.garbage_accumulation, "GJ", "  AHMEDABAD ")
    assert str(ahmedabad.route.recommended_contact_id) == AMC_EMAIL_ID

    surat = decide(IncidentCategory.garbage_accumulation, "GJ", "Surat")
    assert str(surat.route.recommended_contact_id) == GJ_STATE_EMAIL_ID
    assert AMC_EMAIL_ID not in {str(c.contact_id) for c in surat.channels}


def test_other_states_contacts_never_leak_into_a_report() -> None:
    decision = decide(IncidentCategory.garbage_accumulation, "PB", "Ludhiana")

    # Only the national contact applies; no Delhi or Gujarat rows.
    assert {str(c.contact_id) for c in decision.channels} == {CPCB_EMAIL_ID}
    assert decision.route.status == "NEEDS_MANUAL_REVIEW"


def test_no_state_means_national_only() -> None:
    decision = decide(IncidentCategory.suspected_open_waste_burning, state=None)

    assert str(decision.route.recommended_contact_id) == CPCB_EMAIL_ID
    assert {str(c.contact_id) for c in decision.channels} == {CPCB_EMAIL_ID}


class FakeRepo:
    def list_all_active_contacts(self) -> list[dict[str, Any]]:
        return CONTACT_ROWS


def test_jurisdictions_lists_only_covered_places_without_contact_values() -> None:
    result = list_jurisdictions(FakeRepo())

    assert [s.code for s in result.states] == ["DL", "GJ"]
    assert result.states[0].name == "Delhi" and result.states[0].cities == []
    assert result.states[1].cities == ["Ahmedabad"]
    dumped = result.model_dump_json()
    assert "example.test" not in dumped and "IN" not in [s.code for s in result.states]

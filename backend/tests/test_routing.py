"""M3.1 deterministic routing and destination settings tests."""

from typing import Any

import pytest
from pydantic import ValidationError

from app.core.settings import Settings
from app.schemas.analysis import IncidentCategory
from app.schemas.complaint import ComplaintChannel
from app.services.routing import ROUTE_RULES, route_complaint


CPCB = "complaints@cpcb.example.test"
MCD = "https://mcd.example.test/complaint"
CM = "https://cm.example.test/onlineComplaint"


def make_settings(**overrides: Any) -> Settings:
    return Settings(_env_file=None, **overrides)


def all_channels() -> Settings:
    return make_settings(
        cpcb_complaint_email=CPCB,
        mcd_official_complaint_url=MCD,
        cm_jansunwai_complaint_url=CM,
    )


def test_every_category_has_an_explicit_rule() -> None:
    assert set(ROUTE_RULES) == set(IncidentCategory)


@pytest.mark.parametrize(
    ("category", "expected"),
    [
        (IncidentCategory.suspected_open_waste_burning, ComplaintChannel.CPCB_EMAIL),
        (IncidentCategory.visible_smoke_or_haze, ComplaintChannel.CPCB_EMAIL),
        (IncidentCategory.garbage_accumulation, ComplaintChannel.MCD_GUIDED),
        (IncidentCategory.sewage_or_stagnant_water, ComplaintChannel.CM_JANSUNWAI_GUIDED),
        (IncidentCategory.construction_dust_or_debris, ComplaintChannel.CM_JANSUNWAI_GUIDED),
        (IncidentCategory.other, ComplaintChannel.CM_JANSUNWAI_GUIDED),
    ],
)
def test_configured_category_gets_deterministic_suggestion(
    category: IncidentCategory, expected: ComplaintChannel
) -> None:
    decision = route_complaint(category, all_channels())

    assert decision.route.status == "SUGGESTED"
    assert decision.route.recommended_channel is expected
    assert [option.channel for option in decision.channels] == [
        ComplaintChannel.CPCB_EMAIL,
        ComplaintChannel.MCD_GUIDED,
        ComplaintChannel.CM_JANSUNWAI_GUIDED,
    ]
    assert [option.recommended for option in decision.channels].count(True) == 1
    assert "not a guarantee of jurisdiction" in decision.route.reason


def test_unclear_category_needs_manual_review_but_keeps_choices() -> None:
    decision = route_complaint(IncidentCategory.unclear, all_channels())

    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert decision.route.recommended_channel is None
    assert len(decision.channels) == 3
    assert not any(option.recommended for option in decision.channels)


def test_unconfigured_recommended_channel_is_never_offered() -> None:
    settings = make_settings(mcd_official_complaint_url=MCD, cm_jansunwai_complaint_url=CM)

    decision = route_complaint(IncidentCategory.suspected_open_waste_burning, settings)

    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert decision.route.recommended_channel is None
    assert ComplaintChannel.CPCB_EMAIL not in {option.channel for option in decision.channels}
    assert "not configured" in decision.route.reason


def test_no_configured_destinations_returns_no_channels() -> None:
    decision = route_complaint(IncidentCategory.garbage_accumulation, make_settings())

    assert decision.route.status == "NEEDS_MANUAL_REVIEW"
    assert decision.channels == []


def test_destinations_come_only_from_settings() -> None:
    decision = route_complaint(IncidentCategory.garbage_accumulation, all_channels())
    destinations = {option.channel: option.destination for option in decision.channels}

    assert destinations[ComplaintChannel.CPCB_EMAIL] == CPCB
    assert destinations[ComplaintChannel.MCD_GUIDED] == MCD
    assert destinations[ComplaintChannel.CM_JANSUNWAI_GUIDED] == CM
    kinds = {option.channel: option.kind for option in decision.channels}
    assert kinds[ComplaintChannel.CPCB_EMAIL] == "EMAIL"
    assert kinds[ComplaintChannel.MCD_GUIDED] == "PORTAL"


def test_blank_destination_values_disable_channels() -> None:
    settings = make_settings(
        cpcb_complaint_email="  ",
        mcd_official_complaint_url="",
        cm_jansunwai_complaint_url=None,
    )

    assert settings.cpcb_complaint_email is None
    assert settings.mcd_official_complaint_url is None
    assert settings.cm_jansunwai_complaint_url is None


@pytest.mark.parametrize(
    "value",
    [
        "not-an-email",
        "a@b.example, c@d.example",
        "Name <a@b.example>",
        "a@b.example?cc=x@y.example",
    ],
)
def test_complaint_email_must_be_one_plain_address(value: str) -> None:
    with pytest.raises(ValidationError):
        make_settings(cpcb_complaint_email=value)


def test_complaint_email_is_normalised() -> None:
    assert make_settings(cpcb_complaint_email=" Complaints@Example.TEST ").cpcb_complaint_email == (
        "complaints@example.test"
    )


@pytest.mark.parametrize("field", ["mcd_official_complaint_url", "cm_jansunwai_complaint_url"])
def test_portal_urls_must_be_https(field: str) -> None:
    with pytest.raises(ValidationError, match="https"):
        make_settings(**{field: "http://insecure.example.test/"})

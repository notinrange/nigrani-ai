"""Deterministic complaint routing from the authority_contacts table.

Inputs are the report's state/city and the category the resident confirmed. The
recipient always comes from an active, verified table row; model output never
supplies an address, URL or handle. A route is a suggestion, not a guarantee of
jurisdiction: the resident chooses where to send.
"""

from dataclasses import dataclass
from typing import Any, Iterable, Protocol

from pydantic import ValidationError

from app.core.jurisdictions import NATIONAL_CODE, STATE_NAMES
from app.schemas.analysis import IncidentCategory
from app.schemas.authority import (
    AuthorityContact,
    JurisdictionState,
    JurisdictionsResponse,
)
from app.schemas.complaint import ComplaintChannelOption, ComplaintRoute


PRIVATE_KINDS = ("EMAIL", "PORTAL")
KIND_LABELS = {"EMAIL": "email", "PORTAL": "official portal"}


class ContactRepository(Protocol):
    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]: ...


@dataclass(frozen=True)
class RoutingDecision:
    route: ComplaintRoute
    channels: list[ComplaintChannelOption]
    contacts: dict[str, AuthorityContact]


def parse_contacts(rows: Iterable[dict[str, Any]]) -> list[AuthorityContact]:
    """Keep only valid, active rows. A malformed row is skipped, never offered."""

    contacts: list[AuthorityContact] = []
    for row in rows:
        try:
            contact = AuthorityContact.model_validate(row)
        except ValidationError:
            continue
        if contact.active:
            contacts.append(contact)
    return contacts


def _specificity(contact: AuthorityContact, state_code: str | None, city: str | None) -> int:
    """3 = city match, 2 = whole state, 1 = national, 0 = not applicable."""

    if contact.state_code == NATIONAL_CODE:
        return 1
    if not state_code or contact.state_code != state_code:
        return 0
    if contact.city is None:
        return 2
    if city and contact.city.casefold() == city.strip().casefold():
        return 3
    return 0


def contacts_for_area(
    contacts: Iterable[AuthorityContact], state_code: str | None, city: str | None
) -> list[tuple[int, AuthorityContact]]:
    return [
        (score, contact)
        for contact in contacts
        if (score := _specificity(contact, state_code, city)) > 0
    ]


def load_area_contacts(
    repository: ContactRepository, state_code: str | None, city: str | None
) -> list[tuple[int, AuthorityContact]]:
    codes = [NATIONAL_CODE] + ([state_code] if state_code else [])
    return contacts_for_area(parse_contacts(repository.list_active_contacts(codes)), state_code, city)


def _option_label(contact: AuthorityContact) -> str:
    return f"{contact.authority_name} ({KIND_LABELS[contact.channel_type]})"


def route_complaint(
    *,
    category: IncidentCategory,
    area_contacts: list[tuple[int, AuthorityContact]],
    state_code: str | None,
) -> RoutingDecision:
    private = [(s, c) for s, c in area_contacts if c.channel_type in PRIVATE_KINDS]

    def rank(item: tuple[int, AuthorityContact]) -> tuple[Any, ...]:
        score, contact = item
        return (-score, contact.priority, PRIVATE_KINDS.index(contact.channel_type), contact.authority_name)

    matching = [] if category is IncidentCategory.unclear else [
        item for item in private if item[1].handles(category)
    ]
    recommended = min(matching, key=rank)[1] if matching else None

    if recommended is not None:
        route = ComplaintRoute(
            status="SUGGESTED",
            recommended_contact_id=recommended.id,
            reason=(
                f"Suggested for this category in your area: {_option_label(recommended)}. "
                "This is a suggestion, not a guarantee of jurisdiction; you choose where to send."
            ),
        )
    elif not state_code:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_contact_id=None,
            reason="No state was selected for this report, so no local authority can be suggested.",
        )
    elif category is IncidentCategory.unclear:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_contact_id=None,
            reason="The category is unclear, so no destination is suggested. Choose the most relevant option.",
        )
    elif private:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_contact_id=None,
            reason="No verified contact for this category in your area yet. Choose the most relevant option below.",
        )
    else:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_contact_id=None,
            reason="No verified authority contacts are available for your area yet.",
        )

    ordered = sorted(private, key=lambda item: (item[1] is not recommended, *rank(item)))
    channels = [
        ComplaintChannelOption(
            contact_id=contact.id,
            authority_name=contact.authority_name,
            label=_option_label(contact),
            kind=contact.channel_type,  # type: ignore[arg-type]
            destination=contact.value,
            recommended=contact is recommended,
        )
        for _score, contact in ordered
    ]
    return RoutingDecision(
        route=route,
        channels=channels,
        contacts={str(c.id): c for _s, c in private},
    )


def list_jurisdictions(repository: Any) -> JurisdictionsResponse:
    """States/cities that have at least one active contact (national rows excluded)."""

    contacts = parse_contacts(repository.list_all_active_contacts())
    by_state: dict[str, set[str]] = {}
    for contact in contacts:
        if contact.state_code == NATIONAL_CODE or contact.state_code not in STATE_NAMES:
            continue
        cities = by_state.setdefault(contact.state_code, set())
        if contact.city:
            cities.add(contact.city)
    return JurisdictionsResponse(
        states=[
            JurisdictionState(code=code, name=STATE_NAMES[code], cities=sorted(cities, key=str.casefold))
            for code, cities in sorted(by_state.items(), key=lambda kv: STATE_NAMES[kv[0]])
        ]
    )

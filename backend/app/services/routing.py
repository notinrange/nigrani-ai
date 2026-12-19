"""M3.1 deterministic complaint routing.

Routes come only from this rule table plus verified destinations in settings.
Model output never supplies a recipient or URL; it only informs the category the
resident confirms. A route is a suggestion, not a jurisdiction guarantee.
"""

from dataclasses import dataclass

from app.core.settings import Settings
from app.schemas.analysis import IncidentCategory
from app.schemas.complaint import ComplaintChannel, ComplaintChannelOption, ComplaintRoute


# ROUTING_AND_SUBMISSION.md §6. None means there is no safe default suggestion.
ROUTE_RULES: dict[IncidentCategory, ComplaintChannel | None] = {
    IncidentCategory.suspected_open_waste_burning: ComplaintChannel.CPCB_EMAIL,
    IncidentCategory.visible_smoke_or_haze: ComplaintChannel.CPCB_EMAIL,
    IncidentCategory.garbage_accumulation: ComplaintChannel.MCD_GUIDED,
    IncidentCategory.sewage_or_stagnant_water: ComplaintChannel.CM_JANSUNWAI_GUIDED,
    IncidentCategory.construction_dust_or_debris: ComplaintChannel.CM_JANSUNWAI_GUIDED,
    IncidentCategory.other: ComplaintChannel.CM_JANSUNWAI_GUIDED,
    IncidentCategory.unclear: None,
}

CHANNEL_LABELS: dict[ComplaintChannel, str] = {
    ComplaintChannel.CPCB_EMAIL: "CPCB complaint email",
    ComplaintChannel.MCD_GUIDED: "MCD official portal",
    ComplaintChannel.CM_JANSUNWAI_GUIDED: "CM Jan Sunwai portal (Delhi)",
}

# Stable display order for the resident's choices.
CHANNEL_ORDER = (
    ComplaintChannel.CPCB_EMAIL,
    ComplaintChannel.MCD_GUIDED,
    ComplaintChannel.CM_JANSUNWAI_GUIDED,
)


@dataclass(frozen=True)
class RoutingDecision:
    route: ComplaintRoute
    channels: list[ComplaintChannelOption]


def configured_destinations(settings: Settings) -> dict[ComplaintChannel, str]:
    """Return only channels with a verified destination configured."""

    destinations: dict[ComplaintChannel, str] = {}
    if settings.cpcb_complaint_email:
        destinations[ComplaintChannel.CPCB_EMAIL] = settings.cpcb_complaint_email
    if settings.mcd_official_complaint_url is not None:
        destinations[ComplaintChannel.MCD_GUIDED] = str(settings.mcd_official_complaint_url)
    if settings.cm_jansunwai_complaint_url is not None:
        destinations[ComplaintChannel.CM_JANSUNWAI_GUIDED] = str(
            settings.cm_jansunwai_complaint_url
        )
    return destinations


def route_complaint(category: IncidentCategory, settings: Settings) -> RoutingDecision:
    """Pick a suggested channel for a resident-confirmed category."""

    destinations = configured_destinations(settings)
    rule_channel = ROUTE_RULES[category]
    recommended = rule_channel if rule_channel in destinations else None

    if recommended is not None:
        route = ComplaintRoute(
            status="SUGGESTED",
            recommended_channel=recommended,
            reason=(
                f"Suggested for this category: {CHANNEL_LABELS[recommended]}. "
                "This is a suggestion, not a guarantee of jurisdiction; you choose where to send."
            ),
        )
    elif rule_channel is None:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_channel=None,
            reason="The category is unclear, so no destination is suggested. Choose the most relevant option.",
        )
    else:
        route = ComplaintRoute(
            status="NEEDS_MANUAL_REVIEW",
            recommended_channel=None,
            reason=(
                f"The usual destination for this category ({CHANNEL_LABELS[rule_channel]}) "
                "is not configured yet. Choose another available option."
            ),
        )

    channels = [
        ComplaintChannelOption(
            channel=channel,
            label=CHANNEL_LABELS[channel],
            kind="EMAIL" if channel is ComplaintChannel.CPCB_EMAIL else "PORTAL",
            destination=destinations[channel],
            recommended=channel is recommended,
        )
        for channel in CHANNEL_ORDER
        if channel in destinations
    ]
    return RoutingDecision(route=route, channels=channels)

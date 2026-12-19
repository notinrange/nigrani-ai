"""Fake authority_contacts rows for tests. Example domains only; no real contacts."""

from typing import Any

MCD_EMAIL_ID = "c0000000-0000-4000-8000-000000000001"
CM_PORTAL_ID = "c0000000-0000-4000-8000-000000000002"
CPCB_EMAIL_ID = "c0000000-0000-4000-8000-000000000003"
MCD_X_ID = "c0000000-0000-4000-8000-000000000004"
MCD_FB_ID = "c0000000-0000-4000-8000-000000000005"
MCD_IG_ID = "c0000000-0000-4000-8000-000000000006"
AMC_EMAIL_ID = "c0000000-0000-4000-8000-000000000007"
INACTIVE_ID = "c0000000-0000-4000-8000-000000000008"
GJ_STATE_EMAIL_ID = "c0000000-0000-4000-8000-000000000009"


def row(id_: str, state: str, name: str, channel: str, value: str, *, city: str | None = None,
        handle: str | None = None, categories: list[str] | None = None, priority: int = 100,
        active: bool = True) -> dict[str, Any]:
    return {
        "id": id_, "state_code": state, "city": city, "authority_name": name,
        "channel_type": channel, "value": value, "handle": handle,
        "categories": categories or [], "priority": priority, "active": active,
    }


CONTACT_ROWS: list[dict[str, Any]] = [
    row(MCD_EMAIL_ID, "DL", "Test Municipal Corporation", "EMAIL", "mcd@example.test",
        categories=["garbage_accumulation"], priority=10),
    row(CM_PORTAL_ID, "DL", "Test CM Portal", "PORTAL", "https://cm.example.test/onlineComplaint",
        categories=["sewage_or_stagnant_water", "construction_dust_or_debris", "other"], priority=50),
    row(CPCB_EMAIL_ID, "IN", "Test National Board", "EMAIL", "cpcb@example.test",
        categories=["suspected_open_waste_burning", "visible_smoke_or_haze"], priority=20),
    row(MCD_X_ID, "DL", "Test Municipal Corporation", "X", "https://x.example.test/MCD_Test",
        handle="MCD_Test", categories=["garbage_accumulation"], priority=10),
    row(MCD_FB_ID, "DL", "Test Municipal Corporation", "FACEBOOK", "https://facebook.example.test/mcd",
        categories=["garbage_accumulation"], priority=10),
    row(MCD_IG_ID, "DL", "Test Municipal Corporation", "INSTAGRAM", "https://instagram.example.test/mcd_test",
        handle="mcd_test", categories=["garbage_accumulation"], priority=10),
    row(AMC_EMAIL_ID, "GJ", "Test Ahmedabad Corporation", "EMAIL", "amc@example.test",
        city="Ahmedabad", categories=["garbage_accumulation"], priority=10),
    row(GJ_STATE_EMAIL_ID, "GJ", "Test Gujarat Board", "EMAIL", "gpcb@example.test", priority=60),
    row(INACTIVE_ID, "DL", "Inactive Authority", "EMAIL", "inactive@example.test", active=False),
]


def rows_for(state_codes: list[str], rows: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    source = CONTACT_ROWS if rows is None else rows
    return [r for r in source if r["state_code"] in state_codes]

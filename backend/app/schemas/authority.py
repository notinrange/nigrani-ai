"""Authority contact rows (from the authority_contacts table) and jurisdiction listing."""

import re
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.analysis import IncidentCategory


ChannelType = Literal["EMAIL", "PORTAL", "X", "FACEBOOK", "INSTAGRAM"]
PrivateKind = Literal["EMAIL", "PORTAL"]

_EMAIL = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
_HANDLE = re.compile(r"^[A-Za-z0-9_.]{1,50}$")


class AuthorityContact(BaseModel):
    """A verified, active contact. Rows that fail validation are never offered."""

    model_config = ConfigDict(extra="ignore")

    id: UUID
    state_code: str = Field(pattern=r"^[A-Z]{2}$")
    city: str | None = None
    authority_name: str = Field(min_length=2, max_length=150)
    channel_type: ChannelType
    value: str = Field(min_length=3, max_length=500)
    handle: str | None = None
    categories: list[IncidentCategory] = Field(default_factory=list)
    priority: int = 100
    active: bool

    @model_validator(mode="after")
    def validate_value(self) -> "AuthorityContact":
        if self.channel_type == "EMAIL":
            if not _EMAIL.match(self.value):
                raise ValueError("invalid email")
            self.value = self.value.lower()
        elif not self.value.startswith("https://"):
            raise ValueError("contact URL must be https")
        if self.handle is not None and not _HANDLE.match(self.handle):
            raise ValueError("invalid handle")
        if self.city is not None:
            self.city = self.city.strip() or None
        return self

    def handles(self, category: IncidentCategory) -> bool:
        return not self.categories or category in self.categories


class JurisdictionState(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str
    name: str
    cities: list[str]


class JurisdictionsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    states: list[JurisdictionState]

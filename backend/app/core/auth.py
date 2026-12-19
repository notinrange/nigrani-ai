"""Optional resident sign-in via Supabase Auth (Google), D-011.

The frontend signs in with Supabase Auth and sends the Supabase access token as
`Authorization: Bearer <token>`. The backend verifies it with Supabase Auth and
uses only the user id (and email for display). Anonymous reporting with a report
access token keeps working; a signed-in owner can open their own reports without it.
"""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Annotated, Iterator

from fastapi import Depends, Header

from app.api.deps import get_supabase_provider
from app.core.errors import AppError
from app.core.supabase import SupabaseClientProvider


@dataclass(frozen=True)
class AuthUser:
    id: str
    email: str | None


class AuthInvalidError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AUTH_INVALID",
            message="Your sign-in has expired or is invalid. Please sign in again.",
            status_code=401,
        )


class AuthRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(code="AUTH_REQUIRED", message="Please sign in to continue.", status_code=401)


class AuthUnavailableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AUTH_UNAVAILABLE",
            message="Sign-in could not be checked right now. Please try again.",
            status_code=503,
        )


def verify_access_token(client: object, token: str) -> AuthUser:
    """Ask Supabase Auth who owns this access token. Never logs the token."""

    from supabase_auth.errors import AuthApiError, AuthInvalidJwtError, AuthSessionMissingError

    try:
        response = client.auth.get_user(token)  # type: ignore[attr-defined]
    except (AuthApiError, AuthInvalidJwtError, AuthSessionMissingError) as exc:
        raise AuthInvalidError() from exc
    except Exception as exc:
        raise AuthUnavailableError() from exc
    user = getattr(response, "user", None)
    if user is None or not getattr(user, "id", None):
        raise AuthInvalidError()
    return AuthUser(id=str(user.id), email=getattr(user, "email", None))


def get_optional_user(
    authorization: Annotated[str | None, Header()] = None,
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
) -> AuthUser | None:
    if authorization is None or not authorization.strip():
        return None
    scheme, _, token = authorization.strip().partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token or len(token) > 4096:
        raise AuthInvalidError()
    return verify_access_token(supabase_provider.get_client(), token)


def get_required_user(user: AuthUser | None = Depends(get_optional_user)) -> AuthUser:
    if user is None:
        raise AuthRequiredError()
    return user


# The signed-in user for the current request, checked by report authorization.
_report_owner: ContextVar[str | None] = ContextVar("report_owner", default=None)


@contextmanager
def acting_as(user: AuthUser | None) -> Iterator[None]:
    """Let report authorization accept `user` as the owner within this block."""

    reset = _report_owner.set(user.id if user else None)
    try:
        yield
    finally:
        _report_owner.reset(reset)


def current_owner_id() -> str | None:
    return _report_owner.get()

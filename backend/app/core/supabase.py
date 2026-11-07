"""Server-only Supabase client provider and readiness check."""

from dataclasses import dataclass
from threading import Lock
from typing import Literal

from supabase import Client, create_client

from app.core.errors import SupabaseConfigurationError, SupabaseConnectionError
from app.core.settings import Settings


ReadinessStatus = Literal["ready", "not_configured", "unavailable"]


@dataclass(frozen=True)
class SupabaseReadiness:
    ready: bool
    status: ReadinessStatus


class SupabaseClientProvider:
    """Lazily create and reuse the backend-only Supabase SDK client."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: Client | None = None
        self._lock = Lock()

    @property
    def is_configured(self) -> bool:
        return self._settings.supabase_url is not None and self._settings.supabase_secret_key is not None

    def get_client(self) -> Client:
        if not self.is_configured:
            raise SupabaseConfigurationError()

        if self._client is None:
            with self._lock:
                if self._client is None:
                    try:
                        self._client = create_client(
                            str(self._settings.supabase_url),
                            self._settings.supabase_secret_key.get_secret_value(),
                        )
                    except Exception as exc:
                        # Keep the underlying SDK exception, URL and key out of the API response.
                        raise SupabaseConnectionError() from exc
        return self._client

    def check_readiness(self) -> SupabaseReadiness:
        """Run a minimal Data API query against a migrated application table."""

        if not self.is_configured:
            return SupabaseReadiness(ready=False, status="not_configured")

        try:
            self.get_client().table("reports").select("id").limit(1).execute()
        except (SupabaseConfigurationError, SupabaseConnectionError):
            return SupabaseReadiness(ready=False, status="unavailable")
        except Exception:
            # Readiness is intentionally a safe boolean; do not return SDK details.
            return SupabaseReadiness(ready=False, status="unavailable")
        return SupabaseReadiness(ready=True, status="ready")

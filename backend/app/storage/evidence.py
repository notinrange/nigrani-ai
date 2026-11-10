"""Backend-only adapter for the private Supabase evidence bucket."""

from supabase import Client

from app.core.errors import (
    AnalysisEvidenceUnavailableError,
    EvidenceUploadError,
    ReportEvidenceUnavailableError,
)


class SupabaseEvidenceStorage:
    """Upload and remove evidence without ever creating public URLs."""

    def __init__(self, client: Client, bucket_name: str) -> None:
        self._client = client
        self._bucket_name = bucket_name

    def upload(self, object_path: str, contents: bytes, mime_type: str) -> None:
        try:
            self._client.storage.from_(self._bucket_name).upload(
                object_path,
                contents,
                file_options={
                    "content-type": mime_type,
                    "upsert": "false",
                },
            )
        except Exception as exc:
            # Do not expose SDK messages, URLs, headers or secrets to callers.
            raise EvidenceUploadError() from exc

    def delete(self, object_path: str) -> None:
        try:
            self._client.storage.from_(self._bucket_name).remove([object_path])
        except Exception as exc:
            # Cleanup is best effort; callers must preserve the original failure.
            raise EvidenceUploadError() from exc

    def create_signed_url(self, object_path: str, expires_in: int) -> str:
        """Create a short-lived URL for an already-authorized private object."""

        try:
            response = self._client.storage.from_(self._bucket_name).create_signed_url(
                object_path, expires_in
            )
            signed_url = response.get("signedURL") or response.get("signedUrl")
            if not isinstance(signed_url, str) or not signed_url:
                raise ValueError("signed URL missing")
            return signed_url
        except Exception as exc:
            # Never expose SDK messages, object paths, URLs or headers to callers.
            raise ReportEvidenceUnavailableError() from exc

    def download(self, object_path: str) -> bytes:
        """Download an already-authorized private object for backend analysis."""

        try:
            contents = self._client.storage.from_(self._bucket_name).download(object_path)
            if not isinstance(contents, bytes) or not contents:
                raise ValueError("evidence bytes missing")
            return contents
        except Exception as exc:
            # Do not expose SDK messages, object paths, URLs or headers.
            raise AnalysisEvidenceUnavailableError() from exc

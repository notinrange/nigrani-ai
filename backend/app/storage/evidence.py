"""Backend-only adapter for the private Supabase evidence bucket."""

from supabase import Client

from app.core.errors import EvidenceUploadError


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

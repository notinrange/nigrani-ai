"""M1.7 idempotent report creation tests."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO
from threading import Barrier, Lock
from typing import Any

import pytest
from PIL import Image

from app.core.errors import (
    IdempotencyConflictError,
    IdempotencyKeyDatabaseConflict,
    InvalidIdempotencyKeyError,
    ReportPersistenceError,
)
from app.core.idempotency import (
    hash_idempotency_key,
    hash_report_payload,
    validate_idempotency_key,
)
from app.core.settings import Settings
from app.main import create_app
from app.schemas.report import ReportCreateForm
from app.services.image_validation import validate_image_bytes
from app.services.report_persistence import persist_report


REPORT_CREATED_AT = datetime(2026, 11, 8, 10, 0, tzinfo=timezone.utc)


def make_image() -> bytes:
    output = BytesIO()
    Image.new("RGB", (16, 16), color=(18, 96, 76)).save(output, format="PNG")
    return output.getvalue()


def make_form(description: str = "A large accumulation of garbage is visible nearby.") -> ReportCreateForm:
    return ReportCreateForm(
        description=description,
        locality="Bhalswa",
        consent_ai_processing=True,
    )


class FakeStorage:
    def __init__(self, *, fail_uploads: int = 0) -> None:
        self.fail_uploads = fail_uploads
        self.uploads: list[str] = []
        self.deletions: list[str] = []

    def upload(self, object_path: str, contents: bytes, mime_type: str) -> None:
        if self.fail_uploads:
            self.fail_uploads -= 1
            raise RuntimeError("simulated storage failure")
        self.uploads.append(object_path)

    def delete(self, object_path: str) -> None:
        self.deletions.append(object_path)


class FakeRepository:
    def __init__(self, *, fail_inserts: int = 0, concurrent: bool = False) -> None:
        self.fail_inserts = fail_inserts
        self.records: dict[str, dict[str, Any]] = {}
        self.inserted_records: list[dict[str, Any]] = []
        self._lock = Lock()
        self._initial_find_barrier = Barrier(2) if concurrent else None
        self._find_calls = 0

    def find_by_idempotency_key_hash(self, key_hash: str) -> dict[str, Any] | None:
        initial_lookup = False
        if self._initial_find_barrier is not None:
            with self._lock:
                self._find_calls += 1
                initial_lookup = self._find_calls <= 2
            if initial_lookup:
                self._initial_find_barrier.wait(timeout=5)
                return None
        with self._lock:
            return self.records.get(key_hash)

    def insert(self, record: dict[str, Any]) -> dict[str, Any]:
        key_hash = record["idempotency_key_hash"]
        with self._lock:
            if self.fail_inserts:
                self.fail_inserts -= 1
                raise ReportPersistenceError()
            if key_hash in self.records:
                raise IdempotencyKeyDatabaseConflict()
            persisted = {
                **record,
                "created_at": REPORT_CREATED_AT,
            }
            self.records[key_hash] = persisted
            self.inserted_records.append(persisted)
            return {
                "id": persisted["id"],
                "reference": persisted["reference"],
                "status": persisted["status"],
                "created_at": REPORT_CREATED_AT,
            }


def inputs(form: ReportCreateForm, contents: bytes) -> tuple[str, str]:
    key = validate_idempotency_key("demo-key-00000001")
    return hash_idempotency_key(key), hash_report_payload(form, contents)


def persist_with_key(
    *,
    form: ReportCreateForm,
    contents: bytes,
    repository: FakeRepository,
    storage: FakeStorage,
    key: str = "demo-key-00000001",
):
    key_hash = hash_idempotency_key(validate_idempotency_key(key))
    return persist_report(
        form=form,
        contents=contents,
        image=validate_image_bytes(contents, Settings(_env_file=None)),
        repository=repository,
        storage=storage,
        idempotency_key_hash=key_hash,
        payload_hash=hash_report_payload(form, contents),
    )


@pytest.mark.parametrize("key", ["short", "contains space 123456", "!invalid-key-123456"])
def test_idempotency_key_format_is_validated(key: str) -> None:
    with pytest.raises(InvalidIdempotencyKeyError):
        validate_idempotency_key(key)


def test_same_key_and_same_payload_replays_without_duplicate_or_token() -> None:
    form = make_form()
    contents = make_image()
    repository = FakeRepository()
    storage = FakeStorage()

    first = persist_with_key(
        form=form, contents=contents, repository=repository, storage=storage
    )
    replay = persist_with_key(
        form=form, contents=contents, repository=repository, storage=storage
    )

    assert first.access_token is not None
    assert first.replayed is False
    assert replay.replayed is True
    assert replay.access_token is None
    assert replay.report_id == first.report_id
    assert replay.reference == first.reference
    assert len(repository.inserted_records) == 1
    assert len(storage.uploads) == 1
    stored = repository.inserted_records[0]
    assert first.access_token not in stored.values()
    assert stored["access_token_hash"] != first.access_token


def test_same_key_with_different_payload_returns_conflict_without_upload() -> None:
    repository = FakeRepository()
    storage = FakeStorage()
    contents = make_image()

    persist_with_key(
        form=make_form(), contents=contents, repository=repository, storage=storage
    )
    uploads_before_conflict = len(storage.uploads)

    with pytest.raises(IdempotencyConflictError) as error:
        persist_with_key(
            form=make_form("A different observation is recorded at this location."),
            contents=contents,
            repository=repository,
            storage=storage,
        )

    assert error.value.status_code == 409
    assert len(repository.inserted_records) == 1
    assert len(storage.uploads) == uploads_before_conflict


def test_failed_storage_upload_can_retry_with_same_key() -> None:
    repository = FakeRepository()
    storage = FakeStorage(fail_uploads=1)
    form = make_form()
    contents = make_image()

    with pytest.raises(RuntimeError):
        persist_with_key(
            form=form, contents=contents, repository=repository, storage=storage
        )

    response = persist_with_key(
        form=form, contents=contents, repository=repository, storage=storage
    )
    assert response.access_token is not None
    assert len(repository.inserted_records) == 1


def test_failed_database_insert_cleans_up_and_can_retry_with_same_key() -> None:
    repository = FakeRepository(fail_inserts=1)
    storage = FakeStorage()
    form = make_form()
    contents = make_image()

    with pytest.raises(ReportPersistenceError):
        persist_with_key(
            form=form, contents=contents, repository=repository, storage=storage
        )

    response = persist_with_key(
        form=form, contents=contents, repository=repository, storage=storage
    )
    assert response.access_token is not None
    assert len(repository.inserted_records) == 1
    assert len(storage.deletions) == 1


def test_concurrent_same_key_requests_create_one_record() -> None:
    repository = FakeRepository(concurrent=True)
    storage = FakeStorage()
    form = make_form()
    contents = make_image()

    def submit():
        return persist_with_key(
            form=form, contents=contents, repository=repository, storage=storage
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(lambda _: submit(), range(2)))

    assert len(repository.inserted_records) == 1
    assert {response.report_id for response in responses} == {
        responses[0].report_id
    }
    assert sorted(response.replayed for response in responses) == [False, True]
    assert sum(response.access_token is not None for response in responses) == 1
    assert len(storage.uploads) == 2
    assert len(storage.deletions) == 1


def test_idempotency_key_is_documented_as_a_post_header() -> None:
    openapi = create_app(Settings(_env_file=None, app_env="test")).openapi()
    parameters = openapi["paths"]["/api/v1/reports"]["post"]["parameters"]

    assert any(
        parameter["name"] == "Idempotency-Key" and parameter["in"] == "header"
        for parameter in parameters
    )

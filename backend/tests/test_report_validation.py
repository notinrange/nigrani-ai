"""M1.1 report intake and image validation tests."""

import asyncio
from datetime import datetime, timezone
from io import BytesIO
from unittest.mock import Mock

import pytest
from PIL import Image
from pydantic import ValidationError

from app.api.routes.reports import create_report
from app.core.errors import (
    AppError,
    DuplicateReportError,
    EvidenceUploadError,
    ReportPersistenceError,
)
from app.core.settings import Settings
from app.core.tokens import verify_report_access_token
from app.main import create_app
from app.schemas.report import ReportCreateForm
from app.services.image_validation import validate_image_bytes
from app.services.report_persistence import persist_report
from app.storage.evidence import SupabaseEvidenceStorage


def make_image(image_format: str, size: tuple[int, int] = (16, 16)) -> bytes:
    output = BytesIO()
    Image.new("RGB", size, color=(18, 96, 76)).save(output, format=image_format)
    return output.getvalue()


def valid_form(**overrides: object) -> ReportCreateForm:
    values: dict[str, object] = {
        "description": "Smoke-like plume visible above a roadside waste pile.",
        "locality": "Bhalswa",
        "consent_ai_processing": True,
    }
    values.update(overrides)
    return ReportCreateForm(**values)


@pytest.mark.parametrize(
    ("image_format", "expected_mime"),
    [("JPEG", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")],
)
def test_valid_supported_images_are_decoded(image_format: str, expected_mime: str) -> None:
    result = validate_image_bytes(make_image(image_format), Settings(_env_file=None))

    assert result.mime_type == expected_mime
    assert result.image_format == image_format
    assert (result.width, result.height) == (16, 16)


def test_invalid_signature_is_rejected_even_with_an_image_content_type() -> None:
    with pytest.raises(AppError, match="Only JPEG, PNG, and WebP") as error:
        validate_image_bytes(b"not-an-image", Settings(_env_file=None))

    assert error.value.code == "IMAGE_TYPE_NOT_ALLOWED"
    assert error.value.status_code == 415


def test_unsupported_gif_is_rejected() -> None:
    with pytest.raises(AppError) as error:
        validate_image_bytes(make_image("GIF"), Settings(_env_file=None))

    assert error.value.code == "IMAGE_TYPE_NOT_ALLOWED"


def test_oversized_image_bytes_are_rejected_before_decode() -> None:
    settings = Settings(_env_file=None, max_upload_mb=1)

    with pytest.raises(AppError) as error:
        validate_image_bytes(b"\xff\xd8\xff" + b"0" * (1024 * 1024), settings)

    assert error.value.code == "IMAGE_TOO_LARGE"
    assert error.value.status_code == 413


def test_corrupt_supported_signature_is_rejected() -> None:
    with pytest.raises(AppError) as error:
        validate_image_bytes(b"\x89PNG\r\n\x1a\ncorrupt", Settings(_env_file=None))

    assert error.value.code == "INVALID_IMAGE"


def test_image_pixel_limit_is_enforced() -> None:
    settings = Settings(_env_file=None, max_image_pixels=64)

    with pytest.raises(AppError) as error:
        validate_image_bytes(make_image("PNG", size=(9, 9)), settings)

    assert error.value.code == "IMAGE_DIMENSIONS_NOT_ALLOWED"


def test_coordinates_must_be_a_pair() -> None:
    with pytest.raises(ValidationError, match="provided together"):
        valid_form(latitude=28.75)


@pytest.mark.parametrize(
    ("field", "value"),
    [("latitude", 91), ("latitude", -91), ("longitude", 181), ("longitude", -181)],
)
def test_coordinate_ranges_are_enforced(field: str, value: int) -> None:
    values = {"latitude": 28.75, "longitude": 77.12, field: value}

    with pytest.raises(ValidationError):
        valid_form(**values)


def test_ai_processing_consent_is_required_and_must_be_true() -> None:
    with pytest.raises(ValidationError, match="consent_ai_processing"):
        ReportCreateForm(description="A sufficiently detailed observation.", locality="Delhi")
    with pytest.raises(ValidationError, match="consent_ai_processing must be true"):
        valid_form(consent_ai_processing=False)


def test_optional_contact_fields_are_supported_without_persistence() -> None:
    form = valid_form(
        landmark="Near the community gate",
        contact_name="Resident",
        contact_email="resident@example.test",
        contact_phone="+91 90000 00000",
        include_contact_in_complaint=True,
        latitude=28.75,
        longitude=77.12,
    )

    assert form.landmark == "Near the community gate"
    assert form.contact_email == "resident@example.test"
    assert form.include_contact_in_complaint is True


class FakeUpload:
    def __init__(self, contents: bytes) -> None:
        self.contents = contents
        self.closed = False

    async def read(self, size: int = -1) -> bytes:
        return self.contents[:size]

    async def close(self) -> None:
        self.closed = True


class FakeStorage:
    def __init__(self, *, failure: Exception | None = None) -> None:
        self.failure = failure
        self.uploads: list[tuple[str, bytes, str]] = []
        self.deletions: list[str] = []

    def upload(self, object_path: str, contents: bytes, mime_type: str) -> None:
        if self.failure is not None:
            raise self.failure
        self.uploads.append((object_path, contents, mime_type))

    def delete(self, object_path: str) -> None:
        self.deletions.append(object_path)


class FakeRepository:
    def __init__(self, *, failure: Exception | None = None) -> None:
        self.failure = failure
        self.record: dict[str, object] | None = None

    def insert(self, record: dict[str, object]) -> dict[str, object]:
        if self.failure is not None:
            raise self.failure
        self.record = record
        return {
            "id": record["id"],
            "reference": record["reference"],
            "status": record["status"],
            "created_at": datetime.now(timezone.utc),
        }


def test_persistence_returns_success_and_stores_only_token_hash() -> None:
    form = valid_form()
    contents = make_image("PNG")
    validated = validate_image_bytes(contents, Settings(_env_file=None))
    storage = FakeStorage()
    repository = FakeRepository()

    response = persist_report(
        form=form,
        contents=contents,
        image=validated,
        repository=repository,
        storage=storage,
    )

    assert response.status == "RECEIVED"
    assert response.reference.startswith("NG-")
    assert len(response.access_token) >= 40
    assert repository.record is not None
    record = repository.record
    assert "access_token" not in record
    assert record["access_token_hash"] != response.access_token
    assert verify_report_access_token(
        response.access_token, str(record["access_token_hash"])
    )
    assert not verify_report_access_token("wrong-token", str(record["access_token_hash"]))
    assert record["image_storage_key"] == storage.uploads[0][0]
    assert storage.uploads[0][2] == "image/png"
    assert storage.deletions == []


def test_storage_failure_prevents_database_insert() -> None:
    form = valid_form()
    contents = make_image("PNG")
    validated = validate_image_bytes(contents, Settings(_env_file=None))
    storage = FakeStorage(failure=EvidenceUploadError())
    repository = FakeRepository()

    with pytest.raises(EvidenceUploadError):
        persist_report(
            form=form,
            contents=contents,
            image=validated,
            repository=repository,
            storage=storage,
        )

    assert repository.record is None
    assert storage.deletions == []


def test_database_failure_attempts_storage_cleanup() -> None:
    form = valid_form()
    contents = make_image("PNG")
    validated = validate_image_bytes(contents, Settings(_env_file=None))
    storage = FakeStorage()
    repository = FakeRepository(failure=ReportPersistenceError())

    with pytest.raises(ReportPersistenceError):
        persist_report(
            form=form,
            contents=contents,
            image=validated,
            repository=repository,
            storage=storage,
        )

    assert len(storage.uploads) == 1
    assert storage.deletions == [storage.uploads[0][0]]


def test_duplicate_database_failure_is_not_reported_as_received() -> None:
    form = valid_form()
    contents = make_image("PNG")
    validated = validate_image_bytes(contents, Settings(_env_file=None))
    storage = FakeStorage()
    repository = FakeRepository(failure=DuplicateReportError())

    with pytest.raises(DuplicateReportError) as error:
        persist_report(
            form=form,
            contents=contents,
            image=validated,
            repository=repository,
            storage=storage,
        )

    assert error.value.status_code == 409
    assert storage.deletions == [storage.uploads[0][0]]


def test_storage_adapter_disables_overwrite_and_has_no_public_url() -> None:
    client = Mock()
    bucket = client.storage.from_.return_value
    storage = SupabaseEvidenceStorage(client, "incident-evidence")

    storage.upload("report-id/object.png", b"image", "image/png")

    bucket.upload.assert_called_once_with(
        "report-id/object.png",
        b"image",
        file_options={"content-type": "image/png", "upsert": "false"},
    )
    bucket.remove.assert_not_called()


def test_valid_multipart_route_returns_created_response() -> None:
    upload = FakeUpload(make_image("PNG"))
    client = Mock()
    client.storage.from_.return_value.upload.return_value = {"Key": "ignored"}
    client.table.return_value.insert.return_value.select.return_value.execute.return_value.data = [
        {
            "id": "11111111-1111-4111-8111-111111111111",
            "reference": "NG-2026-ABC234",
            "status": "RECEIVED",
            "created_at": "2026-11-08T00:00:00Z",
        }
    ]

    class FakeProvider:
        def get_client(self):
            return client

    response = asyncio.run(
        create_report(
            image=upload,
            description="Smoke-like plume visible above a roadside waste pile.",
            locality="Bhalswa",
            consent_ai_processing=True,
            settings=Settings(_env_file=None),
            supabase_provider=FakeProvider(),
            user=None,
        )
    )

    assert response.status == "RECEIVED"
    assert response.reference == "NG-2026-ABC234"
    assert response.access_token
    assert upload.closed is True


def test_reports_route_declares_multipart_form_data() -> None:
    openapi = create_app(Settings(_env_file=None, app_env="test")).openapi()

    assert "multipart/form-data" in openapi["paths"]["/api/v1/reports"]["post"]["requestBody"]["content"]


def test_state_code_is_normalized_and_validated() -> None:
    assert valid_form(state_code=" dl ").state_code == "DL"
    assert valid_form(state_code="").state_code is None
    assert valid_form().state_code is None
    with pytest.raises(ValidationError):
        valid_form(state_code="ZZ")
    with pytest.raises(ValidationError):
        valid_form(state_code="IN")  # national code is not a resident's state


def test_city_is_optional_trimmed_and_bounded() -> None:
    assert valid_form(city="  Ahmedabad ").city == "Ahmedabad"
    assert valid_form(city="   ").city is None
    with pytest.raises(ValidationError):
        valid_form(city="x" * 101)

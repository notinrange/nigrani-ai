"""Validation and fingerprints for report-creation idempotency."""

import hashlib
import json
import re
from typing import Any

from app.core.errors import InvalidIdempotencyKeyError
from app.schemas.report import ReportCreateForm


# UUIDs and client-generated opaque identifiers are supported without accepting
# whitespace, query syntax or unbounded header values.
IDEMPOTENCY_KEY_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$")


def validate_idempotency_key(value: str) -> str:
    normalized = value.strip()
    if not IDEMPOTENCY_KEY_PATTERN.fullmatch(normalized):
        raise InvalidIdempotencyKeyError()
    return normalized


def hash_idempotency_key(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def hash_report_payload(form: ReportCreateForm, image_contents: bytes) -> str:
    """Fingerprint validated fields plus exact image bytes, without storing them."""

    canonical_payload: dict[str, Any] = {
        "fields": form.model_dump(mode="json"),
        "image_sha256": hashlib.sha256(image_contents).hexdigest(),
    }
    encoded = json.dumps(
        canonical_payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()

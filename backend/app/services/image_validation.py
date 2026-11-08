"""Defensive validation and safe decoding for incident evidence images."""

from dataclasses import dataclass
from io import BytesIO
import warnings

from PIL import Image, UnidentifiedImageError

from app.core.errors import AppError
from app.core.settings import Settings


MAX_BYTES_BY_MIME = {
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG\r\n\x1a\n",
}


@dataclass(frozen=True)
class ValidatedImage:
    mime_type: str
    image_format: str
    size_bytes: int
    width: int
    height: int


def _signature_mime_type(contents: bytes) -> str | None:
    for mime_type, signature in MAX_BYTES_BY_MIME.items():
        if contents.startswith(signature):
            return mime_type
    if len(contents) >= 12 and contents[:4] == b"RIFF" and contents[8:12] == b"WEBP":
        return "image/webp"
    return None


def _invalid_image(message: str = "The image is corrupt or cannot be decoded.") -> AppError:
    return AppError(code="INVALID_IMAGE", message=message, status_code=422)


def validate_image_bytes(contents: bytes, settings: Settings) -> ValidatedImage:
    """Validate signature, format, dimensions and decodeability without storing the file."""

    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise AppError(
            code="IMAGE_TOO_LARGE",
            message=f"Image must be {settings.max_upload_mb} MB or smaller.",
            status_code=413,
        )
    if not contents:
        raise _invalid_image("An image file is required.")

    signature_mime_type = _signature_mime_type(contents)
    if signature_mime_type is None:
        raise AppError(
            code="IMAGE_TYPE_NOT_ALLOWED",
            message="Only JPEG, PNG, and WebP images are allowed.",
            status_code=415,
        )

    try:
        # verify() checks the encoded stream without trusting the client MIME type or name.
        # Warnings are promoted so oversized decompression bombs fail closed.
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(contents)) as image:
                if image.format not in {"JPEG", "PNG", "WEBP"}:
                    raise _invalid_image("The image format is not supported.")
                expected_format = {
                    "image/jpeg": "JPEG",
                    "image/png": "PNG",
                    "image/webp": "WEBP",
                }[signature_mime_type]
                if image.format != expected_format:
                    raise _invalid_image()
                width, height = image.size
                if width <= 0 or height <= 0 or width * height > settings.max_image_pixels:
                    raise AppError(
                        code="IMAGE_DIMENSIONS_NOT_ALLOWED",
                        message="Image dimensions exceed the allowed limit.",
                        status_code=422,
                    )
                image.verify()

            # Re-open after verify() and force a decode before accepting the bytes.
            with Image.open(BytesIO(contents)) as decoded_image:
                decoded_image.load()
    except AppError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise AppError(
            code="IMAGE_DIMENSIONS_NOT_ALLOWED",
            message="Image dimensions exceed the allowed limit.",
            status_code=422,
        ) from None
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise _invalid_image() from None

    return ValidatedImage(
        mime_type=signature_mime_type,
        image_format=expected_format,
        size_bytes=len(contents),
        width=width,
        height=height,
    )

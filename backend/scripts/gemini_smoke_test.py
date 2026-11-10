"""Run one explicit, manual Gemini analysis against a local image.

This script is intentionally outside the FastAPI application and is never
called by pytest. It prints only the validated analysis result; it does not
persist the result to a report or write an output file.
"""

import argparse
import asyncio
from pathlib import Path
import sys
from typing import Sequence

from pydantic import ValidationError

from app.core.errors import AppError
from app.core.settings import get_settings
from app.providers.gemini_adk import GeminiADKProvider
from app.services.image_validation import validate_image_bytes


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Run one explicitly confirmed Gemini IncidentAnalysisAgent smoke test. "
            "The result is printed only and is never persisted."
        )
    )
    parser.add_argument(
        "--image",
        type=Path,
        required=True,
        help="Path to a local JPEG, PNG, or WebP image.",
    )
    parser.add_argument(
        "--description",
        required=True,
        help="Resident description supplied to the analysis provider.",
    )
    parser.add_argument(
        "--locality",
        required=True,
        help="Resident-entered locality supplied to the analysis provider.",
    )
    parser.add_argument(
        "--landmark",
        default=None,
        help="Optional resident-entered landmark.",
    )
    parser.add_argument(
        "--confirm-live",
        action="store_true",
        help="Required gate before any real Gemini request is made.",
    )
    return parser


def _safe_configuration_error() -> int:
    print(
        "No Gemini request sent. Set AI_PROVIDER=adk_gemini and provide "
        "GOOGLE_API_KEY in backend/.env, then pass --confirm-live.",
        file=sys.stderr,
    )
    return 2


async def _run_analysis(
    *,
    provider: GeminiADKProvider,
    image_bytes: bytes,
    mime_type: str,
    description: str,
    locality: str,
    landmark: str | None,
) -> None:
    result = await provider.analyze(
        image_bytes=image_bytes,
        mime_type=mime_type,
        description=description,
        locality=locality,
        landmark=landmark,
    )
    print(result.model_dump_json(indent=2))


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if not args.confirm_live:
        print(
            "No Gemini request sent. Pass --confirm-live to explicitly run one "
            "manual inference.",
            file=sys.stderr,
        )
        return 0

    try:
        settings = get_settings()
    except (ValidationError, ValueError):
        return _safe_configuration_error()

    if settings.ai_provider != "adk_gemini":
        return _safe_configuration_error()

    description = args.description.strip()
    locality = args.locality.strip()
    if not description or not locality:
        print("Description and locality must not be blank.", file=sys.stderr)
        return 2

    try:
        image_bytes = args.image.read_bytes()
        validated_image = validate_image_bytes(image_bytes, settings)
        provider = GeminiADKProvider(settings)
        asyncio.run(
            _run_analysis(
                provider=provider,
                image_bytes=image_bytes,
                mime_type=validated_image.mime_type,
                description=description,
                locality=locality,
                landmark=args.landmark.strip() if args.landmark else None,
            )
        )
    except AppError as error:
        print(
            f"Gemini smoke test failed [{error.code}]: {error.message}",
            file=sys.stderr,
        )
        return 1
    except (OSError, ValueError):
        print(
            "Gemini smoke test could not read or validate the local image.",
            file=sys.stderr,
        )
        return 1
    except Exception:
        # Do not expose third-party exception text, which may contain request
        # details. GeminiADKProvider maps known provider failures to AppError.
        print(
            "Gemini smoke test failed due to an unexpected provider error.",
            file=sys.stderr,
        )
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

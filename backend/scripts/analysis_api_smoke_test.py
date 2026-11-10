"""Manually exercise the M2.3 analysis endpoint once.

This script is opt-in, never imported by pytest, and reads the report
credentials from environment variables so they are not printed or placed in
the command line history. It prints only the safe endpoint response.
"""

import argparse
import json
import os
import sys
from typing import Sequence
from urllib.parse import quote

import httpx


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Run one manual POST to the authorized report analysis endpoint. "
            "The configured backend provider may make one real Gemini request."
        )
    )
    parser.add_argument(
        "--base-url",
        default="http://127.0.0.1:8000",
        help="FastAPI origin, without the /api/v1 path (default: %(default)s).",
    )
    parser.add_argument(
        "--report-id",
        default=None,
        help="Report UUID; defaults to NIGRANI_REPORT_ID.",
    )
    parser.add_argument(
        "--confirm-live",
        action="store_true",
        help="Required gate before sending the request.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if not args.confirm_live:
        print(
            "No analysis request sent. Pass --confirm-live to explicitly run one request.",
            file=sys.stderr,
        )
        return 0

    report_id = args.report_id or os.environ.get("NIGRANI_REPORT_ID")
    access_token = os.environ.get("NIGRANI_REPORT_ACCESS_TOKEN")
    if not report_id or not access_token:
        print(
            "Set NIGRANI_REPORT_ID and NIGRANI_REPORT_ACCESS_TOKEN before running.",
            file=sys.stderr,
        )
        return 2

    url = f"{args.base_url.rstrip('/')}/api/v1/reports/{quote(report_id, safe='')}/analysis"
    try:
        response = httpx.post(
            url,
            headers={"X-Report-Access-Token": access_token},
            timeout=45.0,
        )
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        print("Analysis API smoke test failed without a readable response.", file=sys.stderr)
        return 1

    if response.is_error:
        error = payload.get("error") if isinstance(payload, dict) else None
        if isinstance(error, dict):
            print(
                json.dumps(
                    {"error": {"code": error.get("code"), "message": error.get("message")}},
                    indent=2,
                ),
                file=sys.stderr,
            )
        else:
            print("Analysis API smoke test returned an unexpected error.", file=sys.stderr)
        return 1

    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

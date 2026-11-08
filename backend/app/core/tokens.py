"""Report access-token generation and verification helpers."""

import hashlib
import hmac
import secrets


def generate_report_access_token() -> str:
    """Generate a high-entropy token suitable for one-time client delivery."""

    return secrets.token_urlsafe(32)


def hash_report_access_token(token: str) -> str:
    """Return the only token representation permitted in persistent storage."""

    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_report_access_token(token: str, token_hash: str) -> bool:
    """Compare a presented token to its stored hash without timing leaks."""

    if not token or not token_hash:
        return False
    return hmac.compare_digest(hash_report_access_token(token), token_hash)

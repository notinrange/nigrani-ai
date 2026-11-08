"""Small process-local throttle for failed report access attempts."""

from collections import defaultdict, deque
from threading import Lock
from time import monotonic


class ReportAccessThrottle:
    """Throttle failed report access by a non-sensitive client identifier.

    This is intentionally process-local for the MVP. A shared limiter is needed
    before running multiple API instances behind a load balancer.
    """

    def __init__(self, *, max_failures: int = 5, window_seconds: int = 60) -> None:
        self._max_failures = max_failures
        self._window_seconds = window_seconds
        self._failures: defaultdict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def is_blocked(self, key: str) -> bool:
        now = monotonic()
        with self._lock:
            failures = self._failures[key]
            self._discard_expired(failures, now)
            return len(failures) >= self._max_failures

    def record_failure(self, key: str) -> None:
        now = monotonic()
        with self._lock:
            failures = self._failures[key]
            self._discard_expired(failures, now)
            failures.append(now)

    def _discard_expired(self, failures: deque[float], now: float) -> None:
        cutoff = now - self._window_seconds
        while failures and failures[0] <= cutoff:
            failures.popleft()

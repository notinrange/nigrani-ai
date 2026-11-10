"""Process-local coordination for report analysis requests."""

import asyncio
from contextlib import asynccontextmanager
from threading import Lock
from typing import AsyncIterator


class AnalysisInFlightRegistry:
    """Serialize analysis work for each report within one API process.

    The database claim in the analysis repository is authoritative across
    processes. This registry also lets a same-process retry wait for the first
    request and return its completed assessment without starting another model
    call.
    """

    def __init__(self) -> None:
        self._locks: dict[str, asyncio.Lock] = {}
        self._lock = Lock()

    @asynccontextmanager
    async def lock(self, report_id: str) -> AsyncIterator[bool]:
        with self._lock:
            report_lock = self._locks.setdefault(report_id, asyncio.Lock())
            was_locked = report_lock.locked()
        await report_lock.acquire()
        try:
            yield was_locked
        finally:
            report_lock.release()

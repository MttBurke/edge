"""Daily request-budget tracking.

Alpha Vantage's free tier allows 25 requests per day. This limiter persists a
simple {date, count} record to disk and refuses to spend a request once the
budget is exhausted, so we never hammer the API into a hard block. The counter
resets automatically on a new UTC date.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Optional

from .errors import RateLimitExceeded


class RateLimiter:
    """Tracks daily request usage against a maximum."""

    def __init__(
        self,
        state_path: str,
        max_per_day: int = 25,
        now: Optional[callable] = None,
    ) -> None:
        # `now` is injectable for tests; defaults to UTC "now".
        self._now = now or (lambda: datetime.now(timezone.utc))
        self._path = state_path
        self._max = max_per_day

    def _today(self) -> str:
        return self._now().strftime("%Y-%m-%d")

    def _load(self) -> dict:
        if not os.path.exists(self._path):
            return {"date": self._today(), "count": 0}
        try:
            with open(self._path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
        except (json.JSONDecodeError, OSError):
            return {"date": self._today(), "count": 0}
        # Reset the counter whenever the UTC date has rolled over.
        if data.get("date") != self._today():
            return {"date": self._today(), "count": 0}
        return {"date": data.get("date", self._today()), "count": int(data.get("count", 0))}

    def _save(self, state: dict) -> None:
        os.makedirs(os.path.dirname(self._path) or ".", exist_ok=True)
        with open(self._path, "w", encoding="utf-8") as fh:
            json.dump(state, fh)

    def remaining(self) -> int:
        return max(0, self._max - self._load()["count"])

    def check(self) -> None:
        """Raise RateLimitExceeded if the daily budget is exhausted."""
        state = self._load()
        if state["count"] >= self._max:
            raise RateLimitExceeded(
                f"Daily request budget of {self._max} exhausted "
                f"({state['count']} used on {state['date']}). "
                "Alpha Vantage free tier resets at midnight UTC."
            )

    def record(self, n: int = 1) -> None:
        """Record that `n` requests were spent."""
        state = self._load()
        state["count"] += n
        self._save(state)

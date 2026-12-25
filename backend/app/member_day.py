"""Which day it is for the member asking.

Relay counts in days: a week starts, a block begins, an award is earned on a day. That is the day
where the member is, not the server's: on a server in UTC it is still yesterday until 10:00 in
Brisbane. The app sends its own local date in ``X-Relay-Day`` with every request, and everything
answering that request asks :func:`member_today` instead of ``date.today()``.

* A date is believed only within a day of the server's date in UTC, which covers every time zone.
  A phone clock further out, or an app that sends nothing (older releases, the native app), gets
  the server's own day, as before.
* Work outside a request (auto-saves, reminders, start-up) goes by the server's day.
* Another member's page goes by the reader's day, like the rest of the reader's screen.

Two devices of one account, or its owner and a friend abroad, can therefore ask in different days.
Reads are cached by day (``read_cache``), and an award is only taken back when training up to
:func:`latest_day` doesn't earn it either.
"""

from __future__ import annotations

import re
from contextvars import ContextVar
from datetime import UTC, date, datetime, timedelta

from starlette.datastructures import Headers
from starlette.types import ASGIApp, Receive, Scope, Send

DAY_HEADER = "X-Relay-Day"
# Local dates run from UTC-12 to UTC+14: never more than one day from the date in UTC.
FURTHEST = timedelta(days=1)

_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
_member_day: ContextVar[date | None] = ContextVar("member_day", default=None)


def member_today() -> date:
    """Today, for whoever this request is for."""
    return _member_day.get() or date.today()


def latest_day() -> date:
    """The latest day any member can be in now."""
    return datetime.now(UTC).date() + FURTHEST


def earlier_day() -> date:
    """The reader's day or the server's, whichever is earlier: another member can still be in it."""
    return min(member_today(), date.today())


def believed_day(value: str | None) -> date | None:
    """The day an app says it is, when it can be: today somewhere on earth."""
    if not value or not _DAY.fullmatch(value):
        return None
    try:
        day = date.fromisoformat(value)
    except ValueError:
        return None
    return day if abs(day - datetime.now(UTC).date()) <= FURTHEST else None


class MemberDayMiddleware:
    """Answer each request in the day the app asking says it is."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        token = _member_day.set(believed_day(Headers(scope=scope).get(DAY_HEADER)))
        try:
            await self.app(scope, receive, send)
        finally:
            _member_day.reset(token)

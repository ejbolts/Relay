from __future__ import annotations

import asyncio
import logging
import sqlite3
from collections.abc import AsyncGenerator, Generator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

logger = logging.getLogger(__name__)

# How long a save waits for another save to finish before it fails. Long enough to queue behind
# a save that rebuilds an account's records, and short enough that the wait plus the save still
# fits inside the app's own request limits: the server must not keep working on a save whose
# sender has already given up, because the app then sends it again.
BUSY_TIMEOUT_SECONDS = 8

# Connections kept open between requests. A burst opens more and closes them as they come back.
POOL_SIZE = 5

# Request sessions open at once; later requests wait their turn (see `request_session_turn`).
# Keep HTTP requests within the reusable pool during an opening burst. Background work can
# still open extra connections without waiting for a request to give one back.
REQUEST_SESSION_LIMIT = POOL_SIZE


class Base(DeclarativeBase):
    pass


def make_engine():
    settings = get_settings()
    new_engine = create_engine(
        f"sqlite:///{settings.database_path.resolve().as_posix()}",
        connect_args={"check_same_thread": False, "timeout": BUSY_TIMEOUT_SECONDS},
        # No limit on connections, so nothing ever waits for one. With a limit (SQLAlchemy's
        # default allows 15), a few apps opening in the same second stalled the whole server:
        # every worker thread waited for a connection, while the requests holding connections
        # waited for a worker thread to finish their responses, until the 30 s pool timeout
        # failed them. Requests are bounded instead by `request_session_turn`, which waits
        # without holding a thread.
        pool_size=POOL_SIZE,
        max_overflow=-1,
    )

    @event.listens_for(new_engine, "connect")
    def configure_connection(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        # SQLite ignores ON DELETE CASCADE unless this is enabled on every connection.
        cursor.execute("PRAGMA foreign_keys=ON")
        # Write-ahead logging lets every read carry on while a save is in progress. In the
        # default rollback mode a save that is committing locks readers out, so one slow save
        # failed unrelated screens. The mode is stored in the database file: the first
        # connection converts it and later ones find it already set. Durability is unchanged
        # (synchronous stays FULL), so an acknowledged save still survives a crash.
        try:
            cursor.execute("PRAGMA journal_mode=WAL").fetchone()
        except sqlite3.OperationalError:
            # Converting needs a moment with no other lock on the file. The next new connection
            # tries again, and the app works in either mode meanwhile.
            logger.warning("Could not switch the database to write-ahead logging yet")
        cursor.close()

    return new_engine


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


class RequestSessionGate:
    """Turns for request sessions, taken on the event loop.

    The server runs one event loop. Tests start one per client, so each loop gets its own
    semaphore; a holder always releases the one it acquired.
    """

    def __init__(self, limit: int) -> None:
        self.limit = limit
        self._loop: asyncio.AbstractEventLoop | None = None
        self._semaphore: asyncio.Semaphore | None = None

    def semaphore(self) -> asyncio.Semaphore:
        loop = asyncio.get_running_loop()
        if self._loop is not loop or self._semaphore is None:
            self._loop, self._semaphore = loop, asyncio.Semaphore(self.limit)
        return self._semaphore


request_session_gate = RequestSessionGate(REQUEST_SESSION_LIMIT)


async def request_session_turn() -> AsyncGenerator[None, None]:
    """Waits, without a worker thread, until fewer than REQUEST_SESSION_LIMIT requests have a
    session open, and holds the turn until the request's session has closed.

    A worker thread that waited here instead could be one the turn holders need to finish.
    FastAPI resolves this before `get_db`, so it is released after the session closes. A
    WebSocket would hold its turn while it stays open: sockets open their own short sessions.
    """
    async with request_session_gate.semaphore():
        yield


def get_db(
    _turn: Annotated[None, Depends(request_session_turn)],
) -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

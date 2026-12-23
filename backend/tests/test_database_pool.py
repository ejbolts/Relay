import asyncio
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import anyio.to_thread
import pytest
from sqlalchemy import event
from starlette.requests import HTTPConnection

from app import database
from app.database import (
    CHAIN,
    FIRST_SCREEN,
    OTHER,
    POOL_SIZE,
    REQUEST_SESSION_LIMIT,
    RequestSessionGate,
    engine,
    request_priority,
    request_session_gate,
)

# SQLAlchemy's default pool for this database: 5 kept plus 10 extra, then a 30 s wait.
OLD_CONNECTION_LIMIT = 15


def test_the_pool_opens_connections_beyond_its_size_without_waiting():
    held = []
    started = time.perf_counter()
    try:
        for _ in range(3 * OLD_CONNECTION_LIMIT):
            connection = engine.connect()
            held.append(connection)
            connection.exec_driver_sql("SELECT 1")
    finally:
        for connection in held:
            connection.close()
    # The old pool made the 16th connection wait 30 s and then fail.
    assert time.perf_counter() - started < 10
    assert engine.pool.checkedout() == 0
    assert engine.pool.checkedin() <= POOL_SIZE


def test_simultaneous_requests_finish_while_worker_threads_are_scarce(client):
    # Four apps opening at once used to stall the server for 30 s and then fail requests with
    # HTTP 500: every worker thread waited for a database connection while the requests holding
    # the connections waited for a thread to finish their responses. A small thread pool and
    # more requests than connections plus threads reproduce that in a moment.
    threads = 4
    requests = 40
    assert requests > OLD_CONNECTION_LIMIT + threads

    def use_few_threads(total: int) -> int:
        limiter = anyio.to_thread.current_default_thread_limiter()
        previous = limiter.total_tokens
        limiter.total_tokens = total
        return previous

    lock = threading.Lock()
    checked_out = [0, 0]  # now, most at once

    def on_checkout(*_):
        with lock:
            checked_out[0] += 1
            checked_out[1] = max(checked_out)

    def on_checkin(*_):
        with lock:
            checked_out[0] -= 1

    event.listen(engine, "checkout", on_checkout)
    event.listen(engine, "checkin", on_checkin)
    previous = client.portal.call(use_few_threads, threads)
    try:
        started = time.perf_counter()
        with ThreadPoolExecutor(max_workers=requests) as pool:
            responses = list(
                pool.map(lambda _: client.get("/api/workout-auto-save"), range(requests))
            )
        elapsed = time.perf_counter() - started
    finally:
        client.portal.call(use_few_threads, previous)
        event.remove(engine, "checkout", on_checkout)
        event.remove(engine, "checkin", on_checkin)

    assert [response.status_code for response in responses] == [200] * requests
    assert elapsed < 20
    # Requests beyond the limit waited for a turn instead of opening more connections.
    assert checked_out[1] <= REQUEST_SESSION_LIMIT
    # Requests share the retained connections, even when workers are scarce.
    assert checked_out[1] <= POOL_SIZE


def test_each_event_loop_gets_its_own_turns():
    gate = RequestSessionGate(2)

    async def turns():
        return gate.turns(), gate.turns()

    first, again = asyncio.run(turns())
    second, _ = asyncio.run(turns())
    assert first is again
    assert first is not second


def request(path: str, method: str = "GET") -> HTTPConnection:
    return HTTPConnection({"type": "http", "method": method, "path": path, "headers": []})


def test_reads_are_ranked_by_how_soon_home_needs_them():
    assert request_priority(request("/api/auth/me")) == CHAIN
    assert request_priority(request("/api/workouts/revision")) == CHAIN
    for path in (
        "/api/dashboard",
        "/api/workouts/snapshot",
        "/api/sharing/feed",
        # The web app's Home appears once these have answered as well.
        "/api/home-layout",
        "/api/training-blocks",
        "/api/training-preferences",
        "/api/workout-types",
        "/api/workout-type-exercises",
    ):
        assert request_priority(request(path)) == FIRST_SCREEN
    assert request_priority(request("/api/active-workout", "PUT")) == OTHER
    assert request_priority(request("/api/training-preferences", "PUT")) == OTHER
    assert request_priority(request("/api/profile/unlocks")) == OTHER
    assert request_priority(request("/api/sharing/notifications")) == OTHER
    socket = HTTPConnection({"type": "websocket", "path": "/api/auth/me", "headers": []})
    assert request_priority(socket) == OTHER


async def start(gate: RequestSessionGate, priority: int) -> asyncio.Task:
    """Starts a request waiting for a turn, and lets it take a free one."""
    task = asyncio.create_task(gate.acquire(priority))
    await asyncio.sleep(0)
    return task


def busy(gate: RequestSessionGate) -> tuple[int, int]:
    turns = gate.turns()
    return turns.first_busy, turns.other_busy


def test_other_requests_use_every_turn_between_app_openings():
    async def scenario():
        gate = RequestSessionGate(3)
        held = [await start(gate, OTHER) for _ in range(3)]
        assert all(task.done() for task in held)
        extra = await start(gate, OTHER)
        assert not extra.done()
        gate.release(OTHER)
        await asyncio.sleep(0)
        assert extra.done()
        assert busy(gate) == (0, 3)

    asyncio.run(scenario())


def test_the_session_and_revision_checks_go_before_other_home_reads():
    async def scenario():
        gate = RequestSessionGate(1)
        await gate.acquire(FIRST_SCREEN)
        home = await start(gate, FIRST_SCREEN)
        revision = await start(gate, CHAIN)
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert revision.done() and not home.done()
        gate.release(CHAIN)
        await asyncio.sleep(0)
        assert home.done()

    asyncio.run(scenario())


def test_first_screen_reads_run_two_at_a_time():
    async def scenario():
        gate = RequestSessionGate(5)
        reads = [await start(gate, FIRST_SCREEN) for _ in range(4)]
        assert [read.done() for read in reads] == [True, True, False, False]
        # The session and revision checks still take a free turn at once.
        revision = await start(gate, CHAIN)
        assert revision.done()
        gate.release(CHAIN)
        await asyncio.sleep(0)
        assert not reads[2].done()
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert [read.done() for read in reads] == [True, True, True, False]
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert reads[3].done()
        assert busy(gate) == (2, 0)

    asyncio.run(scenario())


def test_a_request_that_waited_too_long_passes_queued_first_screen_reads(monkeypatch):
    monkeypatch.setattr(database, "OTHER_MAX_WAIT_SECONDS", 0.05)

    async def scenario():
        gate = RequestSessionGate(5)
        reads = [await start(gate, FIRST_SCREEN) for _ in range(3)]
        save = await start(gate, OTHER)
        assert not save.done()
        # No read has finished; the save takes one of the turns they leave free.
        await asyncio.wait_for(save, 1)
        assert not reads[2].done()
        assert busy(gate) == (2, 1)
        for priority in (OTHER, FIRST_SCREEN, FIRST_SCREEN):
            gate.release(priority)
        await reads[2]
        assert busy(gate) == (1, 0)

    asyncio.run(scenario())


def test_first_screen_reads_go_before_requests_already_waiting():
    async def scenario():
        gate = RequestSessionGate(2)
        await gate.acquire(OTHER)
        await gate.acquire(OTHER)
        other = await start(gate, OTHER)
        first = await start(gate, FIRST_SCREEN)
        gate.release(OTHER)
        await asyncio.sleep(0)
        assert first.done() and not other.done()
        assert busy(gate) == (1, 1)
        # Other requests wait while a first-screen read runs...
        gate.release(OTHER)
        await asyncio.sleep(0)
        assert not other.done()
        # ...and take one turn at a time while the app is still opening.
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert other.done()
        assert busy(gate) == (0, 1)

    asyncio.run(scenario())


def test_other_requests_wait_while_an_app_opens(monkeypatch):
    monkeypatch.setattr(database, "OPENING_GRACE_SECONDS", 0.05)

    async def scenario():
        gate = RequestSessionGate(5)
        await gate.acquire(FIRST_SCREEN)
        first_other = await start(gate, OTHER)
        assert not first_other.done()
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert first_other.done()
        # The app's next first-screen reads may follow straight away: one turn at a time.
        second_other = await start(gate, OTHER)
        assert not second_other.done()
        await asyncio.wait_for(second_other, 1)
        assert busy(gate) == (0, 2)

    asyncio.run(scenario())


def test_a_request_that_waited_too_long_goes_next(monkeypatch):
    monkeypatch.setattr(database, "OTHER_MAX_WAIT_SECONDS", 0.05)

    async def scenario():
        gate = RequestSessionGate(3)
        await gate.acquire(FIRST_SCREEN)
        waiting = await start(gate, OTHER)
        # Turns are free, but the app is still opening.
        assert not waiting.done()
        await asyncio.wait_for(waiting, 1)
        assert busy(gate) == (1, 1)

        await gate.acquire(FIRST_SCREEN)
        late = await start(gate, OTHER)
        await asyncio.sleep(0.06)
        first = await start(gate, FIRST_SCREEN)
        assert not late.done() and not first.done()
        gate.release(FIRST_SCREEN)
        await asyncio.sleep(0)
        assert late.done() and not first.done()

    asyncio.run(scenario())


def test_a_cancelled_wait_keeps_no_turn():
    async def scenario():
        gate = RequestSessionGate(1)
        await gate.acquire(OTHER)
        cancelled = await start(gate, OTHER)
        following = await start(gate, OTHER)
        cancelled.cancel()
        with pytest.raises(asyncio.CancelledError):
            await cancelled
        gate.release(OTHER)
        await asyncio.sleep(0)
        assert following.done()
        assert busy(gate) == (0, 1)
        assert not gate.turns().waiting[OTHER]

        # A request cancelled just as its turn arrives passes the turn on.
        granted = await start(gate, OTHER)
        after = await start(gate, OTHER)
        gate.release(OTHER)
        granted.cancel()
        with pytest.raises(asyncio.CancelledError):
            await granted
        await asyncio.sleep(0)
        assert after.done()
        assert busy(gate) == (0, 1)

    asyncio.run(scenario())


def test_requests_give_their_turns_back(client):
    for path in ("/api/auth/me", "/api/dashboard", "/api/exercises", "/api/workout-auto-save"):
        assert client.get(path).status_code == 200
    assert client.portal.call(lambda: busy(request_session_gate)) == (0, 0)

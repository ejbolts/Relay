import asyncio
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import anyio.to_thread
from sqlalchemy import event

from app.database import POOL_SIZE, REQUEST_SESSION_LIMIT, RequestSessionGate, engine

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

    async def semaphores():
        return gate.semaphore(), gate.semaphore()

    first, again = asyncio.run(semaphores())
    second, _ = asyncio.run(semaphores())
    assert first is again
    assert first is not second

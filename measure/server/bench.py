"""Server timings with the web app's own requests, against a running capped server.

    python measure/serve.py -- .venv/bin/python measure/server/bench.py --apps 1 3 5 --repeats 5

`opening`: N signed-in apps open in the same moment and send what the web app sends. *Home
ready* is when an app's session check, dashboard, layout and small opening reads have answered.
`saves`: finishing and re-saving a workout. Run it through `measure/server/lock.py`.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time
import uuid
from datetime import date, timedelta

import httpx

ACCOUNTS = (
    "bench-main",
    "bench-avery",
    "bench-blake",
    "bench-casey",
    "bench-devon",
    "bench-ellis",
    "bench-frankie",
    "bench-gray",
    "bench-harper",
)
PASSWORD = "sample-data-only-1"
TODAY = date.today()
START = (TODAY.replace(day=1) - timedelta(days=62)).replace(day=1)
DASHBOARD = f"/api/dashboard?on_date={TODAY}&calendar_start={START}"
HOME = (
    f"{DASHBOARD}&compact=1",
    "/api/home-layout",
    "/api/training-blocks",
    "/api/training-preferences",
    "/api/workout-types",
    "/api/workout-type-exercises",
)
WITH_HOME = ("/api/active-workout", "/api/train-together", "/api/workout-auto-save")
AFTER = (
    DASHBOARD,
    "/api/exercises",
    f"/api/workouts/snapshot?start={START}",
    "/api/personal-records?include_blocks=true&include_fresh_start=true",
    "/api/body-measurements",
    "/api/progress",
    "/api/sharing/timeline?offset=0&limit=10",
    "/api/sharing/friends",
    "/api/sharing/feed?limit=5",
    "/api/sharing/notifications",
    "/api/app-notices",
    f"/api/exercise-history-baselines?before={START}",
    "/api/tips",
)


def quantile(values: list[float], share: float) -> int:
    ordered = sorted(values)
    return round(ordered[min(len(ordered) - 1, int(share * len(ordered)))])


async def opening(client: httpx.AsyncClient, errors: list[str]) -> tuple[float, float]:
    async def read(path: str) -> None:
        try:
            answer = await client.get(path)
            if answer.status_code >= 400:
                errors.append(f"{answer.status_code} {path}")
        except httpx.HTTPError as error:
            errors.append(f"{type(error).__name__} {path}")

    started = time.perf_counter()
    await read("/api/auth/me")
    beside = [asyncio.create_task(read(path)) for path in WITH_HOME]
    await asyncio.gather(*(read(path) for path in HOME))
    home = (time.perf_counter() - started) * 1000
    await asyncio.gather(*beside, *(read(path) for path in AFTER))
    return home, (time.perf_counter() - started) * 1000


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8101)
    parser.add_argument("--apps", type=int, nargs="+", default=[1, 3, 5])
    parser.add_argument("--repeats", type=int, default=5)
    parser.add_argument("--label", default="")
    options = parser.parse_args()
    limits = httpx.Limits(max_connections=100)
    clients = []
    for username in ACCOUNTS[: max(options.apps)]:
        client = httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{options.port}",
            timeout=40,
            limits=limits,
            headers={"accept-encoding": "gzip"},
        )
        answer = await client.post(
            "/api/auth/login", json={"username": username, "password": PASSWORD}
        )
        answer.raise_for_status()
        clients.append(client)
    base = {"label": options.label, "suite": "server"}
    results: dict = {}
    for apps in options.apps:
        homes, everything, errors = [], [], []
        for _ in range(options.repeats):
            # A change to each account, so its reads are worked out again rather than cached.
            for client in clients[:apps]:
                await save(client)
            await asyncio.sleep(1.5)
            for home, done in await asyncio.gather(*(opening(c, errors) for c in clients[:apps])):
                homes.append(home)
                everything.append(done)
        results[f"open{apps}"] = {
            "home p50": quantile(homes, 0.5),
            "p95": quantile(homes, 0.95),
            "all p50": quantile(everything, 0.5),
            "errors": len(errors),
        }
        if errors:
            results[f"open{apps}"]["first errors"] = errors[:3]
        # Straight away: a build that stalls may not reach the end.
        print(json.dumps({**base, f"open{apps}": results[f"open{apps}"]}), flush=True)
    warm = [(await opening(clients[0], []))[0] for _ in range(options.repeats)]
    results["unchanged home p50"] = quantile(warm, 0.5)
    times = [await save(clients[0]) for _ in range(options.repeats)]
    results["save workout p50"] = round(statistics.median(times))
    changes = {key: value for key, value in results.items() if not key.startswith("open")}
    print(json.dumps({**base, **changes}))
    for client in clients:
        await client.aclose()


async def save(client: httpx.AsyncClient) -> float:
    if not hasattr(client, "exercise_id"):
        catalog = (await client.get("/api/exercises")).json()
        client.exercise_id = next(e["id"] for e in catalog if e["name"] == "Back Squat")
    sets = [{"order_index": i, "weight_kg": 100, "reps": 5, "completed": True} for i in range(3)]
    body = {
        "client_session_id": str(uuid.uuid4()),
        "name": "Bench save",
        "category": "lower",
        "workout_date": TODAY.isoformat(),
        "movements": [{"exercise_id": client.exercise_id, "order_index": 0, "sets": sets}],
    }
    started = time.perf_counter()
    answer = await client.post("/api/workouts", json=body)
    took = (time.perf_counter() - started) * 1000
    if answer.status_code != 201:
        raise RuntimeError(f"save: {answer.status_code} {answer.text[:300]}")
    return took


asyncio.run(main())

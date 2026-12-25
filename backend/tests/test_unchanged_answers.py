"""An unchanged answer is neither sent nor worked out again, and nobody is told that something
changed, or belongs to somebody else, is unchanged."""

from __future__ import annotations

import random
import sys
import threading
import tracemalloc
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from test_account_limits import set_limits
from test_profile_borders import BENCH, cardio, workout
from test_read_cache import PERSONAL_RECORDS, fresh_etag, log_bench
from test_sharing import befriend, share

from app import read_cache

BASELINES = "/api/exercise-history-baselines?before=2026-10-01"
MEASUREMENTS = "/api/body-measurements"
# Reads both apps make on opening. A new account's answers to them are the same as anyone's.
OPENING = (
    PERSONAL_RECORDS,
    BASELINES,
    MEASUREMENTS,
    "/api/dashboard",
    "/api/exercises",
    "/api/training-blocks",
    "/api/cardio",
    "/api/profile/unlocks",
    "/api/profile/collection",
    "/api/sharing/friends",
    "/api/sharing/feed",
    "/api/sharing/timeline",
    "/api/sharing/notifications",
)
# The workouts as the web app asks for them: the recent months, then each older piece it loaded.
RECENT = "/api/workouts/snapshot?start=2026-07-01&include_revision=false"
OLDER = "/api/workouts/snapshot?start=2026-01-01&end=2026-06-30&include_revision=false"
# Long enough for a busy machine; only a request that is stuck ever waits for it.
STUCK_SECONDS = 20


@pytest.fixture(autouse=True)
def cleared_cache():
    read_cache.cache.clear()
    yield
    read_cache.cache.clear()


@pytest.fixture
def worked_out(monkeypatch):
    """The addresses of the answers worked out, in order: the work itself, not its time."""
    addresses = []
    real = read_cache._render

    def render(request, content):
        addresses.append(request.url.path)
        return real(request, content)

    monkeypatch.setattr(read_cache, "_render", render)
    return addresses


def ask(client, path: str, label: str, **headers):
    return client.get(path, headers={"If-None-Match": label, **headers})


def log_records(client) -> None:
    """Two sessions, since an exercise's first one sets no record."""
    log_bench(client, 100)
    log_bench(client, 105, "2026-01-08")


def tomorrow(monkeypatch, days: int = 1, *, answers: bool = False) -> None:
    """A later day for the labels only, so that answers stay the same, or for ``answers`` too."""

    class Later(date):
        @classmethod
        def today(cls):
            return date.today() + timedelta(days=days)

        @classmethod
        def __get_pydantic_core_schema__(cls, source, handler):
            return handler(date)  # Some routes read their types on the first request.

    for name, module in list(sys.modules.items()):
        if name.startswith("app.") and (answers or module is read_cache):
            if isinstance(getattr(module, "date", None), type):
                monkeypatch.setattr(module, "date", Later)
            if hasattr(module, "member_today"):  # The member's own day, where it is known.
                monkeypatch.setattr(module, "member_today", Later.today)


def drop_bodies() -> None:
    """What other members' openings do to the bodies of this one."""
    with read_cache.cache._lock:
        read_cache.cache._bodies.clear()
        read_cache.cache.size = 0


def test_the_same_answer_is_not_sent_again_on_a_new_day_or_after_a_restart(
    client, monkeypatch, worked_out
):
    log_records(client)
    client.get("/api/profile/unlocks").raise_for_status()  # Records what was just earned.
    for path in OPENING:
        label = fresh_etag(client, path)
        with monkeypatch.context() as patch:
            for change in (
                lambda: tomorrow(patch),
                lambda: patch.setattr(read_cache, "PROCESS", "restarted"),
                lambda: read_cache.cache.clear(),
            ):
                change()
                answer = ask(client, path, label)
                assert (answer.status_code, answer.content) == (304, b""), path
    assert worked_out


def test_a_label_kept_from_yesterday_costs_nothing_from_the_second_opening(
    client, monkeypatch, worked_out
):
    """The apps go on sending the label an answer came with, also after a "not modified"."""
    log_records(client)
    label = fresh_etag(client, PERSONAL_RECORDS)
    tomorrow(monkeypatch)
    worked_out.clear()
    newer = ask(client, PERSONAL_RECORDS, label)
    assert newer.status_code == 304 and newer.headers["etag"] != label
    assert len(worked_out) == 1  # Once, to see that the new day changed nothing.
    for _ in range(3):
        drop_bodies()
        for held in (label, newer.headers["etag"]):
            again = ask(client, PERSONAL_RECORDS, held)
            assert again.status_code == 304
            assert again.headers["etag"] == newer.headers["etag"]
    assert len(worked_out) == 1


def test_a_new_day_sends_what_the_day_changes(client, monkeypatch):
    cardio(client, date.today(), 30)
    labels = {path: fresh_etag(client, path) for path in ("/api/cardio", "/api/exercises")}
    tomorrow(monkeypatch, 7, answers=True)
    # A week later the same session no longer counts for this week.
    assert ask(client, "/api/cardio", labels["/api/cardio"]).status_code == 200
    assert ask(client, "/api/exercises", labels["/api/exercises"]).status_code == 304


def test_an_answer_too_long_to_keep_is_still_recognised(client, monkeypatch, worked_out):
    monkeypatch.setattr(read_cache.cache, "max_body", 10)
    log_records(client)
    label = fresh_etag(client, PERSONAL_RECORDS)
    tomorrow(monkeypatch)
    worked_out.clear()
    assert [ask(client, PERSONAL_RECORDS, label).status_code for _ in range(3)] == [304] * 3
    assert len(worked_out) == 1 and len(read_cache.cache) == 0


def test_an_update_of_the_app_downloads_nothing_again(client):
    log_records(client)
    label = fresh_etag(client, PERSONAL_RECORDS)
    newer = {"X-Relay-Client-Version": "99.0.0"}
    assert ask(client, PERSONAL_RECORDS, label, **newer).status_code == 304


def test_a_save_elsewhere_sends_only_what_it_changed(client):
    log_records(client)
    exercises, weigh_ins = fresh_etag(client, "/api/exercises"), fresh_etag(client, MEASUREMENTS)
    weigh_in = {"measurement_date": "2026-01-06", "weight_kg": 80}
    client.post(MEASUREMENTS, json=weigh_in).raise_for_status()
    assert ask(client, MEASUREMENTS, weigh_ins).json()[0]["weight_kg"] == 80
    assert ask(client, "/api/exercises", exercises).status_code == 304


def test_a_weigh_in_sends_no_workouts_again(client):
    log_bench(client, 100)
    log_bench(client, 105, "2026-08-01")
    installed = "/api/workouts/snapshot?start=2026-07-01"
    labels = {path: fresh_etag(client, path) for path in (RECENT, OLDER, installed)}
    marker = client.get(installed).json()["revision"]
    weigh_in = {"measurement_date": "2026-08-02", "weight_kg": 80}
    client.post(MEASUREMENTS, json=weigh_in).raise_for_status()
    assert [ask(client, path, labels[path]).status_code for path in (RECENT, OLDER)] == [304, 304]
    # An installed app keeps its copy under the marker that came with it, so it needs the new one.
    current = client.get("/api/workouts/revision").json()["revision"]
    answer = ask(client, installed, labels[installed])
    assert answer.status_code == 200 and answer.json()["revision"] == current != marker


def test_an_edit_in_an_old_month_sends_that_piece_only(client, other_client):
    old = log_bench(client, 100)
    log_bench(client, 105, "2026-08-01")
    labels = {path: fresh_etag(client, path) for path in (RECENT, OLDER)}
    movements = [{"exercise_id": old["movements"][0]["exercise"]["id"], "sets": [{"reps": 9}]}]
    edited = {"name": "Push", "workout_date": "2026-02-03", "category": "push"}
    client.put(
        f"/api/workouts/{old['id']}", json={**edited, "movements": movements}
    ).raise_for_status()
    assert ask(client, RECENT, labels[RECENT]).status_code == 304
    [arrived] = ask(client, OLDER, labels[OLDER]).json()["workouts"]
    assert (arrived["workout_date"], arrived["movements"][0]["sets"][0]["reps"]) == (
        "2026-02-03",
        9,
    )
    assert ask(other_client, RECENT, labels[RECENT]).status_code == 200


def test_the_workouts_are_the_same_with_and_without_the_marker(client):
    log_bench(client, 100)
    for form in ("", "&compact=1"):
        path = f"/api/workouts/snapshot?start=2026-01-01{form}"
        answer = client.get(path).json()
        assert answer["revision"]
        bare = client.get(f"{path}&include_revision=false").json()
        assert bare == {**answer, "revision": None}


def test_an_equal_answer_of_another_account_or_address_is_never_accepted(client, other_client):
    equal = 0
    for path in OPENING:
        mine = client.get(path)
        theirs = other_client.get(path)
        equal += mine.content == theirs.content
        label = mine.headers["etag"]
        assert ask(other_client, path, label).status_code == 200, path
        # Also after the server worked both out, and with the label dressed up as theirs.
        key = theirs.headers["etag"].removeprefix('W/"').partition("-")[0]
        mark = label.removesuffix('"').partition("-")[2]
        assert ask(other_client, path, label).status_code == 200, path
        assert ask(other_client, path, f'W/"{key[::-1]}-{mark}"').status_code == 200, path
        assert ask(client, path, label).status_code == 304, path
    assert equal >= 5  # Otherwise this shows nothing.

    label = fresh_etag(client, BASELINES)
    for path in (BASELINES.replace("10-01", "09-01"), "/api/training-blocks", MEASUREMENTS):
        assert client.get(path).status_code == 200
        assert ask(client, path, label).status_code == 200, path


def test_signing_in_as_somebody_else_on_the_same_phone(client, other_client):
    log_records(client)
    log_records(other_client)
    labels = {path: fresh_etag(client, path) for path in OPENING}
    mine = client.get(PERSONAL_RECORDS).json()
    client.post("/api/auth/logout").raise_for_status()
    assert {ask(client, path, label).status_code for path, label in labels.items()} == {401}
    # The same browser, and its saved labels, now with the other account's sign-in.
    client.cookies = other_client.cookies
    for path, label in labels.items():
        assert ask(client, path, label).status_code == 200, path
    assert ask(client, PERSONAL_RECORDS, labels[PERSONAL_RECORDS]).json() != mine


def test_a_password_reset_by_an_admin_ends_what_a_label_can_confirm(client, other_client):
    label = fresh_etag(other_client, PERSONAL_RECORDS)
    account = other_client.user["id"]
    reset = client.post(f"/api/admin/users/{account}/reset-password")
    assert reset.status_code < 300, reset.text
    assert ask(other_client, PERSONAL_RECORDS, label).status_code == 401


def test_removing_and_blocking_a_friend_shows_at_once(client, other_client, monkeypatch):
    share(other_client, "followers")
    befriend(client, other_client)
    workout(other_client, date.today(), BENCH, [{"weight_kg": 45, "reps": 1}])
    profile = f"/api/sharing/profiles/{other_client.user['id']}"
    client.get(f"{profile}/collection").raise_for_status()  # Records what was just earned.
    pages = [profile + tail for tail in ("", "/collection", "/lifts", "/workouts", "/cardio")]
    lists = ["/api/sharing/friends", "/api/sharing/feed", "/api/sharing/timeline"]
    labels = {path: fresh_etag(client, path) for path in pages + lists}
    # Also for a label that already outlived its key.
    tomorrow(monkeypatch)
    assert {ask(client, path, label).status_code for path, label in labels.items()} == {304}

    client.delete(f"/api/sharing/friends/{other_client.user['id']}").raise_for_status()
    answers = {path: ask(client, path, label) for path, label in labels.items()}
    assert [answers[path].status_code for path in pages] == [200, 403, 403, 403, 403]
    assert not answers[profile].json()["can_view"]
    for path in lists:
        assert answers[path].status_code == 200
        assert other_client.user["id"] not in answers[path].text
    other_client.post(f"/api/sharing/blocks/{client.user['id']}").raise_for_status()
    assert {ask(client, path, labels[path]).status_code for path in pages} == {404}


# Several windows at once ------------------------------------------------------------------------


@pytest.fixture
def windows(monkeypatch):
    """Runs requests side by side; `waiting` counts those that wait for another one's answer."""
    waiting = threading.Semaphore(0)

    class Counted(threading.Event):
        def wait(self, timeout=None):
            waiting.release()
            return super().wait(timeout)

    real = read_cache._Work.__init__

    def init(work):
        real(work)
        work.finished = Counted()

    monkeypatch.setattr(read_cache._Work, "__init__", init)
    with ThreadPoolExecutor(max_workers=8) as pool:
        pool.waiting = waiting
        yield pool


def another_window(client) -> TestClient:
    """The same sign-in with turns of its own (tests start an event loop per client), so any
    number of windows reach the cache at the same time."""
    return TestClient(client.app, cookies=client.cookies)


class Held:
    """Holds the work of `path` until released, and may then fail it."""

    def __init__(self, monkeypatch, path: str, failure: Exception | None = None):
        self.started, self.release, self.count = threading.Semaphore(0), threading.Event(), 0
        real, lock = read_cache._render, threading.Lock()

        def render(request, content):
            if request.url.path != path:
                return real(request, content)
            with lock:
                self.count += 1
                first = self.count == 1
            self.started.release()
            if first:
                assert self.release.wait(STUCK_SECONDS)
                if failure is not None:
                    raise failure
            return real(request, content)

        monkeypatch.setattr(read_cache, "_render", render)


def test_three_windows_asking_at_once_are_one_piece_of_work(client, windows, monkeypatch):
    log_records(client)
    path = PERSONAL_RECORDS.partition("?")[0]
    held = Held(monkeypatch, path)
    # Too long to keep, so the ones that wait are handed the answer itself.
    monkeypatch.setattr(read_cache.cache, "max_body", 10)
    asking = [windows.submit(client.get, PERSONAL_RECORDS)]
    assert held.started.acquire(timeout=STUCK_SECONDS)
    asking += [windows.submit(another_window(client).get, PERSONAL_RECORDS) for _ in range(2)]
    for _ in range(2):
        assert windows.waiting.acquire(timeout=STUCK_SECONDS)
    held.release.set()
    answers = [one.result(STUCK_SECONDS) for one in asking]
    assert [answer.status_code for answer in answers] == [200] * 3
    assert len({(answer.content, answer.headers["etag"]) for answer in answers}) == 1
    assert answers[0].json()
    assert held.count == 1
    assert read_cache.cache._working == {}


def test_windows_waiting_for_a_request_turn_share_the_answer_too(client, windows, monkeypatch):
    """On one server, two first-screen reads run at once: the third window comes in later."""
    log_records(client)
    held = Held(monkeypatch, PERSONAL_RECORDS.partition("?")[0])
    asking = [windows.submit(client.get, PERSONAL_RECORDS) for _ in range(3)]
    assert held.started.acquire(timeout=STUCK_SECONDS)
    assert windows.waiting.acquire(timeout=STUCK_SECONDS)
    held.release.set()
    answers = [one.result(STUCK_SECONDS) for one in asking]
    assert {answer.status_code for answer in answers} == {200}
    assert len({answer.content for answer in answers}) == 1
    assert held.count == 1


def test_a_window_that_fails_does_not_fail_or_hold_up_the_others(client, windows, monkeypatch):
    log_records(client)
    path = PERSONAL_RECORDS.partition("?")[0]
    held = Held(monkeypatch, path, failure=RuntimeError("only this one"))
    first = windows.submit(client.get, PERSONAL_RECORDS)
    assert held.started.acquire(timeout=STUCK_SECONDS)
    others = [windows.submit(another_window(client).get, PERSONAL_RECORDS) for _ in range(3)]
    for _ in range(3):
        assert windows.waiting.acquire(timeout=STUCK_SECONDS)
    held.release.set()
    with pytest.raises(RuntimeError, match="only this one"):
        first.result(STUCK_SECONDS)
    answers = [other.result(STUCK_SECONDS) for other in others]
    assert {answer.status_code for answer in answers} == {200}
    assert len({answer.content for answer in answers}) == 1
    assert read_cache.cache._working == {}


def test_nobody_is_given_an_answer_from_before_their_own_save(client, windows, monkeypatch):
    log_records(client)
    path = PERSONAL_RECORDS.partition("?")[0]
    held = Held(monkeypatch, path)
    earlier = windows.submit(client.get, PERSONAL_RECORDS)
    assert held.started.acquire(timeout=STUCK_SECONDS)
    log_bench(client, 110, "2026-01-12")
    later = windows.submit(client.get, PERSONAL_RECORDS).result(STUCK_SECONDS)
    held.release.set()
    assert earlier.result(STUCK_SECONDS).content != later.content
    # The older answer, finished last, is not kept over the newer one.
    label = later.headers["etag"]
    assert ask(client, PERSONAL_RECORDS, label).status_code == 304
    assert client.get(PERSONAL_RECORDS).content == later.content


def test_accounts_asking_at_once_are_answered_apart(client, other_client, windows, monkeypatch):
    log_records(client)
    held = Held(monkeypatch, PERSONAL_RECORDS.partition("?")[0])
    mine = windows.submit(client.get, PERSONAL_RECORDS)
    assert held.started.acquire(timeout=STUCK_SECONDS)
    assert windows.submit(other_client.get, PERSONAL_RECORDS).result(STUCK_SECONDS).json() == []
    held.release.set()
    assert mine.result(STUCK_SECONDS).json()


# Memory -----------------------------------------------------------------------------------------


def test_labels_are_bounded_and_small():
    cache = read_cache.ResponseCache(max_labels=read_cache.MAX_LABELS)
    marks = random.Random(1)

    def fill(count: int) -> None:
        for _ in range(count):
            answer = read_cache.Answer(b"", marks.randbytes(16).hex())
            cache.put(marks.randbytes(32), marks.randbytes(16).hex(), answer)
        with cache._lock:
            cache._bodies.clear()

    tracemalloc.start()
    try:
        before = tracemalloc.take_snapshot()
        fill(2 * read_cache.MAX_LABELS)
        kept = tracemalloc.take_snapshot().compare_to(before, "filename")
    finally:
        tracemalloc.stop()
    assert len(cache._labels) == read_cache.MAX_LABELS
    assert sum(item.size_diff for item in kept) / read_cache.MAX_LABELS < 600


def test_a_label_in_use_outlives_the_others():
    cache = read_cache.ResponseCache(max_labels=2)
    for slot in (b"a", b"b"):
        cache.put(slot, "1", read_cache.Answer(b"", "mark"))
    assert cache.fingerprint(b"a", "1") == "mark"
    cache.put(b"c", "1", read_cache.Answer(b"", "mark"))
    assert cache.fingerprint(b"a", "1") == "mark"
    assert cache.fingerprint(b"b", "1") is None
    assert cache.fingerprint(b"a", "2") is None


# Everything together ----------------------------------------------------------------------------


@pytest.mark.parametrize("seed", [1, 2, 3])
def test_a_phone_that_keeps_its_labels_shows_what_the_server_would_send(
    client, other_client, monkeypatch, seed
):
    """Random saves, friendships, days, restarts and full memory. After each, every phone asks
    with the label it kept, and what it then shows must be what a server that remembers nothing
    answers."""
    rng = random.Random(seed)
    people = (client, other_client)
    set_limits(client, save_rate_enabled=False)
    for person in people:
        share(person, "followers")
    friend = {client: other_client, other_client: client}
    shown: dict[tuple, tuple[str, bytes]] = {}
    outcomes = {200: 0, 304: 0}

    def pages(person) -> list[str]:
        profile = f"/api/sharing/profiles/{friend[person].user['id']}"
        middle = date.today() - timedelta(days=10)
        workouts = "/api/workouts/snapshot?include_revision=false"
        pieces = f"{workouts}&start={middle}", f"{workouts}&end={middle - timedelta(days=1)}"
        return [*OPENING, *pieces, profile, f"{profile}/lifts", f"{profile}/workouts"]

    def look(person) -> None:
        for path in rng.sample(pages(person), 6):
            label, copy = shown.get((person, path), ("", b""))
            answer = ask(person, path, label)
            with monkeypatch.context() as patch:
                patch.setattr(read_cache, "cache", read_cache.ResponseCache())
                plain = person.get(path)
            if answer.status_code == 304:
                assert plain.status_code == 200 and copy == plain.content, path
            else:
                assert (answer.status_code, answer.content) == (plain.status_code, plain.content)
                shown.pop((person, path), None)
                if answer.status_code == 200:
                    shown[person, path] = (answer.headers["etag"], answer.content)
            outcomes[answer.status_code] = outcomes.get(answer.status_code, 0) + 1

    day = 0
    for _ in range(20):
        person = rng.choice(people)
        other = friend[person].user["id"]
        when = date.today() - timedelta(days=rng.randint(0, 20))
        action = rng.randrange(10)
        if action <= 1:
            workout(person, when, BENCH, [{"weight_kg": rng.randint(40, 90), "reps": 3}])
        elif action == 2:
            cardio(person, when, rng.randint(10, 60))
        elif action == 3:
            weigh_in = {"measurement_date": str(when), "weight_kg": rng.randint(70, 90)}
            person.post(MEASUREMENTS, json=weigh_in).raise_for_status()
        elif action == 4:
            person.delete(f"/api/sharing/friends/{other}")
            befriend(person, friend[person])
        elif action == 5:
            person.delete(f"/api/sharing/friends/{other}")
        elif action == 6:
            person.post(f"/api/sharing/blocks/{other}").raise_for_status()
            person.delete(f"/api/sharing/blocks/{other}").raise_for_status()
        elif action == 7:
            day += 1
            tomorrow(monkeypatch, day, answers=True)
        elif action == 8:
            monkeypatch.setattr(read_cache, "PROCESS", f"restarted {rng.random()}")
            read_cache.cache.clear()
        else:
            drop_bodies()
        for one in people:
            look(one)
    assert outcomes[200] > 20 and outcomes[304] > 20

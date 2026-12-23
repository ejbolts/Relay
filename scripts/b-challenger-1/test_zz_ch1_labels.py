"""Throwaway checks for the split label: accounts, sign-in, releases, blocks, single work."""
import threading
from datetime import date, timedelta

from test_profile_borders import BENCH, workout
from test_read_cache import fresh_etag
from test_sharing import befriend, share

from app import read_cache

BASE = "/api/exercise-history-baselines?before=2026-10-01"


def ask(c, path, tag, **headers):
    return c.get(path, headers={"If-None-Match": tag, **headers})


def test_equal_answer_of_another_account_is_not_vouched_for(client, other_client):
    for path in (BASE, "/api/personal-records", "/api/body-measurements", "/api/training-blocks"):
        mine = fresh_etag(client, path)
        assert client.get(path).content == other_client.get(path).content, path
        assert ask(other_client, path, mine).status_code == 200, path
        assert ask(client, path, mine).status_code == 304, path


def test_equal_answer_at_another_address_is_not_vouched_for(client):
    tag = fresh_etag(client, BASE)
    assert ask(client, BASE.replace("10-01", "09-01"), tag).status_code == 200


def test_new_release_and_evicted_body_keep_the_label(client, monkeypatch):
    workout(client, date.today(), BENCH, [{"weight_kg": 45, "reps": 1}])
    path = "/api/personal-records"
    tag = fresh_etag(client, path)
    assert ask(client, path, tag, **{"X-Relay-Client-Version": "99.0.0"}).status_code == 304
    with read_cache.cache._lock:
        read_cache.cache._entries.clear()
        read_cache.cache.size = 0
    rendered = []
    real = read_cache._render
    monkeypatch.setattr(read_cache, "_render", lambda *a: rendered.append(1) or real(*a))
    assert ask(client, path, tag).status_code == 304
    assert rendered == []


def test_changed_answer_is_sent(client):
    path = "/api/personal-records"
    seen = {200: 0, 304: 0}
    for day in range(5, 0, -1):  # heavier each day; the first ever session sets no record
        tag, before = fresh_etag(client, path), client.get(path).content
        workout(client, date.today() - timedelta(days=day), BENCH, [{"weight_kg": 60 - day, "reps": 1}])
        answer = ask(client, path, tag)
        now = client.get(path).content
        print(day, answer.status_code, before == now, len(before), len(now))
        assert (answer.status_code == 304) == (before == now)
        seen[answer.status_code] += 1
    assert seen[200] >= 3


def test_unfriend_and_block_are_seen_at_once(client, other_client):
    share(other_client, "followers")
    befriend(client, other_client)
    workout(other_client, date.today(), BENCH, [{"weight_kg": 45, "reps": 1}])
    root = f"/api/sharing/profiles/{other_client.user['id']}"
    client.get(root + "/collection").raise_for_status()
    paths = [root, root + "/lifts", root + "/workouts", root + "/collection"]
    tags = {p: fresh_etag(client, p) for p in paths}
    client.delete(f"/api/sharing/friends/{other_client.user['id']}").raise_for_status()
    assert [ask(client, p, t).status_code for p, t in tags.items()] == [200, 403, 403, 403]
    other_client.post(f"/api/sharing/blocks/{client.user['id']}").raise_for_status()
    assert {ask(client, p, t).status_code for p, t in tags.items()} == {404}


def test_signed_out_label_gets_nothing(client):
    path = "/api/personal-records"
    tag = fresh_etag(client, path)
    client.post("/api/auth/logout")
    assert ask(client, path, tag).status_code == 401


def test_failure_while_others_wait_is_not_shared_or_stuck(client):
    lock = read_cache.cache
    seen = []

    def work(fail):
        try:
            with lock.alone(("s",), "k"):
                if fail:
                    raise ValueError
                seen.append(1)
        except ValueError:
            pass

    threads = [threading.Thread(target=work, args=(n % 2,)) for n in range(6)]
    [t.start() for t in threads]
    [t.join(5) for t in threads]
    assert len(seen) == 3 and not lock._running

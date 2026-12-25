"""A weigh-in works out only the exercises compared with it. Records, borders, badges and their
days must be exactly what working out the whole history gives."""

from __future__ import annotations

from collections import Counter
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from test_exercise_merge import custom, official
from test_exercise_merge import merge as merge_exercises
from test_personal_records import stored_records
from test_scoped_records import FIRST_DAY, RandomAccount, another_device_saves_first
from test_weight_mapping import log

import app.tracker as tracker
import app.training_metrics as training_metrics
from app.database import SessionLocal
from app.models import (
    BodyMeasurement,
    ProfileBadgeUnlock,
    ProfileBorderUnlock,
    TrainingWorkout,
    User,
)
from app.training_metrics import rebuild_personal_records

SEEDS = range(4)
WEIGH_INS = (
    *["on a training day"] * 4,
    *["on any day"] * 2,
    "before the first workout",
    "after the last workout",
    "twice on a day",
    *["changed"] * 2,
    *["deleted"] * 3,
    *["imported"] * 2,
)


class WeighedAccount(RandomAccount):
    """A random account that wears a border and pins badges, and random weigh-ins on it."""

    def __init__(self, app, seed: int, name: str):
        super().__init__(TestClient(app), seed, name)

    def collection(self) -> str:
        """The borders and badges as the app shows them; reading them records the new ones."""
        shown = ""
        for kind in ("borders", "badges"):
            response = self.client.get(f"/api/profile/{kind}")
            assert response.status_code == 200, response.text
            shown += response.text
        # A twin's workouts have ids of their own, which also decide between two of one moment.
        for workout_id, day in self.training_days().items():
            shown = shown.replace(workout_id, f"workout of {day}")
        return shown

    def training_days(self) -> dict[str, date]:
        with SessionLocal() as db:
            columns = select(TrainingWorkout.id, TrainingWorkout.workout_date)
            return dict(db.execute(columns.filter_by(user_id=self.user_id)).all())

    def dress(self) -> None:
        """Wear one border and pin a badge the account has, which weigh-ins must keep or take."""
        with SessionLocal() as db:
            user = db.get(User, self.user_id)
            borders, badges = (
                sorted(db.scalars(select(key).where(table.user_id == self.user_id)))
                for key, table in (
                    (ProfileBorderUnlock.border_key, ProfileBorderUnlock),
                    (ProfileBadgeUnlock.badge_key, ProfileBadgeUnlock),
                )
            )
            user.profile_border = self.rng.choice(borders)
            user.profile_badges = self.rng.sample(badges, min(len(badges), 1))
            db.commit()

    def awards(self) -> tuple:
        """What is worn, and every stored border and badge with its day."""
        with SessionLocal() as db:
            user = db.get(User, self.user_id)
            return (
                user.profile_border,
                user.profile_badges,
                *(
                    set(db.execute(select(*columns).filter_by(user_id=self.user_id)).all())
                    for columns in (
                        (ProfileBorderUnlock.border_key, ProfileBorderUnlock.unlocked_on),
                        (ProfileBadgeUnlock.badge_key, ProfileBadgeUnlock.earned_on),
                    )
                ),
            )

    def weighed(self) -> list[BodyMeasurement]:
        with SessionLocal() as db:
            mine = select(BodyMeasurement).filter_by(user_id=self.user_id)
            return list(db.scalars(mine.order_by(BodyMeasurement.measurement_date)))

    def save(self, day: date) -> None:
        payload = {"measurement_date": str(day), "weight_kg": round(self.rng.uniform(55, 110), 1)}
        response = self.client.post("/api/body-measurements", json=payload)
        assert response.status_code == 200, response.text

    def weigh_in(self, kind: str) -> None:
        rng, weighed = self.rng, self.weighed()
        if kind == "deleted":
            path = f"/api/body-measurements/{rng.choice(weighed).id}"
            assert self.client.delete(path).status_code == 204
        elif kind == "imported":
            days = {*self.some_days(4), rng.choice(weighed).measurement_date}
            rows = [f"{day},{rng.uniform(55, 110):.1f}" for day in sorted(days)]
            file = ("weights.csv", "\n".join(["Date,Weight (kg)", *rows]), "text/csv")
            response = self.client.post("/api/body-measurements/import", files={"file": file})
            assert response.status_code == 201, response.text
        elif kind == "changed":
            self.save(rng.choice(weighed).measurement_date)
        elif kind == "on a training day":
            self.save(rng.choice(sorted(self.training_days().values())))
        elif kind == "before the first workout":
            self.save(FIRST_DAY - timedelta(days=rng.randint(1, 9)))
        elif kind == "after the last workout":
            self.save(FIRST_DAY + timedelta(days=self.days + rng.randint(1, 9)))
        else:
            day = self.day()
            for _ in range(2 if kind == "twice on a day" else 1):
                self.save(day)


def test_random_weigh_ins_leave_the_same_records_and_awards_as_a_full_rebuild(client, monkeypatch):
    narrow, in_full = tracker.refresh_records_after_weigh_in, set()

    def refresh(db, user_id, day):
        if user_id in in_full:
            rebuild_personal_records(db, user_id)
        else:
            narrow(db, user_id, day)

    monkeypatch.setattr(tracker, "refresh_records_after_weigh_in", refresh)
    moved = Counter()
    for seed in SEEDS:
        # One history and its weigh-ins twice: the twin's records are always worked out in full.
        account, twin = pair = [
            WeighedAccount(client.app, seed, name) for name in ("weighed", "twin")
        ]
        in_full.add(twin.user_id)
        step = "at first"
        try:
            assert account.collection() == twin.collection()
            _, records = stored_records(account.user_id)
            steps, _ = [each.rng.sample(WEIGH_INS, len(WEIGH_INS)) for each in pair]
            for step in steps:
                for each in pair:
                    each.dress()
                awards = account.awards()
                for each in pair:
                    each.weigh_in(step)
                # Compares the stored records with a full rebuild's.
                _, now = stored_records(account.user_id)
                assert account.awards() == twin.awards()
                assert account.collection() == twin.collection()
                moved[step] += now != records
                moved["awards"] += account.awards() != awards
                records = now
        except AssertionError as error:
            error.add_note(f"Seed {seed}, after: {step}")
            raise
    # Weigh-ins that move nothing prove nothing. One after the last workout never does.
    assert all(moved[kind] for kind in {*WEIGH_INS, "awards"} - {"after the last workout"}), moved


def test_a_weigh_in_replays_only_the_exercises_compared_with_it(client, monkeypatch):
    bench, squat = official(client), official(client, "Back Squat")
    for exercise, days_ago in ((squat, 9), (bench, 5), (squat, 2)):
        log(client, exercise["id"], days_ago, [], 60)
    replayed, replay = [], training_metrics.replay_workouts

    def spy(*args, exercise_ids=None):
        replayed.append(exercise_ids)
        return replay(*args, exercise_ids=exercise_ids)

    monkeypatch.setattr(training_metrics, "replay_workouts", spy)

    def weigh_in(days_ago: int) -> list[set[str]]:
        replayed.clear()
        day = str(date.today() - timedelta(days=days_ago))
        payload = {"measurement_date": day, "weight_kg": 80}
        assert client.post("/api/body-measurements", json=payload).status_code == 200
        return replayed

    assert weigh_in(1) == []  # Nothing was trained since.
    assert weigh_in(2) == [{squat["id"]}]
    assert weigh_in(5) == [{bench["id"]}]
    assert weigh_in(20) == [{squat["id"]}]


@pytest.mark.parametrize("change", ["saved", "deleted"])
def test_a_weigh_in_is_saved_right_while_another_device_merges_an_exercise(client, change):
    mine, bench = custom(client, "My press"), official(client)
    payload = {"measurement_date": str(date.today() - timedelta(days=1)), "weight_kg": 60}
    if change == "deleted":
        weigh_in = client.post("/api/body-measurements", json=payload).json()
    earlier = {"measurement_date": str(date.today() - timedelta(days=9)), "weight_kg": 90}
    assert client.post("/api/body-measurements", json=earlier).status_code == 200
    log(client, bench["id"], 5, [], 80)
    # Stronger for a body of 60 kg, not for one of 90 kg.
    log(client, mine["id"], 1, [], 70)
    with another_device_saves_first(lambda: merge_exercises(client, mine, bench)):
        if change == "deleted":
            response = client.delete(f"/api/body-measurements/{weigh_in['id']}")
        else:
            response = client.post("/api/body-measurements", json=payload)
    assert response.is_success, response.text
    stored_records(client.user["id"])
    records = client.get("/api/personal-records").json()
    assert len(records) == (change == "saved")


@pytest.mark.parametrize("other", ["weighs in first", "changes the weight", "deletes it"])
def test_two_devices_saving_the_same_day_at_once_both_succeed(client, other):
    bench, yesterday = official(client), date.today() - timedelta(days=1)

    def weigh_in(kg: float, notes: str | None = None, day: date = yesterday):
        payload = {"measurement_date": str(day), "weight_kg": kg, "notes": notes}
        return client.post("/api/body-measurements", json=payload)

    weigh_in(90, day=yesterday - timedelta(days=8))
    log(client, bench["id"], 5, [], 80)
    log(client, bench["id"], 1, [], 80)
    saved = weigh_in(90).json() if other != "weighs in first" else None

    def other_device():
        if other != "deletes it":
            return weigh_in(60)
        client.delete(f"/api/body-measurements/{saved['id']}")
        return client.get("/api/body-measurements")

    with another_device_saves_first(other_device):
        response = weigh_in(90, "Before breakfast")
    assert response.status_code == 200, response.text
    # The later one counts, as it was sent: its weight is not dropped for looking unchanged.
    (latest, _) = client.get("/api/body-measurements").json()
    assert latest["measurement_date"] == str(yesterday)
    assert (latest["weight_kg"], latest["notes"]) == (90, "Before breakfast")
    stored_records(client.user["id"])


@pytest.fixture
def device(client):
    """A signed-in device that gets a server error as an app does, instead of the exception."""
    with_errors = TestClient(client.app, raise_server_exceptions=False)
    with_errors.cookies = client.cookies
    yield with_errors
    with_errors.close()


@pytest.mark.parametrize("weighed_before", [False, True])
def test_a_check_in_deleted_right_after_it_is_saved_stays_deleted(
    client, device, monkeypatch, weighed_before
):
    """An app takes a server error for a check-in that isn't saved, and sends it again."""
    day = {"measurement_date": str(date.today())}
    if weighed_before:
        client.post("/api/body-measurements", json={**day, "weight_kg": 74}).raise_for_status()
    commit, deleted = Session.commit, []

    def delete_after_commit(db):
        rows = [item for item in db.identity_map.values() if isinstance(item, BodyMeasurement)]
        commit(db)
        if rows and not deleted:
            deleted.append(rows[0].id)
            answer = client.delete(f"/api/body-measurements/{rows[0].id}")
            assert answer.status_code == 204, answer.text

    monkeypatch.setattr(Session, "commit", delete_after_commit)
    answer = device.post("/api/body-measurements", json={**day, "weight_kg": 73, "notes": " Home "})
    assert answer.status_code == 200, answer.text
    assert len(deleted) == 1
    assert (answer.json()["id"], answer.json()["weight_kg"]) == (deleted[0], 73)
    assert client.get("/api/body-measurements").json() == []


def test_a_saved_check_in_is_answered_as_it_is_listed(client):
    for weight, notes in ((73.25, " Home "), (72, None)):
        payload = {"measurement_date": str(date.today()), "weight_kg": weight, "notes": notes}
        answer = client.post("/api/body-measurements", json=payload)
        assert answer.status_code == 200, answer.text
        assert [answer.json()] == client.get("/api/body-measurements").json()


def test_a_check_in_that_could_not_be_saved_is_reported(client, device, monkeypatch):
    def fail(db):
        raise OperationalError("COMMIT", {}, Exception("disk I/O error"))

    payload = {"measurement_date": str(date.today()), "weight_kg": 73}
    with monkeypatch.context() as broken:
        broken.setattr(Session, "commit", fail)
        assert device.post("/api/body-measurements", json=payload).status_code >= 500
    assert client.get("/api/body-measurements").json() == []
    assert device.post("/api/body-measurements", json=payload).status_code == 200

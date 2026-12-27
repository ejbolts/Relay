from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, func, select, text, update
from sqlalchemy.orm import Session

from app import derived_data
from app.database import SessionLocal
from app.derived_data import migration_version, refresh_derived_data
from app.main import create_app
from app.models import Exercise, PersonalRecord
from app.training_metrics import rebuild_personal_records


def log(
    client, exercise_id: str, sets: list[dict], category: str = "push", day: str = "2026-01-05"
) -> None:
    response = client.post(
        "/api/workouts",
        json={
            "name": "Session",
            "workout_date": day,
            "category": category,
            "movements": [{"exercise_id": exercise_id, "sets": sets}],
        },
    )
    assert response.status_code == 201, response.text


def exercise_named(client, name: str) -> dict:
    return next(item for item in client.get("/api/exercises").json() if item["name"] == name)


def custom_exercise(client, **fields) -> dict:
    response = client.post("/api/exercises", json={"muscle_group": "Chest", **fields})
    assert response.status_code == 201, response.text
    return response.json()


def log_a_record(client) -> None:
    """A first session sets the baseline; a heavier one is a record."""
    bench = exercise_named(client, "Barbell Bench Press")["id"]
    log(client, bench, [{"weight_kg": 60, "reps": 5}])
    log(client, bench, [{"weight_kg": 70, "reps": 5}], day="2026-01-12")


def record_count() -> int:
    with SessionLocal() as db:
        return db.scalar(select(func.count(PersonalRecord.id)))


def refresh() -> bool:
    with SessionLocal() as db:
        return refresh_derived_data(db)


def rebuilt_accounts(monkeypatch) -> list[str]:
    calls: list[str] = []
    rebuild = derived_data.rebuild_derived_data

    def spy(db, user_id: str) -> None:
        calls.append(user_id)
        rebuild(db, user_id)

    monkeypatch.setattr(derived_data, "rebuild_derived_data", spy)
    return calls


def test_a_restart_of_the_same_release_keeps_derived_data_without_rebuilding(
    client, other_client, monkeypatch
):
    log_a_record(client)
    records = record_count()
    assert records
    calls = rebuilt_accounts(monkeypatch)

    assert refresh() is False
    with TestClient(create_app()):
        pass

    assert calls == []
    assert record_count() == records


def test_new_code_or_migrations_rebuild_every_account(client, other_client, monkeypatch):
    for test_client in (client, other_client):
        log_a_record(test_client)
    records = record_count()
    with SessionLocal() as db:
        db.execute(delete(PersonalRecord))
        db.commit()
    calls = rebuilt_accounts(monkeypatch)

    monkeypatch.setattr(derived_data, "CODE_FINGERPRINT", "the next release")
    assert refresh() is True
    assert sorted(calls) == sorted([client.user["id"], other_client.user["id"]])
    assert record_count() == records
    assert refresh() is False

    monkeypatch.setattr(derived_data, "migration_version", lambda _db: "a later migration")
    assert refresh() is True
    assert len(calls) == 4


def test_migration_version_reads_the_alembic_revision():
    engine = create_engine("sqlite://")
    with Session(engine) as db:
        assert migration_version(db) == ""
        db.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
        db.execute(text("INSERT INTO alembic_version VALUES ('20261216_0001')"))
        assert migration_version(db) == "20261216_0001"


def test_an_account_whose_default_exercises_change_is_rebuilt_alone(
    client, other_client, monkeypatch
):
    with SessionLocal() as db:
        db.execute(
            update(Exercise)
            .where(Exercise.user_id == client.user["id"], Exercise.name == "Seated Leg Curl")
            .values(name="Leg Curl")
        )
        db.commit()
    calls = rebuilt_accounts(monkeypatch)

    assert refresh() is False
    assert calls == [client.user["id"]]
    assert exercise_named(client, "Seated Leg Curl")


def test_changing_an_exercises_equipment_rebuilds_its_records(client):
    dip = custom_exercise(client, name="Ring dip", category="push", equipment="Rings")
    assert client.post(
        "/api/body-measurements", json={"measurement_date": "2026-01-01", "weight_kg": 80}
    ).is_success
    log(client, dip["id"], [{"weight_kg": 20, "reps": 8}])
    log(client, dip["id"], [{"weight_kg": 25, "reps": 8}], day="2026-01-12")

    def relative_strength() -> list[float]:
        return [
            row["value"]
            for row in client.get("/api/personal-records").json()
            if row["record_type"] == "relative_strength"
        ]

    before = relative_strength()
    response = client.patch(f"/api/exercises/{dip['id']}", json={"equipment": "Bodyweight"})
    assert response.status_code == 200, response.text
    after = relative_strength()
    assert before and after and after != before

    with SessionLocal() as db:
        rebuild_personal_records(db, client.user["id"])
        db.commit()
    assert relative_strength() == after


def test_renaming_a_cardio_exercise_renames_its_logged_sessions(client):
    erg = custom_exercise(
        client, name="VersaClimber", category="cardio", kind="cardio", muscle_group="Cardio"
    )
    log(client, erg["id"], [{"duration_seconds": 1200}], category="cardio")
    assert [item["activity_type"] for item in client.get("/api/cardio").json()["sessions"]] == [
        "VersaClimber"
    ]

    response = client.patch(f"/api/exercises/{erg['id']}", json={"name": "Vertical climber"})
    assert response.status_code == 200, response.text

    assert [item["activity_type"] for item in client.get("/api/cardio").json()["sessions"]] == [
        "Vertical climber"
    ]

from __future__ import annotations

from conftest import make_user
from test_performance_optimizations import SqlCounter

from app.database import SessionLocal
from app.models import UserSetting
from app.training_metrics import get_setting, set_setting


def settings_statements(counter: SqlCounter) -> list[str]:
    return [statement for statement in counter.statements if "FROM user_settings" in statement]


def test_a_request_reads_an_accounts_preferences_once(client):
    saved = client.put(
        "/api/training-preferences",
        json={"preferred_weight_unit": "lb", "week_start": "sunday", "zone2_goal_minutes": 90},
    )
    assert saved.status_code == 200
    with SqlCounter() as counter:
        preferences = client.get("/api/training-preferences")
    assert preferences.status_code == 200
    assert preferences.json()["preferred_weight_unit"] == "lb"
    assert preferences.json()["week_start"] == "sunday"
    assert preferences.json()["zone2_goal_minutes"] == 90
    assert preferences.json()["default_rest_seconds"] is None
    # Eight preferences, most of them never set, used to take one query each.
    assert len(settings_statements(counter)) == 1

    with SqlCounter() as counter:
        assert client.get("/api/dashboard").status_code == 200
    reads = settings_statements(counter)
    # One for all preferences; rows of a family (such as a routine) are still read one by one.
    assert len([statement for statement in reads if '"key" = ?' not in statement]) == 1
    assert len(reads) <= 3


def test_reads_show_this_sessions_changes_and_defaults():
    user_id = make_user()
    with SessionLocal() as db:
        assert get_setting(db, user_id, "week_start", "monday") == "monday"
        set_setting(db, user_id, "week_start", "sunday")
        db.flush()
        assert get_setting(db, user_id, "week_start", "monday") == "sunday"
        db.commit()
        row = db.get(UserSetting, (user_id, "week_start"))
        row.value = "saturday"
        assert get_setting(db, user_id, "week_start", "monday") == "saturday"
        db.rollback()
    with SessionLocal() as db:
        assert get_setting(db, user_id, "week_start", "monday") == "sunday"
        assert get_setting(db, user_id, "routine:missing", "none") == "none"


def test_a_new_transaction_sees_another_requests_change():
    user_id = make_user()
    with SessionLocal() as reader:
        assert get_setting(reader, user_id, "default_rest_seconds", "") == ""
        with SessionLocal() as writer:
            set_setting(writer, user_id, "default_rest_seconds", "90")
            writer.commit()
        reader.commit()
        assert get_setting(reader, user_id, "default_rest_seconds", "") == "90"


def test_reads_after_taking_the_write_lock_see_the_latest_saved_value():
    # Read-then-write code takes the write lock before reading, so two devices saving at once
    # are merged one after the other. A copy loaded earlier must not answer after the lock.
    user_id = make_user()
    with SessionLocal() as db:
        set_setting(db, user_id, "app_notices", '{"a": 1}')
        db.commit()
    with SessionLocal() as first:
        assert get_setting(first, user_id, "week_start", "monday") == "monday"
        with SessionLocal() as second:
            set_setting(second, user_id, "app_notices", '{"a": 2}')
            second.commit()
        first.connection().exec_driver_sql("BEGIN IMMEDIATE")
        assert get_setting(first, user_id, "app_notices", "{}") == '{"a": 2}'
        first.rollback()

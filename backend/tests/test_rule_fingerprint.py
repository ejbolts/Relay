"""The fingerprint that decides whether a release rebuilds everybody's records: it must move with
every rule the rebuild follows, and stay the same for everything else."""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

import pytest
from sqlalchemy import update
from test_scoped_records import RandomAccount

from app import derived_data
from app.cardio_zones import CardioPreferences, HeartRateZone
from app.database import SessionLocal
from app.models import WorkoutSet
from app.relative_strength import body_load
from app.rule_fingerprint import APP_DIR, MIGRATIONS_DIR, RuleCode, rule_fingerprint
from app.tracker import set_setting

ROOT = "derived_data.rebuild_derived_data"


class Release:
    """A copy of the backend's code to change."""

    def __init__(self, folder: Path):
        self.app, self.migrations = folder / "app", folder / "versions"
        shutil.copytree(APP_DIR, self.app, ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copytree(MIGRATIONS_DIR, self.migrations)

    def change(self, module: str, old: str, new: str) -> None:
        path = self.app / f"{module}.py"
        source = path.read_text("utf-8")
        assert old in source, f"{module} no longer has: {old}"
        path.write_text(source.replace(old, new, 1), "utf-8")

    def fingerprint(self) -> str:
        return rule_fingerprint(ROOT, self.app, self.migrations)


@pytest.fixture
def release(tmp_path) -> Release:
    copy = Release(tmp_path)
    assert copy.fingerprint() == derived_data.RULE_FINGERPRINT
    return copy


@pytest.mark.parametrize(
    ("module", "old", "new"),
    [
        ("training_metrics", 'current["relative"] >= 0', 'current["relative"] > 0'),
        ("training_metrics", "state: dict[str, dict[str, float]]", "state: dict"),
        ("relative_strength", "reps > 30", "reps > 20"),
        ("relative_strength", '"smithmachine", ', ""),
        ("relative_strength", "bisect_right(self.dates, day)", "bisect_left(self.dates, day)"),
        ("cardio_records", "SWIMMING_DISTANCES = (", "SWIMMING_DISTANCES = (0.025, "),
        ("weight_factors", 'KEY_PREFIX = "', 'KEY_PREFIX = "v2_'),
        ("user_settings", "def stored_setting(", "@cache\ndef stored_setting("),
        ("cardio_zones", "def session_zone(", "@cache\ndef session_zone("),
        ("tracker", "duration_minutes = duration_seconds // 60", "duration_minutes = 1"),
        ("models", 'WARMUP = "warmup"', 'WARMUP = "warm-up"'),
        ("derived_data", "    rebuild_personal_records(db, user_id)\n", ""),
    ],
)
def test_a_changed_rule_changes_the_fingerprint(release, module, old, new):
    release.change(module, old, new)
    assert release.fingerprint() != derived_data.RULE_FINGERPRINT


@pytest.mark.parametrize(
    ("module", "old", "new"),
    [
        ("training_metrics", '"""Chronological records, with', '"""Records in order, with'),
        ("training_metrics", "    # Per exercise: the best", "    # For each exercise: the best"),
        ("training_metrics", "def refresh_records_after_weigh_in(", "def refresh_after_weigh_in("),
        ("tracker", '"Workout was not found."', '"That workout is gone."'),
        (
            "models",
            "class ServerSetting(Base):",
            "class Added(Base):\n    pass\n\n\nclass ServerSetting(Base):",
        ),
        (
            "config",
            "class Settings(BaseSettings):",
            "class Settings(BaseSettings):\n    added: int = 1",
        ),
        ("database", "BUSY_TIMEOUT_SECONDS = ", "BUSY_TIMEOUT_SECONDS = 1 + "),
        ("profile_borders", '"Hat-trick"', '"Hat trick"'),
    ],
)
def test_any_other_change_leaves_the_fingerprint_alone(release, module, old, new):
    release.change(module, old, new)
    assert release.fingerprint() == derived_data.RULE_FINGERPRINT


def test_only_a_migration_of_the_tables_in_use_changes_the_fingerprint(release):
    added = release.migrations / "9998_added.py"
    added.write_text('op.create_table("feedback_replies")')
    assert release.fingerprint() == derived_data.RULE_FINGERPRINT
    added.write_text('op.execute("UPDATE workout_sets SET completed = 1")')
    assert release.fingerprint() != derived_data.RULE_FINGERPRINT


def test_every_way_to_import_a_rule_is_followed(tmp_path):
    files = {
        "start": "from . import whole\nfrom .named import rule as renamed\n\n\n"
        "def root():\n    from .inside import late\n"
        "    return renamed() + late() + whole.other()\n",
        "named": "def rule():\n    return LIMIT\n\n\nLIMIT = 1\nUNUSED = 1\n",
        "inside": "def late():\n    return 1\n",
        "whole": "def other():\n    return 1\n",
        "apart": "def rule():\n    return 1\n",
    }
    for module, source in files.items():
        (tmp_path / f"{module}.py").write_text(source)
    before = rule_fingerprint("start.root", tmp_path, tmp_path)

    def changed(module: str, old: str, new: str) -> bool:
        path = tmp_path / f"{module}.py"
        path.write_text(files[module].replace(old, new))
        after = rule_fingerprint("start.root", tmp_path, tmp_path)
        path.write_text(files[module])
        return after != before

    assert changed("named", "LIMIT = 1", "LIMIT = 2")
    assert changed("inside", "return 1", "return 2")
    assert changed("whole", "return 1", "return 2")
    assert not changed("named", "UNUSED = 1", "UNUSED = 2")
    assert not changed("apart", "return 1", "return 2")


def test_a_rebuild_calls_nothing_the_fingerprint_does_not_cover(client):
    """Follows the real work on random histories, so that a call no name leads to is noticed."""
    code, called = RuleCode(ROOT), set()

    def follow(frame, happened, _argument):
        path = Path(frame.f_code.co_filename)
        if happened == "call" and path.parent == APP_DIR:
            called.add((path.stem, frame.f_code.co_qualname.partition(".")[0]))

    for seed in range(3):
        account = RandomAccount(client, seed, "followed")
        with SessionLocal() as db:
            zones = [
                HeartRateZone(zone=zone, min_bpm=60 + 20 * zone, max_bpm=79 + 20 * zone)
                for zone in range(1, 6)
            ]
            preferences = CardioPreferences(heart_rate_zones=zones).model_dump_json()
            set_setting(db, account.user_id, "cardio_preferences", preferences)
            db.execute(
                update(WorkoutSet)
                .where(WorkoutSet.distance_km.is_not(None))
                .values(average_heart_rate_bpm=120)
            )
            db.commit()
            body_load.cache_clear()
            sys.setprofile(follow)
            try:
                derived_data.rebuild_derived_data(db, account.user_id)
            finally:
                sys.setprofile(None)
    runs = {
        (module, node.name)
        for (module, name), nodes in code.reached.items()
        if name == ""
        for node in nodes
        if hasattr(node, "name")
    }
    # These watch every save to clear caches and tell friends, and change no training data.
    watchers = {"friend_activity", "read_cache"}
    missed = called - runs - code.reached.keys()
    assert {(module, name) for module, name in missed if module not in watchers} == set()
    # It did follow the work, down to the smallest rules.
    assert {("relative_strength", "is_assisted"), ("cardio_zones", "session_zone")} <= called

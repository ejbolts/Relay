"""An exercise that is in a workout twice: each entry goes on as itself, whatever is corrected.

Apps send a workout as a whole and don't say which entry is which. What isn't in the sets
(calories, power or climb typed on a cardio session, or fields an older app doesn't know) goes on
with the entry it was typed on.
"""

import random

import pytest
from test_exercise_merge import custom, merge, official
from test_repeated_exercises import (
    cardio,
    cardio_rows,
    cardio_workout,
    doubled,
    edited,
    new_release,
    read,
    save,
    seat,
    sets,
    type_on_sessions,
    workout,
)

from app import tracker
from app.models import WorkoutMovement, WorkoutSet
from app.repeated_exercises import entries_before
from app.tracker_schemas import TrainingWorkoutCreate, WorkoutSetCreate


def runs(text):
    """ "20/4 Easy | 5/1,5/1" is 20 minutes and 4 km with a note, and a run in two sets."""
    entries = []
    for entry in filter(None, text.split(" | ")):
        lengths, _, note = entry.partition(" ")
        pairs = [length.split("/") for length in lengths.split(",")]
        rows = [row for minutes, km in pairs for row in cardio(int(minutes), float(km))]
        entries.append({"sets": rows, "notes": note or None})
    return entries


def goes_on(before, after):
    """The letter of the entry each one after a save was before it, and - for a new one."""
    stored = [
        WorkoutMovement(
            exercise_id="run",
            order_index=place,
            notes=entry["notes"],
            sets=[WorkoutSet(**WorkoutSetCreate(**item).model_dump()) for item in entry["sets"]],
        )
        for place, entry in enumerate(before)
    ]
    payload = TrainingWorkoutCreate.model_validate(
        workout(*(({"id": "run"}, entry) for entry in after))
    )
    found = entries_before(stored, payload.movements)
    return "".join(
        "abcdefghijklmnop"[found[place].order_index] if place in found else "-"
        for place in range(len(after))
    )


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        # Corrected where they are.
        ("20/4 | 30/5", "30/5 | 30/5", "ab"),
        ("20/4 | 30/5", "20/4 | 20/4", "ab"),
        ("20/4 | 30/5", "25/4.5 | 35/6", "ab"),
        ("20/4 | 30/5", "25/4.5 | 25/4.5", "ab"),
        ("20/4 | 30/5", "30/6 | 25/7", "ab"),
        ("20/4 Easy | 30/5 Hard", "30/5 Easy | 30/5 Hard", "ab"),
        ("20/4 Easy | 30/5 Hard", "20/4 Easy | 20/4 Hard", "ab"),
        ("20/4 Easy | 30/5 Hard", "30/5 Easy | 20/4 Hard", "ab"),
        ("20/4 Easy | 30/5 Hard", "20/4 Hard | 30/5 Hard", "ab"),
        ("20/4 Easy | 30/5 Hard", "20/4 | 30/5 Good", "ab"),
        ("20/4 | 20/4", "20/4 | 30/5", "ab"),
        ("20/4 | 20/4", "30/5 | 20/4", "ab"),
        # One deleted, and the other corrected in the same save.
        ("20/4 | 30/5", "30/5", "b"),
        ("20/4 Easy | 30/5 Hard", "20/4 Hard", "b"),
        ("20/4 Easy | 30/5 Hard", "30/5 Easy", "a"),
        ("20/4 | 30/5", "30/6", "b"),
        ("20/4 | 30/5", "25/4", "a"),
        # Moved, and moved and corrected.
        ("20/4 | 30/5", "30/5 | 20/4", "ba"),
        ("20/4 | 30/5", "30/5 | 25/4", "ba"),
        ("20/4 | 30/5", "30/5 Good | 20/4", "ba"),
        ("20/4 | 30/5", "30/5 Good | 20/4 Good", "ba"),
        ("20/4 Easy | 30/5 Hard", "30/5 Hard | 30/5 Easy", "ba"),
        ("20/4 Easy | 30/5 Hard", "35/6 Hard | 25/5 Easy", "ba"),
        # Three.
        ("20/4 | 30/5 | 40/8", "40/8 | 30/5 | 40/8", "abc"),
        ("20/4 | 30/5 | 40/8", "20/4 | 40/8 | 40/8", "abc"),
        ("20/4 | 30/5 | 40/8", "40/8 | 40/8 | 40/8", "abc"),
        ("20/4 | 30/5 | 40/8", "40/8 | 20/4 | 30/5", "cab"),
        ("20/4 | 30/5 | 40/8", "40/8 | 30/5 | 30/5", "cab"),
        ("20/4 | 30/5 | 40/8", "40/8 | 40/8", "ac"),
        ("20/4 | 30/5 | 40/8", "30/6 | 40/8", "bc"),
        ("20/4 Easy | 30/5 Hard | 40/8 Long", "40/8 Hard | 40/8 Long", "bc"),
        ("20/4 | 20/4 | 30/5", "30/5 | 20/4 | 20/4", "cab"),
        # A new one that is like another.
        ("20/4 | 30/5", "20/4 | 30/5 | 30/5", "ab-"),
        ("20/4 Easy | 30/5 Hard", "20/4 | 20/4 Easy | 30/5 Hard", "-ab"),
        ("20/4 | 30/5", "30/5 | 30/5 | 40/8", "ab-"),
        ("20/4", "30/5 | 20/4", "-a"),
        # Several sets.
        ("5/1,5/1 | 5/1,5/2", "5/1,5/2 | 5/1,5/2", "ab"),
        ("5/1,5/1 | 6/2,6/2", "5/1 | 6/2", "ab"),
        ("20/4 | 5/1,5/1,5/1", "5/1,5/1", "b"),
        ("5/1,6/1 | 6/1,5/1", "6/1,5/1 | 5/1,6/1", "ba"),
        # More changed than can be tried in every way: still each once, the unchanged ones right.
        (
            "1/1 | 2/1 | 3/1 | 4/1 | 5/1 | 6/1 | 7/1 | 8/1",
            "8/1 | 7/1 | 6/1 | 5/1 | 40/1 | 3/1 | 2/1 | 1/1",
            "hgfedcba",
        ),
    ],
)
def test_the_likeliest_reading_of_a_change(before, after, expected):
    assert goes_on(runs(before), runs(after)) == expected


def test_one_corrected_entry_never_changes_places_with_another():
    chance = random.Random(7)
    lengths = ("20/4", "20/5", "30/5", "30/4", "5/1,5/1")
    for _ in range(400):
        before = [chance.choice(lengths) for _ in range(chance.randint(2, 6))]
        after = list(before)
        after[chance.randrange(len(after))] = chance.choice(lengths)
        entries = [runs(" | ".join(items)) for items in (before, after)]
        assert goes_on(*entries) == "abcdef"[: len(before)], (before, after)


def test_a_note_leads_to_its_entry_through_any_change():
    chance = random.Random(8)
    for _ in range(400):
        count = chance.randint(2, 5)
        before = runs(" | ".join(f"{chance.choice((20, 30, 40))}/4 {x}" for x in "abcde"[:count]))
        after = [dict(entry) for entry in before if chance.random() < 0.8]
        for entry in after:
            if chance.random() < 0.5:
                entry["sets"] = cardio(chance.choice((20, 30, 40, 50)), 4)
        after += runs(chance.choice(("", "20/4", "40/4")))
        chance.shuffle(after)
        if after:
            found = goes_on(before, after)
            noted = [(entry["notes"], place) for entry, place in zip(after, found, strict=True)]
            assert all(note in (None, place) for note, place in noted), (before, after)


METRICS = (
    "calories_kcal",
    "average_heart_rate_bpm",
    "average_power_watts",
    "average_mets",
    "elevation_gain_m",
)
TYPED = ((200, 130, 150, 8.0, 40.0), (300, 150, 210, 10.0, 90.0), (400, 160, 250, 11.5, 120.0))


def runs_of_one_exercise(client, text):
    """A saved workout with these runs, each with numbers typed on its session."""
    entries = runs(text)
    exercises = [
        official(client, "Running"),
        *(
            custom(client, name, kind="cardio", category="cardio")
            for name in ("My run", "Trail run")
        ),
    ]
    saved = save(client, *zip(exercises, entries, strict=False), category="cardio")
    typed = [dict(zip(METRICS, values, strict=True)) for values in TYPED[: len(entries)]]
    type_on_sessions(saved, *typed)
    doubled(saved, exercises[0])
    return saved


def session_ids(client, saved):
    sessions = client.get("/api/cardio").json()["sessions"]
    own = [item for item in sessions if item["source_workout_name"] == read(client, saved)["name"]]
    return {item["calories_kcal"]: item["id"] for item in own}


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        ("20/4 Easy | 30/5 Hard", "30/5 Easy | 30/5 Hard", "ab"),
        ("20/4 | 30/5", "30/5 | 30/5", "ab"),
        ("20/4 Easy | 30/5 Hard", "25/5 Easy | 25/5 Hard", "ab"),
        ("20/4 Easy | 30/5 Hard", "20/4 Hard", "b"),
        ("20/4 Easy | 30/5 Hard", "30/5 Hard | 30/5 Easy", "ba"),
        ("20/4 | 30/5 | 40/8", "40/8 | 40/8 | 30/5", "acb"),
        ("20/4 | 30/5", "20/4 | 30/5 | 30/5", "ab-"),
    ],
)
def test_every_typed_number_stays_on_its_own_session(client, before, after, expected):
    saved = runs_of_one_exercise(client, before)
    name = read(client, saved)["name"]
    data = edited(read(client, saved), name=name)
    exercise_id = data["movements"][0]["exercise_id"]
    data["movements"] = [{"exercise_id": exercise_id, **entry} for entry in runs(after)]
    minutes = [sum(row["duration_seconds"] for row in item["sets"]) // 60 for item in runs(after)]
    numbers = [TYPED["abc".index(key)] if key != "-" else (None,) * 5 for key in expected]
    wanted = [(length, *values) for length, values in zip(minutes, numbers, strict=True)]
    ids = session_ids(client, saved)

    # The same save again, such as a retry after a lost answer, changes nothing any more.
    for _ in range(2):
        response = client.put(f"/api/workouts/{saved['id']}", json=data)
        assert response.status_code == 200, response.text
        assert [item["notes"] for item in response.json()["movements"]] == [
            item["notes"] for item in runs(after)
        ]
        assert cardio_rows(saved, *METRICS) == wanted
    new_release()
    assert cardio_rows(saved, *METRICS) == wanted
    # A session is still the one of its run, so numbers typed on it elsewhere reach that run.
    after_ids = session_ids(client, saved)
    assert {key: after_ids[key] for key in after_ids if key} == {
        values[0]: ids[values[0]] for values in numbers if values[0]
    }


def test_sessions_follow_their_runs_past_a_merge_on_another_device(client):
    """The save joins the two presses, so the second run also moves up a place."""
    press, running = official(client), official(client, "Running")
    my_press = custom(client, "My press")
    my_run = custom(client, "My run", kind="cardio", category="cardio")
    [first, second] = runs("20/4 | 30/5")
    saved = save(
        client, (press, sets(60)), (running, first), (my_press, sets(50)), (my_run, second)
    )
    type_on_sessions(saved, {"elevation_gain_m": 40}, {"elevation_gain_m": 90})
    data = edited(saved)
    data["movements"][1]["sets"] = second["sets"]
    for source, target in ((my_press, press), (my_run, running)):
        assert merge(client, source, target).status_code == 200

    response = client.put(f"/api/workouts/{saved['id']}", json=data)

    assert response.status_code == 200, response.text
    assert [len(item["sets"]) for item in response.json()["movements"]] == [2, 1, 1]
    assert cardio_rows(saved, "elevation_gain_m") == [(30, 40), (30, 90)]


def test_a_session_without_a_run_or_with_another_exercise_gives_nothing_away(client):
    running, cycling = official(client, "Running"), official(client, "Cycling")
    saved = save(client, (running, runs("20/4")[0]), (cycling, runs("30/9")[0]))
    type_on_sessions(saved, {"elevation_gain_m": 40}, {"elevation_gain_m": 90})
    data = edited(saved)
    # The run is replaced by a ride like the other, and the ride is still there.
    data["movements"][0]["exercise_id"] = cycling["id"]
    response = client.put(f"/api/workouts/{saved['id']}", json=data)
    assert response.status_code == 200, response.text
    assert cardio_rows(saved, "elevation_gain_m") == [(20, None), (30, 90)]


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        (lambda heavy, light: [light, heavy], [(12, 5), (5, 2)]),
        (lambda heavy, light: [light], [(12, 5)]),
        (lambda heavy, light: [heavy | {"sets": light["sets"]}, light], [(12, 2), (12, 5)]),
    ],
    ids=["reordered", "first deleted", "first corrected"],
)
def test_an_older_app_keeps_each_entrys_partial_reps(client, change, expected):
    """It doesn't know the field and leaves it out; two seats keep the entries apart."""
    source, target = custom(client), official(client)
    heavy, light = seat("3", 100), seat("5", 60)
    heavy["sets"][0] |= {"reps": 5, "partial_reps": 2}
    light["sets"][0] |= {"reps": 12, "partial_reps": 5}
    saved = save(client, (target, heavy), (source, light))
    assert merge(client, source, target).status_code == 200
    data = edited(read(client, saved))
    for movement in data["movements"]:
        for item in movement["sets"]:
            del item["partial_reps"], item["assisted_reps"]
    data["movements"] = change(*data["movements"])
    response = client.put(
        f"/api/workouts/{saved['id']}", json=data, headers={"X-Relay-Version": "1.3.4"}
    )
    assert response.status_code == 200, response.text
    kept = [item for movement in response.json()["movements"] for item in movement["sets"]]
    assert [(item["reps"], item["partial_reps"]) for item in kept] == expected


def test_an_older_app_can_move_an_exercise_without_losing_its_partial_reps(client):
    press, other = official(client), official(client, "Overhead Press")
    saved = save(client, (press, sets(60, partial_reps=4)), (other, sets(40)))
    data = edited(saved)
    for movement in data["movements"]:
        del movement["sets"][0]["partial_reps"]
    data["movements"].reverse()
    response = client.put(
        f"/api/workouts/{saved['id']}", json=data, headers={"X-Relay-Version": "1.3.4"}
    )
    assert response.status_code == 200, response.text
    kept = [item["sets"][0]["partial_reps"] for item in response.json()["movements"]]
    assert kept == [None, 4]


def test_a_merge_right_before_the_save_takes_the_lock_drops_no_number(client, monkeypatch):
    """The workout was read before the lock, so with the exercise that is gone by then."""
    source, target, saved = cardio_workout(client, *runs("20/4 | 30/5"))
    type_on_sessions(saved, {"elevation_gain_m": 40}, {"elevation_gain_m": 90})
    data = edited(saved)
    data["movements"][0]["sets"] = cardio(30, 5)
    real, waiting = tracker.advance_workout_revision, [merge]

    def merged_first(*args, **kwargs):
        if waiting:
            assert waiting.pop()(client, source, target).status_code == 200
        return real(*args, **kwargs)

    monkeypatch.setattr(tracker, "advance_workout_revision", merged_first)
    response = client.put(f"/api/workouts/{saved['id']}", json=data)
    assert response.status_code == 200, response.text
    assert not waiting
    assert cardio_rows(saved, "elevation_gain_m") == [(30, 40), (30, 90)]

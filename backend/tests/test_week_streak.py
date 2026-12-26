"""The weekly streak: which weeks count, which weeks off it allows, and who sees it."""

import random
from datetime import date, timedelta

import pytest
from test_auth import named
from test_sharing import NOTHING_EXTRA, befriend, profile, share

from app.database import SessionLocal
from app.models import CardioSession, TrainingWorkout
from app.week_streak import SPAN_WEEKS, WEEKS_OFF, run_lengths, week_streak

MONDAY = date(2026, 1, 5)
YEAR_END = MONDAY + timedelta(days=52 * 7 - 1)


def year(*weeks_off: int) -> list[date]:
    """Monday, Wednesday and Friday for 52 weeks, without the weeks numbered here."""
    return [
        MONDAY + timedelta(weeks=week, days=day)
        for week in range(52)
        if week not in weeks_off
        for day in (0, 2, 4)
    ]


def every(days: int) -> list[date]:
    return [MONDAY + timedelta(days=offset) for offset in range(0, 52 * 7, days)]


def streak(days, today=YEAR_END, week_start="monday"):
    return week_streak(days, today, week_start)


def read(days, today=YEAR_END, week_start="monday"):
    found = streak(days, today, week_start)
    return found.weeks, found.best


@pytest.mark.parametrize(
    ("weeks_off", "expected"),
    [
        ((), (52, 52)),
        # Two weeks away.
        ((30, 31), (50, 50)),
        # A third week in a row ends it; the weeks since start a new one.
        ((30, 31, 32), (19, 30)),
        # Two, two, two and one, spread over the year.
        ((10, 11, 25, 26, 38, 39, 51), (45, 45)),
        # Two weeks away, then ill five weeks later: week 38 looks back as far as 31, and finds two.
        ((30, 31, 37), (49, 49)),
        # Ill again a week sooner: the third week off in eight, so the first one is left behind.
        ((30, 31, 36), (19, 34)),
    ],
)
def test_weeks_off_a_streak_allows(weeks_off, expected):
    assert read(year(*weeks_off)) == expected


def test_training_now_and_then_does_not_build_a_streak():
    # Ended on a trained week or in between, it stays at two or three weeks.
    for week in range(12):
        today = YEAR_END - timedelta(weeks=week)
        assert streak(every(21), today).weeks <= 2
        assert streak(every(14), today).weeks <= 3
    assert streak(every(21)).best == 2


def test_two_weeks_pause_a_streak_and_a_third_ends_it():
    days = [day for day in year() if day < MONDAY + timedelta(weeks=9)]
    last = MONDAY + timedelta(weeks=8)

    def after(weeks: int, day: int = 0):
        found = streak(days, last + timedelta(weeks=weeks, days=day))
        return found.weeks, found.best, found.this_week

    assert after(0, 6) == (9, 9, True)
    # The week in hand is not a week off until it is over.
    assert after(1, 6) == (9, 9, False)
    assert after(2) == (9, 9, False)
    assert after(3, 6) == (9, 9, False)
    assert after(4) == (0, 9, False)
    # A session found and logged late, in any of the weeks off, mends it.
    days.append(last + timedelta(weeks=2, days=3))
    assert after(4) == (10, 10, False)


def test_new_and_returning_people():
    assert streak([]).model_dump() == {
        "weeks": 0,
        "best": 0,
        "this_week": False,
    }
    assert streak([YEAR_END]).model_dump() == {
        "weeks": 1,
        "best": 1,
        "this_week": True,
    }
    back = [day for day in year() if day < MONDAY + timedelta(weeks=9)] + [YEAR_END]
    assert read(back) == (1, 9)


def test_weeks_follow_the_accounts_first_day():
    # Sundays and the Mondays after them: one week or two, by the day a week starts on.
    sunday = MONDAY - timedelta(days=1)
    days = [sunday, MONDAY, sunday + timedelta(weeks=4), MONDAY + timedelta(weeks=4)]
    today = MONDAY + timedelta(weeks=4)
    # From Sunday: weeks 0 and 4, three empty ones apart. From Monday: weeks -1, 0, 3 and 4.
    assert read(days, today, "sunday") == (1, 1)
    assert read(days, today, "monday") == (4, 4)


@pytest.mark.parametrize("week_start", ["monday", "sunday", "saturday"])
def test_a_streak_runs_across_new_year(week_start):
    # 2026 has 53 ISO weeks and starts and ends mid-week.
    days = [date(2025, 12, 3) + timedelta(weeks=week) for week in range(58)]
    assert read(days, days[-1], week_start) == (58, 58)


def test_people_ahead_of_the_servers_date_are_counted():
    sunday = MONDAY + timedelta(days=6)
    ahead = streak([MONDAY, sunday + timedelta(days=1)], sunday)
    assert (ahead.weeks, ahead.this_week) == (2, True)
    # Later days are a wrong date, not training.
    assert read([MONDAY, sunday + timedelta(days=2)], sunday) == (1, 1)


def allowed(run: set[int]) -> bool:
    """The rule in full: from any trained week, look back over eight within the run."""
    return all(
        sum(week not in run for week in range(max(min(run), last - SPAN_WEEKS + 1), last))
        <= WEEKS_OFF
        for last in run
    )


def test_random_histories_follow_the_rule_and_only_gain_from_training():
    chance = random.Random(7)
    for _ in range(300):
        weeks = sorted(week for week in range(-30, 0) if chance.random() < chance.random() + 0.3)
        if not weeks:
            continue
        for last, length in enumerate(run_lengths(weeks)):
            starts = (first for first in range(last + 1) if allowed({*weeks[first : last + 1]}))
            assert length == last + 1 - next(starts)
        days = [MONDAY + timedelta(weeks=week, days=chance.randrange(7)) for week in weeks]
        before = streak(days, MONDAY)
        # Training this week adds exactly one, which the app relies on for an unsent workout.
        now = streak([*days, MONDAY], MONDAY)
        assert now.weeks == before.weeks + 1
        assert now.best == max(before.best, now.weeks)
        # A session logged late never costs anything.
        late = streak([*days, MONDAY - timedelta(days=chance.randrange(1, 210))], MONDAY)
        assert late.weeks >= before.weeks and late.best >= before.best


def log(client, day: date) -> dict:
    response = client.post(
        "/api/workouts",
        json={
            "name": "Push",
            "workout_date": day.isoformat(),
            "category": "push",
            "movements": [
                {
                    "exercise_id": named(client, "Barbell Bench Press")["id"],
                    "sets": [{"reps": 5, "weight_kg": 100}],
                }
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def home(client, today: date | None = None) -> dict:
    query = f"?on_date={today.isoformat()}" if today else ""
    return client.get(f"/api/dashboard{query}").json()["week_streak"]


def start_weeks_on(client, day: str) -> None:
    preferences = {"preferred_weight_unit": "kg", "zone2_goal_minutes": 150}
    response = client.put("/api/training-preferences", json={**preferences, "week_start": day})
    assert response.status_code == 200, response.text


def test_home_streak_follows_every_change_to_the_log(client):
    wednesday = MONDAY + timedelta(days=2)
    assert home(client, wednesday) == {"weeks": 0, "best": 0, "this_week": False}
    log(client, wednesday - timedelta(weeks=2))
    only = log(client, wednesday - timedelta(weeks=1))
    log(client, wednesday)
    assert home(client, wednesday) == {"weeks": 3, "best": 3, "this_week": True}

    # Moving a week's only workout into another week, and deleting it, both show at once.
    moved = {**only, "workout_date": (wednesday - timedelta(weeks=3)).isoformat()}
    moved["movements"] = [
        {"exercise_id": item["exercise"]["id"], "sets": item["sets"]} for item in only["movements"]
    ]
    assert client.put(f"/api/workouts/{only['id']}", json=moved).status_code == 200
    assert home(client, wednesday - timedelta(weeks=1))["weeks"] == 2
    assert client.delete(f"/api/workouts/{only['id']}").is_success
    assert home(client, wednesday)["weeks"] == 2
    assert home(client, wednesday)["best"] == 2

    # A weigh-in is not training.
    weigh_in = {"weight_kg": 80, "measurement_date": (wednesday - timedelta(weeks=1)).isoformat()}
    assert client.post("/api/body-measurements", json=weigh_in).is_success
    assert home(client, wednesday)["weeks"] == 2
    # A cardio session is.
    run = {
        "session_date": (wednesday - timedelta(weeks=1)).isoformat(),
        "activity_type": "Running",
        "duration_minutes": 30,
    }
    assert client.post("/api/cardio", json=run).status_code == 201
    assert home(client, wednesday)["weeks"] == 3


def test_home_streak_counts_a_long_log_in_a_short_calendar_window(client):
    for week in range(12):
        log(client, MONDAY - timedelta(weeks=week * 2 if week < 2 else week + 1))
    path = f"/api/dashboard?on_date={MONDAY.isoformat()}"
    full = client.get(path).json()
    windowed = client.get(f"{path}&calendar_start={MONDAY.isoformat()}&compact=1").json()
    assert len(windowed["heatmap"]) == 1
    assert windowed["week_streak"] == full["week_streak"]
    assert full["week_streak"]["weeks"] == 12
    # Apps from before the weekly streak still get days.
    assert full["current_streak"] == 1


def test_changing_the_first_day_of_the_week_regroups_the_streak(client, other_client):
    share(client)
    share(other_client)
    today = date.today()
    sunday = today - timedelta(days=(today.weekday() + 1) % 7 or 7)
    log(client, sunday)
    log(client, sunday - timedelta(days=1))
    # Saturday and Sunday share a week that starts on Monday, but not one from Sunday.
    assert home(client, today)["best"] == 1
    assert profile(other_client, client).json()["consistency"]["week_streak"]["best"] == 1
    start_weeks_on(client, "sunday")
    assert home(client, today)["best"] == 2
    # A friend sees the member's own weeks, whatever their own start on.
    assert profile(other_client, client).json()["consistency"]["week_streak"]["best"] == 2


@pytest.mark.parametrize("week_start", ["monday", "sunday", "saturday"])
def test_the_earliest_date_a_workout_can_have_is_counted(client, other_client, week_start):
    # Such dates come from a mistyped year or an import. The week around this one starts before
    # year 1, which no date can hold.
    share(client)
    share(other_client)
    start_weeks_on(client, week_start)
    log(client, date.min)
    log(client, date.today())
    expected = {"weeks": 1, "best": 1, "this_week": True}
    assert home(client) == expected
    for viewer in (client, other_client):
        assert profile(viewer, client).json()["consistency"]["week_streak"] == expected


def test_friends_see_the_streak_home_shows_and_nobody_else_does(client, other_client):
    share(client)
    share(other_client, "followers", **NOTHING_EXTRA)
    today = date.today()
    log(other_client, today)
    log(other_client, today - timedelta(weeks=1))
    run = {"activity_type": "Running", "duration_minutes": 30}
    for weeks in (2, 3):
        day = (today - timedelta(weeks=weeks)).isoformat()
        assert other_client.post("/api/cardio", json={**run, "session_date": day}).is_success
    expected = {"weeks": 4, "best": 4, "this_week": True}
    assert home(other_client) == expected
    # Neither sample workouts nor their cardio count on a profile.
    with SessionLocal() as db:
        sample = TrainingWorkout(
            user_id=other_client.user["id"],
            name="Sample",
            category="cardio",
            workout_date=today - timedelta(weeks=4),
            is_sample=True,
        )
        db.add(sample)
        db.flush()
        db.add(
            CardioSession(
                user_id=other_client.user["id"],
                source_workout_id=sample.id,
                source_movement_index=0,
                session_date=sample.workout_date,
                activity_type="Running",
                duration_minutes=30,
            )
        )
        db.commit()
    assert profile(other_client, other_client).json()["consistency"]["week_streak"] == expected

    assert profile(client, other_client).json()["consistency"] is None
    befriend(client, other_client)
    assert profile(client, other_client).json()["consistency"]["week_streak"] == expected
    share(other_client, "private")
    assert profile(client, other_client).status_code == 404

"""Authoritative training calculations shared by APIs and history rebuilds.

Rules:
* Epley estimated 1RM = weight * (1 + reps / 30), for 1-30 reps.
* Warm-ups never count as working volume or PRs. Drop sets count as working volume, not PRs.
* A failed set counts toward muscle volume when at least one rep was completed,
  but is PR eligible only when its configured target reps were completed.
* Primary and secondary muscle contributions default to 1.0 and 0.5.
* Strength PRs are relative strength PRs: a better estimated 1RM / bodyweight ratio, using the
  set's recorded bodyweight or the latest dated check-in, so extra reps count as well as extra
  weight. A set with no known bodyweight is compared on its estimated 1RM alone and earns an
  estimated 1RM record. First attempts establish a baseline. Weight and reps-at-weight records
  are no longer created.
* A bodyweight exercise lifts the body plus the logged weight, an empty one being 0. An assisted
  exercise's logged weight is help and lifts the body less it, so more help is never a record; a
  set there with no known bodyweight or no logged help earns none. See relative_strength.body_load.
* PRs compare canonical kilograms rounded to four decimals, independently of
  display units.
* Cardio exercises earn distance, time and pace records instead; see cardio_records.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Collection, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import NamedTuple
from uuid import uuid4

from sqlalchemy import (
    CTE,
    Row,
    String,
    and_,
    case,
    cast,
    delete,
    func,
    literal,
    or_,
    select,
    type_coerce,
)
from sqlalchemy.orm import Session, selectinload

from .cardio_records import (
    CardioBests,
    is_cardio_record_eligible,
    pace_distances,
    record_distance,
    time_over,
)
from .member_day import member_today
from .models import (
    BodyMeasurement,
    Exercise,
    ExerciseKind,
    ExerciseMuscleContribution,
    MuscleRole,
    PersonalRecord,
    PersonalRecordType,
    SetType,
    TrainingWorkout,
    UserSetting,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
    WorkoutType,
)
from .relative_strength import (
    KG_TO_LB,
    BodyweightHistory,
    body_load,
    estimated_max,
    strength_for_size,
)
from .user_settings import stored_setting
from .weight_factors import normalising_factors

EPLEY_FORMULA = "Epley: weight × (1 + reps ÷ 30), reps 1–30"

# Exercise-specific bookkeeping estimates: direct work 1.0, meaningful indirect work 0.5.
# See docs/EXERCISE-MUSCLE-CREDITS.md for the full audit, assumptions and references.
# These are not measured fractions of hypertrophy or every muscle activated during a lift.
DEFAULT_MUSCLE_MAPPING: dict[str, tuple[tuple[str, MuscleRole, float], ...]] = {
    "Barbell Bench Press": (
        ("Pectorals", MuscleRole.PRIMARY, 1.0),
        ("Triceps", MuscleRole.SECONDARY, 0.5),
        ("Front delts", MuscleRole.SECONDARY, 0.5),
    ),
    "Incline Dumbbell Press": (
        ("Pectorals", MuscleRole.PRIMARY, 1.0),
        ("Front delts", MuscleRole.SECONDARY, 0.5),
        ("Triceps", MuscleRole.SECONDARY, 0.5),
    ),
    "Overhead Press": (
        ("Front delts", MuscleRole.PRIMARY, 1.0),
        ("Side delts", MuscleRole.SECONDARY, 0.5),
        ("Triceps", MuscleRole.SECONDARY, 0.5),
    ),
    "Dumbbell Shoulder Press": (
        ("Front delts", MuscleRole.PRIMARY, 1.0),
        ("Side delts", MuscleRole.SECONDARY, 0.5),
        ("Triceps", MuscleRole.SECONDARY, 0.5),
    ),
    "Lateral Raise": (
        ("Side delts", MuscleRole.PRIMARY, 1.0),
        ("Upper traps", MuscleRole.SECONDARY, 0.5),
    ),
    "Cable Fly": (
        ("Pectorals", MuscleRole.PRIMARY, 1.0),
        ("Front delts", MuscleRole.SECONDARY, 0.5),
    ),
    "Pec Deck": (("Pectorals", MuscleRole.PRIMARY, 1.0),),
    "Triceps Pushdown": (("Triceps", MuscleRole.PRIMARY, 1.0),),
    "Single-Arm Cable Triceps Pushdown": (("Triceps", MuscleRole.PRIMARY, 1.0),),
    "Triceps Machine Extension": (("Triceps", MuscleRole.PRIMARY, 1.0),),
    "Dips": (
        ("Pectorals", MuscleRole.PRIMARY, 1.0),
        ("Triceps", MuscleRole.PRIMARY, 1.0),
        ("Front delts", MuscleRole.SECONDARY, 0.5),
    ),
    "Deadlift": (
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Hamstrings", MuscleRole.PRIMARY, 1.0),
        ("Spinal erectors", MuscleRole.PRIMARY, 1.0),
        ("Quadriceps", MuscleRole.SECONDARY, 0.5),
        ("Mid / Upper Back", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Barbell Row": (
        ("Mid / Upper Back", MuscleRole.PRIMARY, 1.0),
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Rear deltoids", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
        ("Spinal erectors", MuscleRole.SECONDARY, 0.5),
    ),
    "Pull-up": (
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Lat Pulldown": (
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Single-Arm Lat Pulldown (Machine)": (
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Seated Cable Row": (
        ("Mid / Upper Back", MuscleRole.PRIMARY, 1.0),
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Rear deltoids", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Seated Machine Row": (
        ("Mid / Upper Back", MuscleRole.PRIMARY, 1.0),
        ("Lats", MuscleRole.PRIMARY, 1.0),
        ("Biceps", MuscleRole.SECONDARY, 0.5),
        ("Rear deltoids", MuscleRole.SECONDARY, 0.5),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Face Pull": (
        ("Rear deltoids", MuscleRole.PRIMARY, 1.0),
        ("Mid / Upper Back", MuscleRole.SECONDARY, 0.5),
    ),
    "Cable Shoulder Extensions": (("Rear deltoids", MuscleRole.PRIMARY, 1.0),),
    "Barbell Curl": (("Biceps", MuscleRole.PRIMARY, 1.0), ("Forearms", MuscleRole.SECONDARY, 0.5)),
    "Machine Bicep Preacher Curl": (
        ("Biceps", MuscleRole.PRIMARY, 1.0),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Single-Arm Preacher Curl": (
        ("Biceps", MuscleRole.PRIMARY, 1.0),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Hammer Curl": (
        ("Biceps", MuscleRole.PRIMARY, 1.0),
        ("Forearms", MuscleRole.SECONDARY, 0.5),
    ),
    "Back Squat": (
        ("Quadriceps", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Front Squat": (
        ("Quadriceps", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.SECONDARY, 0.5),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Romanian Deadlift": (
        ("Hamstrings", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Spinal erectors", MuscleRole.SECONDARY, 0.5),
    ),
    "Leg Press": (
        ("Quadriceps", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Single Leg Press": (
        ("Quadriceps", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Bulgarian Split Squat": (
        ("Quadriceps", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Leg Extension": (("Quadriceps", MuscleRole.PRIMARY, 1.0),),
    "Seated Leg Curl": (
        ("Hamstrings", MuscleRole.PRIMARY, 1.0),
        ("Calves", MuscleRole.SECONDARY, 0.5),
    ),
    "Lying Leg Curl": (
        ("Hamstrings", MuscleRole.PRIMARY, 1.0),
        ("Calves", MuscleRole.SECONDARY, 0.5),
    ),
    "Hip Thrust": (
        ("Glutes", MuscleRole.PRIMARY, 1.0),
        ("Hamstrings", MuscleRole.SECONDARY, 0.5),
        ("Adductors", MuscleRole.SECONDARY, 0.5),
    ),
    "Standing Calf Raise": (("Calves", MuscleRole.PRIMARY, 1.0),),
    "Back Extension Machine": (
        ("Spinal erectors", MuscleRole.PRIMARY, 1.0),
        ("Glutes", MuscleRole.SECONDARY, 0.5),
        ("Hamstrings", MuscleRole.PRIMARY, 1.0),
    ),
    "Seated Ab Crunch Machine": (("Core", MuscleRole.PRIMARY, 1.0),),
    "Plank": (("Core", MuscleRole.PRIMARY, 1.0),),
    "Hanging Leg Raise": (
        ("Core", MuscleRole.PRIMARY, 1.0),
        ("Hip flexors", MuscleRole.PRIMARY, 1.0),
    ),
}

# Equivalent movements on different equipment keep the same muscle-set accounting.
DEFAULT_MUSCLE_MAPPING["Dumbbell Bench Press"] = DEFAULT_MUSCLE_MAPPING["Barbell Bench Press"]
DEFAULT_MUSCLE_MAPPING["Incline Barbell Bench Press"] = DEFAULT_MUSCLE_MAPPING[
    "Barbell Bench Press"
]
DEFAULT_MUSCLE_MAPPING["Machine Chest Press"] = DEFAULT_MUSCLE_MAPPING["Barbell Bench Press"]
DEFAULT_MUSCLE_MAPPING["Smith Machine Bench Press"] = DEFAULT_MUSCLE_MAPPING["Barbell Bench Press"]
DEFAULT_MUSCLE_MAPPING["Push-up"] = DEFAULT_MUSCLE_MAPPING["Barbell Bench Press"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Fly"] = DEFAULT_MUSCLE_MAPPING["Cable Fly"]
DEFAULT_MUSCLE_MAPPING["Cable Lateral Raise"] = DEFAULT_MUSCLE_MAPPING["Lateral Raise"]
DEFAULT_MUSCLE_MAPPING["Machine Lateral Raise"] = DEFAULT_MUSCLE_MAPPING["Lateral Raise"]
DEFAULT_MUSCLE_MAPPING["Machine Shoulder Press"] = DEFAULT_MUSCLE_MAPPING["Dumbbell Shoulder Press"]
DEFAULT_MUSCLE_MAPPING["Smith Machine Shoulder Press"] = DEFAULT_MUSCLE_MAPPING[
    "Dumbbell Shoulder Press"
]
DEFAULT_MUSCLE_MAPPING["Dumbbell Triceps Extension"] = DEFAULT_MUSCLE_MAPPING["Triceps Pushdown"]
DEFAULT_MUSCLE_MAPPING["Overhead Cable Triceps Extension"] = DEFAULT_MUSCLE_MAPPING[
    "Triceps Pushdown"
]
DEFAULT_MUSCLE_MAPPING["EZ Bar Skullcrusher"] = DEFAULT_MUSCLE_MAPPING["Triceps Pushdown"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Row"] = DEFAULT_MUSCLE_MAPPING["Barbell Row"]
DEFAULT_MUSCLE_MAPPING["Chest-Supported Dumbbell Row"] = DEFAULT_MUSCLE_MAPPING[
    "Seated Machine Row"
]
DEFAULT_MUSCLE_MAPPING["Band Row"] = DEFAULT_MUSCLE_MAPPING["Seated Cable Row"]
DEFAULT_MUSCLE_MAPPING["Single-Arm Cable Lat Pulldown"] = DEFAULT_MUSCLE_MAPPING["Lat Pulldown"]
DEFAULT_MUSCLE_MAPPING["Machine Lat Pulldown"] = DEFAULT_MUSCLE_MAPPING["Lat Pulldown"]
DEFAULT_MUSCLE_MAPPING["Chin-up"] = DEFAULT_MUSCLE_MAPPING["Lat Pulldown"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Reverse Fly"] = DEFAULT_MUSCLE_MAPPING["Face Pull"]
DEFAULT_MUSCLE_MAPPING["Reverse Pec Deck"] = DEFAULT_MUSCLE_MAPPING["Face Pull"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["Incline Dumbbell Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["Cable Biceps Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["Single-Arm Cable Biceps Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["Cable Hammer Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["EZ Bar Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["EZ Bar Preacher Curl"] = DEFAULT_MUSCLE_MAPPING[
    "Machine Bicep Preacher Curl"
]
DEFAULT_MUSCLE_MAPPING["Band Biceps Curl"] = DEFAULT_MUSCLE_MAPPING["Barbell Curl"]
DEFAULT_MUSCLE_MAPPING["Trap Bar Deadlift"] = DEFAULT_MUSCLE_MAPPING["Deadlift"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Romanian Deadlift"] = DEFAULT_MUSCLE_MAPPING["Romanian Deadlift"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Goblet Squat"] = DEFAULT_MUSCLE_MAPPING["Back Squat"]
DEFAULT_MUSCLE_MAPPING["Kettlebell Goblet Squat"] = DEFAULT_MUSCLE_MAPPING["Back Squat"]
DEFAULT_MUSCLE_MAPPING["Bodyweight Squat"] = DEFAULT_MUSCLE_MAPPING["Back Squat"]
DEFAULT_MUSCLE_MAPPING["Smith Machine Squat"] = DEFAULT_MUSCLE_MAPPING["Back Squat"]
DEFAULT_MUSCLE_MAPPING["Hack Squat"] = DEFAULT_MUSCLE_MAPPING["Back Squat"]
DEFAULT_MUSCLE_MAPPING["Dumbbell Lunge"] = DEFAULT_MUSCLE_MAPPING["Bulgarian Split Squat"]
DEFAULT_MUSCLE_MAPPING["Machine Hip Thrust"] = DEFAULT_MUSCLE_MAPPING["Hip Thrust"]
DEFAULT_MUSCLE_MAPPING["Seated Calf Raise"] = DEFAULT_MUSCLE_MAPPING["Standing Calf Raise"]
DEFAULT_MUSCLE_MAPPING["Cable Crunch"] = DEFAULT_MUSCLE_MAPPING["Plank"]
DEFAULT_MUSCLE_MAPPING["Crunch"] = DEFAULT_MUSCLE_MAPPING["Plank"]
DEFAULT_MUSCLE_MAPPING["Straight-Arm Cable Pulldown"] = (("Lats", MuscleRole.PRIMARY, 1.0),)
DEFAULT_MUSCLE_MAPPING["Dumbbell Pullover"] = (("Lats", MuscleRole.PRIMARY, 1.0),)
DEFAULT_MUSCLE_MAPPING["Cable Glute Kickback"] = (("Glutes", MuscleRole.PRIMARY, 1.0),)
DEFAULT_MUSCLE_MAPPING["Hip Abduction Machine"] = (("Glutes", MuscleRole.PRIMARY, 1.0),)

# Neck exercises credit the muscle group that produces each head movement.
NECK_FLEXION = (("Neck flexors", MuscleRole.PRIMARY, 1.0),)
LATERAL_NECK_FLEXION = (("Lateral neck flexors", MuscleRole.PRIMARY, 1.0),)
NECK_EXTENSION = (("Neck extensors", MuscleRole.PRIMARY, 1.0),)
DEFAULT_MUSCLE_MAPPING["Machine Neck Flexion"] = NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Plate Neck Flexion"] = NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Band Neck Flexion"] = NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Machine Lateral Neck Flexion"] = LATERAL_NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Plate Lateral Neck Flexion"] = LATERAL_NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Band Lateral Neck Flexion"] = LATERAL_NECK_FLEXION
DEFAULT_MUSCLE_MAPPING["Machine Neck Extension"] = NECK_EXTENSION
DEFAULT_MUSCLE_MAPPING["Plate Neck Extension"] = NECK_EXTENSION
DEFAULT_MUSCLE_MAPPING["Band Neck Extension"] = NECK_EXTENSION


def _credits(
    direct: tuple[str, ...], assisting: tuple[str, ...] = ()
) -> tuple[tuple[str, MuscleRole, float], ...]:
    """Direct work earns a full set for each muscle, assisting work half a set."""
    return (
        *((muscle, MuscleRole.PRIMARY, 1.0) for muscle in direct),
        *((muscle, MuscleRole.SECONDARY, 0.5) for muscle in assisting),
    )


DEFAULT_MUSCLE_MAPPING |= {
    # The same working muscles as an exercise above.
    "Decline Barbell Bench Press": DEFAULT_MUSCLE_MAPPING["Barbell Bench Press"],
    "Arnold Press": DEFAULT_MUSCLE_MAPPING["Dumbbell Shoulder Press"],
    "Push Press": DEFAULT_MUSCLE_MAPPING["Overhead Press"],
    "Handstand Push-up": DEFAULT_MUSCLE_MAPPING["Overhead Press"],
    "Dumbbell Triceps Kickback": DEFAULT_MUSCLE_MAPPING["Triceps Pushdown"],
    "T-Bar Row": DEFAULT_MUSCLE_MAPPING["Barbell Row"],
    "Inverted Row": DEFAULT_MUSCLE_MAPPING["Seated Cable Row"],
    "Band Pull-Apart": DEFAULT_MUSCLE_MAPPING["Face Pull"],
    "Concentration Curl": DEFAULT_MUSCLE_MAPPING["Barbell Curl"],
    "Step-up": DEFAULT_MUSCLE_MAPPING["Bulgarian Split Squat"],
    "Dumbbell Step-up": DEFAULT_MUSCLE_MAPPING["Bulgarian Split Squat"],
    "Dumbbell Walking Lunge": DEFAULT_MUSCLE_MAPPING["Bulgarian Split Squat"],
    "Dumbbell Lateral Lunge": DEFAULT_MUSCLE_MAPPING["Bulgarian Split Squat"],
    "Pistol Squat": DEFAULT_MUSCLE_MAPPING["Back Squat"],
    "Good Morning": DEFAULT_MUSCLE_MAPPING["Back Extension Machine"],
    "Single-Leg Dumbbell Romanian Deadlift": DEFAULT_MUSCLE_MAPPING["Romanian Deadlift"],
    "Cable Pull-Through": DEFAULT_MUSCLE_MAPPING["Romanian Deadlift"],
    "Kettlebell Swing": DEFAULT_MUSCLE_MAPPING["Romanian Deadlift"],
    "Nordic Hamstring Curl": DEFAULT_MUSCLE_MAPPING["Lying Leg Curl"],
    "Glute Bridge": DEFAULT_MUSCLE_MAPPING["Hip Thrust"],
    "Lying Leg Raise": DEFAULT_MUSCLE_MAPPING["Hanging Leg Raise"],
    "Hanging Knee Raise": DEFAULT_MUSCLE_MAPPING["Hanging Leg Raise"],
    # Upper body.
    "Close-Grip Bench Press": _credits(("Triceps",), ("Pectorals", "Front delts")),
    "Landmine Press": _credits(("Front delts",), ("Pectorals", "Triceps")),
    "Dumbbell Front Raise": _credits(("Front delts",)),
    "Barbell Upright Row": _credits(("Side delts", "Upper traps"), ("Front delts", "Biceps")),
    "Bench Dip": _credits(("Triceps",), ("Pectorals", "Front delts")),
    "Muscle-up": _credits(("Lats",), ("Pectorals", "Triceps", "Biceps", "Forearms")),
    "Barbell Shrug": _credits(("Upper traps",), ("Forearms",)),
    "Dumbbell Shrug": _credits(("Upper traps",), ("Forearms",)),
    "Barbell Reverse Curl": _credits(("Forearms",), ("Biceps",)),
    "Dumbbell Wrist Curl": _credits(("Forearms",)),
    "Dumbbell Reverse Wrist Curl": _credits(("Forearms",)),
    "Farmer's Carry": _credits(("Forearms",), ("Upper traps", "Core")),
    "Dead Hang": _credits(("Forearms",)),
    # Lower body.
    "Sumo Deadlift": _credits(
        ("Glutes", "Hamstrings", "Spinal erectors"),
        ("Quadriceps", "Adductors", "Mid / Upper Back", "Forearms"),
    ),
    "Rack Pull": _credits(
        ("Glutes", "Spinal erectors"),
        ("Hamstrings", "Upper traps", "Mid / Upper Back", "Forearms"),
    ),
    "Wall Sit": _credits(("Quadriceps",)),
    "Box Jump": _credits(("Quadriceps", "Glutes"), ("Calves",)),
    "Sled Push": _credits(("Quadriceps", "Glutes"), ("Calves",)),
    "Hip Adduction Machine": _credits(("Adductors",)),
    "Superman": _credits(("Spinal erectors",), ("Glutes",)),
    # Core.
    "Pallof Press": _credits(("Core",)),
    "Cable Woodchop": _credits(("Core",)),
    "Side Plank": _credits(("Core",)),
    "Russian Twist": _credits(("Core",)),
    "Ab Wheel Rollout": _credits(("Core",)),
    "Bicycle Crunch": _credits(("Core",)),
    "Dumbbell Side Bend": _credits(("Core",)),
    "Dead Bug": _credits(("Core",)),
    "Bird Dog": _credits(("Core",)),
    "Sit-up": _credits(("Core",), ("Hip flexors",)),
    "Mountain Climber": _credits(("Core",), ("Hip flexors",)),
    "Medicine Ball Slam": _credits(("Core",), ("Lats",)),
    # Whole-body lifts.
    "Power Clean": _credits(
        ("Glutes", "Hamstrings"), ("Quadriceps", "Upper traps", "Spinal erectors")
    ),
    "Snatch": _credits(
        ("Glutes", "Hamstrings"),
        ("Quadriceps", "Upper traps", "Spinal erectors", "Front delts"),
    ),
    "Clean and Jerk": _credits(
        ("Glutes", "Hamstrings"),
        ("Quadriceps", "Upper traps", "Spinal erectors", "Front delts", "Triceps"),
    ),
    "Barbell Thruster": _credits(
        ("Quadriceps", "Front delts"), ("Glutes", "Adductors", "Side delts", "Triceps")
    ),
    "Turkish Get-up": _credits(("Core",), ("Front delts", "Glutes")),
    "Burpee": _credits(("Quadriceps",), ("Pectorals", "Triceps", "Core")),
}

MUSCLE_GROUP_ALIASES = {
    "Upper back": "Mid / Upper Back",
    "Upper pectorals": "Pectorals",
    "Anterior deltoids": "Front delts",
    "Lateral deltoids": "Side delts",
    "Upper trapezius": "Upper traps",
}
HIDDEN_MUSCLE_GROUPS = {"External rotators", "Brachialis"}


def get_setting(db: Session, user_id: str, key: str, default: str) -> str:
    value = stored_setting(db, user_id, key)
    return default if value is None else value


def set_setting(db: Session, user_id: str, key: str, value: str) -> None:
    setting = db.get(UserSetting, (user_id, key))
    if setting:
        setting.value = value
    else:
        db.add(UserSetting(user_id=user_id, key=key, value=value))
    if key == "workout_cache_revision":
        db.info.setdefault("pending_training_revisions", {})[user_id] = value


def preferred_weight_unit(db: Session, user_id: str) -> str:
    return "lb" if get_setting(db, user_id, "preferred_weight_unit", "kg") == "lb" else "kg"


def normalized_weight(weight_kg: float, unit: str) -> float:
    return round(weight_kg * KG_TO_LB if unit == "lb" else weight_kg, 1)


def estimated_one_rep_max(weight_kg: float, reps: int) -> float:
    if reps < 1 or reps > 30:
        return 0.0
    return weight_kg * (1 + reps / 30)


def is_warmup(item: WorkoutSet) -> bool:
    return item.set_type == SetType.WARMUP or item.warmup


def logged_only_cardio(workout) -> bool:
    """``training_time.is_cardio_only_workout`` for a loaded workout."""
    return bool(workout.movements) and all(
        movement.exercise.kind == ExerciseKind.CARDIO for movement in workout.movements
    )


def is_working_set(item: WorkoutSet) -> bool:
    return bool(
        item.completed and not is_warmup(item) and (not item.failed or (item.reps or 0) > 0)
    )


def working_set_rows():
    """``is_working_set`` as a condition on ``WorkoutSet`` rows."""
    return and_(
        WorkoutSet.completed.is_(True),
        WorkoutSet.warmup.is_(False),
        WorkoutSet.set_type != SetType.WARMUP,
        or_(WorkoutSet.failed.is_(False), WorkoutSet.reps > 0),
    )


def working_sets(movement: WorkoutMovement | SummaryMovement) -> Sequence[WorkoutSet | Row]:
    if isinstance(movement, SummaryMovement):
        return movement.working_sets
    return [item for item in movement.sets if is_working_set(item)]


def is_pr_eligible(item: WorkoutSet) -> bool:
    # A drop set follows a heavier set to fatigue: lighter by design, never a record.
    if not item.completed or is_warmup(item) or item.set_type == SetType.DROP:
        return False
    if item.failed:
        return item.target_reps is not None and (item.reps or 0) >= item.target_reps
    return True


def has_estimate_rows():
    """Working ``WorkoutSet`` rows (``working_set_rows``) whose estimated 1RM is above 0: those
    ``is_pr_eligible`` accepts, with a weight and 1 to 30 reps."""
    return and_(
        WorkoutSet.weight_kg > 0,
        WorkoutSet.reps.between(1, 30),
        WorkoutSet.set_type != SetType.DROP,
        or_(WorkoutSet.failed.is_(False), WorkoutSet.reps >= WorkoutSet.target_reps),
    )


def charted_lifts(user_id: str, *conditions, read_whole: Collection[str] = ()) -> CTE:
    """Each lift with a working set under ``conditions``: its sessions, counted, and the days its
    sparkline covers. Those are the eight weeks up to its latest estimate, or the last day
    trained when no set has one, and every day for the lifts to ``read_whole``."""
    first_date = func.min(TrainingWorkout.workout_date)
    last_date = func.max(TrainingWorkout.workout_date)
    last_estimate = func.max(case((has_estimate_rows(), TrainingWorkout.workout_date)))
    # Of two values, SQLite's max is the later one: never a day before the ones asked for.
    eight_weeks = func.max(func.date(last_estimate, "-56 days"), first_date)
    return (
        select(
            literal(user_id).label("user_id"),
            WorkoutMovement.exercise_id,
            func.count(TrainingWorkout.id.distinct()).label("session_count"),
            case(
                (WorkoutMovement.exercise_id.in_(read_whole), first_date),
                else_=func.coalesce(eight_weeks, last_date),
            ).label("shown_from"),
            last_date.label("last_date"),
            # The lift's place among all, by the first time it was trained.
            func.min(
                type_coerce(TrainingWorkout.workout_date, String)
                + type_coerce(TrainingWorkout.created_at, String)
                + cast(1000 + WorkoutMovement.order_index, String)
            ).label("first_trained"),
        )
        .select_from(WorkoutSet)
        .join(WorkoutMovement, WorkoutSet.movement_id == WorkoutMovement.id)
        .join(TrainingWorkout, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, WorkoutMovement.exercise_id == Exercise.id)
        .where(*conditions, working_set_rows())
        .group_by(WorkoutMovement.exercise_id)
        .cte("lifts")
    )


def top_set_candidates(sets: list[WorkoutSet]) -> list[WorkoutSet]:
    """The sets a session's top set is chosen from: a missed rep does not make a set the top one.

    Sets marked as attempted still count for volume, but the heaviest set comes from the
    PR-eligible sets, unless the session has none.
    """
    eligible = [item for item in sets if is_pr_eligible(item)]
    return eligible or sets


def partial_sets_enabled_on(exercise: Exercise, on_date: date) -> bool:
    baseline = (
        exercise.partial_sets_default
        if hasattr(exercise, "partial_sets_default")
        else getattr(exercise, "partial_sets_enabled", True)
    )
    changes = [
        item for item in getattr(exercise, "partial_set_weeks", []) if item.week_start <= on_date
    ]
    return (
        max(changes, key=lambda item: item.week_start).enabled if changes else baseline is not False
    )


def muscle_credits(
    exercise: Exercise, *, include_partial: bool | None = None, on_date: date | None = None
) -> list[tuple[str, float]]:
    if exercise.kind == ExerciseKind.CARDIO or exercise.category == WorkoutCategory.CARDIO:
        return []
    if exercise.muscle_contributions:
        credits: dict[str, float] = {}
        for item in exercise.muscle_contributions:
            if item.muscle_name in HIDDEN_MUSCLE_GROUPS:
                continue
            muscle_name = MUSCLE_GROUP_ALIASES.get(item.muscle_name, item.muscle_name)
            credits[muscle_name] = max(credits.get(muscle_name, 0), item.contribution_factor)
        if include_partial is None:
            include_partial = partial_sets_enabled_on(exercise, on_date or member_today())
        return [(name, sets) for name, sets in credits.items() if sets >= 1 or include_partial]
    # Custom exercises retain the user's explicit muscle field until they edit detailed credits.
    muscle_name = exercise.muscle_group.strip()
    if not muscle_name or muscle_name in HIDDEN_MUSCLE_GROUPS:
        return []
    return [(MUSCLE_GROUP_ALIASES.get(muscle_name, muscle_name), 1.0)]


def muscle_volume(workouts: Sequence[AnyWorkout], start: date, end: date) -> dict[str, float]:
    totals: dict[str, float] = defaultdict(float)
    for workout in workouts:
        if not start <= workout.workout_date <= end:
            continue
        for movement in workout.movements:
            credits = muscle_credits(movement.exercise, on_date=workout.workout_date)
            for _ in working_sets(movement):
                for muscle, contribution in credits:
                    totals[muscle] += contribution
    return dict(totals)


def seed_muscle_mappings(db: Session, user_id: str) -> None:
    exercises = {
        item.name: item
        for item in db.scalars(
            select(Exercise)
            .where(Exercise.user_id == user_id)
            .options(selectinload(Exercise.muscle_contributions))
        )
    }
    changed = False
    for exercise_name, mappings in DEFAULT_MUSCLE_MAPPING.items():
        exercise = exercises.get(exercise_name)
        if not exercise or exercise.is_custom:
            continue
        expected_muscles = {muscle for muscle, _, _ in mappings}
        for contribution in list(exercise.muscle_contributions):
            if contribution.muscle_name not in expected_muscles:
                exercise.muscle_contributions.remove(contribution)
                changed = True
        existing = {
            contribution.muscle_name: contribution for contribution in exercise.muscle_contributions
        }
        for muscle, role, factor in mappings:
            contribution = existing.get(muscle)
            if contribution:
                if contribution.role != role or contribution.contribution_factor != factor:
                    contribution.role = role
                    contribution.contribution_factor = factor
                    changed = True
            else:
                exercise.muscle_contributions.append(
                    ExerciseMuscleContribution(
                        muscle_name=muscle, role=role, contribution_factor=factor
                    )
                )
                changed = True
    if changed:
        # Workout snapshots contain these credits; invalidate old snapshots after a default update.
        set_setting(db, user_id, "workout_cache_revision", str(uuid4()))
    db.flush()


def workout_query(user_id: str):
    return (
        select(TrainingWorkout)
        .where(TrainingWorkout.user_id == user_id)
        .options(
            selectinload(TrainingWorkout.movements)
            .selectinload(WorkoutMovement.exercise)
            .selectinload(Exercise.muscle_contributions),
            selectinload(TrainingWorkout.movements).selectinload(WorkoutMovement.sets),
        )
    )


@dataclass(slots=True, eq=False)
class SummaryMovement:
    id: str
    exercise_id: str
    exercise: Exercise
    # Rows with reps, weight_kg, rpe and bodyweight_kg. Read them through ``working_sets``.
    working_sets: list[Row] = field(default_factory=list)


@dataclass(slots=True, eq=False)
class SummaryWorkout:
    id: str
    name: str
    workout_date: date
    category: WorkoutCategory
    workout_type_id: str | None
    workout_type: WorkoutType | None
    duration_minutes: int | None
    movements: list[SummaryMovement] = field(default_factory=list)


AnyWorkout = TrainingWorkout | SummaryWorkout


def summary_workouts(
    db: Session, user_id: str, start: date | None = None, end: date | None = None
) -> list[SummaryWorkout]:
    """The user's workouts, newest first, with only what the dashboard's totals and calendar read.

    Sets are plain rows, and only the working ones: building an ORM object for every set was most
    of the time a dashboard took. The few exercises and workout types stay ORM objects.
    """
    scope = [TrainingWorkout.user_id == user_id]
    if start is not None:
        scope.append(TrainingWorkout.workout_date >= start)
    if end is not None:
        scope.append(TrainingWorkout.workout_date <= end)
    connection = db.connection()
    workout_rows = connection.execute(
        select(
            TrainingWorkout.id,
            TrainingWorkout.name,
            TrainingWorkout.workout_date,
            TrainingWorkout.category,
            TrainingWorkout.workout_type_id,
            TrainingWorkout.duration_minutes,
        )
        .where(*scope)
        .order_by(TrainingWorkout.workout_date.desc(), TrainingWorkout.created_at.desc())
    ).all()
    movement_rows = connection.execute(
        select(WorkoutMovement.id, WorkoutMovement.workout_id, WorkoutMovement.exercise_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(*scope)
        .order_by(WorkoutMovement.order_index)
    ).all()

    def by_id(model, ids: set[str | None], *options) -> dict[str, object]:
        ids.discard(None)
        if not ids:
            return {}
        return {
            item.id: item
            for item in db.scalars(select(model).where(model.id.in_(ids)).options(*options))
        }

    types = by_id(WorkoutType, {row.workout_type_id for row in workout_rows})
    exercises = by_id(
        Exercise,
        {row.exercise_id for row in movement_rows},
        selectinload(Exercise.muscle_contributions),
    )
    workouts = {
        row.id: SummaryWorkout(
            row.id,
            row.name,
            row.workout_date,
            row.category,
            row.workout_type_id,
            types.get(row.workout_type_id),
            row.duration_minutes,
        )
        for row in workout_rows
    }
    movements: dict[str, SummaryMovement] = {}
    for movement_id, workout_id, exercise_id in movement_rows:
        # A save may land between these reads: what the first one missed is left out.
        if (workout := workouts.get(workout_id)) is None or exercise_id not in exercises:
            continue
        movement = SummaryMovement(movement_id, exercise_id, exercises[exercise_id])
        movements[movement_id] = movement
        workout.movements.append(movement)
    for row in connection.execute(
        select(
            WorkoutSet.movement_id,
            WorkoutSet.reps,
            WorkoutSet.weight_kg,
            WorkoutSet.rpe,
            WorkoutSet.bodyweight_kg,
        )
        .join(WorkoutMovement, WorkoutMovement.id == WorkoutSet.movement_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(*scope, working_set_rows())
        .order_by(WorkoutSet.order_index)
    ):
        if (movement := movements.get(row.movement_id)) is not None:
            movement.working_sets.append(row)
    return list(workouts.values())


class ReplayExercise(NamedTuple):
    kind: ExerciseKind
    name: str
    equipment: str | None


@dataclass(slots=True, eq=False)
class ReplayMovement:
    exercise_id: str
    order_index: int
    exercise: ReplayExercise
    # Rows of REPLAY_SET_COLUMNS, read by attribute like a WorkoutSet.
    sets: list[Row] = field(default_factory=list)


@dataclass(slots=True, eq=False)
class ReplayWorkout:
    id: str
    workout_date: date
    created_at: datetime
    is_sample: bool
    movements: list[ReplayMovement] = field(default_factory=list)


# What personal_record_events and record_reading read from a set.
REPLAY_SET_COLUMNS = (
    WorkoutSet.movement_id,
    WorkoutSet.id,
    WorkoutSet.order_index,
    WorkoutSet.completed,
    WorkoutSet.warmup,
    WorkoutSet.set_type,
    WorkoutSet.failed,
    WorkoutSet.target_reps,
    WorkoutSet.reps,
    WorkoutSet.weight_kg,
    WorkoutSet.bodyweight_kg,
    WorkoutSet.duration_seconds,
    WorkoutSet.distance_km,
    WorkoutSet.machine_photo_id,
)


def replay_workouts(
    db: Session,
    user_id: str,
    start: date,
    end: date | None = None,
    exercise_ids: Collection[str] | None = None,
) -> list[ReplayWorkout]:
    """The user's workouts from ``start`` (to ``end``, inclusive), with only what
    ``personal_record_events`` reads, in the order ``workout_query`` lists them. With
    ``exercise_ids``, only those exercises and the workouts they are in.

    Read as plain rows: building ORM objects for every movement and set was most of the time
    replaying a block's or fresh start's records took. Sees what is flushed, not objects changed
    in this session since, so code that saves and replays in one go keeps ``workout_query``.
    """
    scope = [TrainingWorkout.user_id == user_id, TrainingWorkout.workout_date >= start]
    if end is not None:
        scope.append(TrainingWorkout.workout_date <= end)
    wanted = [] if exercise_ids is None else [WorkoutMovement.exercise_id.in_(exercise_ids)]
    holding = (
        [TrainingWorkout.id.in_(select(WorkoutMovement.workout_id).where(*wanted))]
        if wanted
        else []
    )
    connection = db.connection()
    workouts = {
        row.id: ReplayWorkout(row.id, row.workout_date, row.created_at, row.is_sample)
        for row in connection.execute(
            select(
                TrainingWorkout.id,
                TrainingWorkout.workout_date,
                TrainingWorkout.created_at,
                TrainingWorkout.is_sample,
            ).where(*scope, *holding)
        )
    }
    exercises: dict[str, ReplayExercise] = {}
    movements: dict[str, ReplayMovement] = {}
    for row in connection.execute(
        select(
            WorkoutMovement.id,
            WorkoutMovement.workout_id,
            WorkoutMovement.exercise_id,
            WorkoutMovement.order_index,
            Exercise.kind,
            Exercise.name,
            Exercise.equipment,
        )
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .where(*scope, *wanted)
        .order_by(WorkoutMovement.order_index)
    ):
        # A save may land between these reads: what the first one missed is left out.
        if (workout := workouts.get(row.workout_id)) is None:
            continue
        exercise = exercises.get(row.exercise_id)
        if exercise is None:
            exercise = ReplayExercise(row.kind, row.name, row.equipment)
            exercises[row.exercise_id] = exercise
        movement = ReplayMovement(row.exercise_id, row.order_index, exercise)
        movements[row.id] = movement
        workout.movements.append(movement)
    for row in connection.execute(
        select(*REPLAY_SET_COLUMNS)
        .join(WorkoutMovement, WorkoutMovement.id == WorkoutSet.movement_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(*scope, *wanted)
        .order_by(WorkoutSet.order_index)
    ):
        if (movement := movements.get(row.movement_id)) is not None:
            movement.sets.append(row)
    return list(workouts.values())


def rebuild_personal_records(
    db: Session, user_id: str, exercise_ids: Collection[str] | None = None
) -> None:
    """Rebuild one user's derived milestone rows after any of their workout mutations.

    A change to workouts or machine photos alone passes ``exercise_ids``: every exercise in them,
    before and after. An exercise's records follow from its own sets in order, so no other
    exercise's can change.

    The history is replayed as rows (``replay_workouts``) and the records written in one
    statement: building an ORM object for every set and every record was most of the time a
    workout save took. The session is flushed first, so the rows include its own changes.
    """
    db.flush()
    stale = delete(PersonalRecord).where(PersonalRecord.user_id == user_id)
    if exercise_ids is not None:
        if not exercise_ids:
            return
        stale = stale.where(PersonalRecord.exercise_id.in_(exercise_ids))
    db.execute(stale)
    unit = preferred_weight_unit(db, user_id)
    bodyweights = BodyweightHistory(db, user_id)
    factors = normalising_factors(db, user_id)
    records = []
    for event in personal_record_events(
        replay_workouts(db, user_id, date.min, exercise_ids=exercise_ids), bodyweights, factors
    ):
        achieved = event.workout.workout_date
        reading = record_reading(event, unit, bodyweights.on(achieved, event.item.bodyweight_kg))
        records.append(
            {
                "user_id": user_id,
                "exercise_id": event.movement.exercise_id,
                "workout_id": event.workout.id,
                "set_id": event.item.id,
                "achieved_date": achieved,
                "record_type": event.record_type,
                "value": reading.value,
                "unit": reading.unit,
                "normalized_weight": reading.normalized_weight,
                "formula": reading.formula,
            }
        )
    if records:
        # The table's own insert, in event order: ids and created_at come from its defaults as
        # before, and the read cache sees which account the rows belong to.
        db.execute(PersonalRecord.__table__.insert(), records)


class RecordEvent(NamedTuple):
    workout: TrainingWorkout | ReplayWorkout
    movement: WorkoutMovement | ReplayMovement
    # A WorkoutSet, or a row of REPLAY_SET_COLUMNS.
    item: WorkoutSet | Row
    record_type: PersonalRecordType
    # The set distance (km) a pace record covers; None for every other record.
    pace_km: float | None = None


class RecordReading(NamedTuple):
    value: float
    unit: str
    # A strength record's weight in the display unit, or a pace record's set distance in km.
    normalized_weight: float | None
    formula: str | None = None


def record_reading(event: RecordEvent, unit: str, bodyweight: float | None) -> RecordReading:
    """What a record stores and shows: its value, unit and the weight or distance it is at."""
    item = event.item
    if event.record_type == PersonalRecordType.DISTANCE:
        return RecordReading(record_distance(item.distance_km or 0), "km", None)
    if event.record_type == PersonalRecordType.DURATION:
        return RecordReading(float(item.duration_seconds or 0), "seconds", None)
    if event.record_type == PersonalRecordType.PACE:
        assert event.pace_km is not None and item.distance_km
        seconds = time_over(item.duration_seconds or 0, item.distance_km, event.pace_km)
        return RecordReading(seconds, "seconds", event.pace_km)
    # An empty weight on a bodyweight exercise reads as 0.
    weight = normalized_weight(item.weight_kg or 0, unit)
    load = body_load(event.movement.exercise.name, event.movement.exercise.equipment)
    if event.record_type == PersonalRecordType.RELATIVE_STRENGTH:
        ratio = strength_for_size(
            load.weight(item.weight_kg),
            item.reps,
            bodyweight,
            bodyweight_exercise=load.carries_body,
        )
        return RecordReading(ratio or 0, "× BW", weight, "estimated 1RM / bodyweight")
    if event.record_type == PersonalRecordType.ESTIMATED_1RM:
        estimate = estimated_max(load.weight(item.weight_kg), item.reps) or 0
        return RecordReading(normalized_weight(estimate, unit), unit, weight, "estimated 1RM")
    if event.record_type == PersonalRecordType.WEIGHT:
        return RecordReading(weight, unit, weight)
    return RecordReading(float(item.reps or 0), "reps", weight)


def machine_factor(
    factors: dict[str, dict[str, float]] | None, exercise_id: str, item: WorkoutSet | Row
) -> float:
    """Multiplier from a set's machine to its exercise's reference machine; 1 when not mapped."""
    by_machine = (factors or {}).get(exercise_id)
    if not by_machine or not item.machine_photo_id:
        return 1.0
    return by_machine.get(item.machine_photo_id, 1.0)


def personal_record_events(
    workouts: Sequence[TrainingWorkout] | Sequence[ReplayWorkout],
    bodyweights: BodyweightHistory | None = None,
    factors: dict[str, dict[str, float]] | None = None,
) -> Iterator[RecordEvent]:
    """Chronological records, with first attempts establishing each scope's baseline.

    For exercises with machine weights normalised (``factors``, from ``normalising_factors``),
    weights are compared in the reference machine's weights, as the progress chart shows them,
    so a heavier-feeling machine does not set or block a record.
    """
    # Per exercise: the best estimated 1RM / bodyweight, and the best estimated 1RM of any set,
    # which a set without a known bodyweight must beat.
    state: dict[str, dict[str, float]] = defaultdict(lambda: {"relative": -1.0, "estimate": -1.0})
    cardio: dict[str, CardioBests] = defaultdict(CardioBests)
    # SQLite returns naive UTC timestamps; newly flushed rows can still carry UTC tzinfo.
    for workout in sorted(
        workouts, key=lambda row: (row.workout_date, row.created_at.replace(tzinfo=None))
    ):
        for movement in sorted(workout.movements, key=lambda row: row.order_index):
            if movement.exercise.kind == ExerciseKind.CARDIO:
                bests = cardio[movement.exercise_id]
                distances = pace_distances(movement.exercise.name)
                for item in sorted(movement.sets, key=lambda row: row.order_index):
                    if not is_cardio_record_eligible(item):
                        continue
                    for record_type, pace_km in bests.add(
                        item.duration_seconds, item.distance_km, distances
                    ):
                        yield RecordEvent(workout, movement, item, record_type, pace_km)
                continue
            if movement.exercise.kind != ExerciseKind.STRENGTH:
                continue
            current = state[movement.exercise_id]
            body = body_load(movement.exercise.name, movement.exercise.equipment)
            for item in sorted(movement.sets, key=lambda row: row.order_index):
                weight = body.weight(item.weight_kg)
                if (
                    weight is None
                    or not is_pr_eligible(item)
                    or item.reps is None
                    or item.reps <= 0
                ):
                    continue
                load = weight * machine_factor(factors, movement.exercise_id, item)
                bodyweight = (
                    bodyweights.on(workout.workout_date, item.bodyweight_kg)
                    if bodyweights
                    else item.bodyweight_kg
                )
                estimate = estimated_max(load, item.reps)
                ratio = strength_for_size(
                    load,
                    item.reps,
                    bodyweight,
                    bodyweight_exercise=body.carries_body,
                )
                if ratio is not None:
                    if current["relative"] >= 0 and ratio > current["relative"]:
                        yield RecordEvent(
                            workout, movement, item, PersonalRecordType.RELATIVE_STRENGTH
                        )
                    current["relative"] = max(current["relative"], ratio)
                elif bodyweight is None and estimate is not None:
                    if current["estimate"] >= 0 and estimate > current["estimate"]:
                        yield RecordEvent(workout, movement, item, PersonalRecordType.ESTIMATED_1RM)
                if estimate is not None:
                    current["estimate"] = max(current["estimate"], estimate)


def _pr(
    workout: TrainingWorkout,
    movement: WorkoutMovement,
    item: WorkoutSet,
    record_type: PersonalRecordType,
    value: float,
    unit: str,
    weight: float | None,
    formula: str | None = None,
) -> PersonalRecord:
    return PersonalRecord(
        user_id=workout.user_id,
        exercise_id=movement.exercise_id,
        workout_id=workout.id,
        set_id=item.id,
        achieved_date=workout.workout_date,
        record_type=record_type,
        value=value,
        unit=unit,
        normalized_weight=weight,
        formula=formula,
    )


def exercises_using_weigh_in(db: Session, user_id: str, day: date) -> set[str]:
    """The exercises whose sets are compared with a weigh-in on ``day``: those trained from that
    day until the next weigh-in (see ``BodyweightHistory.on``)."""
    dates = BodyMeasurement.measurement_date
    next_weigh_in = db.scalar(
        select(func.min(dates)).where(BodyMeasurement.user_id == user_id, dates > day)
    )
    reached = [TrainingWorkout.user_id == user_id, TrainingWorkout.workout_date >= day]
    if next_weigh_in is not None:
        reached.append(TrainingWorkout.workout_date < next_weigh_in)
    trained = select(WorkoutMovement.exercise_id).join(
        TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id
    )
    return set(db.scalars(trained.where(*reached).distinct()))


def refresh_records_after_weigh_in(db: Session, user_id: str, day: date) -> bool:
    """Bring the stored records in line with a weigh-in on ``day`` saved, changed or deleted
    (and flushed), as ``rebuild_personal_records`` would; returns whether any changed.

    Only the exercises compared with that weigh-in are replayed. That holds for every kind of
    lift, since all of them read the bodyweight of the day they were done.
    """
    exercise_ids = exercises_using_weigh_in(db, user_id, day)
    return bool(exercise_ids) and refresh_personal_records(db, user_id, exercise_ids, day)


def refresh_personal_records(
    db: Session, user_id: str, exercise_ids: Collection[str], since: date
) -> bool:
    """Make these exercises' stored records from ``since`` on what ``rebuild_personal_records``
    would store, deleting and adding only rows that differ, and return whether any did.

    Replays the exercises' history as rows (``replay_workouts``), so it is for changes that leave
    the workouts as they are, such as weigh-ins; unchanged records keep their rows.
    """
    unit = preferred_weight_unit(db, user_id)
    bodyweights = BodyweightHistory(db, user_id)
    factors = normalising_factors(db, user_id)
    wanted: Counter[tuple] = Counter()
    for event in personal_record_events(
        replay_workouts(db, user_id, date.min, exercise_ids=exercise_ids), bodyweights, factors
    ):
        achieved = event.workout.workout_date
        if achieved < since:
            continue
        reading = record_reading(event, unit, bodyweights.on(achieved, event.item.bodyweight_kg))
        wanted[
            (
                event.movement.exercise_id,
                event.workout.id,
                event.item.id,
                achieved,
                event.record_type,
                reading.value,
                reading.unit,
                reading.normalized_weight,
                reading.formula,
            )
        ] += 1
    stale = []
    for row in db.execute(
        select(
            PersonalRecord.id,
            PersonalRecord.exercise_id,
            PersonalRecord.workout_id,
            PersonalRecord.set_id,
            PersonalRecord.achieved_date,
            PersonalRecord.record_type,
            PersonalRecord.value,
            PersonalRecord.unit,
            PersonalRecord.normalized_weight,
            PersonalRecord.formula,
        ).where(
            PersonalRecord.user_id == user_id,
            PersonalRecord.exercise_id.in_(exercise_ids),
            PersonalRecord.achieved_date >= since,
        )
    ):
        key = tuple(row[1:])
        if wanted[key] > 0:
            wanted[key] -= 1
        else:
            stale.append(row.id)
    if stale:
        db.execute(
            delete(PersonalRecord).where(
                PersonalRecord.user_id == user_id, PersonalRecord.id.in_(stale)
            )
        )
    added = [
        PersonalRecord(
            user_id=user_id,
            exercise_id=exercise_id,
            workout_id=workout_id,
            set_id=set_id,
            achieved_date=achieved,
            record_type=record_type,
            value=value,
            unit=record_unit,
            normalized_weight=weight,
            formula=formula,
        )
        for (
            exercise_id,
            workout_id,
            set_id,
            achieved,
            record_type,
            value,
            record_unit,
            weight,
            formula,
        ), count in wanted.items()
        for _ in range(count)
    ]
    db.add_all(added)
    db.flush()
    return bool(stale or added)


def start_of_week(day: date, preference: str = "monday") -> date:
    wanted = {"monday": 0, "sunday": 6, "saturday": 5}.get(preference.casefold(), 0)
    return day - timedelta(days=(day.weekday() - wanted) % 7)

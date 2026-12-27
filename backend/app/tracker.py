from __future__ import annotations

import json
import uuid
from bisect import bisect_right
from collections import defaultdict
from collections.abc import Iterator, Sequence
from datetime import date, timedelta
from functools import partial
from typing import Annotated, Literal, NamedTuple

from anyio import from_thread
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import ValidationError
from sqlalchemy import Row, case, delete, func, or_, select, update
from sqlalchemy import event as sa_event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from . import friend_activity
from .account_limits import (
    CARDIO_NOT_SAVED,
    EXERCISE_NOT_CREATED,
    IMPORT_NOT_SAVED,
    PHOTO_NOT_UPLOADED,
    WORKOUT_NOT_SAVED,
    AccountLimits,
    check_account_total,
    check_workout_size,
    limit_save_rate,
    load_account_limits,
    refuse,
)
from .active_workouts import already_saved, check_repeated_finish, finish_shared_draft
from .auth import CurrentUser, as_utc, get_current_user
from .body_measurement_csv import export_body_measurements, import_body_measurements
from .body_sizes import PREFIX as BODY_SIZES_PREFIX
from .body_sizes import BodySizeLog
from .border_impact import (
    BorderImpactRead,
    border_impact,
    edit_impact,
    missing_awards,
)
from .cardio_energy import cardio_energy_periods
from .cardio_estimates import attach_body_weights
from .cardio_ocr import CardioScreenshotError, scan_cardio_screenshot
from .cardio_records import (
    CARDIO_RECORD_TYPES,
    CardioBests,
    is_cardio_record_eligible,
    pace_distances,
)
from .cardio_zones import (
    CardioPreferences,
    cardio_goal_weeks,
    cardio_preferences,
    classify_session,
    effective_zone,
)
from .client_versions import (
    ClientVersion,
    fields_unknown_to,
    preserve_day_types,
    preserve_fields,
    preserve_unknown_workout_fields,
)
from .config import Settings, get_settings
from .database import get_db
from .errors import api_error
from .exercise_aliases import canonical_exercise_name
from .exercise_merge import exercise_aliases, merge_exercise, resolve_exercise_id
from .import_memory import forget_import
from .machine_photos import canonical_photo, merge_machine_photos
from .machine_settings import MachineSettingsUpdate, settings_key
from .member_day import latest_day, member_today
from .models import (
    ActiveWorkoutSync,
    BodyMeasurement,
    BodyWeightGoal,
    CardioSession,
    Exercise,
    ExerciseKind,
    ExerciseMuscleContribution,
    ExercisePartialSetWeek,
    ImportBatch,
    MachinePhoto,
    MuscleRole,
    PersonalRecord,
    PersonalRecordType,
    SupersetGroup,
    TrainingWorkout,
    User,
    UserSetting,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutPhoto,
    WorkoutSet,
    WorkoutType,
    movement_machine_photos,
)
from .one_moment import one_moment
from .photo_storage import (
    PhotoValidationError,
    delete_machine_photo_files,
    store_machine_photo,
)
from .photo_variants import medium_copy
from .presence import after_commit_notice
from .presence import hub as presence_hub
from .processing import backfill_completed_video_links
from .profile_badges import reconcile_awards_with, reconcile_profile_awards
from .profile_borders import load_border_history
from .read_cache import conditional_read
from .relative_strength import (
    BodyweightHistory,
    body_load,
    carries_bodyweight,  # noqa: F401 (the exercise catalogue in #676 uses it here)
    estimated_max,
    relative_strength,
    strength_for_size,
)
from .repeated_exercises import entries_before, join_rules, with_exercises_once
from .tracker_csv import (
    CsvImportError,
    ImportPlan,
    exercise_snapshot,
    export_workouts,
    import_workouts,
    measurement_snapshot,
    plan_import,
    review_order,
)
from .tracker_schemas import (
    BlockHistoryBaselineRead,
    BlockStatsRead,
    BodyMeasurementCreate,
    BodyMeasurementCsvImportRead,
    BodyMeasurementRead,
    BodyWeightGoalCreate,
    BodyWeightGoalRead,
    CalendarExerciseRead,
    CalendarWorkoutRead,
    CardioBestsRead,
    CardioCaloriesUpdate,
    CardioMetricsUpdate,
    CardioOverviewRead,
    CardioScreenshotRead,
    CardioSessionCreate,
    CardioSessionRead,
    CardioWeekRead,
    CompactWorkoutSnapshotRead,
    CsvImportPreviewRead,
    CsvImportRead,
    CsvImportSessionRead,
    DashboardRead,
    DistanceTimeRead,
    ExerciseCreate,
    ExerciseFavoriteUpdate,
    ExerciseHistoryBaselineRead,
    ExerciseLatestSessionRead,
    ExerciseLibrarySummaryRead,
    ExerciseMerge,
    ExercisePartialSetsUpdate,
    ExerciseProgressRead,
    ExerciseRead,
    ExerciseTrendPointRead,
    ExerciseUpdate,
    FreshStartBaselineRead,
    HeatmapDay,
    ImportBatchRead,
    ImportUndoRead,
    ListedExerciseRead,
    MachinePhotoCaptionUpdate,
    MachinePhotoMerge,
    MachinePhotoRead,
    MachinePhotoUsageRead,
    MachineProgressPoint,
    MuscleFrequencyRead,
    MuscleSetCreditCreate,
    MuscleVolumeRead,
    PersonalRecordRead,
    ProgressPoint,
    SplitPositionRead,
    SplitPositionUpdate,
    StrengthBestRead,
    TrainingBlockSummaryRead,
    TrainingPreferencesRead,
    TrainingPreferencesUpdate,
    TrainingSplit,
    TrainingSplitRead,
    TrainingTimeRead,
    TrainingWorkoutCreate,
    TrainingWorkoutRead,
    WeeklyDayBreakdown,
    WeeklyExerciseBreakdown,
    WeeklyMuscleContributionRead,
    WeeklyMuscleSetsRead,
    WeeklySetsRead,
    WeightRepsRead,
    WorkoutCacheRevisionRead,
    WorkoutCardioMetrics,
    WorkoutHistorySummaryRead,
    WorkoutPhotoRead,
    WorkoutRecommendationRead,
    WorkoutSetRead,
    WorkoutSnapshotRead,
    WorkoutTypeColors,
    WorkoutTypeCreate,
    WorkoutTypeRead,
    WorkoutTypeUpdate,
    Zone2WeekRead,
)
from .training_blocks import TrainingBlock, block_on, fresh_start_on, training_blocks
from .training_metrics import (
    AnyWorkout,
    ReplayWorkout,
    SummaryMovement,
    SummaryWorkout,
    charted_lifts,
    estimated_one_rep_max,
    get_setting,
    is_pr_eligible,
    is_warmup,
    is_working_set,
    logged_only_cardio,
    machine_factor,
    muscle_credits,
    muscle_volume,
    personal_record_events,
    preferred_weight_unit,
    rebuild_personal_records,
    record_reading,
    refresh_records_after_weigh_in,
    replay_workouts,
    seed_muscle_mappings,
    set_setting,
    start_of_week,
    summary_workouts,
    top_set_candidates,
    working_set_rows,
    working_sets,
    workout_query,
)
from .training_split import (
    TRAINING_SPLIT_KEY,
    saved_training_split,
    shift_split,
    split_read,
    split_recommendation,
    split_routine_days,
    validate_split_types,
)
from .training_time import is_cardio_only_workout, training_time_totals
from .week_streak import week_streak
from .weight_factors import normalising_factors
from .workout_order import LAST_SAVED_FIRST, ORDER_COLUMNS, newest_first, some_oldest_first
from .workout_photos import (
    MAX_PHOTOS_PER_WORKOUT,
    delete_workout_photo_files,
    workout_photo_files,
)
from .workout_types import (
    ARCHIVED_KEY,
    DEFAULT_NAMES,
    MAX_CUSTOM_TYPES,
    archived_builtins,
    assign_workout_type,
    ensure_unique_name,
    type_colors,
    workout_type_catalog,
)

router = APIRouter(
    prefix="/api",
    tags=["workout tracking"],
    dependencies=[Depends(get_current_user), Depends(limit_save_rate)],
)
DbSession = Annotated[Session, Depends(get_db)]
SettingsDependency = Annotated[Settings, Depends(get_settings)]
EXTRA_REPS_SETTING = "extra_reps_enabled"
WORKOUT_CACHE_REVISION_KEY = "workout_cache_revision"
# Saves report the revision their data reached, and sign-in the revision it starts from, so the
# app can read its data without first asking for the revision.
WORKOUT_REVISION_HEADER = "X-Workout-Revision"
WORKOUT_TYPE_COLORS_KEY = "workout_type_colors"
DEFAULT_WORKOUT_TYPE_COLORS = WorkoutTypeColors(
    upper="#8b5cf6",
    lower="#f59e0b",
    push="#ef476f",
    pull="#3b82f6",
    full_body="#14b8a6",
    cardio="#22c55e",
    other="#94a3b8",
)


_PENDING_REVISIONS_INFO_KEY = "pending_training_revisions"


def workout_cache_revision(db: Session, user_id: str) -> str:
    return get_setting(db, user_id, WORKOUT_CACHE_REVISION_KEY, "0")


def bump_workout_cache_revision(db: Session, user_id: str) -> None:
    set_setting(db, user_id, WORKOUT_CACHE_REVISION_KEY, str(uuid.uuid4()))


@sa_event.listens_for(Session, "after_commit")
def _broadcast_training_revisions(session: Session) -> None:
    pending = session.info.pop(_PENDING_REVISIONS_INFO_KEY, None)
    if not pending:
        return
    with after_commit_notice():
        for user_id, revision in pending.items():
            presence_hub.training_revision_changed(user_id, revision)


@sa_event.listens_for(Session, "after_rollback")
def _discard_pending_training_revisions(session: Session) -> None:
    session.info.pop(_PENDING_REVISIONS_INFO_KEY, None)


def report_workout_revision(response: Response, db: Session, user_id: str) -> None:
    # Read after any save commits: later reads can only be newer than this revision.
    response.headers[WORKOUT_REVISION_HEADER] = workout_cache_revision(db, user_id)


def get_owned(db: Session, model, item_id: str, user_id: str):
    """Load a user-owned row by id; another user's row is indistinguishable from a missing one."""
    item = db.get(model, item_id)
    return item if item is not None and item.user_id == user_id else None


def lock_before_reading(db: Session) -> None:
    """Take the write lock before the first read, for a change that rebuilds the records of only
    the exercises it read. Another device could otherwise merge one of them away before this
    change is saved, and the records of the exercise its sets moved to would stay wrong. A
    check-in takes it to read its day's row, which another device may be writing."""
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")


DEFAULT_EXERCISES = (
    ("Barbell Bench Press", WorkoutCategory.PUSH, "Chest", "Barbell"),
    ("Incline Dumbbell Press", WorkoutCategory.PUSH, "Chest", "Dumbbell"),
    ("Overhead Press", WorkoutCategory.PUSH, "Shoulders", "Barbell"),
    ("Dumbbell Shoulder Press", WorkoutCategory.PUSH, "Shoulders", "Dumbbell"),
    ("Lateral Raise", WorkoutCategory.PUSH, "Shoulders", "Dumbbell"),
    ("Cable Fly", WorkoutCategory.PUSH, "Chest", "Cable"),
    ("Pec Deck", WorkoutCategory.PUSH, "Chest", "Machine"),
    ("Triceps Pushdown", WorkoutCategory.PUSH, "Triceps", "Cable"),
    (
        "Single-Arm Cable Triceps Pushdown",
        WorkoutCategory.PUSH,
        "Triceps",
        "Cable",
    ),
    ("Triceps Machine Extension", WorkoutCategory.PUSH, "Triceps", "Machine"),
    ("Dips", WorkoutCategory.PUSH, "Chest / Triceps", "Bodyweight"),
    ("Deadlift", WorkoutCategory.PULL, "Posterior chain", "Barbell"),
    ("Barbell Row", WorkoutCategory.PULL, "Mid / Upper Back", "Barbell"),
    ("Pull-up", WorkoutCategory.PULL, "Lats", "Bodyweight"),
    ("Lat Pulldown", WorkoutCategory.PULL, "Lats", "Cable"),
    ("Single-Arm Lat Pulldown (Machine)", WorkoutCategory.PULL, "Lats", "Machine"),
    ("Seated Cable Row", WorkoutCategory.PULL, "Mid / Upper Back", "Cable"),
    ("Seated Machine Row", WorkoutCategory.PULL, "Mid / Upper Back", "Machine"),
    ("Face Pull", WorkoutCategory.PULL, "Rear Delts", "Cable"),
    ("Cable Shoulder Extensions", WorkoutCategory.PULL, "Rear Delts", "Cable"),
    ("Barbell Curl", WorkoutCategory.PULL, "Biceps", "Barbell"),
    ("Machine Bicep Preacher Curl", WorkoutCategory.PULL, "Biceps", "Machine"),
    ("Single-Arm Preacher Curl", WorkoutCategory.PULL, "Biceps", "Dumbbell"),
    ("Hammer Curl", WorkoutCategory.PULL, "Biceps", "Dumbbell"),
    ("Back Squat", WorkoutCategory.LOWER, "Quads", "Barbell"),
    ("Front Squat", WorkoutCategory.LOWER, "Quads", "Barbell"),
    ("Romanian Deadlift", WorkoutCategory.LOWER, "Hamstrings", "Barbell"),
    ("Leg Press", WorkoutCategory.LOWER, "Quads", "Machine"),
    ("Single Leg Press", WorkoutCategory.LOWER, "Quads", "Machine"),
    ("Bulgarian Split Squat", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Leg Extension", WorkoutCategory.LOWER, "Quads", "Machine"),
    ("Seated Leg Curl", WorkoutCategory.LOWER, "Hamstrings", "Machine"),
    ("Lying Leg Curl", WorkoutCategory.LOWER, "Hamstrings", "Machine"),
    ("Hip Thrust", WorkoutCategory.LOWER, "Glutes", "Barbell"),
    ("Standing Calf Raise", WorkoutCategory.LOWER, "Calves", "Machine"),
    ("Back Extension Machine", WorkoutCategory.LOWER, "Lower Back", "Machine"),
    ("Seated Ab Crunch Machine", WorkoutCategory.FULL_BODY, "Core", "Machine"),
    ("Plank", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Hanging Leg Raise", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    # Equipment variants remain separate exercises, with independent history and PRs.
    ("Dumbbell Bench Press", WorkoutCategory.PUSH, "Chest", "Dumbbell"),
    ("Incline Barbell Bench Press", WorkoutCategory.PUSH, "Chest", "Barbell"),
    ("Machine Chest Press", WorkoutCategory.PUSH, "Chest", "Machine"),
    ("Smith Machine Bench Press", WorkoutCategory.PUSH, "Chest", "Smith machine"),
    ("Push-up", WorkoutCategory.PUSH, "Chest", "Bodyweight"),
    ("Dumbbell Fly", WorkoutCategory.PUSH, "Chest", "Dumbbell"),
    ("Cable Lateral Raise", WorkoutCategory.PUSH, "Shoulders", "Cable"),
    ("Machine Lateral Raise", WorkoutCategory.PUSH, "Shoulders", "Machine"),
    ("Machine Shoulder Press", WorkoutCategory.PUSH, "Shoulders", "Machine"),
    ("Smith Machine Shoulder Press", WorkoutCategory.PUSH, "Shoulders", "Smith machine"),
    ("Dumbbell Triceps Extension", WorkoutCategory.PUSH, "Triceps", "Dumbbell"),
    ("Overhead Cable Triceps Extension", WorkoutCategory.PUSH, "Triceps", "Cable"),
    ("EZ Bar Skullcrusher", WorkoutCategory.PUSH, "Triceps", "EZ bar"),
    ("Dumbbell Row", WorkoutCategory.PULL, "Mid / Upper Back", "Dumbbell"),
    ("Chest-Supported Dumbbell Row", WorkoutCategory.PULL, "Mid / Upper Back", "Dumbbell"),
    ("Single-Arm Cable Lat Pulldown", WorkoutCategory.PULL, "Lats", "Cable"),
    ("Machine Lat Pulldown", WorkoutCategory.PULL, "Lats", "Machine"),
    ("Chin-up", WorkoutCategory.PULL, "Lats", "Bodyweight"),
    ("Straight-Arm Cable Pulldown", WorkoutCategory.PULL, "Lats", "Cable"),
    ("Dumbbell Pullover", WorkoutCategory.PULL, "Lats", "Dumbbell"),
    ("Dumbbell Reverse Fly", WorkoutCategory.PULL, "Rear Delts", "Dumbbell"),
    ("Reverse Pec Deck", WorkoutCategory.PULL, "Rear Delts", "Machine"),
    ("Dumbbell Curl", WorkoutCategory.PULL, "Biceps", "Dumbbell"),
    ("Incline Dumbbell Curl", WorkoutCategory.PULL, "Biceps", "Dumbbell"),
    ("Cable Biceps Curl", WorkoutCategory.PULL, "Biceps", "Cable"),
    ("Single-Arm Cable Biceps Curl", WorkoutCategory.PULL, "Biceps", "Cable"),
    ("Cable Hammer Curl", WorkoutCategory.PULL, "Biceps", "Cable"),
    ("EZ Bar Curl", WorkoutCategory.PULL, "Biceps", "EZ bar"),
    ("EZ Bar Preacher Curl", WorkoutCategory.PULL, "Biceps", "EZ bar"),
    ("Band Biceps Curl", WorkoutCategory.PULL, "Biceps", "Resistance band"),
    ("Trap Bar Deadlift", WorkoutCategory.PULL, "Posterior chain", "Trap bar"),
    ("Dumbbell Romanian Deadlift", WorkoutCategory.LOWER, "Hamstrings", "Dumbbell"),
    ("Dumbbell Goblet Squat", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Kettlebell Goblet Squat", WorkoutCategory.LOWER, "Quads", "Kettlebell"),
    ("Bodyweight Squat", WorkoutCategory.LOWER, "Quads", "Bodyweight"),
    ("Smith Machine Squat", WorkoutCategory.LOWER, "Quads", "Smith machine"),
    ("Hack Squat", WorkoutCategory.LOWER, "Quads", "Machine"),
    ("Dumbbell Lunge", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Machine Hip Thrust", WorkoutCategory.LOWER, "Glutes", "Machine"),
    ("Cable Glute Kickback", WorkoutCategory.LOWER, "Glutes", "Cable"),
    ("Hip Abduction Machine", WorkoutCategory.LOWER, "Glutes", "Machine"),
    ("Seated Calf Raise", WorkoutCategory.LOWER, "Calves", "Machine"),
    ("Cable Crunch", WorkoutCategory.FULL_BODY, "Core", "Cable"),
    ("Crunch", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Band Row", WorkoutCategory.PULL, "Mid / Upper Back", "Resistance band"),
    # Neck work, grouped by direction: flexion (front), lateral flexion (side), extension (back).
    ("Machine Neck Flexion", WorkoutCategory.UPPER, "Neck flexors", "Machine"),
    ("Plate Neck Flexion", WorkoutCategory.UPPER, "Neck flexors", "Weight plate"),
    ("Band Neck Flexion", WorkoutCategory.UPPER, "Neck flexors", "Resistance band"),
    ("Machine Lateral Neck Flexion", WorkoutCategory.UPPER, "Lateral neck flexors", "Machine"),
    ("Plate Lateral Neck Flexion", WorkoutCategory.UPPER, "Lateral neck flexors", "Weight plate"),
    (
        "Band Lateral Neck Flexion",
        WorkoutCategory.UPPER,
        "Lateral neck flexors",
        "Resistance band",
    ),
    ("Machine Neck Extension", WorkoutCategory.UPPER, "Neck extensors", "Machine"),
    ("Plate Neck Extension", WorkoutCategory.UPPER, "Neck extensors", "Weight plate"),
    ("Band Neck Extension", WorkoutCategory.UPPER, "Neck extensors", "Resistance band"),
    # Movements the first catalogue had no version of, by the session they belong to.
    ("Decline Barbell Bench Press", WorkoutCategory.PUSH, "Chest", "Barbell"),
    ("Close-Grip Bench Press", WorkoutCategory.PUSH, "Triceps", "Barbell"),
    ("Arnold Press", WorkoutCategory.PUSH, "Shoulders", "Dumbbell"),
    ("Push Press", WorkoutCategory.PUSH, "Shoulders", "Barbell"),
    ("Landmine Press", WorkoutCategory.PUSH, "Shoulders", "Barbell"),
    ("Handstand Push-up", WorkoutCategory.PUSH, "Shoulders", "Bodyweight"),
    ("Dumbbell Front Raise", WorkoutCategory.PUSH, "Shoulders", "Dumbbell"),
    ("Barbell Upright Row", WorkoutCategory.PUSH, "Shoulders", "Barbell"),
    ("Bench Dip", WorkoutCategory.PUSH, "Triceps", "Bodyweight"),
    ("Dumbbell Triceps Kickback", WorkoutCategory.PUSH, "Triceps", "Dumbbell"),
    ("Sumo Deadlift", WorkoutCategory.PULL, "Posterior chain", "Barbell"),
    ("Rack Pull", WorkoutCategory.PULL, "Posterior chain", "Barbell"),
    ("T-Bar Row", WorkoutCategory.PULL, "Mid / Upper Back", "Machine"),
    ("Inverted Row", WorkoutCategory.PULL, "Mid / Upper Back", "Bodyweight"),
    ("Muscle-up", WorkoutCategory.PULL, "Lats", "Bodyweight"),
    ("Barbell Shrug", WorkoutCategory.PULL, "Upper traps", "Barbell"),
    ("Dumbbell Shrug", WorkoutCategory.PULL, "Upper traps", "Dumbbell"),
    ("Band Pull-Apart", WorkoutCategory.PULL, "Rear Delts", "Resistance band"),
    ("Concentration Curl", WorkoutCategory.PULL, "Biceps", "Dumbbell"),
    ("Barbell Reverse Curl", WorkoutCategory.PULL, "Forearms", "Barbell"),
    ("Dumbbell Wrist Curl", WorkoutCategory.PULL, "Forearms", "Dumbbell"),
    ("Dumbbell Reverse Wrist Curl", WorkoutCategory.PULL, "Forearms", "Dumbbell"),
    ("Farmer's Carry", WorkoutCategory.PULL, "Forearms", "Dumbbell"),
    ("Dead Hang", WorkoutCategory.PULL, "Forearms", "Bodyweight"),
    ("Step-up", WorkoutCategory.LOWER, "Quads", "Bodyweight"),
    ("Dumbbell Step-up", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Dumbbell Walking Lunge", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Dumbbell Lateral Lunge", WorkoutCategory.LOWER, "Quads", "Dumbbell"),
    ("Pistol Squat", WorkoutCategory.LOWER, "Quads", "Bodyweight"),
    ("Wall Sit", WorkoutCategory.LOWER, "Quads", "Bodyweight"),
    ("Box Jump", WorkoutCategory.LOWER, "Quads", "Bodyweight"),
    ("Sled Push", WorkoutCategory.LOWER, "Quads", "Sled"),
    ("Good Morning", WorkoutCategory.LOWER, "Hamstrings", "Barbell"),
    ("Single-Leg Dumbbell Romanian Deadlift", WorkoutCategory.LOWER, "Hamstrings", "Dumbbell"),
    ("Nordic Hamstring Curl", WorkoutCategory.LOWER, "Hamstrings", "Bodyweight"),
    ("Cable Pull-Through", WorkoutCategory.LOWER, "Glutes", "Cable"),
    ("Glute Bridge", WorkoutCategory.LOWER, "Glutes", "Bodyweight"),
    ("Hip Adduction Machine", WorkoutCategory.LOWER, "Adductors", "Machine"),
    ("Superman", WorkoutCategory.LOWER, "Lower Back", "Bodyweight"),
    ("Pallof Press", WorkoutCategory.FULL_BODY, "Core", "Cable"),
    ("Cable Woodchop", WorkoutCategory.FULL_BODY, "Core", "Cable"),
    ("Side Plank", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Russian Twist", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Ab Wheel Rollout", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Sit-up", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Bicycle Crunch", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Lying Leg Raise", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Hanging Knee Raise", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Dumbbell Side Bend", WorkoutCategory.FULL_BODY, "Core", "Dumbbell"),
    ("Dead Bug", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Bird Dog", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Mountain Climber", WorkoutCategory.FULL_BODY, "Core", "Bodyweight"),
    ("Kettlebell Swing", WorkoutCategory.FULL_BODY, "Posterior chain", "Kettlebell"),
    ("Power Clean", WorkoutCategory.FULL_BODY, "Posterior chain", "Barbell"),
    ("Snatch", WorkoutCategory.FULL_BODY, "Posterior chain", "Barbell"),
    ("Clean and Jerk", WorkoutCategory.FULL_BODY, "Full body", "Barbell"),
    ("Barbell Thruster", WorkoutCategory.FULL_BODY, "Full body", "Barbell"),
    ("Turkish Get-up", WorkoutCategory.FULL_BODY, "Full body", "Kettlebell"),
    ("Burpee", WorkoutCategory.FULL_BODY, "Full body", "Bodyweight"),
    ("Medicine Ball Slam", WorkoutCategory.FULL_BODY, "Core", "Medicine ball"),
)

DEFAULT_CARDIO = (
    ("Running", "Cardio", "Outdoor / Treadmill"),
    ("Running (Indoor)", "Cardio", "Treadmill"),
    ("Incline Treadmill Walking", "Cardio", "Treadmill"),
    ("Cycling", "Cardio", "Bike"),
    ("Cycling (Indoor)", "Cardio", "Stationary Bike"),
    ("Rowing", "Cardio", "Rowing machine"),
    ("Stair Climber", "Cardio", "Machine"),
    ("Walking", "Cardio", "Outdoor / Treadmill"),
    ("Hiking", "Cardio", "Outdoor"),
    ("Elliptical", "Cardio", "Machine"),
    ("Swimming", "Cardio", "Pool / Open water"),
    ("Ski Erg", "Cardio", "Machine"),
    ("Air Bike", "Cardio", "Stationary Bike"),
    ("Jump Rope", "Cardio", "Jump rope"),
    ("Battle Ropes", "Cardio", "Battle ropes"),
)

TRAINING_ROTATION = (
    WorkoutCategory.PUSH,
    WorkoutCategory.PULL,
    WorkoutCategory.LOWER,
    WorkoutCategory.CARDIO,
)
SESSION_MUSCLE_GROUPS = {
    WorkoutCategory.PUSH: ("Pectorals", "Front delts", "Side delts", "Triceps"),
    WorkoutCategory.PULL: ("Lats", "Mid / Upper Back", "Rear deltoids", "Biceps", "Forearms"),
    WorkoutCategory.LOWER: ("Quadriceps", "Hamstrings", "Glutes", "Calves"),
    WorkoutCategory.CARDIO: ("Cardio",),
}
SESSION_NAMES = {
    WorkoutCategory.PUSH: "Push",
    WorkoutCategory.PULL: "Pull",
    WorkoutCategory.LOWER: "Legs",
    WorkoutCategory.CARDIO: "Cardio",
}


def exercise_muscle_credits(
    exercise: Exercise, on_date: date | None = None
) -> list[tuple[str, float]]:
    if exercise.category == WorkoutCategory.CARDIO or exercise.kind == ExerciseKind.CARDIO:
        return []
    return muscle_credits(exercise, on_date=on_date)


def exercise_coverage_groups(exercise: Exercise, on_date: date | None = None) -> set[str]:
    if exercise.category == WorkoutCategory.CARDIO or exercise.kind == ExerciseKind.CARDIO:
        return {"Cardio"}
    return {group for group, _ in exercise_muscle_credits(exercise, on_date)}


# Earlier weeks of sets per muscle sent with the dashboard, so Home can step back and compare.
WEEKLY_SETS_HISTORY_WEEKS = 8


class CreditedMovement(NamedTuple):
    """An exercise in a workout with its working sets and what each is worth to each muscle."""

    workout: AnyWorkout
    movement: WorkoutMovement | SummaryMovement
    credits: list[tuple[str, float]]
    work_sets: Sequence[WorkoutSet | Row]


def credited_movements(workouts: Sequence[AnyWorkout]) -> list[CreditedMovement]:
    """The movements ``weekly_sets`` counts: those with working sets and muscle credits."""
    # An exercise's credits only depend on the day when its partial sets were switched on or off.
    credits_on: dict[tuple[Exercise, date | None], list[tuple[str, float]]] = {}
    credited = []
    for workout in workouts:
        for movement in workout.movements:
            work_sets = working_sets(movement)
            if not work_sets:
                continue
            exercise = movement.exercise
            key = (exercise, workout.workout_date if exercise.partial_set_weeks else None)
            credits = credits_on.get(key)
            if credits is None:
                credits = credits_on[key] = exercise_muscle_credits(exercise, workout.workout_date)
            if credits:
                credited.append(CreditedMovement(workout, movement, credits, work_sets))
    return credited


def weekly_sets(
    workouts: Sequence[AnyWorkout],
    today: date,
    week_start_day: str = "monday",
    weeks_ago: int = 0,
    *,
    contributions: bool = True,
    credited: list[CreditedMovement] | None = None,
) -> WeeklySetsRead:
    """Working sets per muscle for this week, or a whole week ``weeks_ago`` weeks back.

    Muscles trained in the four weeks up to the week's last counted day are listed, including
    those with no sets that week. ``credited``, when the caller asks for several weeks, is
    ``credited_movements(workouts)``, worked out once."""
    week_start = start_of_week(today, week_start_day) - timedelta(weeks=weeks_ago)
    week_end = week_start + timedelta(days=6)
    last_day = today if weeks_ago == 0 else week_end
    active_start = last_day - timedelta(days=27)
    active_groups: set[str] = set()
    raw_by_group: dict[str, float] = defaultdict(float)
    effective_by_group: dict[str, float] = defaultdict(float)
    rpes_by_group: dict[str, list[float]] = defaultdict(list)
    contributions_by_group: dict[str, list[WeeklyMuscleContributionRead]] = defaultdict(list)
    raw_sets = 0
    rated_sets = 0
    unrated_sets = 0
    low_rpe_sets = 0

    if credited is None:
        credited = credited_movements(workouts)
    for workout, movement, credits, work_sets in credited:
        if not active_start <= workout.workout_date <= last_day:
            continue
        active_groups.update(group for group, _ in credits)
        if workout.workout_date < week_start:
            continue
        if contributions:
            for group, contribution in credits:
                if contribution <= 0:
                    continue
                contributions_by_group[group].append(
                    WeeklyMuscleContributionRead(
                        workout_id=workout.id,
                        workout_name=workout.name,
                        workout_date=workout.workout_date,
                        movement_id=movement.id,
                        exercise_id=movement.exercise.id,
                        exercise_name=movement.exercise.name,
                        working_sets=len(work_sets),
                        credit_per_set=contribution,
                        set_credits=len(work_sets) * contribution,
                    )
                )
        for item in work_sets:
            raw_sets += 1
            is_effective = item.rpe is None or item.rpe >= 7
            if item.rpe is None:
                unrated_sets += 1
            else:
                rated_sets += 1
                if item.rpe < 7:
                    low_rpe_sets += 1
            for group, contribution in credits:
                raw_by_group[group] += contribution
                if is_effective:
                    effective_by_group[group] += contribution
                if item.rpe is not None:
                    rpes_by_group[group].append(item.rpe)

    muscle_groups: list[WeeklyMuscleSetsRead] = []
    for group in sorted(active_groups):
        effective = round(effective_by_group[group], 1)
        group_rpes = rpes_by_group[group]
        muscle_groups.append(
            WeeklyMuscleSetsRead(
                muscle_group=group,
                raw_sets=round(raw_by_group[group], 1),
                effective_sets=effective,
                average_rpe=(round(sum(group_rpes) / len(group_rpes), 1) if group_rpes else None),
                contributions=contributions_by_group[group],
            )
        )

    return WeeklySetsRead(
        week_start=week_start,
        week_end=week_end,
        raw_sets=raw_sets,
        effective_sets=round(sum(item.effective_sets for item in muscle_groups), 1),
        unrated_sets=unrated_sets,
        low_rpe_sets=low_rpe_sets,
        rpe_logging_percent=round(rated_sets / raw_sets * 100, 1) if raw_sets else 0.0,
        muscle_groups=muscle_groups,
    )


def workout_recommendation(
    workouts: list[TrainingWorkout],
    today: date,
    earlier_rotation: WorkoutCategory | None = None,
) -> WorkoutRecommendationRead:
    """``earlier_rotation`` is the latest rotation category older than ``workouts``, if any."""
    recent_start = today - timedelta(days=6)
    group_dates: dict[str, set[date]] = defaultdict(set)
    for workout in workouts:
        if not recent_start <= workout.workout_date <= today:
            continue
        for movement in workout.movements:
            if not working_sets(movement):
                continue
            for group in exercise_coverage_groups(movement.exercise, workout.workout_date):
                group_dates[group].add(workout.workout_date)

    last_rotation = next(
        (workout.category for workout in workouts if workout.category in TRAINING_ROTATION),
        earlier_rotation,
    )
    rotation_next = (
        WorkoutCategory.PUSH
        if last_rotation is None
        else TRAINING_ROTATION[
            (TRAINING_ROTATION.index(last_rotation) + 1) % len(TRAINING_ROTATION)
        ]
    )

    def candidate_score(category: WorkoutCategory) -> float:
        groups = SESSION_MUSCLE_GROUPS[category]
        target = 1 if category == WorkoutCategory.CARDIO else 2
        deficits = [max(0, target - len(group_dates[group])) for group in groups]
        days_since = [
            min((today - max(group_dates[group])).days, 7) if group_dates[group] else 7
            for group in groups
        ]
        coverage_need = sum(deficits) / len(groups)
        recovery_readiness = sum(days_since) / len(days_since) / 7
        rotation_bonus = 0.8 if category == rotation_next else 0
        return coverage_need * 2 + recovery_readiness + rotation_bonus

    recommended = max(TRAINING_ROTATION, key=candidate_score)
    target = 1 if recommended == WorkoutCategory.CARDIO else 2
    frequencies = [
        MuscleFrequencyRead(
            muscle_group=group,
            sessions_last_7_days=len(group_dates[group]),
            target_sessions=target,
        )
        for group in SESSION_MUSCLE_GROUPS[recommended]
    ]
    overdue = [item.muscle_group for item in frequencies if item.sessions_last_7_days < target]
    overdue_text = ", ".join(overdue[:3])
    if recommended == rotation_next:
        reason = "Next in your Push → Pull → Legs → Cardio rotation."
        if overdue_text:
            reason += f" {overdue_text} are also below their 7-day frequency target."
    else:
        reason = (
            f"{SESSION_NAMES[recommended]} moves ahead of {SESSION_NAMES[rotation_next]} because "
            f"{overdue_text or 'its muscle groups'} have the largest 7-day frequency gap."
        )
    return WorkoutRecommendationRead(
        category=recommended,
        session_name=f"{SESSION_NAMES[recommended]} workout",
        rotation_next=rotation_next,
        reason=reason,
        muscle_frequency=frequencies,
    )


def seed_default_exercises(db: Session, user_id: str) -> None:
    """Add missing default exercises and bring the others up to date, with their muscles.

    No commit: the caller saves them together with what depends on them.
    """
    existing = {
        item.name.casefold(): item
        for item in db.scalars(select(Exercise).where(Exercise.user_id == user_id))
    }
    renamed_default = False
    equipment_backfilled = False
    legacy_leg_curl = existing.get("leg curl")
    seated_leg_curl = existing.get("seated leg curl")
    if legacy_leg_curl and not legacy_leg_curl.is_custom and not seated_leg_curl:
        legacy_leg_curl.name = "Seated Leg Curl"
        existing.pop("leg curl")
        existing["seated leg curl"] = legacy_leg_curl
        renamed_default = True
    legacy_single_arm_lat_pulldown = existing.get("single-arm lat pulldown")
    machine_single_arm_lat_pulldown = existing.get("single-arm lat pulldown (machine)")
    if (
        legacy_single_arm_lat_pulldown
        and not legacy_single_arm_lat_pulldown.is_custom
        and not machine_single_arm_lat_pulldown
    ):
        legacy_single_arm_lat_pulldown.name = "Single-Arm Lat Pulldown (Machine)"
        existing.pop("single-arm lat pulldown")
        existing["single-arm lat pulldown (machine)"] = legacy_single_arm_lat_pulldown
        renamed_default = True
    defaults = (
        *(
            (name, category, ExerciseKind.STRENGTH, muscle_group, equipment)
            for name, category, muscle_group, equipment in DEFAULT_EXERCISES
        ),
        *(
            (name, WorkoutCategory.CARDIO, ExerciseKind.CARDIO, muscle_group, equipment)
            for name, muscle_group, equipment in DEFAULT_CARDIO
        ),
    )
    existing_aliases = {
        canonical_exercise_name(exercise.name).casefold(): exercise
        for exercise in existing.values()
    }
    logged_exercise_ids = set(
        db.scalars(
            select(WorkoutMovement.exercise_id)
            .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
            .where(Exercise.user_id == user_id, Exercise.is_custom.is_(True))
            .distinct()
        )
    )
    promoted_custom = False
    for name, category, kind, muscle_group, equipment in defaults:
        exercise = existing.get(name.casefold()) or existing_aliases.get(name.casefold())
        if (
            exercise
            and exercise.is_custom
            and exercise.name.casefold() == name.casefold()
            and exercise.id not in logged_exercise_ids
        ):
            # A custom exercise made before the catalogue gained the same exercise becomes the
            # official one while it has no history to keep: same row, so favourites, routines
            # and photos stay attached, and the default muscle credits replace the custom ones.
            exercise.is_custom = False
            exercise.name = name
            promoted_custom = True
        if exercise and not exercise.is_custom:
            exercise.category = category
            exercise.kind = kind
            exercise.muscle_group = muscle_group
            exercise.equipment = equipment
        elif exercise:
            # Imported/custom entries keep their identity and user choices. Only fill
            # absent equipment when an exact name or an explicit alias identifies it. Once an
            # exercise has history, Bodyweight stays unfilled: it adds the body to every logged
            # weight, which would rewrite the records (and awards) that history has earned.
            if not (exercise.equipment and exercise.equipment.strip()) and not (
                carries_bodyweight(equipment) and exercise.id in logged_exercise_ids
            ):
                exercise.equipment = equipment
                equipment_backfilled = True
        elif not exercise:
            db.add(
                Exercise(
                    user_id=user_id,
                    name=name,
                    category=category,
                    kind=kind,
                    muscle_group=muscle_group,
                    equipment=equipment,
                )
            )
    if renamed_default or equipment_backfilled or promoted_custom:
        bump_workout_cache_revision(db, user_id)
    db.flush()
    seed_muscle_mappings(db, user_id)


def workout_options():
    return (
        selectinload(TrainingWorkout.workout_type),
        selectinload(TrainingWorkout.movements)
        .selectinload(WorkoutMovement.exercise)
        .selectinload(Exercise.muscle_contributions),
        selectinload(TrainingWorkout.movements).selectinload(WorkoutMovement.sets),
        selectinload(TrainingWorkout.movements)
        .selectinload(WorkoutMovement.machine_photos)
        .selectinload(MachinePhoto.merged_photos),
        selectinload(TrainingWorkout.movements).selectinload(WorkoutMovement.superset_group),
        selectinload(TrainingWorkout.photos),
    )


def load_workout(db: Session, user_id: str, workout_id: str) -> TrainingWorkout:
    workout = db.scalar(
        select(TrainingWorkout)
        .where(TrainingWorkout.id == workout_id, TrainingWorkout.user_id == user_id)
        .options(*workout_options())
    )
    if not workout:
        raise HTTPException(status_code=404, detail="Workout was not found.")
    return workout


WORKOUT_CHANGED_ELSEWHERE = "This workout was changed on another device after you opened it here."


class WorkoutConflict(HTTPException):
    """The workout is no longer at the revision a save was based on; nothing was changed."""

    def __init__(self) -> None:
        refusal = api_error(409, "workout_conflict", WORKOUT_CHANGED_ELSEWHERE)
        super().__init__(refusal.status_code, refusal.detail)


def advance_workout_revision(
    db: Session, workout: TrainingWorkout, base_revision: int | None = None
) -> None:
    """Record a change to the workout's content by advancing its revision.

    With ``base_revision`` the change is refused (409, nothing saved) unless the workout is still
    at the revision the editor loaded. Checking and advancing is one statement, so two saves based
    on the same revision cannot both pass.
    """
    statement = (
        update(TrainingWorkout)
        .where(TrainingWorkout.id == workout.id)
        .values(revision=TrainingWorkout.revision + 1)
        .execution_options(synchronize_session=False)
    )
    if base_revision is not None:
        statement = statement.where(TrainingWorkout.revision == base_revision)
    if db.execute(statement).rowcount != 1:
        raise WorkoutConflict
    db.expire(workout, ["revision"])


# A cardio session adds these up from its finished sets, or keeps its own when they have none.
CARDIO_SET_METRICS = ("calories_kcal", "average_heart_rate_bpm")


def remember_cardio_sets(db: Session, workout: TrainingWorkout) -> None:
    """Before a save replaces the sets, note the ones each cardio session came from."""
    before = {
        movement.order_index: list(movement.sets)
        for movement in workout.movements
        if movement.exercise.kind == ExerciseKind.CARDIO
    }
    query = select(CardioSession).where(CardioSession.source_workout_id == workout.id)
    workout.cardio_sets_before = [
        (session, before[session.source_movement_index])
        for session in (db.scalars(query) if before else ())
        if session.source_movement_index in before
    ]


def clear_emptied_cardio_metrics(
    db: Session, workout: TrainingWorkout, payload: TrainingWorkoutCreate
) -> None:
    """Clear the calories and heart rate that a save emptied from the session of that exercise.

    The sync that follows adds them up again from what is left, so emptied ones stay empty. A
    number that only the session has (an imported total) stays, because the workout never showed
    it, and so does one that the app didn't send for this exercise. If it sent one for some of
    the sets only, the others keep theirs.
    """
    places = {movement.order_index: movement for movement in workout.movements}
    exercises = {movement.exercise.id: movement for movement in workout.movements}
    for session, sets_before in workout.cardio_sets_before:
        movement = places.get(session.source_movement_index)
        if movement is None or movement.exercise.id != session.source_exercise_id:
            movement = exercises.get(session.source_exercise_id)
        if movement is None or session not in db:
            continue
        sent = [item.model_fields_set for item in payload.movements[movement.order_index].sets]
        for metric in CARDIO_SET_METRICS:
            if not any(metric in fields for fields in sent) or not any(
                item.completed and getattr(item, metric) is not None for item in sets_before
            ):
                continue
            setattr(session, metric, None)
            for item, before, fields in zip(movement.sets, sets_before, sent, strict=False):
                if metric not in fields:
                    setattr(item, metric, getattr(before, metric))


def exercise_ids_in(workout: TrainingWorkout) -> set[str]:
    return {movement.exercise_id for movement in workout.movements}


def logged_cardio(payload: TrainingWorkoutCreate) -> dict[int, WorkoutCardioMetrics]:
    """The metrics of sessions sent by the cardio form, by the exercise's place in the workout."""
    return {
        index: movement.cardio_metrics
        for index, movement in enumerate(payload.movements)
        if movement.cardio_metrics is not None
    }


def replace_workout_contents(
    db: Session,
    user_id: str,
    workout: TrainingWorkout,
    payload: TrainingWorkoutCreate,
    *,
    is_new: bool = False,
) -> None:
    # New saves already have a reserved ID for retry recovery; that does not
    # make them historical workouts eligible to keep an archived type. The cardio form has no
    # type to choose, so its sessions stay cardio even when that type was removed.
    assign_workout_type(
        db, user_id, workout, payload, allow_archived=not is_new or bool(logged_cardio(payload))
    )
    workout.name = payload.name
    workout.workout_date = payload.workout_date
    workout.category = payload.category
    workout.notes = payload.notes
    workout.duration_minutes = payload.duration_minutes
    workout.start_time = payload.start_time
    workout.end_time = payload.end_time
    remember_cardio_sets(db, workout)
    workout.movements.clear()
    workout.superset_groups.clear()
    db.flush()
    # The payload's own checks have ended any superset of one exercise.
    group_keys = dict.fromkeys(item.superset_key for item in payload.movements if item.superset_key)
    groups = {
        key: SupersetGroup(order_index=index, name=f"Superset {index + 1}")
        for index, key in enumerate(group_keys)
    }
    workout.superset_groups.extend(groups.values())
    db.flush()
    for movement_index, movement_payload in enumerate(payload.movements):
        exercise = get_owned(
            db, Exercise, resolve_exercise_id(db, user_id, movement_payload.exercise_id), user_id
        )
        if not exercise:
            raise HTTPException(
                status_code=422,
                detail=f"Exercise {movement_payload.exercise_id} was not found.",
            )
        movement = WorkoutMovement(
            exercise=exercise,
            order_index=movement_index,
            notes=movement_payload.notes,
            machine_settings=[item.model_dump() for item in movement_payload.machine_settings],
            superset_group=groups.get(movement_payload.superset_key or ""),
        )
        if movement_payload.machine_photo_ids:
            photos = list(
                db.scalars(
                    select(MachinePhoto)
                    .where(
                        MachinePhoto.id.in_(movement_payload.machine_photo_ids),
                        MachinePhoto.user_id == user_id,
                    )
                    .execution_options(populate_existing=True)
                )
            )
            photos_by_id = {photo.id: canonical_photo(db, photo) for photo in photos}
            missing = [
                photo_id
                for photo_id in movement_payload.machine_photo_ids
                if photo_id not in photos_by_id
            ]
            if missing:
                raise HTTPException(status_code=422, detail="A pinned machine photo was not found.")
            if any(photo.exercise_id != exercise.id for photo in photos):
                raise HTTPException(
                    status_code=422,
                    detail="Machine photos must belong to the movement's exercise.",
                )
            movement.machine_photos = list(
                {
                    photos_by_id[photo_id].id: photos_by_id[photo_id]
                    for photo_id in movement_payload.machine_photo_ids
                }.values()
            )
        for set_index, set_payload in enumerate(movement_payload.sets):
            values = set_payload.model_dump()
            if set_payload.machine_photo_id is not None:
                photo = get_owned(db, MachinePhoto, set_payload.machine_photo_id, user_id)
                canonical = canonical_photo(db, photo) if photo else None
                if canonical is None or canonical.id not in {
                    item.id for item in movement.machine_photos
                }:
                    raise HTTPException(422, "A set's machine must be pinned to its exercise.")
                values["machine_photo_id"] = canonical.id
            elif (
                len(movement.machine_photos) == 1
                and "machine_photo_id" not in set_payload.model_fields_set
            ):
                values["machine_photo_id"] = movement.machine_photos[0].id
            movement.sets.append(WorkoutSet(order_index=set_index, **values))
        workout.movements.append(movement)


def move_cardio_sessions(
    db: Session, workout: TrainingWorkout, places: dict[int, int | None]
) -> None:
    """Take a workout's sessions along to the new places of their exercises.

    ``places`` has the new place of each exercise by the old one, or None if it is gone.
    """
    if all(old == new for old, new in places.items()):
        return
    sessions = db.scalars(
        select(CardioSession).where(CardioSession.source_workout_id == workout.id)
    )
    moved = []
    for session in sessions:
        place = places.get(session.source_movement_index)
        if place is None:
            db.delete(session)
        elif place != session.source_movement_index:
            # Off every place first, as two sessions can change places.
            session.source_movement_index = -1 - place
            moved.append(session)
    db.flush()
    for session in moved:
        session.source_movement_index = -1 - session.source_movement_index


def sync_workout_cardio_sessions(
    db: Session,
    workout: TrainingWorkout,
    *,
    existing_by_movement: dict[int | None, CardioSession] | None = None,
    personal_cardio: CardioPreferences | None = None,
    logged: dict[int, WorkoutCardioMetrics] | None = None,
) -> None:
    """Mirror completed cardio movements into the cardio-session ledger.

    ``logged`` holds the watts, METs and climb a new session starts from (see ``logged_cardio``);
    a session saved before keeps its own.
    """
    has_cardio_movement = any(
        movement.exercise.kind == ExerciseKind.CARDIO for movement in workout.movements
    )
    if existing_by_movement is not None:
        existing = existing_by_movement
        if not has_cardio_movement and not existing:
            return
    else:
        existing = {
            session.source_movement_index: session
            for session in db.scalars(
                select(CardioSession).where(CardioSession.source_workout_id == workout.id)
            )
        }
        if not has_cardio_movement and not existing:
            return
    imported_indexes: set[int] = set()
    # What was typed on each session; the workout's sets may not have it.
    saved_metrics = {
        place: {
            session.source_exercise_id: {
                "calories_kcal": session.calories_kcal,
                "average_heart_rate_bpm": session.average_heart_rate_bpm,
                "average_power_watts": session.average_power_watts,
                "average_mets": session.average_mets,
                "elevation_gain_m": session.elevation_gain_m,
            }
        }
        for place, session in existing.items()
    }
    for movement in workout.movements:
        if movement.exercise.kind != ExerciseKind.CARDIO:
            continue
        duration_seconds = sum(
            item.duration_seconds or 0
            for item in movement.sets
            if item.completed and (item.duration_seconds or 0) > 0
        )
        duration_minutes = duration_seconds // 60
        if duration_minutes < 1:
            continue
        imported_indexes.add(movement.order_index)
        manual_metrics_by_exercise = saved_metrics.get(movement.order_index, {})
        session = existing.get(movement.order_index)
        if session is None:
            session = CardioSession(
                user_id=workout.user_id,
                source_workout_id=workout.id,
                source_movement_index=movement.order_index,
            )
            db.add(session)
        session.session_date = workout.workout_date
        session.activity_type = movement.exercise.name
        session.duration_minutes = duration_minutes
        session.source_exercise_id = movement.exercise_id
        completed_sets = [item for item in movement.sets if item.completed]
        manual_metrics = manual_metrics_by_exercise.get(movement.exercise_id)
        if manual_metrics is None:
            logged_metrics = (logged or {}).get(movement.order_index)
            manual_metrics = logged_metrics.model_dump() if logged_metrics else {}
            if logged_metrics:
                session.notes = movement.notes
        calorie_sets = [item for item in completed_sets if item.calories_kcal is not None]
        heart_rate_sets = [
            item for item in completed_sets if item.average_heart_rate_bpm is not None
        ]
        heart_rate_duration = sum(item.duration_seconds or 0 for item in heart_rate_sets)
        session.calories_kcal = (
            sum(item.calories_kcal for item in calorie_sets)
            if calorie_sets
            else manual_metrics.get("calories_kcal")
        )
        session.average_heart_rate_bpm = (
            round(
                sum(
                    item.average_heart_rate_bpm * (item.duration_seconds or 0)
                    for item in heart_rate_sets
                )
                / heart_rate_duration
            )
            if heart_rate_duration > 0
            else (
                round(
                    sum(item.average_heart_rate_bpm for item in heart_rate_sets)
                    / len(heart_rate_sets)
                )
                if heart_rate_sets
                else manual_metrics.get("average_heart_rate_bpm")
            )
        )
        session.average_power_watts = manual_metrics.get("average_power_watts")
        session.average_mets = manual_metrics.get("average_mets")
        session.elevation_gain_m = manual_metrics.get("elevation_gain_m")
        distances = [item.distance_km for item in completed_sets if item.distance_km is not None]
        speed_sets = [item for item in completed_sets if item.speed_kph is not None]
        step_sets = [item for item in completed_sets if item.steps_per_minute is not None]
        incline_sets = [item for item in completed_sets if item.incline_percent is not None]
        session.distance_km = round(sum(distances), 2) if distances else None
        session.average_speed_kph = (
            round(
                sum(item.speed_kph * (item.duration_seconds or 0) for item in speed_sets)
                / sum(item.duration_seconds or 0 for item in speed_sets),
                1,
            )
            if sum(item.duration_seconds or 0 for item in speed_sets) > 0
            else (
                round(sum(item.speed_kph for item in speed_sets) / len(speed_sets), 1)
                if speed_sets
                else None
            )
        )
        session.average_steps_per_minute = (
            round(
                sum(item.steps_per_minute * (item.duration_seconds or 0) for item in step_sets)
                / sum(item.duration_seconds or 0 for item in step_sets),
                1,
            )
            if sum(item.duration_seconds or 0 for item in step_sets) > 0
            else (
                round(sum(item.steps_per_minute for item in step_sets) / len(step_sets), 1)
                if step_sets
                else None
            )
        )
        session.incline_percent = (
            round(
                sum(item.incline_percent * (item.duration_seconds or 0) for item in incline_sets)
                / sum(item.duration_seconds or 0 for item in incline_sets),
                1,
            )
            if sum(item.duration_seconds or 0 for item in incline_sets) > 0
            else (
                round(sum(item.incline_percent for item in incline_sets) / len(incline_sets), 1)
                if incline_sets
                else None
            )
        )
        session.intensity = "Imported from workout"
        classify_session(session, personal_cardio or cardio_preferences(db, workout.user_id))
        session.notes = movement.notes
    for movement_index, session in existing.items():
        if movement_index not in imported_indexes:
            db.delete(session)


def sync_all_workout_cardio_sessions(db: Session, user_id: str | None = None) -> None:
    query = select(TrainingWorkout).options(*workout_options())
    existing_query = select(CardioSession).where(CardioSession.source_workout_id.is_not(None))
    if user_id is not None:
        query = query.where(TrainingWorkout.user_id == user_id)
        existing_query = existing_query.where(CardioSession.user_id == user_id)
    workouts = list(db.scalars(query))
    existing_by_workout: dict[str, dict[int | None, CardioSession]] = defaultdict(dict)
    for session in db.scalars(existing_query):
        if session.source_workout_id is not None:
            existing_by_workout[session.source_workout_id][session.source_movement_index] = session
    cardio_prefs_by_user: dict[str, CardioPreferences] = {}
    for workout in workouts:
        prefs = None
        if workout.user_id is not None:
            prefs = cardio_prefs_by_user.get(workout.user_id)
            if prefs is None:
                prefs = cardio_preferences(db, workout.user_id)
                cardio_prefs_by_user[workout.user_id] = prefs
        sync_workout_cardio_sessions(
            db,
            workout,
            existing_by_movement=existing_by_workout.get(workout.id, {}),
            personal_cardio=prefs,
        )


HIDDEN_EXERCISES_KEY = "hidden_exercises"


def hidden_exercise_ids(db: Session, user_id: str) -> set[str]:
    """Exercises the account has hidden from its lists, stored with its other settings."""
    try:
        values = json.loads(get_setting(db, user_id, HIDDEN_EXERCISES_KEY, "[]"))
    except ValueError:
        return set()
    return (
        {value for value in values if isinstance(value, str)} if isinstance(values, list) else set()
    )


def exercise_read(db: Session, user_id: str, exercise: Exercise) -> ListedExerciseRead:
    aliases = exercise_aliases(db, user_id)
    return ListedExerciseRead.model_validate(exercise).model_copy(
        update={
            "merged_from_ids": [old for old, target in aliases.items() if target == exercise.id],
            "hidden": exercise.id in hidden_exercise_ids(db, user_id),
            "machine_factors": normalising_factors(db, user_id).get(exercise.id),
        }
    )


@router.get("/exercises", response_model=list[ListedExerciseRead])
def read_exercises(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    search: str | None = Query(default=None, max_length=100),
) -> Response:
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(db, lambda: list_exercises(db, user, search)),
    )


def list_exercises(db: Session, user: User, search: str | None) -> list[ListedExerciseRead]:
    query = (
        select(Exercise)
        .where(Exercise.user_id == user.id)
        .options(selectinload(Exercise.muscle_contributions))
        .order_by(Exercise.name)
    )
    if search:
        query = query.where(Exercise.name.ilike(f"%{search.strip()}%"))
    aliases = exercise_aliases(db, user.id)
    merged_by_target: dict[str, list[str]] = defaultdict(list)
    for old_id, target_id in aliases.items():
        merged_by_target[target_id].append(old_id)
    hidden = hidden_exercise_ids(db, user.id)
    factors = normalising_factors(db, user.id)
    return [
        ListedExerciseRead.model_validate(item).model_copy(
            update={
                "merged_from_ids": merged_by_target.get(item.id, []),
                "hidden": item.id in hidden,
                "machine_factors": factors.get(item.id),
            }
        )
        for item in db.scalars(query)
    ]


@router.get("/body-measurements", response_model=list[BodyMeasurementRead])
def read_body_measurements(
    request: Request, response: Response, db: DbSession, user: CurrentUser
) -> Response:
    return conditional_read(request, response, db, user, lambda: list_body_measurements(db, user))


def list_body_measurements(db: Session, user: User) -> list[BodyMeasurement]:
    return list(
        db.scalars(
            select(BodyMeasurement)
            .where(BodyMeasurement.user_id == user.id)
            .order_by(BodyMeasurement.measurement_date.desc())
        )
    )


@router.post("/body-measurements", response_model=BodyMeasurementRead)
def save_body_measurement(
    payload: BodyMeasurementCreate, db: DbSession, user: CurrentUser
) -> BodyMeasurement | BodyMeasurementRead:
    of_that_day = select(BodyMeasurement).where(
        BodyMeasurement.user_id == user.id,
        BodyMeasurement.measurement_date == payload.measurement_date,
    )
    measurement = db.scalar(of_that_day)
    if (
        measurement
        and not measurement.is_sample
        and (measurement.weight_kg, measurement.body_fat_pct, measurement.notes)
        == (payload.weight_kg, payload.body_fat_pct, payload.notes)
    ):
        # The app sends a check-in again when the answer to an earlier save never reached
        # it. Nothing changed, so there are no records to rebuild and no revision to bump:
        # a new revision would make every open device reload its training data.
        return measurement
    # Another device may be saving or deleting this day's check-in: wait, then read what it left.
    lock_before_reading(db)
    measurement = db.scalar(of_that_day.execution_options(populate_existing=True))
    weight_changed = True
    if measurement:
        weight_changed = measurement.is_sample or measurement.weight_kg != payload.weight_kg
        measurement.weight_kg = payload.weight_kg
        measurement.body_fat_pct = payload.body_fat_pct
        measurement.notes = payload.notes
        measurement.is_sample = False
    else:
        measurement = BodyMeasurement(user_id=user.id, **payload.model_dump())
        db.add(measurement)
    db.flush()
    if weight_changed:
        refresh_records_after_weigh_in(db, user.id, measurement.measurement_date)
    # Both apps also refresh their body check-ins when the revision moves.
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    # Once this is saved another device can delete it. Failing on that would make the app send the
    # check-in again and bring it back, so the answer is complete before the save.
    db.refresh(measurement)
    saved = BodyMeasurementRead.model_validate(measurement)
    db.commit()
    return saved


@router.get("/body-measurements/export.csv")
def export_body_measurement_csv(
    db: DbSession,
    user: CurrentUser,
    start_date: date | None = None,
    end_date: date | None = None,
) -> Response:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="Start date must not be after end date.")
    statement = (
        select(BodyMeasurement)
        .where(BodyMeasurement.user_id == user.id)
        .order_by(BodyMeasurement.measurement_date)
    )
    if start_date:
        statement = statement.where(BodyMeasurement.measurement_date >= start_date)
    if end_date:
        statement = statement.where(BodyMeasurement.measurement_date <= end_date)
    measurements = list(db.scalars(statement))
    content = export_body_measurements(measurements)
    filename = f"body-weight-{member_today().isoformat()}.csv"
    return Response(
        content=content.encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/body-measurements/import",
    response_model=BodyMeasurementCsvImportRead,
    status_code=201,
)
def import_body_measurement_csv(
    db: DbSession, user: CurrentUser, file: Annotated[UploadFile, File(...)]
) -> BodyMeasurementCsvImportRead:
    if file.content_type not in {
        None,
        "text/csv",
        "text/tab-separated-values",
        "text/plain",
        "application/vnd.ms-excel",
        "application/octet-stream",
    }:
        raise HTTPException(status_code=415, detail="Choose a CSV or tab-separated text file.")
    raw = file.file.read(5 * 1024 * 1024 + 1)
    file.file.close()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Body-weight CSV imports are limited to 5 MB.")
    try:
        summary = import_body_measurements(db, user.id, raw)
    except CsvImportError as error:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(error)) from error
    if summary.measurements_created or summary.measurements_updated:
        rebuild_personal_records(db, user.id)
        bump_workout_cache_revision(db, user.id)
    db.commit()
    return BodyMeasurementCsvImportRead(**summary.__dict__)


@router.delete("/body-measurements/{measurement_id}", status_code=204)
def delete_body_measurement(measurement_id: str, db: DbSession, user: CurrentUser) -> None:
    measurement = get_owned(db, BodyMeasurement, measurement_id, user.id)
    if not measurement:
        raise HTTPException(status_code=404, detail="Body measurement was not found.")
    day = measurement.measurement_date
    db.delete(measurement)
    db.flush()
    refresh_records_after_weigh_in(db, user.id, day)
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()


@router.post("/exercises", response_model=ListedExerciseRead, status_code=201)
def create_exercise(
    payload: ExerciseCreate, db: DbSession, user: CurrentUser, settings: SettingsDependency
) -> Exercise:
    check_account_total(
        db,
        user,
        Exercise,
        load_account_limits(db, settings).custom_exercises_per_account,
        "custom_exercises_per_account",
        EXERCISE_NOT_CREATED,
        Exercise.is_custom.is_(True),
    )
    exercise_data = payload.model_dump(exclude={"muscle_set_credit", "muscle_set_credits"})
    exercise_data["name"] = canonical_exercise_name(payload.name)
    canonical_name = exercise_data["name"].casefold()
    if any(
        canonical_exercise_name(name).casefold() == canonical_name
        for name in db.scalars(select(Exercise.name).where(Exercise.user_id == user.id))
    ):
        raise HTTPException(status_code=409, detail="An exercise with that name already exists.")
    exercise = Exercise(user_id=user.id, **exercise_data, is_custom=True)
    if payload.kind != ExerciseKind.CARDIO and payload.category != WorkoutCategory.CARDIO:
        credits = payload.muscle_set_credits or [
            MuscleSetCreditCreate(muscle_name=payload.muscle_group, sets=payload.muscle_set_credit)
        ]
        exercise.muscle_contributions = [
            ExerciseMuscleContribution(
                muscle_name=credit.muscle_name,
                role=MuscleRole.PRIMARY if credit.sets == 1 else MuscleRole.SECONDARY,
                contribution_factor=credit.sets,
            )
            for credit in credits
        ]
    try:
        db.add(exercise)
        bump_workout_cache_revision(db, user.id)
        db.commit()
        db.refresh(exercise)
        return exercise
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="An exercise with that name already exists."
        ) from error


@router.post(
    "/exercises/{exercise_id}/merge",
    response_model=ListedExerciseRead,
    dependencies=[Depends(limit_save_rate)],
)
def merge_custom_exercise(
    exercise_id: str,
    payload: ExerciseMerge,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
) -> ExerciseRead:
    target = merge_exercise(db, settings, user.id, exercise_id, payload.target_exercise_id)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(target)
    return exercise_read(db, user.id, target)


@router.patch("/exercises/{exercise_id}", response_model=ListedExerciseRead)
def update_exercise(
    exercise_id: str, payload: ExerciseUpdate, db: DbSession, user: CurrentUser
) -> ListedExerciseRead:
    """Rename or re-describe a custom exercise, or hide one from lists, keeping its history."""
    exercise = get_owned(db, Exercise, exercise_id, user.id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    described_as = (exercise.name, exercise.equipment)
    if payload.name is not None and payload.name != exercise.name:
        if not exercise.is_custom:
            raise HTTPException(status_code=422, detail="Only your own exercises can be renamed.")
        name = canonical_exercise_name(payload.name)
        if any(
            canonical_exercise_name(other).casefold() == name.casefold()
            for other in db.scalars(
                select(Exercise.name).where(Exercise.user_id == user.id, Exercise.id != exercise.id)
            )
        ):
            raise HTTPException(
                status_code=409, detail="An exercise with that name already exists."
            )
        exercise.name = name
    changes_equipment = "equipment" in payload.model_fields_set
    if changes_equipment or payload.muscle_set_credits is not None:
        if not exercise.is_custom:
            raise HTTPException(status_code=422, detail="Only your own exercises can be changed.")
        if changes_equipment:
            exercise.equipment = payload.equipment
        if payload.muscle_set_credits is not None:
            if exercise.kind == ExerciseKind.CARDIO or exercise.category == WorkoutCategory.CARDIO:
                raise HTTPException(
                    status_code=422, detail="Cardio exercises have no muscle credits."
                )
            # History is credited from the exercise's current muscles, so past weeks follow.
            exercise.muscle_contributions.clear()
            db.flush()
            exercise.muscle_contributions = [
                ExerciseMuscleContribution(
                    muscle_name=credit.muscle_name,
                    role=MuscleRole.PRIMARY if credit.sets == 1 else MuscleRole.SECONDARY,
                    contribution_factor=credit.sets,
                )
                for credit in payload.muscle_set_credits
            ]
            exercise.muscle_group = payload.muscle_set_credits[0].muscle_name
    if payload.hidden is not None:
        hidden = hidden_exercise_ids(db, user.id)
        hidden = hidden | {exercise.id} if payload.hidden else hidden - {exercise.id}
        set_setting(db, user.id, HIDDEN_EXERCISES_KEY, json.dumps(sorted(hidden)))
    if payload.extra_reps_enabled is not None:
        if payload.extra_reps_enabled and exercise.kind == ExerciseKind.CARDIO:
            raise HTTPException(status_code=422, detail="Cardio exercises have no reps to track.")
        # Sets keep the partial and assisted reps they already have when this is turned off.
        exercise.extra_reps_enabled = payload.extra_reps_enabled
    if (exercise.name, exercise.equipment) != described_as:
        # Records read the equipment (bodyweight lifts) and name (run distances); cardio
        # sessions mirrored from workouts carry the name.
        sync_all_workout_cardio_sessions(db, user.id)
        rebuild_personal_records(db, user.id)
    bump_workout_cache_revision(db, user.id)
    try:
        reconcile_profile_awards(db, user)
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="An exercise with that name already exists."
        ) from error
    db.refresh(exercise)
    return exercise_read(db, user.id, exercise)


@router.patch("/exercises/{exercise_id}/favorite", response_model=ListedExerciseRead)
def update_exercise_favorite(
    exercise_id: str, payload: ExerciseFavoriteUpdate, db: DbSession, user: CurrentUser
) -> ListedExerciseRead:
    exercise = get_owned(db, Exercise, exercise_id, user.id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    exercise.is_favorite = payload.is_favorite
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(exercise)
    return exercise_read(db, user.id, exercise)


@router.patch("/exercises/{exercise_id}/partial-sets", response_model=ListedExerciseRead)
def update_exercise_partial_sets(
    exercise_id: str, payload: ExercisePartialSetsUpdate, db: DbSession, user: CurrentUser
) -> ListedExerciseRead:
    exercise = get_owned(db, Exercise, exercise_id, user.id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    week_day = training_preferences(db, user.id).week_start
    week_start = start_of_week(payload.week_start or member_today(), week_day)
    if week_start > start_of_week(member_today(), week_day):
        raise HTTPException(status_code=422, detail="Choose this week or an earlier week.")
    entry = db.get(ExercisePartialSetWeek, (exercise.id, week_start))
    if entry:
        entry.enabled = payload.partial_sets_enabled
    else:
        db.add(
            ExercisePartialSetWeek(
                exercise_id=exercise.id, week_start=week_start, enabled=payload.partial_sets_enabled
            )
        )
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(exercise)
    db.expire(exercise, ["partial_set_weeks"])
    return exercise_read(db, user.id, exercise)


def machine_photo_usage(
    db: Session, user_id: str, photos: list[MachinePhoto]
) -> list[MachinePhotoUsageRead]:
    """Attach each photo's saved-workout count and most recent workout date."""
    usage: dict[str, tuple[int, date | None]] = {}
    if photos:
        rows = db.execute(
            select(
                movement_machine_photos.c.machine_photo_id,
                func.count(func.distinct(TrainingWorkout.id)),
                func.max(TrainingWorkout.workout_date),
            )
            .select_from(movement_machine_photos)
            .join(WorkoutMovement, WorkoutMovement.id == movement_machine_photos.c.movement_id)
            .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
            .where(
                movement_machine_photos.c.machine_photo_id.in_([photo.id for photo in photos]),
                TrainingWorkout.user_id == user_id,
            )
            .group_by(movement_machine_photos.c.machine_photo_id)
        )
        usage = {photo_id: (count, last_used) for photo_id, count, last_used in rows}
    machines = []
    for photo in photos:
        workout_count, last_used_date = usage.get(photo.id, (0, None))
        machines.append(
            MachinePhotoUsageRead(
                **MachinePhotoRead.model_validate(photo).model_dump(),
                exercise_name=photo.exercise.name,
                workout_count=workout_count,
                last_used_date=last_used_date,
            )
        )
    return machines


@router.get("/machine-photos", response_model=list[MachinePhotoUsageRead])
def list_all_machine_photos(db: DbSession, user: CurrentUser) -> list[MachinePhotoUsageRead]:
    """Every saved machine, most recently used first, so History can filter by one."""
    photos = list(
        db.scalars(
            select(MachinePhoto)
            .where(MachinePhoto.user_id == user.id, MachinePhoto.merged_into_id.is_(None))
            .options(selectinload(MachinePhoto.exercise), selectinload(MachinePhoto.merged_photos))
            .order_by(MachinePhoto.created_at.desc())
        )
    )
    machines = machine_photo_usage(db, user.id, photos)
    # Stable sorts: unused machines stay newest-first after the used ones.
    machines.sort(key=lambda item: item.last_used_date or date.min, reverse=True)
    return machines


@router.get("/machine-photos/{photo_id}/workouts", response_model=list[TrainingWorkoutRead])
def list_machine_photo_workouts(
    photo_id: str, db: DbSession, user: CurrentUser
) -> list[TrainingWorkout]:
    """Saved workouts where this machine was pinned, newest first."""
    return one_moment(db, lambda: machine_photo_workouts(photo_id, db, user))


def machine_photo_workouts(photo_id: str, db: Session, user: User) -> list[TrainingWorkout]:
    photo = get_owned(db, MachinePhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Machine photo was not found.")
    photo_id = canonical_photo(db, photo).id
    pinned_workout_ids = (
        select(WorkoutMovement.workout_id)
        .join(
            movement_machine_photos,
            movement_machine_photos.c.movement_id == WorkoutMovement.id,
        )
        .where(movement_machine_photos.c.machine_photo_id == photo_id)
    )
    workouts = some_oldest_first(
        db,
        db.scalars(
            select(TrainingWorkout)
            .where(TrainingWorkout.user_id == user.id, TrainingWorkout.id.in_(pinned_workout_ids))
            .options(*workout_options())
        ),
    )
    return with_trained_with(db, user, workouts[::-1])


@router.get("/exercises/{exercise_id}/machine-photos", response_model=list[MachinePhotoUsageRead])
def list_machine_photos(
    exercise_id: str, db: DbSession, user: CurrentUser
) -> list[MachinePhotoUsageRead]:
    if not get_owned(db, Exercise, exercise_id, user.id):
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    photos = list(
        db.scalars(
            select(MachinePhoto)
            .where(
                MachinePhoto.exercise_id == exercise_id,
                MachinePhoto.user_id == user.id,
                MachinePhoto.merged_into_id.is_(None),
            )
            .options(selectinload(MachinePhoto.exercise), selectinload(MachinePhoto.merged_photos))
            .order_by(MachinePhoto.created_at.desc())
        )
    )
    return machine_photo_usage(db, user.id, photos)


@router.get(
    "/exercises/{exercise_id}/machine-photos/last-used",
    response_model=list[MachinePhotoRead],
)
def last_used_machine_photos(
    exercise_id: str, db: DbSession, user: CurrentUser
) -> list[MachinePhoto]:
    if not get_owned(db, Exercise, exercise_id, user.id):
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    sessions = {
        row.id: row
        for row in db.execute(
            select(*ORDER_COLUMNS, WorkoutMovement.id.label("movement_id"))
            .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
            .join(
                movement_machine_photos,
                movement_machine_photos.c.movement_id == WorkoutMovement.id,
            )
            .where(WorkoutMovement.exercise_id == exercise_id, TrainingWorkout.user_id == user.id)
        )
    }
    if not sessions:
        return []
    last = some_oldest_first(db, sessions.values())[-1]
    return list(
        db.scalars(
            select(MachinePhoto)
            .join(
                movement_machine_photos,
                movement_machine_photos.c.machine_photo_id == MachinePhoto.id,
            )
            .where(
                movement_machine_photos.c.movement_id == last.movement_id,
                MachinePhoto.user_id == user.id,
            )
            .order_by(MachinePhoto.created_at)
        )
    )


@router.post(
    "/exercises/{exercise_id}/machine-photos",
    response_model=MachinePhotoRead,
    status_code=201,
)
def upload_machine_photo(
    exercise_id: str,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    file: Annotated[UploadFile, File(...)],
    caption: Annotated[str, Form(min_length=1, max_length=160)],
    machine_settings: Annotated[str, Form()] = '{"settings":[]}',
) -> MachinePhoto:
    if not get_owned(db, Exercise, exercise_id, user.id):
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    cleaned_caption = caption.strip()
    if not cleaned_caption:
        raise HTTPException(status_code=422, detail="Enter a machine name.")
    try:
        machine_values = MachineSettingsUpdate.model_validate_json(machine_settings)
    except ValidationError as error:
        raise HTTPException(
            status_code=422, detail="Enter a name and numeric value for each setting."
        ) from error
    limits = load_account_limits(db, settings)
    check_account_total(
        db, user, MachinePhoto, limits.photos_per_account, "photos_per_account", PHOTO_NOT_UPLOADED
    )
    try:
        # This handler waits for the database, so it keeps to a worker thread.
        stored = from_thread.run(
            partial(
                store_machine_photo,
                upload=file,
                settings=settings,
                max_bytes=limits.photo_upload_megabytes * 1024 * 1024,
            )
        )
    except PhotoValidationError as error:
        raise api_error(error.status_code, error.code, error.message) from error

    photo = MachinePhoto(
        user_id=user.id,
        exercise_id=exercise_id,
        caption=cleaned_caption,
        original_filename=stored.original_filename,
        full_filename=stored.full_filename,
        thumbnail_filename=stored.thumbnail_filename,
        media_type="image/webp",
        file_size=stored.file_size,
        width=stored.width,
        height=stored.height,
    )
    try:
        db.add(photo)
        db.flush()
        set_setting(
            db,
            user.id,
            settings_key(db, user.id, exercise_id, photo.id),
            machine_values.model_dump_json(),
        )
        bump_workout_cache_revision(db, user.id)
        db.commit()
        db.refresh(photo)
        return photo
    except Exception:
        db.rollback()
        delete_machine_photo_files(settings, stored.full_filename, stored.thumbnail_filename)
        raise


@router.post(
    "/exercises/{exercise_id}/machine-photos/merge",
    response_model=MachinePhotoUsageRead,
    dependencies=[Depends(limit_save_rate)],
)
def merge_saved_machine_photos(
    exercise_id: str, payload: MachinePhotoMerge, db: DbSession, user: CurrentUser
) -> MachinePhotoUsageRead:
    lock_before_reading(db)
    if not get_owned(db, Exercise, exercise_id, user.id):
        raise HTTPException(404, "Exercise was not found.")
    normalised = exercise_id in normalising_factors(db, user.id)
    photo = merge_machine_photos(
        db, user.id, exercise_id, payload.photo_ids, payload.keep_photo_id, payload.caption
    )
    # Records compare normalised machines in the reference machine's weights.
    if normalised:
        rebuild_personal_records(db, user.id, {exercise_id})
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return machine_photo_usage(db, user.id, [photo])[0]


@router.patch("/machine-photos/{photo_id}", response_model=MachinePhotoRead)
def update_machine_photo_caption(
    photo_id: str, payload: MachinePhotoCaptionUpdate, db: DbSession, user: CurrentUser
) -> MachinePhoto:
    photo = get_owned(db, MachinePhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Machine photo was not found.")
    photo = canonical_photo(db, photo)
    photo.caption = payload.caption
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(photo)
    return photo


@router.get("/machine-photos/{photo_id}/image")
def get_machine_photo_image(
    photo_id: str,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    variant: str = Query(default="full", pattern="^(thumbnail|medium|full)$"),
) -> FileResponse:
    photo = get_owned(db, MachinePhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Machine photo was not found.")
    filename = photo.thumbnail_filename if variant == "thumbnail" else photo.full_filename
    root = settings.machine_photos_dir.resolve()
    path = (root / filename).resolve()
    if root not in path.parents or not path.is_file():
        raise HTTPException(status_code=404, detail="Machine photo file was not found.")
    if variant == "medium":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = medium_copy(path)
    return FileResponse(
        path,
        media_type=photo.media_type,
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


@router.delete("/machine-photos/{photo_id}", status_code=204)
def delete_machine_photo(
    photo_id: str,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    detach_from_workouts: bool = False,
) -> None:
    lock_before_reading(db)
    photo = get_owned(db, MachinePhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Machine photo was not found.")
    if photo.merged_into_id is not None:
        raise HTTPException(
            409, "This photo belongs to a merged machine. Delete the machine instead."
        )
    images = photo.images
    image_ids = [image.id for image in images]
    reference = db.scalar(
        select(movement_machine_photos.c.movement_id)
        .where(movement_machine_photos.c.machine_photo_id.in_(image_ids))
        .limit(1)
    )
    if reference and not detach_from_workouts:
        raise HTTPException(
            status_code=409,
            detail="Remove this photo from its workouts before deleting it.",
        )
    if reference:
        db.execute(
            delete(movement_machine_photos).where(
                movement_machine_photos.c.machine_photo_id.in_(image_ids)
            )
        )
    files = [(image.full_filename, image.thumbnail_filename) for image in images]
    # Records compare normalised machines in the reference machine's weights. Deleting the
    # reference machine ends that for the others, even when no workout uses it itself.
    normalised = photo.exercise_id in normalising_factors(db, user.id)
    db.delete(photo)
    if normalised:
        rebuild_personal_records(db, user.id, {photo.exercise_id})
    bump_workout_cache_revision(db, user.id)
    db.commit()
    for full_filename, thumbnail_filename in files:
        delete_machine_photo_files(settings, full_filename, thumbnail_filename)


@router.post("/workouts/{workout_id}/photos", response_model=WorkoutPhotoRead, status_code=201)
def upload_workout_photo(
    workout_id: str,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    file: Annotated[UploadFile, File(...)],
) -> WorkoutPhoto:
    """Add a photo of the whole session. Friends who can see the workout see it too."""
    workout = get_owned(db, TrainingWorkout, workout_id, user.id)
    if not workout:
        raise HTTPException(status_code=404, detail="Workout was not found.")
    if len(workout.photos) >= MAX_PHOTOS_PER_WORKOUT:
        raise api_error(
            422,
            "too_many_workout_photos",
            f"A workout can have up to {MAX_PHOTOS_PER_WORKOUT} photos.",
        )
    limits = load_account_limits(db, settings)
    check_account_total(
        db,
        user,
        WorkoutPhoto,
        limits.workout_photos_per_account,
        "workout_photos_per_account",
        PHOTO_NOT_UPLOADED,
    )
    try:
        # This handler waits for the database, so it keeps to a worker thread.
        stored = from_thread.run(
            partial(
                store_machine_photo,
                upload=file,
                settings=settings,
                max_bytes=limits.photo_upload_megabytes * 1024 * 1024,
            )
        )
    except PhotoValidationError as error:
        raise api_error(error.status_code, error.code, error.message) from error

    photo = WorkoutPhoto(
        user_id=user.id,
        workout_id=workout.id,
        original_filename=stored.original_filename,
        full_filename=stored.full_filename,
        thumbnail_filename=stored.thumbnail_filename,
        media_type="image/webp",
        file_size=stored.file_size,
        width=stored.width,
        height=stored.height,
    )
    try:
        db.add(photo)
        # Other devices reload the workout; its own revision is for edits to what was logged.
        bump_workout_cache_revision(db, user.id)
        db.commit()
        db.refresh(photo)
        return photo
    except Exception:
        db.rollback()
        delete_machine_photo_files(settings, stored.full_filename, stored.thumbnail_filename)
        raise


@router.get("/workout-photos/{photo_id}/image")
def get_workout_photo_image(
    photo_id: str,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    variant: str = Query(default="full", pattern="^(thumbnail|medium|full)$"),
) -> FileResponse:
    photo = get_owned(db, WorkoutPhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Workout photo was not found.")
    filename = photo.thumbnail_filename if variant == "thumbnail" else photo.full_filename
    root = settings.machine_photos_dir.resolve()
    path = (root / filename).resolve()
    if root not in path.parents or not path.is_file():
        raise HTTPException(status_code=404, detail="Workout photo file was not found.")
    if variant == "medium":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = medium_copy(path)
    return FileResponse(
        path,
        media_type=photo.media_type,
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


@router.delete("/workout-photos/{photo_id}", status_code=204)
def delete_workout_photo(
    photo_id: str, db: DbSession, user: CurrentUser, settings: SettingsDependency
) -> None:
    photo = get_owned(db, WorkoutPhoto, photo_id, user.id)
    if not photo:
        raise HTTPException(status_code=404, detail="Workout photo was not found.")
    files = [(photo.full_filename, photo.thumbnail_filename)]
    db.delete(photo)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    delete_workout_photo_files(settings, files)


def extra_reps_enabled(db: Session, user_id: str) -> bool:
    """Whether the logger offers partial and assisted reps on every strength exercise.

    Releases up to 1.4 switched them on one exercise at a time. Until the account saves the
    setting, an account that switched them on for any exercise has them on.
    """
    saved = get_setting(db, user_id, EXTRA_REPS_SETTING, "")
    if saved:
        return saved == "1"
    return (
        db.scalar(
            select(Exercise.id)
            .where(Exercise.user_id == user_id, Exercise.extra_reps_enabled.is_(True))
            .limit(1)
        )
        is not None
    )


def training_preferences(db: Session, user_id: str) -> TrainingPreferencesRead:
    unit = preferred_weight_unit(db, user_id)
    week_start_value = get_setting(db, user_id, "week_start", "monday")
    if week_start_value not in {"monday", "sunday", "saturday"}:
        week_start_value = "monday"
    try:
        zone2_goal = max(1, int(get_setting(db, user_id, "zone2_goal_minutes", "150")))
    except ValueError:
        zone2_goal = 150
    if get_setting(db, user_id, "cardio_preferences", ""):
        zone2_goal = next(
            (goal.minutes for goal in cardio_preferences(db, user_id).goals if goal.zone == 2),
            150,
        )
    try:
        muscle_set_goal = int(get_setting(db, user_id, "weekly_muscle_set_goal", "10"))
        if not 1 <= muscle_set_goal <= 1000:
            muscle_set_goal = 10
    except ValueError:
        muscle_set_goal = 10
    try:
        muscle_set_goals = (
            TrainingPreferencesUpdate(
                preferred_weight_unit=unit,
                week_start=week_start_value,
                zone2_goal_minutes=zone2_goal,
                weekly_muscle_set_goals=json.loads(
                    get_setting(db, user_id, "weekly_muscle_set_goals", "{}")
                ),
            ).weekly_muscle_set_goals
            or {}
        )
    except (ValueError, TypeError):
        muscle_set_goals = {}
    try:
        default_rest: int | None = int(get_setting(db, user_id, "default_rest_seconds", ""))
        if not 1 <= default_rest <= 7_200:
            default_rest = None
    except ValueError:
        default_rest = None
    return TrainingPreferencesRead(
        extra_reps_enabled=extra_reps_enabled(db, user_id),
        preferred_weight_unit=unit,
        week_start=week_start_value,
        zone2_goal_minutes=zone2_goal,
        weekly_muscle_set_goal=muscle_set_goal,
        weekly_muscle_set_goals=muscle_set_goals,
        default_rest_seconds=default_rest,
    )


def zone2_week(
    sessions: list[CardioSession],
    week: date,
    goal: int,
    preferences: CardioPreferences,
) -> Zone2WeekRead:
    end = week + timedelta(days=6)
    session_minutes = sum(
        item.duration_minutes
        for item in sessions
        if effective_zone(item, preferences) == 2
        and week <= item.session_date <= min(end, member_today())
    )
    completed = session_minutes
    return Zone2WeekRead(
        week_start=week,
        week_end=end,
        goal_minutes=goal,
        completed_minutes=completed,
        remaining_minutes=max(0, goal - completed),
        percentage=round(min(completed / goal * 100, 100), 1) if goal else 0,
        complete=goal > 0 and completed >= goal,
    )


@router.get("/training-preferences", response_model=TrainingPreferencesRead)
def get_training_preferences(db: DbSession, user: CurrentUser) -> TrainingPreferencesRead:
    return training_preferences(db, user.id)


@router.get("/body-sizes", response_model=list[BodySizeLog])
def list_body_sizes(db: DbSession, user: CurrentUser) -> list[BodySizeLog]:
    rows = db.scalars(
        select(UserSetting)
        .where(UserSetting.user_id == user.id, UserSetting.key.startswith(BODY_SIZES_PREFIX))
        .order_by(UserSetting.key.desc())
    )
    return [BodySizeLog.model_validate_json(row.value) for row in rows]


@router.put("/body-sizes", response_model=BodySizeLog)
def save_body_sizes(payload: BodySizeLog, db: DbSession, user: CurrentUser) -> BodySizeLog:
    set_setting(
        db,
        user.id,
        BODY_SIZES_PREFIX + payload.measurement_date.isoformat(),
        payload.model_dump_json(),
    )
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return payload


@router.delete("/body-sizes/{measurement_date}", status_code=204)
def delete_body_sizes(measurement_date: date, db: DbSession, user: CurrentUser) -> Response:
    row = db.get(UserSetting, (user.id, BODY_SIZES_PREFIX + measurement_date.isoformat()))
    if row is None:
        raise api_error(404, "not_found", "Body measurements not found.")
    db.delete(row)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return Response(status_code=204)


@router.get("/training-split", response_model=TrainingSplitRead | None)
def get_training_split(
    db: DbSession, user: CurrentUser, on_date: date | None = None
) -> TrainingSplitRead | None:
    return split_read(db, user.id, saved_training_split(db, user.id), on_date or member_today())


@router.put("/training-split", response_model=TrainingSplitRead)
def update_training_split(
    payload: TrainingSplit,
    db: DbSession,
    user: CurrentUser,
    on_date: date | None = None,
    client_version: ClientVersion = None,
) -> TrainingSplitRead:
    stored = saved_training_split(db, user.id)
    if stored is not None:
        preserve_day_types(payload.steps, stored.steps, client_version)
    validate_split_types(db, user.id, payload)
    # Editing the schedule directly returns it to history-based workout suggestions.
    payload.routine_id = None
    set_setting(db, user.id, TRAINING_SPLIT_KEY, payload.model_dump_json())
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return split_read(db, user.id, payload, on_date or member_today())


@router.put("/training-split/position", response_model=SplitPositionRead)
def update_training_split_position(
    payload: SplitPositionUpdate,
    db: DbSession,
    user: CurrentUser,
    response: Response,
    on_date: date | None = None,
) -> SplitPositionRead:
    """Move the active split to another day: Skip on Up next, or its Undo."""
    today = on_date or member_today()
    split = shift_split(db, user.id, payload.step, today)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    report_workout_revision(response, db, user.id)
    return SplitPositionRead(
        **split_read(db, user.id, split, today).model_dump(),
        recommendation=split_recommendation(db, user.id, today, split=split),
    )


@router.get("/workout-type-colors", response_model=WorkoutTypeColors)
def get_workout_type_colors(db: DbSession, user: CurrentUser) -> WorkoutTypeColors:
    stored = get_setting(db, user.id, WORKOUT_TYPE_COLORS_KEY, "")
    if stored:
        try:
            return WorkoutTypeColors.model_validate_json(stored)
        except ValueError:
            pass
    return DEFAULT_WORKOUT_TYPE_COLORS


@router.put("/workout-type-colors", response_model=WorkoutTypeColors)
def update_workout_type_colors(
    payload: WorkoutTypeColors, db: DbSession, user: CurrentUser
) -> WorkoutTypeColors:
    set_setting(db, user.id, WORKOUT_TYPE_COLORS_KEY, payload.model_dump_json())
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return payload


@router.get("/workout-types", response_model=list[WorkoutTypeRead])
def list_workout_types(db: DbSession, user: CurrentUser) -> list[WorkoutTypeRead]:
    return workout_type_catalog(db, user.id)


@router.post("/workout-types", response_model=WorkoutTypeRead, status_code=201)
def create_workout_type(
    payload: WorkoutTypeCreate, db: DbSession, user: CurrentUser
) -> WorkoutType:
    ensure_unique_name(db, user.id, payload.name)
    count = db.scalar(select(func.count(WorkoutType.id)).where(WorkoutType.user_id == user.id)) or 0
    if count >= MAX_CUSTOM_TYPES:
        raise HTTPException(422, f"You can save up to {MAX_CUSTOM_TYPES} custom workout types.")
    item = WorkoutType(user_id=user.id, name=payload.name, color=payload.color)
    db.add(item)
    bump_workout_cache_revision(db, user.id)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "A workout type with this name already exists.") from error
    return item


def edit_workout_type(
    type_id: str, payload: WorkoutTypeUpdate, db: Session, user_id: str
) -> WorkoutTypeRead:
    if type_id in DEFAULT_NAMES:
        if payload.name is not None and payload.name != DEFAULT_NAMES[type_id]:
            raise HTTPException(422, "Built-in workout type names cannot be changed.")
        if payload.color is not None:
            colors = type_colors(db, user_id)
            updated = WorkoutTypeColors.model_validate(
                {**colors.model_dump(), type_id: payload.color}
            )
            set_setting(db, user_id, WORKOUT_TYPE_COLORS_KEY, updated.model_dump_json())
        if payload.archived is not None:
            archived = archived_builtins(db, user_id)
            if payload.archived:
                archived.add(type_id)
            else:
                archived.discard(type_id)
            set_setting(db, user_id, ARCHIVED_KEY, json.dumps(sorted(archived)))
    else:
        item = get_owned(db, WorkoutType, type_id, user_id)
        if item is None:
            raise HTTPException(404, "Workout type was not found.")
        if payload.name is not None:
            ensure_unique_name(db, user_id, payload.name, excluding=type_id)
            item.name = payload.name
        if payload.color is not None:
            item.color = payload.color
        if payload.archived is not None:
            item.archived = payload.archived
    bump_workout_cache_revision(db, user_id)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "A workout type with this name already exists.") from error
    return next(item for item in workout_type_catalog(db, user_id) if item.id == type_id)


@router.patch("/workout-types/{type_id}", response_model=WorkoutTypeRead)
def update_workout_type(
    type_id: str, payload: WorkoutTypeUpdate, db: DbSession, user: CurrentUser
) -> WorkoutTypeRead:
    return edit_workout_type(type_id, payload, db, user.id)


@router.delete("/workout-types/{type_id}", status_code=204)
def remove_workout_type(type_id: str, db: DbSession, user: CurrentUser) -> None:
    edit_workout_type(type_id, WorkoutTypeUpdate(archived=True), db, user.id)


@router.put("/training-preferences", response_model=TrainingPreferencesRead)
def update_training_preferences(
    payload: TrainingPreferencesUpdate, db: DbSession, user: CurrentUser
) -> TrainingPreferencesRead:
    previous_unit = preferred_weight_unit(db, user.id)
    set_setting(db, user.id, "preferred_weight_unit", payload.preferred_weight_unit)
    # Keep the achievement calendar once training exists, including the weekly late-entry cap.
    previous = get_setting(db, user.id, "week_start", "monday")
    if payload.week_start != previous and not get_setting(
        db, user.id, "achievement_week_start", ""
    ):
        if any(
            db.scalar(select(model.id).where(model.user_id == user.id).limit(1))
            for model in (TrainingWorkout, CardioSession, BodyMeasurement)
        ):
            set_setting(db, user.id, "achievement_week_start", previous)
    set_setting(db, user.id, "week_start", payload.week_start)
    set_setting(db, user.id, "zone2_goal_minutes", str(payload.zone2_goal_minutes))
    if payload.weekly_muscle_set_goal is not None:
        set_setting(db, user.id, "weekly_muscle_set_goal", str(payload.weekly_muscle_set_goal))
    if payload.weekly_muscle_set_goals is not None:
        set_setting(
            db, user.id, "weekly_muscle_set_goals", json.dumps(payload.weekly_muscle_set_goals)
        )
    if "default_rest_seconds" in payload.model_fields_set:
        rest = payload.default_rest_seconds
        set_setting(db, user.id, "default_rest_seconds", "" if rest is None else str(rest))
    if payload.extra_reps_enabled is not None:
        set_setting(db, user.id, EXTRA_REPS_SETTING, "1" if payload.extra_reps_enabled else "0")
    db.flush()
    if payload.preferred_weight_unit != previous_unit:
        rebuild_personal_records(db, user.id)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return training_preferences(db, user.id)


@router.get("/cardio-preferences", response_model=CardioPreferences)
def get_cardio_preferences(db: DbSession, user: CurrentUser) -> CardioPreferences:
    return cardio_preferences(db, user.id)


@router.put("/cardio-preferences", response_model=CardioPreferences)
def update_cardio_preferences(
    payload: CardioPreferences, db: DbSession, user: CurrentUser
) -> CardioPreferences:
    set_setting(db, user.id, "cardio_preferences", payload.model_dump_json())
    zone2_goal = next((goal.minutes for goal in payload.goals if goal.zone == 2), 150)
    set_setting(db, user.id, "zone2_goal_minutes", str(zone2_goal))
    for session in db.scalars(select(CardioSession).where(CardioSession.user_id == user.id)):
        classify_session(session, payload)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    return payload


@router.get("/cardio", response_model=CardioOverviewRead)
def read_cardio_overview(
    request: Request, response: Response, db: DbSession, user: CurrentUser
) -> Response:
    # Counts weeks and periods from the member's today, which is in the key.
    return conditional_read(request, response, db, user, lambda: cardio_overview(db, user))


def cardio_overview(db: Session, user: User) -> CardioOverviewRead:
    preferences = training_preferences(db, user.id)
    sessions = list(
        db.scalars(
            select(CardioSession)
            .where(CardioSession.user_id == user.id)
            .options(
                selectinload(CardioSession.source_workout)
                .selectinload(TrainingWorkout.movements)
                .selectinload(WorkoutMovement.exercise)
            )
            .order_by(CardioSession.session_date.desc())
        )
    )
    current_start = start_of_week(member_today(), preferences.week_start)
    personal = cardio_preferences(db, user.id)
    for session in sessions:
        classify_session(session, personal)
    attach_body_weights(db, user.id, sessions)
    return CardioOverviewRead(
        cardio_preferences=personal,
        goal_weeks=cardio_goal_weeks(sessions, current_start, personal, member_today()),
        preferences=preferences,
        current_week=zone2_week(sessions, current_start, preferences.zone2_goal_minutes, personal),
        previous_weeks=[
            zone2_week(
                sessions,
                current_start - timedelta(days=7 * offset),
                preferences.zone2_goal_minutes,
                personal,
            )
            for offset in range(1, 9)
        ],
        sessions=sessions,
        energy_periods=cardio_energy_periods(sessions, member_today(), preferences.week_start),
    )


@router.post("/cardio/scan", response_model=CardioScreenshotRead)
async def scan_cardio_workout_screenshot(
    file: Annotated[UploadFile, File(...)],
) -> CardioScreenshotRead:
    try:
        parsed = await scan_cardio_screenshot(file)
    except CardioScreenshotError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message) from error
    return CardioScreenshotRead(**parsed)


@router.post("/cardio", response_model=CardioSessionRead, status_code=201)
def create_cardio_session(
    payload: CardioSessionCreate, db: DbSession, user: CurrentUser, settings: SettingsDependency
) -> CardioSession:
    limits = load_account_limits(db, settings)
    check_account_total(
        db,
        user,
        CardioSession,
        limits.cardio_sessions_per_account,
        "cardio_sessions_per_account",
        CARDIO_NOT_SAVED,
    )
    if payload.exercise_id:
        check_account_total(
            db,
            user,
            TrainingWorkout,
            limits.workouts_per_account,
            "workouts_per_account",
            CARDIO_NOT_SAVED,
        )
        lock_before_reading(db)
        exercise = get_owned(
            db, Exercise, resolve_exercise_id(db, user.id, payload.exercise_id), user.id
        )
        if not exercise or exercise.kind != ExerciseKind.CARDIO:
            raise HTTPException(status_code=422, detail="Choose a cardio exercise.")

        workout = TrainingWorkout(
            user_id=user.id,
            name=f"{exercise.name} cardio",
            workout_date=payload.session_date,
            category=WorkoutCategory.CARDIO,
            notes=None,
            duration_minutes=payload.duration_minutes,
            start_time=None,
            end_time=None,
        )
        movement = WorkoutMovement(exercise=exercise, order_index=0, notes=payload.notes)
        movement.sets.append(
            WorkoutSet(
                order_index=0,
                duration_seconds=payload.duration_minutes * 60,
                distance_km=payload.distance_km,
                calories_kcal=payload.calories_kcal,
                average_heart_rate_bpm=payload.average_heart_rate_bpm,
                speed_kph=payload.average_speed_kph,
                steps_per_minute=payload.average_steps_per_minute,
                incline_percent=payload.incline_percent,
                completed=True,
            )
        )
        workout.movements.append(movement)
        db.add(workout)
        db.flush()
        session = CardioSession(
            user_id=user.id,
            session_date=payload.session_date,
            activity_type=exercise.name,
            duration_minutes=payload.duration_minutes,
            calories_kcal=payload.calories_kcal,
            average_heart_rate_bpm=payload.average_heart_rate_bpm,
            distance_km=payload.distance_km,
            average_speed_kph=payload.average_speed_kph,
            average_steps_per_minute=payload.average_steps_per_minute,
            incline_percent=payload.incline_percent,
            average_power_watts=payload.average_power_watts,
            average_mets=payload.average_mets,
            elevation_gain_m=payload.elevation_gain_m,
            source_exercise_id=exercise.id,
            intensity=None,
            zone=payload.zone,
            qualifies_zone2=payload.zone == "Zone 2",
            notes=payload.notes,
            source_workout_id=workout.id,
            source_movement_index=0,
        )
        db.add(session)
        classify_session(session, cardio_preferences(db, user.id))
        rebuild_personal_records(db, user.id, {exercise.id})
        bump_workout_cache_revision(db, user.id)
        db.commit()
        db.refresh(session)
        attach_body_weights(db, user.id, [session])
        return session

    session = CardioSession(user_id=user.id, **payload.model_dump(exclude={"exercise_id"}))
    classify_session(session, cardio_preferences(db, user.id))
    db.add(session)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(session)
    attach_body_weights(db, user.id, [session])
    return session


@router.put("/cardio/{session_id}", response_model=CardioSessionRead)
def update_cardio_session(
    session_id: str, payload: CardioSessionCreate, db: DbSession, user: CurrentUser
) -> CardioSession:
    session = get_owned(db, CardioSession, session_id, user.id)
    if not session:
        raise HTTPException(status_code=404, detail="Cardio session was not found.")
    if session.source_workout_id:
        raise HTTPException(status_code=409, detail="Edit imported cardio in its workout.")
    optional_metrics = {
        "calories_kcal",
        "average_heart_rate_bpm",
        "distance_km",
        "average_speed_kph",
        "average_steps_per_minute",
        "incline_percent",
        "average_power_watts",
        "average_mets",
        "elevation_gain_m",
    }
    for key, value in payload.model_dump(exclude={"exercise_id"}).items():
        if key in optional_metrics and key not in payload.model_fields_set:
            continue
        # Zones come from heart rate; only an explicit label replaces the saved zone.
        if key in {"zone", "qualifies_zone2"} and payload.zone is None:
            continue
        setattr(session, key, value)
    classify_session(session, cardio_preferences(db, user.id))
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()
    db.refresh(session)
    attach_body_weights(db, user.id, [session])
    return session


@router.patch("/cardio/{session_id}/calories", response_model=CardioSessionRead)
def update_cardio_calories(
    session_id: str, payload: CardioCaloriesUpdate, db: DbSession, user: CurrentUser
) -> CardioSession:
    session = get_owned(db, CardioSession, session_id, user.id)
    if not session:
        raise HTTPException(status_code=404, detail="Cardio session was not found.")
    session.calories_kcal = payload.calories_kcal
    # No record reads calories, so there are none to rebuild.
    sync_cardio_session_metrics_to_workout_sets(db, session, {"calories_kcal"})
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(session)
    attach_body_weights(db, user.id, [session])
    return session


def sync_cardio_session_metrics_to_workout_sets(
    db: Session, session: CardioSession, fields: set[str]
) -> str | None:
    """Returns the exercise whose saved sets changed, or None when none did."""
    workout_set_fields = {
        "calories_kcal",
        "average_heart_rate_bpm",
        "distance_km",
        "average_speed_kph",
        "average_steps_per_minute",
        "incline_percent",
    }
    if not workout_set_fields.intersection(fields):
        return None
    if not session.source_workout_id:
        return None
    workout = load_workout(db, session.user_id, session.source_workout_id)
    movement = next(
        (item for item in workout.movements if item.order_index == session.source_movement_index),
        None,
    )
    if not movement:
        return None
    completed_sets = [item for item in movement.sets if item.completed]
    if not completed_sets:
        return None
    if "calories_kcal" in fields:
        total_duration = sum(item.duration_seconds or 0 for item in completed_sets)
        distributed_calories = 0
        for index, workout_set in enumerate(completed_sets):
            if session.calories_kcal is None:
                workout_set.calories_kcal = None
            elif index == len(completed_sets) - 1:
                workout_set.calories_kcal = session.calories_kcal - distributed_calories
            else:
                share = (
                    (workout_set.duration_seconds or 0) / total_duration
                    if total_duration
                    else 1 / len(completed_sets)
                )
                workout_set.calories_kcal = round(session.calories_kcal * share)
                distributed_calories += workout_set.calories_kcal
    if "average_heart_rate_bpm" in fields:
        for workout_set in completed_sets:
            workout_set.average_heart_rate_bpm = session.average_heart_rate_bpm
    if "distance_km" in fields:
        total_duration = sum(item.duration_seconds or 0 for item in completed_sets)
        distributed_distance = 0.0
        for index, workout_set in enumerate(completed_sets):
            if session.distance_km is None:
                workout_set.distance_km = None
            elif index == len(completed_sets) - 1:
                workout_set.distance_km = round(session.distance_km - distributed_distance, 3)
            else:
                share = (
                    (workout_set.duration_seconds or 0) / total_duration
                    if total_duration
                    else 1 / len(completed_sets)
                )
                workout_set.distance_km = round(session.distance_km * share, 3)
                distributed_distance += workout_set.distance_km
    if "average_speed_kph" in fields:
        for workout_set in completed_sets:
            workout_set.speed_kph = session.average_speed_kph
    if "average_steps_per_minute" in fields:
        for workout_set in completed_sets:
            workout_set.steps_per_minute = session.average_steps_per_minute
    if "incline_percent" in fields:
        for workout_set in completed_sets:
            workout_set.incline_percent = session.incline_percent
    # The workout's sets changed, so an editor still holding the old ones must not overwrite them.
    advance_workout_revision(db, workout)
    return movement.exercise_id


@router.patch("/cardio/{session_id}/metrics", response_model=CardioSessionRead)
def update_cardio_metrics(
    session_id: str, payload: CardioMetricsUpdate, db: DbSession, user: CurrentUser
) -> CardioSession:
    lock_before_reading(db)
    session = get_owned(db, CardioSession, session_id, user.id)
    if not session:
        raise HTTPException(status_code=404, detail="Cardio session was not found.")
    for key in payload.model_fields_set:
        setattr(session, key, getattr(payload, key))
    classify_session(session, cardio_preferences(db, user.id))
    changed_exercise_id = sync_cardio_session_metrics_to_workout_sets(
        db, session, payload.model_fields_set
    )
    if changed_exercise_id:
        rebuild_personal_records(db, user.id, {changed_exercise_id})
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()
    db.refresh(session)
    attach_body_weights(db, user.id, [session])
    return session


@router.delete("/cardio/{session_id}", status_code=204)
def delete_cardio_session(session_id: str, db: DbSession, user: CurrentUser) -> None:
    session = get_owned(db, CardioSession, session_id, user.id)
    if not session:
        raise HTTPException(status_code=404, detail="Cardio session was not found.")
    if session.source_workout_id:
        raise HTTPException(status_code=409, detail="Delete imported cardio from its workout.")
    db.delete(session)
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()


@router.get("/body-weight-goals", response_model=list[BodyWeightGoalRead])
def list_body_weight_goals(db: DbSession, user: CurrentUser) -> list[BodyWeightGoal]:
    return list(
        db.scalars(
            select(BodyWeightGoal)
            .where(BodyWeightGoal.user_id == user.id)
            .order_by(BodyWeightGoal.created_at.desc())
        )
    )


@router.post("/body-weight-goals", response_model=BodyWeightGoalRead, status_code=201)
def create_body_weight_goal(
    payload: BodyWeightGoalCreate, db: DbSession, user: CurrentUser
) -> BodyWeightGoal:
    if payload.active:
        for existing_goal in db.scalars(
            select(BodyWeightGoal).where(
                BodyWeightGoal.user_id == user.id, BodyWeightGoal.active.is_(True)
            )
        ):
            existing_goal.active = False
    goal = BodyWeightGoal(user_id=user.id, **payload.model_dump())
    db.add(goal)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(goal)
    return goal


@router.put("/body-weight-goals/{goal_id}", response_model=BodyWeightGoalRead)
def update_body_weight_goal(
    goal_id: str,
    payload: BodyWeightGoalCreate,
    db: DbSession,
    user: CurrentUser,
    client_version: ClientVersion = None,
) -> BodyWeightGoal:
    goal = get_owned(db, BodyWeightGoal, goal_id, user.id)
    if not goal:
        raise HTTPException(status_code=404, detail="Body-weight goal was not found.")
    if payload.active:
        for other in db.scalars(
            select(BodyWeightGoal).where(
                BodyWeightGoal.user_id == user.id, BodyWeightGoal.active.is_(True)
            )
        ):
            if other.id != goal_id:
                other.active = False
    values = BodyWeightGoalCreate.model_validate(
        preserve_fields(
            payload.model_dump(), goal, fields_unknown_to(client_version, "body_weight_goal")
        )
    ).model_dump()
    for key, value in values.items():
        setattr(goal, key, value)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    db.refresh(goal)
    return goal


@router.delete("/body-weight-goals/{goal_id}", status_code=204)
def delete_body_weight_goal(goal_id: str, db: DbSession, user: CurrentUser) -> None:
    goal = get_owned(db, BodyWeightGoal, goal_id, user.id)
    if not goal:
        raise HTTPException(status_code=404, detail="Body-weight goal was not found.")
    db.delete(goal)
    bump_workout_cache_revision(db, user.id)
    db.commit()


@router.get("/personal-records", response_model=list[PersonalRecordRead])
def list_personal_records(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    exercise_id: str | None = None,
    workout_id: str | None = None,
    include_blocks: bool = False,
    include_fresh_start: bool = False,
    compact: bool = False,
) -> Response:
    """With compact=1 return all-time records only, even if other scopes were requested."""
    if compact:
        include_blocks = include_fresh_start = False
    # Replaying every block's and fresh start's workouts is the costliest read the apps make on
    # opening; it only changes when the account's data does.
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(
            db,
            lambda: personal_records(
                db, user, exercise_id, workout_id, include_blocks, include_fresh_start
            ),
        ),
    )


def personal_records(
    db: Session,
    user: User,
    exercise_id: str | None,
    workout_id: str | None,
    include_blocks: bool,
    include_fresh_start: bool,
) -> list[PersonalRecordRead]:
    query = (
        select(PersonalRecord)
        .where(PersonalRecord.user_id == user.id)
        .options(selectinload(PersonalRecord.exercise), selectinload(PersonalRecord.workout_set))
    )
    if exercise_id:
        query = query.where(PersonalRecord.exercise_id == exercise_id)
    if workout_id:
        query = query.where(PersonalRecord.workout_id == workout_id)
    bodyweights = BodyweightHistory(db, user.id)
    records = [
        PersonalRecordRead.model_validate(record).model_copy(
            update={
                "bodyweight_kg": None
                if record.record_type in CARDIO_RECORD_TYPES
                else bodyweights.on(record.achieved_date, record.workout_set.bodyweight_kg)
            }
        )
        for record in db.scalars(
            query.join(PersonalRecord.workout)
            .join(PersonalRecord.workout_set)
            .join(WorkoutSet.movement)
            # Newest first within a day too. When a record was stored says nothing about that: a
            # save stores its own exercises' records again and leaves the others.
            .order_by(
                PersonalRecord.achieved_date.desc(),
                TrainingWorkout.created_at.desc(),
                WorkoutMovement.order_index.desc(),
                WorkoutSet.order_index.desc(),
                PersonalRecord.created_at.desc(),
            )
        )
    ]
    unit = preferred_weight_unit(db, user.id)
    factors = normalising_factors(db, user.id)

    def scoped_records(
        workouts: list[ReplayWorkout],
        block: TrainingBlock | None = None,
        fresh_start: date | None = None,
    ) -> Iterator[PersonalRecordRead]:
        """Records against one block's or fresh start's own baseline: the workouts given."""
        prefix = f"block:{block.id}" if block else f"fresh:{fresh_start}"
        for event in personal_record_events(workouts, bodyweights, factors):
            workout, movement, item, record_type, pace_km = event
            if (workout_id and workout.id != workout_id) or (
                exercise_id and movement.exercise_id != exercise_id
            ):
                continue
            cardio = record_type in CARDIO_RECORD_TYPES
            bodyweight = (
                None if cardio else bodyweights.on(workout.workout_date, item.bodyweight_kg)
            )
            reading = record_reading(event, unit, bodyweight)
            # A set can set pace records at several distances; each keeps its own id.
            suffix = f":{pace_km:g}" if pace_km is not None else ""
            yield PersonalRecordRead(
                id=f"{prefix}:{item.id}:{record_type.value}{suffix}",
                scope="block" if block else "fresh_start",
                block_id=block.id if block else None,
                block_name=block.name if block else None,
                fresh_start_date=fresh_start,
                exercise_id=movement.exercise_id,
                workout_id=workout.id,
                set_id=item.id,
                achieved_date=workout.workout_date,
                record_type=record_type,
                value=reading.value,
                unit=reading.unit,
                normalized_weight=reading.normalized_weight,
                weight_kg=item.weight_kg,
                bodyweight_kg=bodyweight,
                formula=reading.formula,
                exercise_name=movement.exercise.name,
            )

    config = training_blocks(db, user.id) if include_blocks or include_fresh_start else None
    use_blocks = bool(include_blocks and config and config.blocks)
    use_fresh = bool(include_fresh_start and config and config.fresh_starts)
    if config and (use_blocks or use_fresh):
        target_blocks = config.blocks if use_blocks else []
        target_fresh = config.fresh_starts if use_fresh else []
        upper_date: date | None = None
        if workout_id:
            target_date = db.scalar(
                select(TrainingWorkout.workout_date).where(
                    TrainingWorkout.id == workout_id, TrainingWorkout.user_id == user.id
                )
            )
            if target_date is None:
                target_blocks = []
                target_fresh = []
            else:
                upper_date = target_date
                if use_blocks:
                    matched_block = block_on(config, target_date)
                    target_blocks = [matched_block] if matched_block else []
                if use_fresh:
                    matched_fresh = fresh_start_on(config, target_date)
                    target_fresh = [matched_fresh] if matched_fresh else []
        if target_blocks or target_fresh:
            first = min(
                ([target_blocks[0].start_date] if target_blocks else [])
                + ([target_fresh[0]] if target_fresh else [])
            )
            target_block_ids = {block.id for block in target_blocks}
            target_fresh_set = set(target_fresh)
            by_block = defaultdict(list)
            by_fresh_start = defaultdict(list)
            # An exercise's records follow from its own sets, so replay only those asked for.
            replayed: set[str] | None = {exercise_id} if exercise_id else None
            if workout_id and not exercise_id:
                replayed = set(
                    db.scalars(
                        select(WorkoutMovement.exercise_id).where(
                            WorkoutMovement.workout_id == workout_id
                        )
                    )
                )
            for workout in replay_workouts(db, user.id, first, upper_date, exercise_ids=replayed):
                block = block_on(config, workout.workout_date) if target_block_ids else None
                if block and block.id in target_block_ids:
                    by_block[block.id].append(workout)
                fresh_start = (
                    fresh_start_on(config, workout.workout_date) if target_fresh_set else None
                )
                if fresh_start and fresh_start in target_fresh_set:
                    by_fresh_start[fresh_start].append(workout)
            for block in target_blocks:
                records.extend(scoped_records(by_block[block.id], block=block))
            for fresh_start in target_fresh:
                records.extend(scoped_records(by_fresh_start[fresh_start], fresh_start=fresh_start))

    # One achievement per metric/set, from the broadest scope: all-time, then a fresh start,
    # then the block. Fresh-start records are only listed when asked for, because older apps
    # read any scope other than "block" as all-time.
    def achievement(record: PersonalRecordRead) -> tuple[str, PersonalRecordType, float | None]:
        pace_km = (
            record.normalized_weight if record.record_type == PersonalRecordType.PACE else None
        )
        return (record.set_id, record.record_type, pace_km)

    broadest: dict[tuple[str, PersonalRecordType, float | None], PersonalRecordRead] = {}
    for record in records:
        key = achievement(record)
        kept = broadest.get(key)
        if kept is None or RECORD_SCOPE_RANK[record.scope] < RECORD_SCOPE_RANK[kept.scope]:
            broadest[key] = record
    return sorted(
        [record for record in records if broadest[achievement(record)] is record],
        key=lambda record: record.achieved_date,
        reverse=True,
    )


RECORD_SCOPE_RANK = {"all_time": 0, "fresh_start": 1, "block": 2}


def block_stats(
    block: TrainingBlock,
    workouts: list[TrainingWorkout],
    records: list[PersonalRecordRead] | None,
    today: date,
    *,
    pr_set_ids: set[str] | None = None,
) -> BlockStatsRead:
    """Totals for the days a block owns: from its start until the next block or today."""

    def owns(day: date) -> bool:
        return block.start_date <= day <= today and (block.end_date is None or day < block.end_date)

    owned = [workout for workout in workouts if owns(workout.workout_date)]
    set_count, volume = 0, 0.0
    for workout in owned:
        for movement in workout.movements:
            if movement.exercise.kind != ExerciseKind.STRENGTH:
                continue
            for item in movement.sets:
                if is_working_set(item):
                    set_count += 1
                    volume += (item.weight_kg or 0) * (item.reps or 0)
    pr_count = (
        len(pr_set_ids)
        if pr_set_ids is not None
        else len({record.set_id for record in (records or ()) if owns(record.achieved_date)})
    )
    return BlockStatsRead(
        block_id=block.id,
        name=block.name,
        start_date=block.start_date,
        deload=block.deload,
        workout_count=len(owned),
        strength_workout_count=sum(not logged_only_cardio(workout) for workout in owned),
        set_count=set_count,
        volume_kg=round(volume, 1),
        # A set can earn a weight and a relative-strength record at once; it counts once.
        pr_count=pr_count,
    )


@router.get("/training-blocks/{block_id}/summary", response_model=TrainingBlockSummaryRead)
def training_block_summary(
    block_id: str, db: DbSession, user: CurrentUser
) -> TrainingBlockSummaryRead:
    config = training_blocks(db, user.id)
    block = next((item for item in config.blocks if item.id == block_id), None)
    if block is None:
        raise HTTPException(404, "Training block was not found.")
    # A deload has nothing to compare with; other blocks compare with the last regular one.
    previous = None
    if not block.deload:
        earlier = [
            item for item in config.blocks if item.start_date < block.start_date and not item.deload
        ]
        previous = earlier[-1] if earlier else None
    today = member_today()
    first = (previous or block).start_date
    workouts = list(
        db.scalars(
            workout_query(user.id).where(
                TrainingWorkout.workout_date >= first, TrainingWorkout.workout_date <= today
            )
        )
    )
    bodyweights = BodyweightHistory(db, user.id)
    factors = normalising_factors(db, user.id)
    all_time_rows = db.execute(
        select(PersonalRecord.set_id, PersonalRecord.achieved_date).where(
            PersonalRecord.user_id == user.id,
            PersonalRecord.achieved_date >= first,
            PersonalRecord.achieved_date <= today,
        )
    ).all()

    def pr_set_ids_for(target: TrainingBlock) -> set[str]:
        def owns(day: date) -> bool:
            return target.start_date <= day <= today and (
                target.end_date is None or day < target.end_date
            )

        owned = [workout for workout in workouts if owns(workout.workout_date)]
        ids = {set_id for set_id, achieved_date in all_time_rows if owns(achieved_date)}
        for event in personal_record_events(owned, bodyweights, factors):
            ids.add(event.item.id)
        return ids

    return TrainingBlockSummaryRead(
        block=block_stats(block, workouts, None, today, pr_set_ids=pr_set_ids_for(block)),
        previous=(
            block_stats(previous, workouts, None, today, pr_set_ids=pr_set_ids_for(previous))
            if previous
            else None
        ),
    )


@router.get("/muscle-volume", response_model=list[MuscleVolumeRead])
def weekly_muscle_volume(
    db: DbSession,
    user: CurrentUser,
    start: date | None = None,
    end: date | None = None,
) -> list[MuscleVolumeRead]:
    end_date = end or member_today()
    start_date = start or start_of_week(end_date, training_preferences(db, user.id).week_start)
    if start_date > end_date:
        raise HTTPException(status_code=422, detail="Start date must not be after end date.")
    workouts = one_moment(db, lambda: workouts_between(db, user.id, start_date, end_date))
    totals = muscle_volume(workouts, start_date, end_date)
    return [
        MuscleVolumeRead(muscle_name=name, set_total=value)
        for name, value in sorted(totals.items())
    ]


def workouts_between(
    db: Session, user_id: str, start: date | None = None, end: date | None = None
) -> list[TrainingWorkout]:
    """A user's workouts, newest first, optionally limited to an inclusive date window."""
    if start is not None and end is not None and start > end:
        raise HTTPException(status_code=422, detail="Start date must not be after end date.")
    query = (
        select(TrainingWorkout)
        .where(TrainingWorkout.user_id == user_id)
        .options(*workout_options())
    )
    if start is not None:
        query = query.where(TrainingWorkout.workout_date >= start)
    if end is not None:
        query = query.where(TrainingWorkout.workout_date <= end)
    return newest_first(db.scalars(query))


def workouts_by_id(db: Session, ids: list[str]) -> list[TrainingWorkout]:
    """These workouts in full, in the order given."""
    found = {
        workout.id: workout
        for workout in db.scalars(
            select(TrainingWorkout).where(TrainingWorkout.id.in_(ids)).options(*workout_options())
        )
    }
    return [found[workout_id] for workout_id in ids if workout_id in found]


def with_trained_with(db: Session, user: User, workouts):
    """Who each workout was trained with (train together), for one page in one query."""
    from . import train_together  # train_together builds on this module

    return train_together.attach_trained_with(db, user, workouts)


def link_trained_together(
    db: Session, user_id: str, session_id: str | None, workout_id: str
) -> set[str]:
    """Link a saved workout to its train-together attendance; commit, then notify the result."""
    from . import train_together  # train_together builds on this module

    return train_together.workout_saved(db, user_id, session_id, workout_id)


def repeated_finish(
    db: Session, user: User, session_id: str | None, workout: TrainingWorkout
) -> TrainingWorkout:
    """A retried finish returns the saved workout, repairing a missing train-together link."""
    trained = link_trained_together(db, user.id, session_id, workout.id)
    if trained:
        db.commit()
        presence_hub.train_together_changed(*trained)
    return with_trained_with(db, user, workout)


@router.get("/workouts", response_model=list[TrainingWorkoutRead])
def list_workouts(db: DbSession, user: CurrentUser) -> list[TrainingWorkout]:
    return one_moment(db, lambda: with_trained_with(db, user, workouts_between(db, user.id)))


@router.get("/training-time", response_model=TrainingTimeRead)
def training_time(db: DbSession, user: CurrentUser) -> TrainingTimeRead:
    return training_time_totals(db, user.id)


@router.get("/workouts/revision", response_model=WorkoutCacheRevisionRead)
def get_workout_cache_revision(db: DbSession, user: CurrentUser) -> WorkoutCacheRevisionRead:
    return WorkoutCacheRevisionRead(revision=workout_cache_revision(db, user.id))


@router.get("/workouts/snapshot", response_model=WorkoutSnapshotRead | CompactWorkoutSnapshotRead)
def read_workout_snapshot(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    start: date | None = None,
    end: date | None = None,
    compact: bool = False,
    include_revision: bool = True,
) -> Response:
    """Workouts with the cache revision, optionally windowed by start and end.

    With compact=1 each movement has exercise_id in place of exercise. Look up that ID
    in this response's exercises map to reconstruct the full movement.

    The revision moves with saves that change no workout, such as a weigh-in. An app that asked
    for it beforehand leaves it out with include_revision=false, so that the same workouts are
    the same answer and are not sent again.
    """

    def compute() -> WorkoutSnapshotRead | CompactWorkoutSnapshotRead:
        snapshot = get_workout_snapshot(db, user, start, end, compact)
        if not include_revision:
            snapshot.revision = None
        return snapshot

    # Train together partners' names and photos come from other accounts: the social
    # generation in the key covers them.
    return conditional_read(request, response, db, user, compute)


def get_workout_snapshot(
    db: Session, user: User, start: date | None, end: date | None, compact: bool = False
) -> WorkoutSnapshotRead | CompactWorkoutSnapshotRead:
    revision, workouts = one_moment(
        db,
        lambda: (
            workout_cache_revision(db, user.id),
            with_trained_with(db, user, workouts_between(db, user.id, start, end)),
        ),
    )
    if compact:
        return CompactWorkoutSnapshotRead(
            revision=revision,
            workouts=workouts,
            exercises={
                movement.exercise_id: movement.exercise
                for workout in workouts
                for movement in workout.movements
            },
        )
    return WorkoutSnapshotRead(revision=revision, workouts=workouts)


@router.get("/calendar", response_model=list[HeatmapDay])
def read_calendar_days(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    start: date,
    end: date | None = None,
) -> Response:
    """Calendar days for a window older than the one the dashboard loaded."""
    return conditional_read(
        request, response, db, user, lambda: calendar_days(db, user, start, end)
    )


def calendar_days(db: Session, user: User, start: date, end: date | None) -> list[HeatmapDay]:
    if end is not None and start > end:
        raise HTTPException(status_code=422, detail="Start date must not be after end date.")
    workouts = summary_workouts(db, user.id, start, end)
    return build_heatmap(
        workouts, body_measurements_by_date(db, user.id), workout_type_catalog(db, user.id)
    )


@router.get("/exercise-history-baselines", response_model=list[ExerciseHistoryBaselineRead])
def list_exercise_history_baselines(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    before: date,
    normalised: bool = False,
) -> Response:
    """``normalised`` compares normalised machines in their reference machine's weights, as
    records do. Apps that don't send it read each set's weight as logged."""
    if normalised:
        return conditional_read(
            request,
            response,
            db,
            user,
            lambda: one_moment(
                db, lambda: exercise_history_baselines(db, user, before, normalised=True)
            ),
        )
    # Read on every opening by both apps; it only changes when the account's data does.
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(db, lambda: exercise_history_baselines(db, user, before)),
    )


# A best set while the history is scanned: (value, weight_kg, reps, bodyweight_kg, workout_date,
# machine factor). Kept as a tuple and made a StrengthBestRead only once it has won.
BestSet = tuple[float, float, int, float | None, date, float]


def strength_best_read(best: BestSet | None) -> StrengthBestRead | None:
    if best is None:
        return None
    value, weight_kg, reps, bodyweight_kg, workout_date, factor = best
    return StrengthBestRead(
        value=value,
        weight_kg=weight_kg,
        reps=reps,
        bodyweight_kg=bodyweight_kg,
        workout_date=workout_date,
        machine_factor=factor,
    )


class OlderSession:
    """One exercise in one workout, as its rows are scanned. Usually it has one movement there;
    exercises merged since then leave it several."""

    def __init__(self, row: Row) -> None:
        self.row = row
        self.movement_notes: dict[str, str | None] = {}
        self.working_sets = 0

    def add(self, row: Row) -> None:
        self.movement_notes[row.movement_id] = row.movement_notes
        self.working_sets += not is_warmup(row)

    def read(self, sets: dict[str, list[WorkoutSetRead]]) -> ExerciseLatestSessionRead:
        return ExerciseLatestSessionRead(
            workout_id=self.row.workout_id,
            workout_date=self.row.workout_date,
            workout_name=self.row.workout_name,
            # Each note once, in the order of the workout.
            movement_notes="\n".join(dict.fromkeys(filter(None, self.movement_notes.values())))
            or None,
            sets=[item for movement_id in self.movement_notes for item in sets[movement_id]],
        )


def exercise_history_baselines(
    db: Session, user: User, before: date, *, normalised: bool = False
) -> list[ExerciseHistoryBaselineRead]:
    """Condense each exercise's history before ``before`` for clients holding recent workouts.

    Live PR badges need an exercise's best estimated 1RM / bodyweight and best estimated 1RM,
    with the sets that hold them, and set suggestions need its latest completed sets, however
    long ago those were logged. Older apps still read the heaviest weight and reps at weight.
    """
    # Plain rows of columns, through the connection: the ORM's per-row handling of a whole
    # history's sets costs more than the query.
    rows = db.connection().execute(
        select(
            WorkoutMovement.id.label("movement_id"),
            WorkoutMovement.exercise_id,
            WorkoutMovement.notes.label("movement_notes"),
            TrainingWorkout.id.label("workout_id"),
            TrainingWorkout.workout_date,
            TrainingWorkout.name.label("workout_name"),
            Exercise.kind,
            Exercise.name.label("exercise_name"),
            Exercise.equipment,
            WorkoutSet.weight_kg,
            WorkoutSet.bodyweight_kg,
            WorkoutSet.reps,
            WorkoutSet.duration_seconds,
            WorkoutSet.distance_km,
            WorkoutSet.completed,
            WorkoutSet.warmup,
            WorkoutSet.set_type,
            WorkoutSet.failed,
            WorkoutSet.target_reps,
            WorkoutSet.machine_photo_id,
        )
        .select_from(WorkoutSet)
        .join(WorkoutMovement, WorkoutSet.movement_id == WorkoutMovement.id)
        .join(TrainingWorkout, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, WorkoutMovement.exercise_id == Exercise.id)
        .where(TrainingWorkout.user_id == user.id, TrainingWorkout.workout_date < before)
        .order_by(
            TrainingWorkout.workout_date.desc(),
            TrainingWorkout.created_at.desc(),
            WorkoutMovement.order_index,
        )
    )
    factors = normalising_factors(db, user.id) if normalised else None
    config = training_blocks(db, user.id)
    # Two sessions of a day come as they were saved; the latest is the one done last. Rarely two
    # were saved the other way round, so the rows are only read into a list then.
    saved_places: dict[str, int] = {}
    saved = db.execute(
        select(*ORDER_COLUMNS)
        .where(TrainingWorkout.user_id == user.id, TrainingWorkout.workout_date < before)
        .order_by(*LAST_SAVED_FIRST)
    ).all()
    if (done := newest_first(saved)) != saved:
        places = {workout.id: place for place, workout in enumerate(done)}
        rows = sorted(rows, key=lambda row: places.get(row.workout_id, -1))
        saved_places = {workout.id: place for place, workout in enumerate(saved)}
    block_weights = defaultdict(lambda: defaultdict(dict))
    bodyweights = BodyweightHistory(db, user.id)
    relative_bests = {}
    block_relative_bests = defaultdict(dict)
    # The sets holding each scope's best estimated 1RM / bodyweight and best estimated 1RM.
    strength_bests: dict[str, BestSet] = {}
    block_strength_bests: dict[str, dict[str, BestSet]] = defaultdict(dict)
    fresh_strength_bests: dict[str, dict[date, BestSet]] = defaultdict(dict)
    estimate_bests: dict[str, BestSet] = {}
    block_estimate_bests: dict[str, dict[str, BestSet]] = defaultdict(dict)
    fresh_estimate_bests: dict[str, dict[date, BestSet]] = defaultdict(dict)
    # Many sets share a day: look each up once.
    scopes_by_day: dict[date, tuple[date | None, TrainingBlock | None]] = {}

    def scopes_on(day: date) -> tuple[date | None, TrainingBlock | None]:
        scopes = scopes_by_day.get(day)
        if scopes is None:
            scopes = scopes_by_day[day] = (fresh_start_on(config, day), block_on(config, day))
        return scopes

    best_places: dict[tuple, int] = {}

    def keep_best(bests: dict, key, candidate: BestSet | None) -> None:
        # Rows run newest first, so a tie keeps the earlier set that first reached it.
        if candidate is not None and (key not in bests or candidate[0] >= bests[key][0]):
            if saved_places:
                # Within a day that is the set saved first, which holds the record.
                holder, place = (id(bests), key), saved_places.get(row.workout_id, -1)
                if key in bests and candidate[0] == bests[key][0] and place < best_places[holder]:
                    return
                best_places[holder] = place
            bests[key] = candidate

    fresh_weights: dict[str, dict[date, dict[float, int]]] = defaultdict(lambda: defaultdict(dict))
    fresh_relative_bests: dict[str, dict[date, float]] = defaultdict(dict)
    reps_by_weight: dict[str, dict[float, int]] = {}
    heaviest: dict[str, float] = {}
    cardio_bests: dict[str, CardioBests] = defaultdict(CardioBests)
    block_cardio: dict[str, dict[str, CardioBests]] = defaultdict(lambda: defaultdict(CardioBests))
    fresh_cardio: dict[str, dict[date, CardioBests]] = defaultdict(lambda: defaultdict(CardioBests))
    # Each exercise's newest sessions by workout, down to the second one with a working set.
    newest: dict[str, dict[str, OlderSession]] = defaultdict(dict)
    working_sessions: dict[str, int] = defaultdict(int)
    found: set[str] = set()
    for row in rows:
        weights = reps_by_weight.setdefault(row.exercise_id, {})
        if row.completed and row.exercise_id not in found:
            sessions = newest[row.exercise_id]
            session = sessions.get(row.workout_id)
            if session is None and working_sessions[row.exercise_id] < 2:
                session = sessions[row.workout_id] = OlderSession(row)
            if session is not None:
                had_working_sets = session.working_sets > 0
                session.add(row)
                working_sessions[row.exercise_id] += (
                    session.working_sets > 0 and not had_working_sets
                )
            # Workouts saved at the same moment, as an import's are, can have their rows mixed.
            elif row.workout_date < next(reversed(sessions.values())).row.workout_date:
                found.add(row.exercise_id)
        # Mirrors the client's cardio record checks: time, distance and pace bests.
        if row.kind == ExerciseKind.CARDIO:
            if is_cardio_record_eligible(row):
                distances = pace_distances(row.exercise_name)
                scoped = [cardio_bests[row.exercise_id]]
                fresh_start, block = scopes_on(row.workout_date)
                if fresh_start:
                    scoped.append(fresh_cardio[row.exercise_id][fresh_start])
                if block:
                    scoped.append(block_cardio[row.exercise_id][block.id])
                for bests in scoped:
                    bests.add(row.duration_seconds, row.distance_km, distances)
            continue
        if row.completed and row.reps and row.weight_kg:
            heaviest[row.exercise_id] = max(heaviest.get(row.exercise_id, 0), row.weight_kg)
        # Mirrors the client's PR-eligibility check for strength sets.
        if row.kind != ExerciseKind.STRENGTH or not is_pr_eligible(row) or not row.reps:
            continue
        load = body_load(row.exercise_name, row.equipment)
        counted_kg = load.weight(row.weight_kg)
        if counted_kg is None:
            continue
        exercise_id, workout_date = row.exercise_id, row.workout_date
        # As logged, so help on an assisted exercise stays positive; an empty weight reads as 0.
        weight_kg, reps = row.weight_kg or 0, row.reps
        # Four decimals absorb unit-conversion noise, as in the client's comparison.
        weight = round(weight_kg, 4)
        weights[weight] = max(weights.get(weight, 0), reps)
        bodyweight = bodyweights.on(workout_date, row.bodyweight_kg)
        ratio = relative_strength(weight_kg, bodyweight)
        factor = machine_factor(factors, exercise_id, row)
        strength = strength_for_size(
            counted_kg * factor, reps, bodyweight, bodyweight_exercise=load.carries_body
        )
        estimate = estimated_max(counted_kg * factor, reps)
        logged = (weight_kg, reps, bodyweight, workout_date, factor)
        strength_set = None if strength is None else (strength, *logged)
        estimate_set = None if estimate is None else (estimate, *logged)
        if ratio is not None:
            relative_bests[exercise_id] = max(relative_bests.get(exercise_id, 0), ratio)
        keep_best(strength_bests, exercise_id, strength_set)
        keep_best(estimate_bests, exercise_id, estimate_set)
        fresh_start, block = scopes_on(workout_date)
        if fresh_start:
            fresh = fresh_weights[exercise_id][fresh_start]
            fresh[weight] = max(fresh.get(weight, 0), reps)
            if ratio is not None:
                scoped_relative = fresh_relative_bests[exercise_id]
                scoped_relative[fresh_start] = max(scoped_relative.get(fresh_start, 0), ratio)
            keep_best(fresh_strength_bests[exercise_id], fresh_start, strength_set)
            keep_best(fresh_estimate_bests[exercise_id], fresh_start, estimate_set)
        if block:
            if ratio is not None:
                scoped_relative = block_relative_bests[exercise_id]
                scoped_relative[block.id] = max(scoped_relative.get(block.id, 0), ratio)
            keep_best(block_strength_bests[exercise_id], block.id, strength_set)
            keep_best(block_estimate_bests[exercise_id], block.id, estimate_set)
            scoped = block_weights[exercise_id][block.id]
            scoped[weight] = max(scoped.get(weight, 0), reps)

    # What the client suggests sets from: the last session, or the last with a working set.
    shown: dict[str, tuple[OlderSession, OlderSession | None]] = {}
    working_sets_before: dict[str, int] = {}
    for exercise_id, by_workout in newest.items():
        sessions = list(by_workout.values())
        working = [session for session in sessions if session.working_sets]
        shown[exercise_id] = (
            sessions[0],
            working[0] if working and working[0] is not sessions[0] else None,
        )
        if len(working) > 1 and working[1].working_sets > working[0].working_sets:
            working_sets_before[exercise_id] = working[1].working_sets
    sets_by_movement: dict[str, list[WorkoutSetRead]] = defaultdict(list)
    movement_ids = [
        movement_id
        for pair in shown.values()
        for session in pair
        if session is not None
        for movement_id in session.movement_notes
    ]
    if movement_ids:
        for item in db.scalars(
            select(WorkoutSet)
            .where(WorkoutSet.movement_id.in_(movement_ids), WorkoutSet.completed.is_(True))
            .order_by(WorkoutSet.order_index)
        ):
            sets_by_movement[item.movement_id].append(WorkoutSetRead.model_validate(item))

    def session_read(exercise_id: str, which: int) -> ExerciseLatestSessionRead | None:
        session = shown.get(exercise_id, (None, None))[which]
        return None if session is None else session.read(sets_by_movement)

    def cardio_fields(bests: CardioBests | None) -> dict:
        if bests is None:
            return {}
        return CardioBestsRead(
            best_distance_km=bests.distance_km if bests.distance_km >= 0 else None,
            best_duration_seconds=bests.duration_seconds if bests.duration_seconds >= 0 else None,
            best_times=[
                DistanceTimeRead(distance_km=distance, seconds=seconds)
                for distance, seconds in sorted(bests.times.items())
            ],
        ).model_dump()

    return [
        ExerciseHistoryBaselineRead(
            **cardio_fields(cardio_bests.get(exercise_id)),
            exercise_id=exercise_id,
            best_relative_strength=relative_bests.get(exercise_id),
            strength_best=strength_best_read(strength_bests.get(exercise_id)),
            estimate_best=strength_best_read(estimate_bests.get(exercise_id)),
            best_weight_kg=max(weights) if weights else None,
            heaviest_weight_kg=heaviest.get(exercise_id),
            reps_by_weight=[
                WeightRepsRead(weight_kg=weight, reps=reps)
                for weight, reps in sorted(weights.items())
            ],
            latest=session_read(exercise_id, 0),
            latest_working=session_read(exercise_id, 1),
            working_sets_before=working_sets_before.get(exercise_id),
            block_bests=[
                BlockHistoryBaselineRead(
                    **cardio_fields(block_cardio[exercise_id].get(block_id)),
                    block_id=block_id,
                    best_relative_strength=block_relative_bests[exercise_id].get(block_id),
                    strength_best=strength_best_read(
                        block_strength_bests[exercise_id].get(block_id)
                    ),
                    estimate_best=strength_best_read(
                        block_estimate_bests[exercise_id].get(block_id)
                    ),
                    best_weight_kg=max(values) if values else None,
                    reps_by_weight=[
                        WeightRepsRead(weight_kg=weight, reps=reps)
                        for weight, reps in sorted(values.items())
                    ],
                )
                for block_id in {**block_weights[exercise_id], **block_cardio[exercise_id]}
                for values in [block_weights[exercise_id].get(block_id, {})]
            ],
            fresh_start_bests=[
                FreshStartBaselineRead(
                    **cardio_fields(fresh_cardio[exercise_id].get(start)),
                    start_date=start,
                    best_relative_strength=fresh_relative_bests[exercise_id].get(start),
                    strength_best=strength_best_read(fresh_strength_bests[exercise_id].get(start)),
                    estimate_best=strength_best_read(fresh_estimate_bests[exercise_id].get(start)),
                    best_weight_kg=max(values) if values else None,
                    reps_by_weight=[
                        WeightRepsRead(weight_kg=weight, reps=reps)
                        for weight, reps in sorted(values.items())
                    ],
                )
                for start in {**fresh_weights[exercise_id], **fresh_cardio[exercise_id]}
                for values in [fresh_weights[exercise_id].get(start, {})]
            ],
        )
        for exercise_id, weights in reps_by_weight.items()
    ]


@router.post("/workouts", response_model=TrainingWorkoutRead, status_code=201)
def create_workout(
    payload: TrainingWorkoutCreate,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    response: Response,
) -> TrainingWorkout:
    user_id = user.id
    client_session_id = str(payload.client_session_id) if payload.client_session_id else None

    def saved_session() -> TrainingWorkout | None:
        if client_session_id is None:
            return None
        return db.scalar(
            select(TrainingWorkout)
            .where(
                TrainingWorkout.user_id == user_id,
                TrainingWorkout.client_session_id == client_session_id,
            )
            .options(*workout_options())
        )

    existing = saved_session()
    if existing is not None:
        check_repeated_finish(existing, exercises_once(db, settings, user_id, payload))
        report_workout_revision(response, db, user_id)
        return repeated_finish(db, user, client_session_id, existing)
    try:
        workout = insert_workout(db, user, settings, payload)
    except IntegrityError:
        db.rollback()
        existing = saved_session()
        if existing is not None:
            check_repeated_finish(existing, exercises_once(db, settings, user_id, payload))
            report_workout_revision(response, db, user_id)
            return repeated_finish(db, user, client_session_id, existing)
        raise
    saved = load_workout(db, user.id, workout.id)
    report_workout_revision(response, db, user_id)
    return with_trained_with(db, user, saved)


def exercises_once(
    db: Session, settings: Settings, user_id: str, payload: TrainingWorkoutCreate
) -> TrainingWorkoutCreate:
    """The workout as it is saved after a merge: no merged exercise, and none twice for nothing.

    A save calls it after its first write, which takes the lock: another device can merge an
    exercise away until then.
    """
    rules = join_rules(db, settings, exercise_aliases(db, user_id), payload)
    return with_exercises_once(payload, rules)


def insert_workout(
    db: Session, user: User, settings: Settings, payload: TrainingWorkoutCreate
) -> TrainingWorkout:
    """Save a new workout and end its live draft; shared by the API and auto-save."""
    client_session_id = str(payload.client_session_id) if payload.client_session_id else None
    limits = load_account_limits(db, settings)
    check_workout_size(payload, limits, user)
    check_account_total(
        db,
        user,
        TrainingWorkout,
        limits.workouts_per_account,
        "workouts_per_account",
        WORKOUT_NOT_SAVED,
    )
    logged = logged_cardio(payload)
    if logged:
        check_account_total(
            db,
            user,
            CardioSession,
            limits.cardio_sessions_per_account,
            "cardio_sessions_per_account",
            CARDIO_NOT_SAVED,
        )
    workout = TrainingWorkout(
        user_id=user.id,
        client_session_id=client_session_id,
        name=payload.name,
        workout_date=payload.workout_date,
        category=payload.category,
        notes=payload.notes,
        duration_minutes=payload.duration_minutes,
        start_time=payload.start_time,
        end_time=payload.end_time,
    )
    db.add(workout)
    # Reserve the session before writing its contents (IntegrityError for a duplicate). A
    # second device/tab or a retry after a lost response must not insert another workout.
    db.flush()
    payload = exercises_once(db, settings, user.id, payload)
    replace_workout_contents(db, user.id, workout, payload, is_new=True)
    finish_shared_draft(db, user.id, client_session_id, payload)
    db.flush()
    sync_workout_cardio_sessions(db, workout, logged=logged)
    rebuild_personal_records(db, user.id, exercise_ids_in(workout))
    bump_workout_cache_revision(db, user.id)
    # Train together: remember who it was trained with and leave as finished, in this commit.
    trained = link_trained_together(db, user.id, client_session_id, workout.id)
    db.commit()
    backfill_completed_video_links(db, workout.workout_date, user_id=user.id)
    presence_hub.active_workout_changed(user.id)
    presence_hub.train_together_changed(*trained)
    return workout


@router.get("/workouts/export.csv")
def export_workout_csv(
    db: DbSession,
    user: CurrentUser,
    start_date: date | None = None,
    end_date: date | None = None,
    workout_id: str | None = None,
) -> Response:
    return one_moment(db, lambda: workout_csv(db, user, start_date, end_date, workout_id))


def workout_csv(
    db: Session,
    user: User,
    start_date: date | None,
    end_date: date | None,
    workout_id: str | None,
) -> Response:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="Start date must not be after end date.")
    statement = (
        select(TrainingWorkout)
        .where(TrainingWorkout.user_id == user.id)
        .options(*workout_options())
        .order_by(TrainingWorkout.workout_date, TrainingWorkout.created_at)
    )
    if workout_id:
        # One saved session, with only the cardio logged inside it.
        workouts = list(db.scalars(statement.where(TrainingWorkout.id == workout_id)))
        if not workouts:
            raise HTTPException(status_code=404, detail="Workout not found.")
        cardio_sessions = db.scalars(
            select(CardioSession).where(
                CardioSession.user_id == user.id,
                CardioSession.source_workout_id == workout_id,
            )
        )
        content = export_workouts(workouts, list(cardio_sessions))
        filename = f"workout-{workouts[0].workout_date.isoformat()}.csv"
        return Response(
            content=content.encode("utf-8-sig"),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    if start_date:
        statement = statement.where(TrainingWorkout.workout_date >= start_date)
    if end_date:
        statement = statement.where(TrainingWorkout.workout_date <= end_date)
    workouts = list(db.scalars(statement))
    cardio_statement = select(CardioSession).where(CardioSession.user_id == user.id)
    if start_date:
        cardio_statement = cardio_statement.where(CardioSession.session_date >= start_date)
    if end_date:
        cardio_statement = cardio_statement.where(CardioSession.session_date <= end_date)
    content = export_workouts(workouts, list(db.scalars(cardio_statement)))
    filename = f"relay-workouts-{member_today().isoformat()}.csv"
    return Response(
        content=content.encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def read_workout_csv(file: UploadFile) -> bytes:
    if file.content_type not in {
        None,
        "text/csv",
        "text/tab-separated-values",
        "text/plain",
        "application/vnd.ms-excel",
        "application/octet-stream",
    }:
        raise HTTPException(status_code=415, detail="Choose a CSV or tab-separated text file.")
    raw = file.file.read(20 * 1024 * 1024 + 1)
    file.file.close()
    if len(raw) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV imports are limited to 20 MB.")
    return raw


def check_import_plan(
    db: Session, user: User, limits: AccountLimits, plan: ImportPlan, *, reviewing: bool = False
) -> None:
    additions = [session for session in plan.sessions if not session.duplicate]
    if additions and not user.is_admin:
        count = db.scalar(
            select(func.count(TrainingWorkout.id)).where(TrainingWorkout.user_id == user.id)
        )
        if count + len(additions) > limits.workouts_per_account:
            raise refuse(user, "workouts_per_account", IMPORT_NOT_SAVED)
    # Review must remain available when mapping can avoid creating custom entries.
    if plan.new_exercises and not user.is_admin and not reviewing:
        count = db.scalar(
            select(func.count(Exercise.id)).where(
                Exercise.user_id == user.id, Exercise.is_custom.is_(True)
            )
        )
        if count + len(plan.new_exercises) > limits.custom_exercises_per_account:
            raise refuse(user, "custom_exercises_per_account", IMPORT_NOT_SAVED)
    for session in additions:
        exercises = {
            row.exercise_id or canonical_exercise_name(row.exercise_name).casefold()
            for row in session.rows
        }
        if len(exercises) > limits.exercises_per_workout:
            raise refuse(user, "exercises_per_workout", IMPORT_NOT_SAVED)
        if len(session.rows) > limits.sets_per_workout:
            raise refuse(user, "sets_per_workout", IMPORT_NOT_SAVED)


def parse_exercise_mappings(raw: str) -> dict[str, str]:
    try:
        value = json.loads(raw)
    except (ValueError, TypeError) as error:
        raise CsvImportError("Exercise mappings must be a JSON object.") from error
    if not isinstance(value, dict) or any(
        not isinstance(key, str) or not isinstance(target, str) for key, target in value.items()
    ):
        raise CsvImportError("Exercise mappings must contain exercise names and IDs.")
    return value


@router.get("/workouts/import/batches", response_model=list[ImportBatchRead])
def list_import_batches(db: DbSession, user: CurrentUser) -> list[ImportBatchRead]:
    batches = db.scalars(
        select(ImportBatch)
        .where(ImportBatch.user_id == user.id)
        .order_by(ImportBatch.created_at.desc(), ImportBatch.id.desc())
    )
    workout_ids = set(
        db.scalars(select(TrainingWorkout.id).where(TrainingWorkout.user_id == user.id))
    )
    measurement_ids = set(
        db.scalars(select(BodyMeasurement.id).where(BodyMeasurement.user_id == user.id))
    )
    return [
        ImportBatchRead(
            id=batch.id,
            file_name=batch.file_name,
            source=batch.source,
            created_at=as_utc(batch.created_at),
            workouts=len(set(batch.workout_ids) & workout_ids),
            body_measurements=sum(item["id"] in measurement_ids for item in batch.measurements),
        )
        for batch in batches
    ]


# What a member sets up with an exercise is saved by its id: splits, a workout type's exercises,
# machine settings and matched weights.
EXERCISE_SETUP_PREFIXES = ("routine:", "type_exercises:", "machine_settings:", "weight_mapping:")


def saved_exercise_setup(db: Session, user_id: str) -> str:
    """Everything an account set up with exercises and its live workout, as text to find an
    exercise's id in, so that an undo never removes one that something still points at."""
    saved = db.execute(
        select(UserSetting.key, UserSetting.value).where(
            UserSetting.user_id == user_id,
            or_(*(UserSetting.key.startswith(prefix) for prefix in EXERCISE_SETUP_PREFIXES)),
        )
    )
    active = db.get(ActiveWorkoutSync, user_id)
    live = json.dumps([active.draft, active.auto_save]) if active else ""
    return "\n".join([live, *(f"{key} {value}" for key, value in saved)])


@router.delete("/workouts/import/batches/{batch_id}", response_model=ImportUndoRead)
def undo_import_batch(
    batch_id: str, db: DbSession, user: CurrentUser, settings: SettingsDependency
) -> ImportUndoRead:
    # Serialize undo with imports so another batch cannot claim entries being removed.
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    batch = get_owned(db, ImportBatch, batch_id, user.id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Import batch was not found.")
    workout_ids = list(
        db.scalars(
            select(TrainingWorkout.id).where(
                TrainingWorkout.user_id == user.id, TrainingWorkout.id.in_(batch.workout_ids)
            )
        )
    )
    photo_files = workout_photo_files(db, WorkoutPhoto.workout_id.in_(workout_ids))
    if workout_ids:
        # Everybody's saves wait for this, so a whole history goes in two statements rather than
        # row by row. The database deletes what belongs to a workout with it (ON DELETE CASCADE).
        db.execute(
            delete(CardioSession).where(
                CardioSession.user_id == user.id, CardioSession.source_workout_id.in_(workout_ids)
            )
        )
        db.execute(
            delete(TrainingWorkout).where(
                TrainingWorkout.user_id == user.id, TrainingWorkout.id.in_(workout_ids)
            )
        )
        # Friends' windows learn by themselves only of workouts deleted one by one.
        friend_activity.mark(db, user.id)
    removed = preserved = exercises_removed = 0
    for snapshot in batch.measurements:
        item = get_owned(db, BodyMeasurement, snapshot["id"], user.id)
        if item is not None:
            if measurement_snapshot(item) == snapshot:
                db.delete(item)
                removed += 1
            else:
                preserved += 1
    db.flush()
    merged_targets = set(exercise_aliases(db, user.id).values())
    setup = saved_exercise_setup(db, user.id) if batch.exercises else ""
    for snapshot in batch.exercises:
        exercise = get_owned(db, Exercise, snapshot["id"], user.id)
        if (
            exercise is not None
            and exercise.id not in merged_targets
            and exercise.id not in setup
            and exercise_snapshot(exercise) == snapshot
            and not exercise.is_favorite
            and not exercise.movements
            and not exercise.machine_photos
            and not exercise.muscle_contributions
        ):
            db.delete(exercise)
            exercises_removed += 1
    forget_import(db, batch)
    db.delete(batch)
    db.flush()
    rebuild_personal_records(db, user.id)
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()
    delete_workout_photo_files(settings, photo_files)
    return ImportUndoRead(
        workouts_removed=len(workout_ids),
        body_measurements_removed=removed,
        body_measurements_preserved=preserved,
        exercises_removed=exercises_removed,
    )


@router.post("/workouts/import/preview", response_model=CsvImportPreviewRead)
def preview_workout_csv(
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    file: Annotated[UploadFile, File(...)],
    source: Annotated[Literal["gym", "strengthlevel", "hevy", "strong"], Form()] = "gym",
    weight_unit: Annotated[Literal["kg", "lb"], Form()] = "kg",
    distance_unit: Annotated[Literal["km", "mi"], Form()] = "km",
    exercise_mappings: Annotated[str, Form()] = "{}",
    restore_deleted: Annotated[bool, Form()] = False,
    leave_out_similar: Annotated[bool, Form()] = False,
) -> CsvImportPreviewRead:
    raw = read_workout_csv(file)
    try:
        plan = plan_import(
            db,
            user.id,
            raw,
            source=source,
            weight_unit=weight_unit,
            distance_unit=distance_unit,
            exercise_mappings=parse_exercise_mappings(exercise_mappings),
            restore_deleted=restore_deleted,
            leave_out_similar=leave_out_similar,
        )
    except CsvImportError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    check_import_plan(db, user, load_account_limits(db, settings), plan, reviewing=True)
    return CsvImportPreviewRead(
        exercise_matches=plan.exercise_matches,
        available_exercises=[
            {"id": item.id, "name": item.name, "kind": item.kind}
            for item in db.scalars(
                select(Exercise).where(Exercise.user_id == user.id).order_by(Exercise.name)
            )
        ],
        sessions=[
            CsvImportSessionRead(
                workout_date=session.workout_date,
                name=session.name,
                exercises=list(
                    dict.fromkeys(
                        canonical_exercise_name(row.exercise_name) for row in session.rows
                    )
                ),
                sets=len(session.rows),
                duplicate=session.duplicate,
                deleted=session.deleted,
                similar=session.similar,
            )
            for session in review_order(plan.sessions)
        ],
        workouts_to_create=sum(not session.duplicate for session in plan.sessions),
        workouts_to_skip=sum(session.duplicate for session in plan.sessions),
        workouts_deleted=sum(session.deleted for session in plan.sessions),
        workouts_similar=sum(session.similar for session in plan.sessions),
        sets_to_import=sum(len(session.rows) for session in plan.sessions if not session.duplicate),
        new_exercises=plan.new_exercises,
        warnings=plan.warnings,
        body_measurements_to_create=plan.body_measurements_to_create,
        body_measurements_to_skip=plan.body_measurements_to_skip,
    )


@router.post("/workouts/import", response_model=CsvImportRead, status_code=201)
def import_workout_csv(
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    file: Annotated[UploadFile, File(...)],
    source: Annotated[Literal["gym", "strengthlevel", "hevy", "strong"], Form()] = "gym",
    weight_unit: Annotated[Literal["kg", "lb"], Form()] = "kg",
    distance_unit: Annotated[Literal["km", "mi"], Form()] = "km",
    exercise_mappings: Annotated[str, Form()] = "{}",
    restore_deleted: Annotated[bool, Form()] = False,
    leave_out_similar: Annotated[bool, Form()] = False,
) -> CsvImportRead:
    raw = read_workout_csv(file)
    try:
        # Serialize comparison and writes, including two imports that finish together.
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        plan = plan_import(
            db,
            user.id,
            raw,
            source=source,
            weight_unit=weight_unit,
            distance_unit=distance_unit,
            exercise_mappings=parse_exercise_mappings(exercise_mappings),
            restore_deleted=restore_deleted,
            leave_out_similar=leave_out_similar,
        )
        check_import_plan(db, user, load_account_limits(db, settings), plan)
        summary = import_workouts(
            db,
            user.id,
            raw,
            plan=plan,
            on_workout=sync_workout_cardio_sessions,
            batch=ImportBatch(
                user_id=user.id,
                file_name=(file.filename or "Import").replace("\\", "/").split("/")[-1][:200],
                source=source,
            ),
        )
        if summary.workouts_created or summary.body_measurements_created:
            rebuild_personal_records(db, user.id)
            bump_workout_cache_revision(db, user.id)
        db.commit()
    except CsvImportError as error:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(error)) from error
    except Exception:
        db.rollback()
        raise
    return CsvImportRead(**summary.__dict__)


@router.get("/workouts/{workout_id}", response_model=TrainingWorkoutRead)
def get_workout(workout_id: str, db: DbSession, user: CurrentUser) -> TrainingWorkout:
    return one_moment(
        db, lambda: with_trained_with(db, user, load_workout(db, user.id, workout_id))
    )


@router.put("/workouts/{workout_id}", response_model=TrainingWorkoutRead)
def update_workout(
    workout_id: str,
    payload: TrainingWorkoutCreate,
    db: DbSession,
    user: CurrentUser,
    settings: SettingsDependency,
    response: Response,
    client_version: ClientVersion = None,
    check_awards: bool = False,
) -> TrainingWorkout:
    """Replace a saved workout. With ``check_awards``, a save that would take away a border or
    badge the account has is refused with 409 ``awards_at_stake``, which lists them, and changes
    nothing; the app asks and saves again without it. Older apps don't send it."""
    workout = load_workout(db, user.id, workout_id)
    if payload.active_workout_revision is not None:
        active = db.get(ActiveWorkoutSync, user.id)
        if (
            active
            and active.draft is None
            and payload.active_workout_session_id
            and active.session_id == str(payload.active_workout_session_id)
        ):
            check_repeated_finish(workout, exercises_once(db, settings, user.id, payload))
            report_workout_revision(response, db, user.id)
            return repeated_finish(db, user, str(payload.active_workout_session_id), workout)
    try:
        replace_workout(
            db, user, settings, workout, payload, client_version, check_awards=check_awards
        )
    except WorkoutConflict:
        db.rollback()
        db.expire_all()
        workout = load_workout(db, user.id, workout_id)
        active = db.get(ActiveWorkoutSync, user.id)
        session = str(payload.active_workout_session_id)
        still_live = active and active.draft is not None and active.session_id == session
        if still_live or not already_saved(workout, exercises_once(db, settings, user.id, payload)):
            raise
        # Refused only because this same save got here first and its answer was lost.
        report_workout_revision(response, db, user.id)
        return with_trained_with(db, user, workout)
    saved = load_workout(db, user.id, workout.id)
    report_workout_revision(response, db, user.id)
    return with_trained_with(db, user, saved)


def awards_at_stake(loss: BorderImpactRead) -> HTTPException:
    """Refuses an edit that would take away borders or badges, and lists them."""
    refusal = api_error(
        409, "awards_at_stake", "These changes would take away a border or badge you have."
    )
    refusal.detail["error"]["awards"] = loss.model_dump(mode="json")
    return refusal


def replace_workout(
    db: Session,
    user: User,
    settings: Settings,
    workout: TrainingWorkout,
    payload: TrainingWorkoutCreate,
    client_version: str | None,
    *,
    check_awards: bool = False,
) -> None:
    """Replace a saved workout, ending a resumed live draft; shared by the API and auto-save.

    With ``check_awards`` it raises ``awards_at_stake`` instead of saving an edit that would take
    away a border or badge.
    """
    # Refuse a stale editor before changing anything. Without a base revision (an older app
    # version) the workout is replaced unconditionally, as it was before revisions existed.
    advance_workout_revision(db, workout, payload.base_revision)
    # Nothing can change from here on. Another device may have merged an exercise, or saved the
    # workout, since it was loaded.
    workout_id = workout.id
    stored = select(WorkoutMovement.id, WorkoutMovement.exercise_id).where(
        WorkoutMovement.workout_id == workout_id
    )
    loaded = {(movement.id, movement.exercise_id) for movement in workout.movements}
    if {tuple(row) for row in db.execute(stored)} != loaded:
        db.expire(workout)
        workout = load_workout(db, user.id, workout_id)
    payload = preserve_unknown_workout_fields(payload, workout, client_version)
    payload = exercises_once(db, settings, user.id, payload)
    places: dict[int, int | None] = {movement.order_index: None for movement in workout.movements}
    for place, movement in entries_before(workout.movements, payload.movements).items():
        places[movement.order_index] = place
    check_workout_size(payload, load_account_limits(db, settings), user, existing=workout)
    # Another device may have merged an exercise since the workout was loaded.
    stored = select(WorkoutMovement.exercise_id).where(WorkoutMovement.workout_id == workout.id)
    replaced = set(db.scalars(stored))
    replace_workout_contents(db, user.id, workout, payload)
    move_cardio_sessions(db, workout, places)
    finish_shared_draft(
        db,
        user.id,
        str(payload.active_workout_session_id) if payload.active_workout_session_id else None,
        payload,
    )
    clear_emptied_cardio_metrics(db, workout, payload)
    db.flush()
    sync_workout_cardio_sessions(db, workout, logged=logged_cardio(payload))
    rebuild_personal_records(db, user.id, replaced | exercise_ids_in(workout))
    bump_workout_cache_revision(db, user.id)
    # Train together: a resumed draft saved from a session links the workout too.
    session = payload.active_workout_session_id
    trained = link_trained_together(db, user.id, str(session) if session else None, workout.id)
    if check_awards:
        db.flush()
        today = latest_day()
        history = load_border_history(db, user, today)
        missing = missing_awards(db, user, history, today)
        if any(missing):
            # Undone before the second look, so no other save waits for it.
            workout_id = workout.id
            db.rollback()
            loss = one_moment(db, lambda: edit_impact(db, user, missing, today))
            if loss.borders or loss.badges:
                raise awards_at_stake(loss)
            # Another device can have deleted it meanwhile: not found, as on any other save.
            workout = load_workout(db, user.id, workout_id)
            return replace_workout(db, user, settings, workout, payload, client_version)
        reconcile_awards_with(db, user, history, today)
    else:
        reconcile_profile_awards(db, user)
    db.commit()
    backfill_completed_video_links(db, workout.workout_date, user_id=user.id)
    presence_hub.active_workout_changed(user.id)
    presence_hub.train_together_changed(*trained)


@router.get("/workouts/{workout_id}/border-impact", response_model=BorderImpactRead)
def workout_border_impact(workout_id: str, db: DbSession, user: CurrentUser) -> BorderImpactRead:
    """The borders deleting this workout would take away, for the delete confirmation."""
    return one_moment(db, lambda: border_impact(db, user, load_workout(db, user.id, workout_id)))


@router.delete("/workouts/{workout_id}", status_code=204)
def delete_workout(
    workout_id: str, db: DbSession, user: CurrentUser, settings: SettingsDependency
) -> None:
    lock_before_reading(db)
    workout = load_workout(db, user.id, workout_id)
    exercise_ids = exercise_ids_in(workout)
    db.execute(delete(CardioSession).where(CardioSession.source_workout_id == workout.id))
    # Read after the first delete: from then on nobody else can add a photo to this workout.
    photo_files = workout_photo_files(db, WorkoutPhoto.workout_id == workout.id)
    db.delete(workout)
    db.flush()
    rebuild_personal_records(db, user.id, exercise_ids)
    bump_workout_cache_revision(db, user.id)
    reconcile_profile_awards(db, user)
    db.commit()
    delete_workout_photo_files(settings, photo_files)


@router.delete("/sample-data", status_code=204)
def delete_sample_data(db: DbSession, user: CurrentUser, settings: SettingsDependency) -> None:
    # From here on nobody else can add a photo, whose files would stay behind.
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    samples = list(
        db.scalars(
            select(TrainingWorkout).where(
                TrainingWorkout.user_id == user.id, TrainingWorkout.is_sample.is_(True)
            )
        )
    )
    photo_files = workout_photo_files(
        db, WorkoutPhoto.workout_id.in_([workout.id for workout in samples])
    )
    for workout in samples:
        db.delete(workout)
    for measurement in db.scalars(
        select(BodyMeasurement).where(
            BodyMeasurement.user_id == user.id, BodyMeasurement.is_sample.is_(True)
        )
    ):
        db.delete(measurement)
    db.flush()
    rebuild_personal_records(db, user.id)
    bump_workout_cache_revision(db, user.id)
    db.commit()
    delete_workout_photo_files(settings, photo_files)


def completed_working_sets(workout: AnyWorkout) -> list[WorkoutSet | Row]:
    return [item for movement in workout.movements for item in working_sets(movement)]


def display_categories(items: Sequence[AnyWorkout]) -> list[WorkoutCategory]:
    """Collapse a day to one strength colour plus cardio when both occurred."""
    has_cardio = False
    strength_categories: list[WorkoutCategory] = []
    for workout in items:
        movement_categories = {movement.exercise.category for movement in workout.movements}
        has_cardio = has_cardio or WorkoutCategory.CARDIO in movement_categories
        non_cardio = movement_categories - {WorkoutCategory.CARDIO}
        if non_cardio:
            category = workout.category
            if category == WorkoutCategory.CARDIO:
                category = (
                    next(iter(non_cardio)) if len(non_cardio) == 1 else WorkoutCategory.FULL_BODY
                )
            strength_categories.append(category)
        elif workout.category == WorkoutCategory.CARDIO:
            has_cardio = True
        else:
            strength_categories.append(workout.category)
    unique_strength = list(dict.fromkeys(strength_categories))
    if len(unique_strength) > 1:
        unique_strength = [WorkoutCategory.FULL_BODY]
    return [*unique_strength, *([WorkoutCategory.CARDIO] if has_cardio else [])]


def body_measurements_by_date(db: Session, user_id: str) -> Sequence[Row]:
    """Every weigh-in's ``measurement_date`` and ``weight_kg``, oldest first."""
    return db.execute(
        select(BodyMeasurement.measurement_date, BodyMeasurement.weight_kg)
        .where(BodyMeasurement.user_id == user_id)
        .order_by(BodyMeasurement.measurement_date)
    ).all()


def build_heatmap(
    workouts: Sequence[AnyWorkout],
    measurements: Sequence[Row],
    catalog: list[WorkoutTypeRead] | None = None,
) -> list[HeatmapDay]:
    """Calendar days for ``workouts``; ``measurements`` must be sorted by date."""
    measurement_dates = [item.measurement_date for item in measurements]
    builtin_types = {
        item.id: item
        for item in (
            catalog
            or [
                WorkoutTypeRead(
                    id=key,
                    name=name,
                    color=getattr(DEFAULT_WORKOUT_TYPE_COLORS, key),
                    is_custom=False,
                    archived=False,
                )
                for key, name in DEFAULT_NAMES.items()
            ]
        )
        if not item.is_custom
    }

    def display_types(items: Sequence[AnyWorkout]) -> list[WorkoutTypeRead]:
        distinct: dict[str, WorkoutTypeRead] = {}
        for item in items:
            if item.workout_type is not None:
                custom = WorkoutTypeRead.model_validate(item.workout_type)
                distinct[custom.id] = custom
                if any(
                    movement.exercise.kind == ExerciseKind.CARDIO for movement in item.movements
                ):
                    distinct["cardio"] = builtin_types["cardio"]
            else:
                for category in display_categories([item]):
                    distinct[category.value] = builtin_types[category.value]
        return list(distinct.values())

    def bodyweight_on(workout_date: date) -> float | None:
        # Bisect rather than scan: years of daily check-ins made a scan per exercise quadratic.
        index = bisect_right(measurement_dates, workout_date)
        return measurements[index - 1].weight_kg if index else None

    day_groups: dict[date, list[AnyWorkout]] = defaultdict(list)
    for workout in workouts:
        day_groups[workout.workout_date].append(workout)
    return [
        HeatmapDay(
            workout_date=workout_date,
            categories=display_categories(items),
            workout_types=display_types(items),
            workout_count=len(items),
            set_count=sum(len(completed_working_sets(item)) for item in items),
            workouts=[
                CalendarWorkoutRead(
                    id=item.id,
                    name=item.name,
                    category=item.category,
                    workout_type_id=item.workout_type_id,
                    workout_type=(
                        WorkoutTypeRead.model_validate(item.workout_type)
                        if item.workout_type is not None
                        else None
                    ),
                    duration_minutes=item.duration_minutes,
                    exercises=[
                        CalendarExerciseRead(
                            exercise_name=movement.exercise.name,
                            kind=movement.exercise.kind,
                            set_count=len(sets),
                            bodyweight_kg=bodyweight_on(item.workout_date)
                            or next(
                                (
                                    set_item.bodyweight_kg
                                    for set_item in sets
                                    if set_item.bodyweight_kg is not None
                                ),
                                None,
                            ),
                        )
                        for movement in item.movements
                        if (sets := working_sets(movement))
                    ],
                )
                for item in items
            ],
        )
        for workout_date, items in sorted(day_groups.items())
    ]


def workout_history_summary(db: Session, user_id: str) -> WorkoutHistorySummaryRead:
    total, strength, first, last = db.execute(
        select(
            func.count(TrainingWorkout.id),
            func.coalesce(func.sum(case((is_cardio_only_workout(), 0), else_=1)), 0),
            func.min(TrainingWorkout.workout_date),
            func.max(TrainingWorkout.workout_date),
        ).where(TrainingWorkout.user_id == user_id)
    ).one()
    sample_id = db.scalar(
        select(TrainingWorkout.id)
        .where(TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(True))
        .limit(1)
    )
    return WorkoutHistorySummaryRead(
        total_workouts=total,
        strength_workouts=strength,
        first_workout_date=first,
        last_workout_date=last,
        has_sample_workouts=sample_id is not None,
    )


@router.get("/dashboard", response_model=DashboardRead)
def read_dashboard(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    calendar_start: date | None = None,
    on_date: date | None = None,
    compact: bool = False,
) -> Response:
    """Today's summary. ``calendar_start`` limits the calendar to recent days so long histories
    open quickly; ``/calendar`` serves older days. Without it, every day is included.

    compact=1 keeps the totals but leaves previous weeks' contribution lists empty.
    """
    # Read on every opening; it changes with the account's data and the date (both in the key).
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(db, lambda: dashboard(db, user, calendar_start, on_date, compact)),
    )


def dashboard(
    db: Session,
    user: User,
    calendar_start: date | None,
    on_date: date | None,
    compact: bool = False,
) -> DashboardRead:
    today = on_date or member_today()
    preferences = training_preferences(db, user.id)
    week_start = start_of_week(today, preferences.week_start)
    # Weekly figures look back four weeks before the oldest week of sets history, so a calendar
    # window never truncates them.
    weekly_lookback = week_start - timedelta(weeks=WEEKLY_SETS_HISTORY_WEEKS, days=21)
    window_start = (
        min(calendar_start, weekly_lookback, today - timedelta(days=27)) if calendar_start else None
    )
    workouts = summary_workouts(db, user.id, window_start)
    this_week = [workout for workout in workouts if week_start <= workout.workout_date <= today]
    measurements = body_measurements_by_date(db, user.id)
    # The calendar and the split's day both name workout types: read them once.
    catalog = workout_type_catalog(db, user.id)

    volume_this_week = sum(
        (item.weight_kg or 0) * (item.reps or 0)
        for workout in this_week
        for item in completed_working_sets(workout)
    )
    heatmap = build_heatmap(
        [
            workout
            for workout in workouts
            if calendar_start is None or workout.workout_date >= calendar_start
        ],
        measurements,
        catalog,
    )

    weekly_groups: dict[date, list[SummaryWorkout]] = defaultdict(list)
    for workout in this_week:
        weekly_groups[workout.workout_date].append(workout)
    weekly_days: list[WeeklyDayBreakdown] = []
    for workout_date, items in sorted(weekly_groups.items(), reverse=True):
        exercise_groups: dict[str, dict[str, object]] = {}
        for workout in items:
            for movement in workout.movements:
                sets = working_sets(movement)
                if not sets:
                    continue
                aggregate = exercise_groups.setdefault(
                    movement.exercise_id,
                    {
                        "exercise": movement.exercise,
                        "set_count": 0,
                        "volume_kg": 0.0,
                    },
                )
                aggregate["set_count"] = int(aggregate["set_count"]) + len(sets)
                aggregate["volume_kg"] = float(aggregate["volume_kg"]) + sum(
                    (item.weight_kg or 0) * (item.reps or 0) for item in sets
                )
        exercises = []
        for aggregate in exercise_groups.values():
            exercise = aggregate["exercise"]
            exercises.append(
                WeeklyExerciseBreakdown(
                    exercise_id=exercise.id,
                    exercise_name=exercise.name,
                    muscle_group=exercise.muscle_group,
                    category=exercise.category,
                    set_count=int(aggregate["set_count"]),
                    volume_kg=round(float(aggregate["volume_kg"]), 1),
                )
            )
        exercises.sort(
            key=lambda item: (item.muscle_group.casefold(), item.exercise_name.casefold())
        )
        day_sets = sum(len(completed_working_sets(item)) for item in items)
        weekly_days.append(
            WeeklyDayBreakdown(
                workout_date=workout_date,
                workout_count=len(items),
                total_sets=day_sets,
                volume_kg=round(
                    sum(
                        (item.weight_kg or 0) * (item.reps or 0)
                        for workout in items
                        for item in completed_working_sets(workout)
                    ),
                    1,
                ),
                workout_names=[item.name for item in items],
                categories=display_categories(items),
                exercises=exercises,
            )
        )

    # Streaks can run back past the loaded window, so they read every training date.
    workout_dates = list(
        db.scalars(
            select(TrainingWorkout.workout_date)
            .where(TrainingWorkout.user_id == user.id)
            .distinct()
            .order_by(TrainingWorkout.workout_date.desc())
        )
    )
    streak = 0
    if workout_dates and workout_dates[0] >= today - timedelta(days=1):
        cursor = workout_dates[0]
        for workout_date in workout_dates:
            if workout_date == cursor:
                streak += 1
                cursor -= timedelta(days=1)
            elif workout_date < cursor:
                break

    earlier_rotation = None
    if window_start is not None and not any(
        workout.category in TRAINING_ROTATION for workout in workouts
    ):
        earlier_rotation = db.scalar(
            select(TrainingWorkout.category)
            .where(
                TrainingWorkout.user_id == user.id,
                TrainingWorkout.workout_date < window_start,
                TrainingWorkout.category.in_(TRAINING_ROTATION),
            )
            .order_by(TrainingWorkout.workout_date.desc(), TrainingWorkout.created_at.desc())
            .limit(1)
        )
    cardio_sessions = list(
        db.scalars(select(CardioSession).where(CardioSession.user_id == user.id))
    )
    attach_body_weights(db, user.id, cardio_sessions)
    cardio_week_start = start_of_week(today, preferences.week_start)
    cardio_minutes_this_week = sum(
        session.duration_minutes
        for session in cardio_sessions
        if cardio_week_start <= session.session_date <= today
    )
    muscle_totals = muscle_volume(workouts, week_start, today)
    personal_cardio = cardio_preferences(db, user.id)
    cardio_weeks = []
    for weeks_ago in range(WEEKLY_SETS_HISTORY_WEEKS + 1):
        start = cardio_week_start - timedelta(weeks=weeks_ago)
        cardio_weeks.append(
            CardioWeekRead(
                week_start=start,
                total_minutes=sum(
                    session.duration_minutes
                    for session in cardio_sessions
                    if start <= session.session_date <= min(start + timedelta(days=6), today)
                ),
                goals=cardio_goal_weeks(cardio_sessions, start, personal_cardio, today),
            )
        )
    current_split = saved_training_split(db, user.id)
    routine_days = split_routine_days(db, user.id, current_split)
    credited = credited_movements(workouts)
    return DashboardRead(
        cardio_goals=cardio_weeks[0].goals,
        cardio_weeks=cardio_weeks,
        workouts_this_week=len(this_week),
        strength_workouts_this_week=sum(not logged_only_cardio(workout) for workout in this_week),
        sets_this_week=sum(len(completed_working_sets(workout)) for workout in this_week),
        volume_this_week_kg=round(volume_this_week, 1),
        current_streak=streak,
        week_streak=week_streak(
            {*workout_dates, *(session.session_date for session in cardio_sessions)},
            today,
            preferences.week_start,
        ),
        total_cardio_sessions=len(cardio_sessions),
        cardio_dates_without_workout=sorted(
            session.session_date for session in cardio_sessions if not session.source_workout_id
        ),
        cardio_minutes_this_week=cardio_minutes_this_week,
        cardio_energy_periods=cardio_energy_periods(cardio_sessions, today, preferences.week_start),
        heatmap=heatmap,
        weekly_days=weekly_days,
        recommendation=(
            split_recommendation(
                db,
                user.id,
                today,
                split=current_split,
                catalog=catalog,
                routine_days=routine_days,
            )
            or workout_recommendation(workouts, today, earlier_rotation)
        ),
        training_split=split_read(db, user.id, current_split, today),
        split_routine_days=routine_days,
        weekly_sets=weekly_sets(workouts, today, preferences.week_start, credited=credited),
        weekly_sets_history=[
            weekly_sets(
                workouts,
                today,
                preferences.week_start,
                weeks_ago,
                contributions=not compact,
                credited=credited,
            )
            for weeks_ago in range(1, WEEKLY_SETS_HISTORY_WEEKS + 1)
        ],
        muscle_volume=[
            MuscleVolumeRead(muscle_name=name, set_total=value)
            for name, value in sorted(muscle_totals.items())
        ],
        zone2=zone2_week(
            cardio_sessions,
            cardio_week_start,
            preferences.zone2_goal_minutes,
            personal_cardio,
        ),
        recent_workouts=workouts_by_id(db, [workout.id for workout in workouts[:5]]),
        history=workout_history_summary(db, user.id),
    )


@router.get("/progress", response_model=list[ExerciseLibrarySummaryRead])
def read_exercise_library_progress(
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    block_id: str | None = None,
) -> Response:
    """Account-owned strength summaries, with an eight-week sparkline up to each lift's latest."""
    return conditional_read(
        request, response, db, user, lambda: exercise_library_progress(db, user, block_id)
    )


def exercise_library_progress(
    db: Session, user: User, block_id: str | None
) -> list[ExerciseLibrarySummaryRead]:
    today = member_today()
    block = None
    if block_id:
        block = next((b for b in training_blocks(db, user.id).blocks if b.id == block_id), None)
        if block is None:
            raise HTTPException(404, "Training block was not found.")
    conditions = [
        Exercise.user_id == user.id,
        TrainingWorkout.user_id == user.id,
        Exercise.kind == ExerciseKind.STRENGTH,
        TrainingWorkout.workout_date <= today,
    ]
    if block is not None:
        conditions.append(TrainingWorkout.workout_date >= block.start_date)
        if block.end_date is not None:
            conditions.append(TrainingWorkout.workout_date < block.end_date)
    # The database counts each lift's sessions and hands over, set by set, only the days that its
    # sparkline covers. Whether an assisted set has an estimate depends on the bodyweight that day,
    # which the statement doesn't know, so assisted lifts are read whole.
    assisted_lifts = [
        lift.id
        for lift in db.execute(
            select(Exercise.id, Exercise.name, Exercise.equipment).where(
                Exercise.user_id == user.id
            )
        )
        if body_load(lift.name, lift.equipment).assisted
    ]
    lifts = charted_lifts(user.id, *conditions, read_whole=assisted_lifts)
    rows = db.connection().execute(
        select(
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            WorkoutSet.completed,
            WorkoutSet.warmup,
            WorkoutSet.set_type,
            WorkoutSet.failed,
            WorkoutSet.target_reps,
            WorkoutSet.machine_photo_id,
            WorkoutSet.bodyweight_kg,
            lifts.c.exercise_id,
            lifts.c.session_count,
            lifts.c.first_trained,
            Exercise.name.label("exercise_name"),
            Exercise.equipment,
            *ORDER_COLUMNS,
        )
        .select_from(lifts)
        .join(TrainingWorkout, TrainingWorkout.user_id == lifts.c.user_id)
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .join(Exercise, Exercise.id == lifts.c.exercise_id)
        .where(
            TrainingWorkout.workout_date.between(lifts.c.shown_from, lifts.c.last_date),
            WorkoutMovement.exercise_id == lifts.c.exercise_id,
            working_set_rows(),
        )
    )
    # Exercises with machine weights normalised report every machine in the reference machine's
    # weights, as the progress chart's "All machines" view does.
    factors = normalising_factors(db, user.id)
    bodyweights = BodyweightHistory(db, user.id)
    sessions: dict[str, dict[str, float]] = defaultdict(dict)
    session_counts: dict[str, int] = {}
    workouts: dict[str, Row] = {}
    # Oldest lift first: Home follows the first of the lifts trained equally often. Asking the
    # database for the order makes it choose a slower way through the workouts.
    for row in sorted(rows, key=lambda row: row.first_trained):
        exercise_id = row.exercise_id
        session_counts[exercise_id] = row.session_count
        workouts[row.id] = row
        assisted = body_load(row.exercise_name, row.equipment).assisted
        lifted = (
            lifted_weight(row, row.workout_date, True, bodyweights)
            if assisted
            else (row.weight_kg or 0)
        )
        estimate = estimated_one_rep_max(lifted, row.reps or 0) if is_pr_eligible(row) else 0.0
        if exercise_id in factors and row.machine_photo_id:
            estimate *= factors[exercise_id].get(row.machine_photo_id, 1.0)
        sessions[exercise_id][row.id] = max(sessions[exercise_id].get(row.id, 0), estimate)
    summaries = []
    done = some_oldest_first(db, workouts.values())
    places = {workout.id: place for place, workout in enumerate(done)}
    for exercise_id, values in sessions.items():
        points = [
            (workouts[workout_id].workout_date, values[workout_id])
            for workout_id in sorted(values, key=places.__getitem__)
        ]
        last_date, last_estimate = points[-1]
        latest = round(last_estimate, 1) or None
        # The sparkline covers the eight weeks up to the lift's latest estimate, so lifts that
        # have not been trained recently keep their trend. Best per calendar day keeps repeated
        # sessions from crowding it.
        estimated = [(workout_date, value) for workout_date, value in points if value > 0]
        start = estimated[-1][0] - timedelta(days=56) if estimated else last_date
        daily: dict[date, float] = {}
        for workout_date, value in estimated:
            if workout_date >= start:
                daily[workout_date] = max(daily.get(workout_date, 0), round(value, 1))
        trend = [
            ExerciseTrendPointRead(date=day, estimated_1rm=value)
            for day, value in sorted(daily.items())
        ]
        change = (
            round(trend[-1].estimated_1rm - trend[0].estimated_1rm, 1) if len(trend) > 1 else None
        )
        summaries.append(
            ExerciseLibrarySummaryRead(
                exercise_id=exercise_id,
                session_count=session_counts[exercise_id],
                last_date=last_date,
                latest_estimated_1rm=latest,
                change_kg=change,
                change_percent=round(change / trend[0].estimated_1rm * 100, 1)
                if change is not None
                else None,
                trend=trend,
                normalised=exercise_id in factors,
            )
        )
    return summaries


def movement_machine_id(movement: WorkoutMovement) -> str | None:
    """The one saved machine a movement pinned, or None when it pinned none or several."""
    machine_ids = {photo.merged_into_id or photo.id for photo in movement.machine_photos}
    return machine_ids.pop() if len(machine_ids) == 1 else None


def lifted_weight(
    item: WorkoutSet | Row,
    workout_date: date,
    assisted: bool,
    bodyweights: BodyweightHistory,
) -> float:
    """The weight a set's estimates count: the logged one, or on an assisted lift the body less
    the help. That is 0 while either is unknown."""
    if not assisted:
        return item.weight_kg or 0
    bodyweight = bodyweights.on(workout_date, item.bodyweight_kg)
    if bodyweight is None or item.weight_kg is None:
        return 0.0
    return max(bodyweight - item.weight_kg, 0.0)


def progress_point(
    workout_date: date,
    workout_id: str,
    sets: list[WorkoutSet],
    bodyweights: BodyweightHistory,
    assisted: bool,
) -> ProgressPoint:
    # A set with a missed rep counts for volume but not as the heaviest set. The best set of an
    # assisted lift is the one with the least help.
    best_set = max(
        top_set_candidates(sets),
        key=lambda item: (
            -(float("inf") if item.weight_kg is None else item.weight_kg)
            if assisted
            else (item.weight_kg or 0),
            (item.reps or 0),
        ),
    )
    best_e1rm = max(
        (
            estimated_one_rep_max(
                lifted_weight(item, workout_date, assisted, bodyweights), item.reps or 0
            )
            for item in sets
            if is_pr_eligible(item)
        ),
        default=0.0,
    )
    relative_sets = [
        (
            relative_strength(
                lifted_weight(item, workout_date, assisted, bodyweights),
                bodyweights.on(workout_date, item.bodyweight_kg),
            ),
            item,
        )
        for item in sets
        if is_pr_eligible(item)
    ]
    best_relative = max(
        (entry for entry in relative_sets if entry[0] is not None),
        key=lambda entry: entry[0],
        default=None,
    )
    relative_bodyweight = (
        bodyweights.on(workout_date, best_relative[1].bodyweight_kg) if best_relative else None
    )
    return ProgressPoint(
        relative_strength=best_relative[0] if best_relative else None,
        bodyweight_kg=relative_bodyweight,
        workout_date=workout_date,
        workout_id=workout_id,
        best_weight_kg=best_set.weight_kg or 0,
        best_reps=best_set.reps or 0,
        estimated_1rm=round(best_e1rm, 1),
        volume_kg=round(sum((item.weight_kg or 0) * (item.reps or 0) for item in sets), 1),
        best_rpe=best_set.rpe,
    )


@router.get("/progress/{exercise_id}", response_model=ExerciseProgressRead)
def read_exercise_progress(
    exercise_id: str,
    request: Request,
    response: Response,
    db: DbSession,
    user: CurrentUser,
    block_id: str | None = None,
) -> Response:
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(db, lambda: exercise_progress(exercise_id, db, user, block_id)),
    )


def exercise_progress(
    exercise_id: str, db: Session, user: User, block_id: str | None
) -> ExerciseProgressRead:
    exercise = get_owned(db, Exercise, exercise_id, user.id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise was not found.")
    block = None
    if block_id:
        block = next((b for b in training_blocks(db, user.id).blocks if b.id == block_id), None)
        if block is None:
            raise HTTPException(404, "Training block was not found.")
    movement_query = (
        select(WorkoutMovement)
        .join(TrainingWorkout, WorkoutMovement.workout_id == TrainingWorkout.id)
        .where(
            WorkoutMovement.exercise_id == exercise_id,
            TrainingWorkout.user_id == user.id,
        )
        .options(
            selectinload(WorkoutMovement.workout),
            selectinload(WorkoutMovement.sets),
            selectinload(WorkoutMovement.machine_photos),
        )
        .order_by(WorkoutMovement.workout_id)
    )
    if block is not None:
        movement_query = movement_query.where(TrainingWorkout.workout_date >= block.start_date)
        if block.end_date is not None:
            movement_query = movement_query.where(TrainingWorkout.workout_date < block.end_date)
    movements = list(db.scalars(movement_query))
    bodyweights = BodyweightHistory(db, user.id)
    assisted = body_load(exercise.name, exercise.equipment).assisted
    grouped: dict[str, list[WorkoutSet]] = defaultdict(list)
    by_machine: dict[str, dict[str | None, list[WorkoutSet]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for movement in movements:
        working = [item for item in movement.sets if is_working_set(item)]
        grouped[movement.workout_id].extend(working)
        for item in working:
            by_machine[movement.workout_id][item.machine_photo_id].append(item)
    workouts = some_oldest_first(db, {movement.workout for movement in movements})
    points = [
        progress_point(workout.workout_date, workout.id, sets, bodyweights, assisted)
        for workout in workouts
        if (sets := grouped[workout.id])
    ]
    machine_points = [
        MachineProgressPoint(
            **progress_point(
                workout.workout_date, workout.id, sets, bodyweights, assisted
            ).model_dump(),
            machine_photo_id=machine_id,
        )
        for workout in workouts
        for machine_id, sets in sorted(
            by_machine[workout.id].items(), key=lambda item: item[0] or ""
        )
    ]
    return ExerciseProgressRead(
        exercise=exercise,
        points=points,
        machine_points=machine_points,
        personal_best_weight_kg=(min if assisted else max)(
            (point.best_weight_kg for point in points), default=0
        ),
        personal_best_estimated_1rm=max((point.estimated_1rm for point in points), default=0),
    )

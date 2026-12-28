from __future__ import annotations

from collections import Counter
from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    computed_field,
    field_validator,
    model_validator,
)

from .cardio_zones import CardioGoalWeek, CardioPreferences
from .exercise_aliases import alternative_exercise_names
from .machine_settings import MachineSetting, NumericMachineSetting
from .member_day import member_today
from .models import (
    ExerciseKind,
    MuscleRole,
    PersonalRecordType,
    SetType,
    WorkoutCategory,
)
from .training_metrics import MUSCLE_GROUP_ALIASES, muscle_credits, partial_sets_enabled_on


class MuscleContributionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    muscle_name: str
    role: MuscleRole
    contribution_factor: float


class MuscleSetCreditCreate(BaseModel):
    muscle_name: str = Field(min_length=1, max_length=100)
    sets: Literal[0.5, 1]

    @field_validator("muscle_name", mode="before")
    @classmethod
    def clean_muscle_name(cls, value: str) -> str:
        if isinstance(value, str):
            value = value.strip()
            return MUSCLE_GROUP_ALIASES.get(value, value)
        return value


class ExerciseMerge(BaseModel):
    target_exercise_id: str = Field(min_length=1, max_length=36)


class ExerciseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: WorkoutCategory
    kind: ExerciseKind = ExerciseKind.STRENGTH
    muscle_group: str = Field(min_length=1, max_length=100)
    equipment: str | None = Field(default=None, max_length=100)
    muscle_set_credit: Literal[0.5, 1] = 1
    muscle_set_credits: list[MuscleSetCreditCreate] | None = Field(
        default=None, min_length=1, max_length=100
    )

    @field_validator("name", "muscle_group", "equipment", mode="before")
    @classmethod
    def clean_strings(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_muscle_targets(self) -> ExerciseCreate:
        if self.muscle_set_credits:
            names = [credit.muscle_name.casefold() for credit in self.muscle_set_credits]
            if len(names) != len(set(names)):
                raise ValueError("Choose each target muscle only once.")
            if self.kind != ExerciseKind.CARDIO and self.category != WorkoutCategory.CARDIO:
                self.muscle_group = self.muscle_set_credits[0].muscle_name
        return self


class MuscleSetCreditRead(BaseModel):
    muscle_name: str
    sets: float


class ExercisePartialSetWeekRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    week_start: date
    enabled: bool


class ExerciseRead(BaseModel):
    merged_from_ids: list[str] = Field(default_factory=list)
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: WorkoutCategory
    kind: ExerciseKind
    muscle_group: str
    equipment: str | None
    is_custom: bool
    is_favorite: bool
    # Left out of exercise pickers and lists; history, records and progress are kept.
    hidden: bool = False
    partial_sets_default: bool = Field(default=True, validation_alias="partial_sets_enabled")
    partial_set_weeks: list[ExercisePartialSetWeekRead] = []
    # 1.4 and earlier offer partial and assisted reps on this exercise's sets. Later releases
    # read the account's training preference instead.
    extra_reps_enabled: bool = False
    muscle_contributions: list[MuscleContributionRead] = []

    @computed_field
    @property
    def partial_sets_enabled(self) -> bool:
        return partial_sets_enabled_on(self, member_today())

    @computed_field
    @property
    def alternative_names(self) -> list[str]:
        # Lets the app suggest a standard exercise for a custom one named differently.
        return [] if self.is_custom else alternative_exercise_names(self.name)

    @computed_field
    @property
    def muscle_set_credits(self) -> list[MuscleSetCreditRead]:
        # The read model carries the same calculation inputs as the ORM exercise.
        return [
            MuscleSetCreditRead(muscle_name=name, sets=sets) for name, sets in muscle_credits(self)
        ]

    @computed_field
    @property
    def default_muscle_set_credits(self) -> list[MuscleSetCreditRead]:
        return [
            MuscleSetCreditRead(muscle_name=name, sets=sets)
            for name, sets in muscle_credits(self, include_partial=True)
        ]


class ListedExerciseRead(ExerciseRead):
    """An exercise of the list, also as the answer to a change to it."""

    # Each machine's multiplier to the exercise's reference machine while its weights are
    # normalised, by machine photo id; null while they are not. Apps check live records with it.
    machine_factors: dict[str, float] | None = None


class ExercisePartialSetsUpdate(BaseModel):
    partial_sets_enabled: bool
    week_start: date | None = None


class ExerciseFavoriteUpdate(BaseModel):
    is_favorite: bool


class ExerciseUpdate(BaseModel):
    """Rename or re-describe a custom exercise, or hide any exercise from lists.

    Omitted fields are unchanged. Equipment and muscle credits can only change on a custom
    exercise, for example to match another exercise before merging into it.
    """

    name: str | None = Field(default=None, min_length=1, max_length=160)
    hidden: bool | None = None
    # Strength exercises only: track partial and assisted reps on its sets. Used by 1.4 and
    # earlier; later releases use the account's training preference instead.
    extra_reps_enabled: bool | None = None
    equipment: str | None = Field(default=None, max_length=100)
    muscle_set_credits: list[MuscleSetCreditCreate] | None = Field(
        default=None, min_length=1, max_length=100
    )

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        # A blank name is refused by the length check rather than read as "unchanged".
        return value.strip() if isinstance(value, str) else value

    @field_validator("equipment", mode="before")
    @classmethod
    def clean_equipment(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def unique_muscles(self) -> ExerciseUpdate:
        names = [credit.muscle_name.casefold() for credit in self.muscle_set_credits or []]
        if len(names) != len(set(names)):
            raise ValueError("Choose each target muscle only once.")
        return self


class MachinePhotoCaptionUpdate(BaseModel):
    caption: str = Field(min_length=1, max_length=160)

    @field_validator("caption", mode="before")
    @classmethod
    def clean_caption(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class MachinePhotoImageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    exercise_id: str
    caption: str
    thumbnail_url: str
    # Sized for feed cards and inline views; servers before it leave it out.
    medium_url: str
    full_url: str
    width: int
    height: int
    created_at: datetime


class MachinePhotoRead(MachinePhotoImageRead):
    images: list[MachinePhotoImageRead] = Field(default_factory=list)


class WorkoutPhotoRead(BaseModel):
    """A photo of the whole workout; shared copies swap in URLs their viewer can load."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    thumbnail_url: str
    # Sized for feed cards and inline views; servers before it leave it out.
    medium_url: str
    full_url: str
    width: int
    height: int
    created_at: datetime


class MachinePhotoMerge(MachinePhotoCaptionUpdate):
    photo_ids: list[str] = Field(min_length=2, max_length=100)
    keep_photo_id: str

    @field_validator("photo_ids")
    @classmethod
    def unique_photo_ids(cls, value: list[str]) -> list[str]:
        if len(value) != len(set(value)):
            raise ValueError("Select different machine photos.")
        return value


class MachinePhotoUsageRead(MachinePhotoRead):
    """A saved machine with when, and how often, saved workouts have pinned it."""

    exercise_name: str
    workout_count: int
    last_used_date: date | None


class WorkoutSetCreate(BaseModel):
    machine_photo_id: str | None = Field(default=None, max_length=36)
    reps: int | None = Field(default=None, ge=0, le=10_000)
    # Reps after the full ones: through part of the range, or with help. Apps that predate them
    # leave them out, and a replaced set then keeps what it had (see client_versions).
    partial_reps: int | None = Field(default=None, ge=0, le=10_000)
    assisted_reps: int | None = Field(default=None, ge=0, le=10_000)
    weight_kg: float | None = Field(default=None, ge=0, le=10_000)
    rpe: float | None = Field(default=None, ge=1, le=10)
    rest_seconds: int | None = Field(default=None, ge=0, le=7_200)
    duration_seconds: int | None = Field(default=None, ge=0, le=172_800)
    distance_km: float | None = Field(default=None, ge=0, le=10_000)
    calories_kcal: int | None = Field(default=None, ge=0, le=100_000)
    average_heart_rate_bpm: int | None = Field(default=None, ge=20, le=250)
    incline_percent: float | None = Field(default=None, ge=0, le=100)
    speed_kph: float | None = Field(default=None, ge=0, le=100)
    steps_per_minute: float | None = Field(default=None, ge=0, le=500)
    bodyweight_kg: float | None = Field(default=None, ge=0, le=1_000)
    percentile: float | None = Field(default=None, ge=0, le=100)
    warmup: bool = False
    set_type: SetType = SetType.NORMAL
    failed: bool = False
    target_reps: int | None = Field(default=None, ge=0, le=10_000)
    notes: str | None = Field(default=None, max_length=2_000)
    completed: bool = True

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def synchronize_warmup(self) -> WorkoutSetCreate:
        if self.warmup:
            self.set_type = SetType.WARMUP
        self.warmup = self.set_type == SetType.WARMUP
        return self


class WorkoutCardioMetrics(BaseModel):
    """What the cardio form logs that no set has a place for."""

    average_power_watts: int | None = Field(default=None, ge=1, le=3_000)
    average_mets: float | None = Field(default=None, gt=0, le=50)
    elevation_gain_m: float | None = Field(default=None, ge=0, le=30_000)


class WorkoutMovementCreate(BaseModel):
    exercise_id: str
    notes: str | None = Field(default=None, max_length=2_000)
    machine_photo_ids: list[str] = Field(default_factory=list, max_length=20)
    machine_settings: list[NumericMachineSetting] = Field(default_factory=list, max_length=20)
    superset_key: str | None = Field(default=None, max_length=50)
    # Sent by the cardio form, even with every metric empty: it marks the exercise as a session
    # logged there. Only a session not saved before starts from it, so an edit that leaves it out
    # or sends null keeps the saved metrics, whatever release it comes from.
    cardio_metrics: WorkoutCardioMetrics | None = None
    sets: list[WorkoutSetCreate] = Field(min_length=1, max_length=100)

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value

    @field_validator("machine_photo_ids")
    @classmethod
    def unique_machine_photos(cls, value: list[str]) -> list[str]:
        if len(value) != len(set(value)):
            raise ValueError("Machine photos cannot be pinned more than once.")
        return value


class WorkoutTypeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    color: str
    is_custom: bool
    archived: bool


class WorkoutTypeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class WorkoutTypeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    archived: bool | None = None

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


class TrainingWorkoutCreate(BaseModel):
    client_session_id: UUID | None = None
    active_workout_revision: int | None = Field(default=None, ge=1)
    active_workout_session_id: UUID | None = None
    # Set when no save of this live workout was ever answered, so there is no revision to name.
    active_workout_unanswered: bool = False
    name: str = Field(min_length=1, max_length=200)
    workout_date: date
    category: WorkoutCategory
    workout_type_id: str | None = Field(default=None, max_length=36)
    notes: str | None = Field(default=None, max_length=10_000)
    duration_minutes: int | None = Field(default=None, ge=0, le=1_440)
    start_time: time | None = None
    end_time: time | None = None
    movements: list[WorkoutMovementCreate] = Field(min_length=1, max_length=100)
    # Updates only: the revision the editor loaded. A save based on an older revision is refused
    # with 409. Older app versions omit it and still replace the workout unconditionally.
    base_revision: int | None = Field(default=None, ge=1, le=2_147_483_647)

    @field_validator("name", "notes", mode="before")
    @classmethod
    def clean_strings(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def end_lone_supersets(self) -> TrainingWorkoutCreate:
        """Ungroup an exercise whose superset partners were removed.

        Installed apps still send such a group. It ends here, before the workout is compared or
        stored, so sending the same save again after a lost answer matches what was saved.
        """
        sizes = Counter(movement.superset_key for movement in self.movements)
        for movement in self.movements:
            if movement.superset_key is not None and sizes[movement.superset_key] < 2:
                movement.superset_key = None
        return self

    @model_validator(mode="after")
    def require_completed_set(self) -> TrainingWorkoutCreate:
        if (self.start_time is None) != (self.end_time is None):
            raise ValueError("Workout start and end times must be provided together.")
        if self.start_time is not None and self.end_time is not None:
            start_seconds = (
                self.start_time.hour * 3_600 + self.start_time.minute * 60 + self.start_time.second
            )
            end_seconds = (
                self.end_time.hour * 3_600 + self.end_time.minute * 60 + self.end_time.second
            )
            elapsed_seconds = end_seconds - start_seconds
            if elapsed_seconds < 0:
                elapsed_seconds += 24 * 3_600
            self.duration_minutes = round(elapsed_seconds / 60)
        if not any(item.completed for movement in self.movements for item in movement.sets):
            raise ValueError("A workout must contain at least one completed set.")
        return self


class WorkoutSetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    machine_photo_id: str | None = None
    id: str
    order_index: int
    reps: int | None
    partial_reps: int | None = None
    assisted_reps: int | None = None
    weight_kg: float | None
    rpe: float | None
    rest_seconds: int | None
    duration_seconds: int | None
    distance_km: float | None
    calories_kcal: int | None
    average_heart_rate_bpm: int | None
    incline_percent: float | None
    speed_kph: float | None
    steps_per_minute: float | None
    bodyweight_kg: float | None
    percentile: float | None
    warmup: bool
    set_type: SetType
    failed: bool
    target_reps: int | None
    notes: str | None
    completed: bool


class WorkoutMovementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    order_index: int
    notes: str | None
    exercise: ExerciseRead
    machine_photos: list[MachinePhotoRead] = []
    machine_settings: list[MachineSetting] = Field(default_factory=list)
    superset_group_id: str | None
    superset_name: str | None = None
    sets: list[WorkoutSetRead] = []


class TrainedWithRead(BaseModel):
    """Someone who trained together with the workout's owner, as the viewer may see them."""

    user_id: str
    display_name: str
    username: str
    photo_url: str | None = None


class TrainingWorkoutRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    client_session_id: str | None = None
    name: str
    workout_date: date
    category: WorkoutCategory
    workout_type_id: str | None = None
    workout_type: WorkoutTypeRead | None = None
    notes: str | None
    duration_minutes: int | None
    start_time: time | None
    end_time: time | None
    is_sample: bool
    revision: int = 1
    created_at: datetime
    updated_at: datetime
    movements: list[WorkoutMovementRead] = []
    photos: list[WorkoutPhotoRead] = []
    # Train together: set by train_together.attach_trained_with, empty for older paths.
    trained_with: list[TrainedWithRead] = []
    trained_with_count: int = 0


class WorkoutCacheRevisionRead(BaseModel):
    revision: str


class WorkoutSnapshotRead(BaseModel):
    # Null when the app asks for the workouts without it (include_revision=false).
    revision: str | None
    workouts: list[TrainingWorkoutRead]


class CompactMovementRead(WorkoutMovementRead):
    # Keep the same validation, but serialize the computed exercise fields only once.
    exercise: ExerciseRead = Field(exclude=True)
    exercise_id: str


class CompactWorkoutRead(TrainingWorkoutRead):
    movements: list[CompactMovementRead] = Field(default_factory=list)


class CompactWorkoutSnapshotRead(BaseModel):
    revision: str | None
    workouts: list[CompactWorkoutRead]
    exercises: dict[str, ExerciseRead]


class WorkoutHistorySummaryRead(BaseModel):
    """Whole-log facts, so screens that load recent history in windows know what lies beyond."""

    total_workouts: int
    first_workout_date: date | None
    last_workout_date: date | None
    has_sample_workouts: bool
    # Workouts other than cardio-only sessions, which are counted as cardio.
    strength_workouts: int | None = None


class WeightRepsRead(BaseModel):
    weight_kg: float
    reps: int


class ExerciseLatestSessionRead(BaseModel):
    workout_id: str
    workout_date: date
    workout_name: str
    movement_notes: str | None
    sets: list[WorkoutSetRead]


class BlockStatsRead(BaseModel):
    block_id: str
    name: str
    start_date: date
    deload: bool = False
    workout_count: int
    # Without cardio-only workouts, as every count shown as "Workouts".
    strength_workout_count: int | None = None
    set_count: int
    volume_kg: float
    # Weight and volume PRs dated inside the block, as listed when browsing it.
    pr_count: int


class TrainingBlockSummaryRead(BaseModel):
    """A block's totals next to the last regular block before it, if there is one."""

    block: BlockStatsRead
    previous: BlockStatsRead | None = None


class DistanceTimeRead(BaseModel):
    distance_km: float
    seconds: float


class CardioBestsRead(BaseModel):
    """A cardio exercise's bests, for live distance, time and pace PR checks."""

    best_distance_km: float | None = None
    best_duration_seconds: float | None = None
    # The fastest time over each set distance reached, shortest distance first.
    best_times: list[DistanceTimeRead] = Field(default_factory=list)


class StrengthBestRead(BaseModel):
    """The set holding a strength best: its score and what was lifted, for PR details."""

    # Estimated 1RM / bodyweight (strength_best) or estimated 1RM in kg (estimate_best).
    value: float
    weight_kg: float
    reps: int
    bodyweight_kg: float | None = None
    workout_date: date
    # What the set's weight was multiplied by to compare it, for a normalised machine. Always 1
    # unless the read asked for normalised bests.
    machine_factor: float = 1.0


class HistoryBestRead(CardioBestsRead):
    # Lift / bodyweight: older apps' relative strength baseline. Keep for them.
    best_relative_strength: float | None = None
    # The best estimated 1RM / bodyweight, which relative strength records compare.
    strength_best: StrengthBestRead | None = None
    # The best estimated 1RM, which a set without a known bodyweight must beat.
    estimate_best: StrengthBestRead | None = None
    best_weight_kg: float | None
    reps_by_weight: list[WeightRepsRead]


class BlockHistoryBaselineRead(HistoryBestRead):
    block_id: str


class FreshStartBaselineRead(HistoryBestRead):
    start_date: date


class ExerciseHistoryBaselineRead(CardioBestsRead):
    """An exercise's history before a date, condensed for PR checks and set suggestions."""

    block_bests: list[BlockHistoryBaselineRead] = Field(default_factory=list)
    # Bests within each fresh start this history reaches, until the next fresh start.
    fresh_start_bests: list[FreshStartBaselineRead] = Field(default_factory=list)
    # Lift / bodyweight: older apps' relative strength baseline. Keep for them.
    best_relative_strength: float | None = None
    # The best estimated 1RM / bodyweight, which relative strength records compare.
    strength_best: StrengthBestRead | None = None
    # The best estimated 1RM, which a set without a known bodyweight must beat.
    estimate_best: StrengthBestRead | None = None
    exercise_id: str
    best_weight_kg: float | None
    # The most weight lifted for at least one repetition, as logged, whatever kind of set it was.
    # best_weight_kg leaves out the sets that earn no record: warm-ups, drop sets, missed targets.
    heaviest_weight_kg: float | None = None
    reps_by_weight: list[WeightRepsRead]
    # Its last workout, with every set of it: two of that workout's exercises can have been merged.
    latest: ExerciseLatestSessionRead | None
    # The last one with a working set, when ``latest`` only has warm-ups.
    latest_working: ExerciseLatestSessionRead | None = None
    # How many working sets the workout before that one had, when it had more.
    working_sets_before: int | None = None


class CalendarExerciseRead(BaseModel):
    exercise_name: str
    # Cardio entries are in set_count too, for older apps; newer ones name cardio instead.
    kind: ExerciseKind | None = None
    set_count: int
    bodyweight_kg: float | None


class CalendarWorkoutRead(BaseModel):
    id: str
    name: str
    category: WorkoutCategory
    workout_type_id: str | None = None
    workout_type: WorkoutTypeRead | None = None
    duration_minutes: int | None
    exercises: list[CalendarExerciseRead]


class HeatmapDay(BaseModel):
    workout_date: date
    categories: list[WorkoutCategory]
    workout_types: list[WorkoutTypeRead] = []
    workout_count: int
    set_count: int
    workouts: list[CalendarWorkoutRead]


class WeeklyExerciseBreakdown(BaseModel):
    exercise_id: str
    exercise_name: str
    muscle_group: str
    category: WorkoutCategory
    set_count: int
    volume_kg: float


class WeeklyDayBreakdown(BaseModel):
    workout_date: date
    workout_count: int
    total_sets: int
    volume_kg: float
    workout_names: list[str]
    categories: list[WorkoutCategory]
    exercises: list[WeeklyExerciseBreakdown]


class RoutineSet(BaseModel):
    reps: int | None = Field(default=None, ge=0, le=10_000)
    weight_kg: float | None = Field(default=None, ge=0, le=10_000)
    duration_seconds: int | None = Field(default=None, ge=0, le=172_800)
    distance_km: float | None = Field(default=None, ge=0, le=10_000)
    rest_seconds: int | None = Field(default=None, ge=0, le=7_200)
    set_type: SetType = SetType.NORMAL


class RepRange(BaseModel):
    """The reps to aim for in each working set, such as 8 to 12."""

    min: int = Field(ge=1, le=100)
    max: int = Field(ge=1, le=100)

    @model_validator(mode="after")
    def ordered(self) -> RepRange:
        if self.min > self.max:
            raise ValueError("The lowest reps cannot be more than the highest.")
        return self


class RoutineMovement(BaseModel):
    exercise_id: str
    sets: list[RoutineSet] = Field(min_length=1, max_length=50)
    # Optional target for a planned strength exercise. The logger shows it and suggests more
    # weight once every top set reaches the highest reps.
    rep_range: RepRange | None = None


class RoutineMovementRead(RoutineMovement):
    exercise: ExerciseRead


class WorkoutTypeExercises(BaseModel):
    movements: list[RoutineMovement] = Field(default_factory=list, max_length=20)


class WorkoutTypeExercisesRead(BaseModel):
    workout_type_id: str
    movements: list[RoutineMovementRead] = []


# A mixed day plans more than one workout type, such as Upper body + Cardio. The first type stays
# in ``workout_type_id`` (what older apps read); the others follow here, in order.
MAX_EXTRA_DAY_TYPES = 3
DayTypeId = Annotated[str, Field(min_length=1, max_length=64)]


def _check_extra_types(primary: str | None, extras: list[str]) -> None:
    if primary is None and extras:
        raise ValueError("Rest days cannot include workout types.")
    if primary in extras or len(set(extras)) != len(extras):
        raise ValueError("Choose each workout type once per day.")


class RoutineDay(BaseModel):
    workout_type_id: str | None = None
    extra_workout_type_ids: list[DayTypeId] = Field(
        default_factory=list, max_length=MAX_EXTRA_DAY_TYPES
    )
    movements: list[RoutineMovement] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def rest_has_no_exercises(self) -> RoutineDay:
        if self.workout_type_id is None and self.movements:
            raise ValueError("Rest days cannot contain exercises.")
        _check_extra_types(self.workout_type_id, self.extra_workout_type_ids)
        return self


class RoutineDayRead(RoutineDay):
    workout_type: WorkoutTypeRead | None = None
    # A mixed day's other types, resolved like ``workout_type`` for viewers without them.
    extra_workout_types: list[WorkoutTypeRead] = []
    movements: list[RoutineMovementRead] = []


class RoutineInput(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    # Older clients still send the former per-split visibility switch.
    shared: bool = True
    days: list[RoutineDay] = Field(min_length=1, max_length=28)

    @field_validator("name", mode="before")
    @classmethod
    def trim_routine_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def workout_days(self) -> RoutineInput:
        workouts = [day for day in self.days if day.workout_type_id is not None]
        if not workouts:
            raise ValueError("Include at least one workout day.")
        self.shared = True
        if sum(len(day.movements) for day in self.days) > 200:
            raise ValueError("A split can contain at most 200 exercises.")
        if sum(len(m.sets) for day in self.days for m in day.movements) > 1000:
            raise ValueError("A split can contain at most 1000 sets.")
        return self


SplitProgression = Literal["calendar", "workouts"]


class RoutineSchedule(BaseModel):
    start_date: date
    enabled: bool = True
    progression: SplitProgression = "workouts"


class RoutineSaveInput(RoutineInput):
    schedule: RoutineSchedule | None = None


class RoutineRead(RoutineInput):
    id: str
    days: list[RoutineDayRead]


class RoutineActivation(BaseModel):
    start_date: date
    progression: SplitProgression = "workouts"


class MuscleFrequencyRead(BaseModel):
    muscle_group: str
    sessions_last_7_days: int
    target_sessions: int


class WorkoutRecommendationRead(BaseModel):
    category: WorkoutCategory
    session_name: str
    rotation_next: WorkoutCategory
    reason: str
    muscle_frequency: list[MuscleFrequencyRead]
    workout_type: WorkoutTypeRead | None = None
    is_rest_day: bool = False
    needs_split_update: bool = False
    scheduled_date: date | None = None
    split_name: str | None = None
    routine_day: RoutineDayRead | None = None
    # On a split's rest day: the next training day, which starting a workout then trains.
    next_training_day: WorkoutRecommendationRead | None = None
    # The split day's other workout types on a mixed day; the workout starts as ``workout_type``.
    extra_workout_types: list[WorkoutTypeRead] = Field(default_factory=list)


class WeeklyMuscleContributionRead(BaseModel):
    workout_id: str
    workout_name: str
    workout_date: date
    movement_id: str
    exercise_id: str
    exercise_name: str
    working_sets: int
    credit_per_set: float
    set_credits: float


class WeeklyMuscleSetsRead(BaseModel):
    muscle_group: str
    raw_sets: float
    effective_sets: float
    average_rpe: float | None
    contributions: list[WeeklyMuscleContributionRead] = Field(default_factory=list)


class WeeklySetsRead(BaseModel):
    week_start: date
    week_end: date
    raw_sets: int
    effective_sets: float
    unrated_sets: int
    low_rpe_sets: int
    rpe_logging_percent: float
    muscle_groups: list[WeeklyMuscleSetsRead]


class BodyMeasurementCreate(BaseModel):
    measurement_date: date
    weight_kg: float = Field(gt=0, le=500)
    body_fat_pct: float | None = Field(default=None, ge=1, le=70)
    notes: str | None = Field(default=None, max_length=2_000)

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value


class BodyMeasurementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    measurement_date: date
    weight_kg: float
    body_fat_pct: float | None
    notes: str | None
    is_sample: bool
    created_at: datetime


class BodyMeasurementCsvImportRead(BaseModel):
    measurements_created: int
    measurements_updated: int
    rows_imported: int


class BodyWeightGoalCreate(BaseModel):
    start_date: date
    target_date: date
    start_weight_kg: float = Field(gt=0, le=500)
    target_weight_kg: float = Field(gt=0, le=500)
    maintenance_min_kg: float | None = Field(default=None, gt=0, le=500)
    maintenance_max_kg: float | None = Field(default=None, gt=0, le=500)
    active: bool = True

    @model_validator(mode="after")
    def dates_are_ordered(self) -> BodyWeightGoalCreate:
        if self.target_date < self.start_date:
            raise ValueError("Target date must be on or after the start date.")
        low, high = self.maintenance_min_kg, self.maintenance_max_kg
        if (low is None) != (high is None):
            raise ValueError("Enter both maintenance range limits.")
        if low is not None and high is not None:
            if low >= high:
                raise ValueError("Maintenance minimum must be below the maximum.")
            # Older apps still see a maintain goal at the band's midpoint.
            self.start_weight_kg = self.target_weight_kg = (low + high) / 2
        return self


class BodyWeightGoalRead(BodyWeightGoalCreate):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime


class PersonalRecordRead(BaseModel):
    bodyweight_kg: float | None = None
    scope: Literal["all_time", "block", "fresh_start"] = "all_time"
    block_id: str | None = None
    block_name: str | None = None
    fresh_start_date: date | None = None

    model_config = ConfigDict(from_attributes=True)

    id: str
    exercise_id: str
    workout_id: str
    set_id: str
    achieved_date: date
    record_type: PersonalRecordType
    value: float
    unit: str
    normalized_weight: float | None
    weight_kg: float | None
    formula: str | None
    exercise_name: str | None = None


class MuscleVolumeRead(BaseModel):
    muscle_name: str
    set_total: float


class CardioSessionFields(BaseModel):
    session_date: date
    activity_type: str = Field(min_length=1, max_length=100)
    duration_minutes: int = Field(gt=0, le=1_440)
    calories_kcal: int | None = Field(default=None, ge=0, le=100_000)
    average_heart_rate_bpm: int | None = Field(default=None, ge=20, le=250)
    distance_km: float | None = Field(default=None, ge=0, le=10_000)
    average_speed_kph: float | None = Field(default=None, ge=0, le=100)
    average_steps_per_minute: float | None = Field(default=None, ge=0, le=500)
    incline_percent: float | None = Field(default=None, ge=0, le=100)
    average_power_watts: int | None = Field(default=None, ge=1, le=3_000)
    average_mets: float | None = Field(default=None, gt=0, le=50)
    elevation_gain_m: float | None = Field(default=None, ge=0, le=30_000)
    intensity: str | None = Field(default=None, max_length=100)
    zone: str | None = Field(default=None, max_length=30)
    qualifies_zone2: bool = False
    notes: str | None = Field(default=None, max_length=2_000)

    @field_validator("activity_type", "intensity", "zone", "notes", mode="before")
    @classmethod
    def clean_cardio_strings(cls, value: str | None) -> str | None:
        return value.strip() or None if isinstance(value, str) else value


class CardioSessionCreate(CardioSessionFields):
    exercise_id: str | None = Field(default=None, min_length=1, max_length=36)


class CardioScreenshotRead(BaseModel):
    incline_percent: float | None = None
    session_date: date | None
    activity_type: str | None
    duration_minutes: int | None
    calories_kcal: int | None
    average_heart_rate_bpm: int | None
    distance_km: float | None
    average_speed_kph: float | None
    elevation_gain_m: float | None = None
    fields_found: list[str]
    warning: str | None


class CardioCaloriesUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    calories_kcal: int | None = Field(ge=0, le=100_000)


class CardioMetricsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    calories_kcal: int | None = Field(default=None, ge=0, le=100_000)
    average_heart_rate_bpm: int | None = Field(default=None, ge=20, le=250)
    distance_km: float | None = Field(default=None, ge=0, le=10_000)
    average_speed_kph: float | None = Field(default=None, ge=0, le=100)
    average_steps_per_minute: float | None = Field(default=None, ge=0, le=500)
    incline_percent: float | None = Field(default=None, ge=0, le=100)
    average_power_watts: int | None = Field(default=None, ge=1, le=3_000)
    average_mets: float | None = Field(default=None, gt=0, le=50)
    elevation_gain_m: float | None = Field(default=None, ge=0, le=30_000)


class CardioEnergyPeriodRead(BaseModel):
    period: Literal["week", "month", "3m", "6m", "year", "all"]
    start_date: date
    end_date: date
    calories_kcal: int
    logged_sessions: int
    total_sessions: int
    previous_start_date: date | None
    previous_end_date: date | None
    previous_calories_kcal: int | None
    average_heart_rate_bpm: float | None
    previous_average_heart_rate_bpm: float | None
    distance_km: float
    previous_distance_km: float | None
    average_speed_kph: float | None
    average_steps_per_minute: float | None
    previous_average_speed_kph: float | None
    previous_average_steps_per_minute: float | None
    average_incline_percent: float | None
    previous_average_incline_percent: float | None
    average_mets: float | None
    previous_average_mets: float | None
    # Kept for app releases that still chart MET-minutes.
    met_minutes: float
    previous_met_minutes: float | None
    elevation_gain_m: float
    previous_elevation_gain_m: float | None
    heart_rate_sessions: int
    distance_sessions: int
    speed_sessions: int
    incline_sessions: int
    mets_sessions: int
    elevation_sessions: int


class CardioSessionRead(CardioSessionFields):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_workout_id: str | None
    # The library exercise the session was logged with; null for free-text and older sessions.
    exercise_id: str | None = Field(
        default=None, validation_alias=AliasChoices("source_exercise_id", "exercise_id")
    )
    workout_context: Literal["pure_cardio", "workout_plus_cardio"] = "pure_cardio"
    performed_after_strength: bool = False
    source_workout_name: str | None = None
    # Calculated when the matching logged value is blank; the logged value wins.
    estimated_mets: float | None = None
    estimated_elevation_gain_m: float | None = None
    created_at: datetime
    updated_at: datetime


class TrainingSplitStep(BaseModel):
    # A null type is a rest day; custom types retain their account-owned identity.
    workout_type_id: str | None = Field(default=None, min_length=1, max_length=64)
    extra_workout_type_ids: list[DayTypeId] = Field(
        default_factory=list, max_length=MAX_EXTRA_DAY_TYPES
    )

    @model_validator(mode="after")
    def distinct_types(self) -> TrainingSplitStep:
        _check_extra_types(self.workout_type_id, self.extra_workout_type_ids)
        return self

    @property
    def type_ids(self) -> list[str]:
        """Every workout type the day plans, the main one first; empty on a rest day."""
        return [self.workout_type_id, *self.extra_workout_type_ids] if self.workout_type_id else []


class TrainingSplit(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    enabled: bool = True
    start_date: date
    # "workouts" (the default) advances only as split workouts are logged; "calendar" pins
    # each day to a date.
    progression: SplitProgression = "workouts"
    steps: list[TrainingSplitStep] = Field(min_length=1, max_length=28)
    routine_id: str | None = None

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def includes_workout(self) -> TrainingSplit:
        if not any(step.workout_type_id is not None for step in self.steps):
            raise ValueError("Include at least one workout day in your split.")
        return self


class SplitMissedDay(BaseModel):
    workout_date: date
    workout_type_id: str
    # Every type the missed day planned, ``workout_type_id`` first.
    workout_type_ids: list[str] = Field(default_factory=list)
    # The split day it was, so an app can offer that day's own exercises. Added in 1.5.0.
    step: int | None = None


class SplitShift(BaseModel):
    # From this date the split stands at this step, after a skipped day. ``rest_saved`` is kept
    # for older apps; a split no longer saves a rest that skips a planned one.
    from_date: date
    step: int = Field(ge=0, lt=28)
    rest_saved: bool = False


class SplitPositionUpdate(BaseModel):
    step: int = Field(ge=0, lt=28)
    # Sent by older apps and ignored.
    rest_saved: bool = False


class TrainingSplitRead(TrainingSplit):
    # Where a workout-following split currently stands; unset for calendar splits.
    next_step: int | None = None
    # Always false: older apps skip the first planned rest when it is set.
    rest_saved: bool = False
    next_date: date | None = None
    # Past days, within the last year, whose planned workout was not done. A workout-following
    # split leaves out the first day off before each planned rest.
    missed_days: list[SplitMissedDay] = Field(default_factory=list)
    # The latest skip, which calendar previews count from instead of the start.
    shift: SplitShift | None = None
    # For a workout-following split, the first day whose workouts can count in another order than
    # by start time, so the app counts waiting ones alike. Older servers don't send it.
    any_order_from: date | None = None


class SplitPositionRead(TrainingSplitRead):
    # Up next on the day the split was moved to, so an app needs no second read for it. Added in
    # 1.5.0.
    recommendation: WorkoutRecommendationRead | None = None


class TrainingPreferencesUpdate(BaseModel):
    preferred_weight_unit: Literal["kg", "lb"]
    week_start: Literal["monday", "sunday", "saturday"]
    zone2_goal_minutes: int = Field(ge=1, le=10_080)
    weekly_muscle_set_goal: int | None = Field(default=None, ge=1, le=1000)
    # Omission preserves overrides when an older app saves its preferences; {} clears them.
    weekly_muscle_set_goals: (
        dict[
            Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)],
            Annotated[int, Field(ge=1, le=1000)],
        ]
        | None
    ) = Field(default=None, max_length=200)
    # The rest a new set gets when last time gives none. Unset by default; null clears it, and
    # omission (an older app) keeps the saved value.
    default_rest_seconds: int | None = Field(default=None, ge=1, le=7_200)
    # Partial and assisted reps beside every strength set's reps. Omission (an older app) keeps
    # the saved value.
    extra_reps_enabled: bool | None = None


class TrainingPreferencesRead(TrainingPreferencesUpdate):
    weekly_muscle_set_goal: int = 10
    weekly_muscle_set_goals: dict[str, int] = Field(default_factory=dict)
    extra_reps_enabled: bool = False


class WorkoutTypeColors(BaseModel):
    upper: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    lower: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    push: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    pull: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    full_body: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    cardio: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    other: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class Zone2WeekRead(BaseModel):
    week_start: date
    week_end: date
    goal_minutes: int
    completed_minutes: int
    remaining_minutes: int
    percentage: float
    complete: bool


class CardioOverviewRead(BaseModel):
    cardio_preferences: CardioPreferences
    goal_weeks: list[CardioGoalWeek]
    preferences: TrainingPreferencesRead
    current_week: Zone2WeekRead
    previous_weeks: list[Zone2WeekRead]
    sessions: list[CardioSessionRead]
    energy_periods: list[CardioEnergyPeriodRead]


class CardioWeekRead(BaseModel):
    """One week of cardio for the weekly review: all minutes, and each goal zone's progress."""

    week_start: date
    total_minutes: int
    goals: list[CardioGoalWeek]


class WeekStreakRead(BaseModel):
    """Weeks trained in a row; ``week_streak.py`` says which weeks off a streak allows."""

    # Trained weeks in the streak still open; 0 when none is.
    weeks: int = 0
    # Trained weeks in the longest streak so far.
    best: int = 0
    # Whether the current week is trained, so one more session can't add to ``weeks``.
    this_week: bool = False


class DashboardRead(BaseModel):
    cardio_goals: list[CardioGoalWeek]
    workouts_this_week: int
    # Without cardio-only workouts, whose sessions are counted as cardio.
    strength_workouts_this_week: int | None = None
    sets_this_week: int
    volume_this_week_kg: float
    # Days in a row, for apps from before ``week_streak``.
    current_streak: int
    week_streak: WeekStreakRead | None = None
    total_cardio_sessions: int
    # Days of sessions older apps saved without a workout. Apps count a week's cardio from its
    # workouts and add these.
    cardio_dates_without_workout: list[date] = []
    cardio_minutes_this_week: int
    cardio_energy_periods: list[CardioEnergyPeriodRead]
    heatmap: list[HeatmapDay]
    weekly_days: list[WeeklyDayBreakdown]
    recommendation: WorkoutRecommendationRead
    weekly_sets: WeeklySetsRead
    # The weeks before ``weekly_sets``, newest first.
    weekly_sets_history: list[WeeklySetsRead] = Field(default_factory=list)
    # Cardio for the current week and the weeks before it, newest first.
    cardio_weeks: list[CardioWeekRead] = Field(default_factory=list)
    muscle_volume: list[MuscleVolumeRead]
    zone2: Zone2WeekRead
    recent_workouts: list[TrainingWorkoutRead]
    history: WorkoutHistorySummaryRead | None = None
    # The saved split and its progress, for the calendar's planned and missed days.
    training_split: TrainingSplitRead | None = None
    # The active split's own days, one per step, so an app can show the day after a skip at once.
    # Empty for a split without a routine. Added in 1.5.0.
    split_routine_days: list[RoutineDayRead] = Field(default_factory=list)


class TrainingTimeRead(BaseModel):
    """Lifetime logged minutes. ``total_minutes`` counts cardio done inside a workout once."""

    workout_minutes: int
    workout_count: int
    cardio_minutes: int
    cardio_count: int
    total_minutes: int
    # The share of each total brought in by CSV import; cardio follows its imported workout.
    imported_workout_minutes: int = 0
    imported_workout_count: int = 0
    imported_cardio_minutes: int = 0
    imported_cardio_count: int = 0
    imported_total_minutes: int = 0


class ProgressPoint(BaseModel):
    relative_strength: float | None = None
    bodyweight_kg: float | None = None
    workout_date: date
    workout_id: str
    best_weight_kg: float
    best_reps: int
    estimated_1rm: float
    volume_kg: float
    best_rpe: float | None


class MachineProgressPoint(ProgressPoint):
    """One workout's sets on one saved machine; None when no single machine was pinned."""

    machine_photo_id: str | None


class ExerciseProgressRead(BaseModel):
    exercise: ExerciseRead
    points: list[ProgressPoint]
    machine_points: list[MachineProgressPoint] = []
    personal_best_weight_kg: float
    personal_best_estimated_1rm: float


class ExerciseTrendPointRead(BaseModel):
    date: date
    estimated_1rm: float


class ExerciseLibrarySummaryRead(BaseModel):
    exercise_id: str
    session_count: int
    last_date: date
    latest_estimated_1rm: float | None
    change_kg: float | None
    change_percent: float | None
    trend: list[ExerciseTrendPointRead]
    # True when the exercise's machine weights are normalised, so the estimates above are in the
    # reference machine's weights. Older apps ignore it.
    normalised: bool = False


class CsvImportRead(BaseModel):
    batch_id: str | None = None
    workouts_created: int
    workouts_skipped: int
    exercises_created: int
    sets_imported: int
    body_measurements_created: int
    body_measurements_updated: int
    warnings: list[str]


class CsvImportSessionRead(BaseModel):
    workout_date: date
    name: str
    exercises: list[str]
    sets: int
    # Skipped: the account has it already, the member deleted it after an earlier import, or it
    # looks like one the account has and the member leaves it out.
    duplicate: bool
    deleted: bool = False
    # Same day and sets as an imported workout, under another exercise. Added unless left out.
    similar: bool = False


class ImportExerciseMatch(BaseModel):
    incoming_name: str
    exercise_id: str | None
    exercise_name: str


class ImportExerciseChoice(BaseModel):
    id: str
    name: str
    kind: ExerciseKind


class ImportBatchRead(BaseModel):
    id: str
    file_name: str
    source: str
    created_at: datetime
    workouts: int
    body_measurements: int


class ImportUndoRead(BaseModel):
    workouts_removed: int
    body_measurements_removed: int
    body_measurements_preserved: int
    exercises_removed: int


class CsvImportPreviewRead(BaseModel):
    exercise_matches: list[ImportExerciseMatch] = []
    available_exercises: list[ImportExerciseChoice] = []
    sessions: list[CsvImportSessionRead]
    workouts_to_create: int
    workouts_to_skip: int
    # Sessions the member deleted since an earlier import, whether or not they are brought back.
    workouts_deleted: int = 0
    # Sessions that look like ones the account has, whether or not they are left out.
    workouts_similar: int = 0
    sets_to_import: int
    new_exercises: list[str]
    warnings: list[str]
    body_measurements_to_create: int = 0
    body_measurements_to_skip: int = 0

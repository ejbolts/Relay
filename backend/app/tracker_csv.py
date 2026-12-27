from __future__ import annotations

import csv
import io
import math
import re
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, replace
from datetime import date
from statistics import median

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .cardio_zones import cardio_preferences, classify_session
from .csv_text import TEXT_ENCODING, TEXT_ENCODING_HEADER, decode_text, encode_text
from .exercise_aliases import (
    alternative_exercise_names,
    canonical_exercise_name,
    earlier_standard_name,
    exercise_name_words,
)
from .import_memory import (
    ImportMemory,
    created_key,
    load_import_memory,
    name_key,
    remember_import,
    session_fingerprint,
)
from .models import (
    BodyMeasurement,
    CardioSession,
    Exercise,
    ExerciseKind,
    ImportBatch,
    SetType,
    TrainingWorkout,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
    WorkoutType,
)
from .workout_category import infer_workout_category
from .workout_types import DEFAULT_NAMES, MAX_CUSTOM_TYPES

CSV_HEADERS = (
    "Date Lifted",
    "Exercise",
    "Weight (kg)",
    "Weight (lb)",
    "Reps",
    "Bodyweight (kg)",
    "Bodyweight (lb)",
    "Percentile (%)",
    "Warmup",
)
SESSION_HEADERS = ("Workout ID", "Workout name")
WORKOUT_TYPE_HEADERS = ("Workout type", "Workout type color")
# Session metrics are kept separately from sets: assigning a session total to a
# single set would change its meaning in a multi-set cardio movement.
SET_METRICS = {
    "Duration (seconds)": ("duration_seconds", int, 0, 172_800),
    "Distance (km)": ("distance_km", float, 0, 10_000),
    "Calories (kcal)": ("calories_kcal", int, 0, 100_000),
    "Average heart rate (bpm)": ("average_heart_rate_bpm", int, 20, 250),
    "Speed (km/h)": ("speed_kph", float, 0, 100),
    "Incline (%)": ("incline_percent", float, 0, 100),
}
SESSION_METRICS = {
    "Cardio session calories (kcal)": ("calories_kcal", int, 0, 100_000),
    "Cardio session average heart rate (bpm)": ("average_heart_rate_bpm", int, 20, 250),
    "Cardio session distance (km)": ("distance_km", float, 0, 10_000),
    "Average speed (km/h)": ("average_speed_kph", float, 0, 100),
    "Cardio session incline (%)": ("incline_percent", float, 0, 100),
    "Average power (W)": ("average_power_watts", int, 1, 3_000),
    "Average METs": ("average_mets", float, 0, 50),
    "Elevation gain (m)": ("elevation_gain_m", float, 0, 30_000),
}
CARDIO_HEADERS = ("Exercise kind", *SET_METRICS, *SESSION_METRICS)
# Reps after a set's full reps, on exercises that track them. They follow the older columns so
# those keep their places.
REP_METRICS = {
    "Partial reps": ("partial_reps", int, 0, 10_000),
    "Assisted reps": ("assisted_reps", int, 0, 10_000),
}
# A stair climber's step rate, for the set and for the cardio session. Also after the older
# columns, so their places don't move.
STEP_SET_METRICS = {"Step rate (spm)": ("steps_per_minute", float, 0, 500)}
STEP_SESSION_METRICS = {"Average step rate (spm)": ("average_steps_per_minute", float, 0, 500)}
STEP_HEADERS = (*STEP_SET_METRICS, *STEP_SESSION_METRICS)
# Exports always write every column; hand-made files need only these.
REQUIRED_HEADERS = ("Date Lifted", "Exercise", "Reps")
WEIGHT_HEADERS = ("Weight (kg)", "Weight (lb)")
# Comma, tab (copied from a spreadsheet) or semicolon (spreadsheets in many locales).
DELIMITERS = (",", "\t", ";")
KG_TO_LB = 2.2046226218
IMPORTED_BODYWEIGHT_NOTE = "Imported from workout CSV."
# Some apps and spreadsheets add a time of day; the date part is used as written.
ISO_DATE = re.compile(r"(\d{4}-\d{2}-\d{2})(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?")
# A decimal comma, such as 82,5. Three digits after a comma read as thousands, so are refused.
DECIMAL_COMMA = re.compile(r"[+-]?\d+,\d{1,2}")
ASSISTED_WORD = re.compile(r"\bassisted\b", re.IGNORECASE)


def assisted_exercise_name(name: str) -> str:
    """Name a separate assisted exercise for negative-weight rows without duplicating 'Assisted'."""
    canonical = canonical_exercise_name(name)
    if ASSISTED_WORD.search(canonical):
        return canonical
    prefixed = f"Assisted {canonical}"
    return prefixed if len(prefixed) <= 160 else prefixed[:160].rstrip()


# Equipment an app writes in brackets after a name, as "Bench Press (Barbell)": the equipment
# values that fit it, and the words it adds to a name ("Barbell Bench Press").
NAMED_EQUIPMENT: dict[str, tuple[frozenset[str], tuple[str, ...]]] = {
    "barbell": (frozenset({"barbell"}), ("barbell",)),
    "dumbbell": (frozenset({"dumbbell"}), ("dumbbell",)),
    "machine": (frozenset({"machine"}), ("machine",)),
    "plate loaded": (frozenset({"machine"}), ("machine",)),
    "cable": (frozenset({"cable"}), ("cable",)),
    "smith machine": (frozenset({"smith machine"}), ("smith", "machine")),
    "band": (frozenset({"resistance band"}), ("band",)),
    "ez bar": (frozenset({"ez bar"}), ("ez", "bar")),
    "trap bar": (frozenset({"trap bar"}), ("trap", "bar")),
    "kettlebell": (frozenset({"kettlebell"}), ("kettlebell",)),
    "bodyweight": (frozenset({"bodyweight"}), ("bodyweight",)),
    # Added load on a move done with body weight or a plate: weighted dips, a weighted neck curl.
    "weighted": (frozenset({"bodyweight", "weight plate"}), ()),
}
EQUIPMENT_SPELLINGS = {
    "body weight": "bodyweight",
    "band": "resistance band",
    "resistance bands": "resistance band",
    "ez curl bar": "ez bar",
    "hex bar": "trap bar",
    "smith": "smith machine",
    "plate": "weight plate",
}
NAME_WITH_EQUIPMENT = re.compile(r"(.+?)\s*\(([^()]+)\)")


def equipment_value(equipment: str | None) -> str:
    clean = " ".join(re.split(r"[\s_-]+", (equipment or "").casefold())).strip()
    return EQUIPMENT_SPELLINGS.get(clean, clean)


def standard_name_key(name: str) -> str:
    """The key a name shares with its exercise's other names, assisted ones included.

    "Assisted Muscle Ups" from an earlier import and "Assisted Muscle-up" are one exercise.
    """
    first, _, rest = " ".join(name.split()).partition(" ")
    if first.casefold() == "assisted" and rest:
        return f"assisted {canonical_exercise_name(rest)}".casefold()
    return canonical_exercise_name(name).casefold()


def owned_exercise_finder(owned: Iterable[Exercise]) -> Callable[..., Exercise | None]:
    """Find an account's exercise for an imported name.

    In order: the exact name; its standard name; then, for a name such as "Bench Press (Barbell)",
    the exercise named with those words in any order, with or without the equipment, whose own
    equipment fits ("Barbell Bench Press"). The equipment check keeps "Overhead Press (Dumbbell)"
    off the barbell Overhead Press. A name without equipment matches only when its words name one
    exercise exactly, in any order.

    An account can hold a custom exercise named for what later became another name for a
    standard exercise, such as "Barbell Overhead Press" beside Overhead Press. Rows under that
    name keep landing on it, and rows under the standard name on the standard exercise.

    `earlier=True` finds by exact or standard name only, as imports did before the other steps,
    to recognise sessions those imports saved. `kind` keeps the steps after those to exercises of
    the row's kind, so a reworded name never lands on a cardio entry for a lift.
    """
    items = list(owned)
    named: dict[str, Exercise] = {}
    standard: dict[str, Exercise] = {}
    for item in items:
        own = " ".join(item.name.split()).casefold()
        key = standard_name_key(item.name)
        named.setdefault(own, item)
        if key not in standard or own == key:
            standard[key] = item
    by_words: dict[frozenset[str], list[Exercise]] = defaultdict(list)
    for item in items:
        names = [item.name]
        if standard.get(standard_name_key(item.name)) is item:
            names += alternative_exercise_names(item.name)
        for other in names:
            if item not in by_words[exercise_name_words(other)]:
                by_words[exercise_name_words(other)].append(item)

    def by_name_words(name: str, kind: ExerciseKind | None) -> Exercise | None:
        def candidates(key: frozenset[str]) -> list[Exercise]:
            return [item for item in by_words.get(key, ()) if kind is None or item.kind == kind]

        match = NAME_WITH_EQUIPMENT.fullmatch(name)
        equipment = NAMED_EQUIPMENT.get(match.group(2).strip().casefold()) if match else None
        if equipment and match:
            fits, words = equipment
            base = exercise_name_words(match.group(1))
            for key in (base | set(words), base):
                for item in candidates(key):
                    if equipment_value(item.equipment) in fits:
                        return item
            return None
        hits = candidates(exercise_name_words(name))
        return hits[0] if len(hits) == 1 else None

    def find(
        name: str, *, earlier: bool = False, kind: ExerciseKind | None = None
    ) -> Exercise | None:
        clean = " ".join(name.split())
        found = named.get(clean.casefold()) or standard.get(standard_name_key(clean))
        return found or (None if earlier else by_name_words(clean, kind))

    return find


def header_key(name: str) -> str:
    """Match column names regardless of case and spacing, such as `weight(kg)`."""
    return re.sub(r"\s+", "", name).casefold()


KNOWN_HEADERS = {
    header_key(header): header
    for header in (
        *CSV_HEADERS,
        *SESSION_HEADERS,
        *WORKOUT_TYPE_HEADERS,
        *CARDIO_HEADERS,
        *REP_METRICS,
        *STEP_HEADERS,
        TEXT_ENCODING_HEADER,
    )
}


class CsvImportError(ValueError):
    pass


@dataclass(frozen=True)
class ParsedRow:
    workout_date: date
    exercise_name: str
    weight_kg: float | None
    reps: int | None
    bodyweight_kg: float | None
    percentile: float | None
    warmup: bool
    session_id: str = ""
    session_name: str = ""
    workout_type_name: str = ""
    workout_type_color: str = ""
    weight_from_lb: bool = False
    bodyweight_from_lb: bool = False
    rpe: float | None = None
    duration_seconds: int | None = None
    distance_km: float | None = None
    set_type: SetType = SetType.NORMAL
    failed: bool = False
    exercise_notes: str | None = None
    workout_notes: str | None = None
    duration_minutes: int | None = None
    detailed: bool = False
    exercise_id: str | None = None
    exercise_kind: ExerciseKind | None = None
    # The account has this very name, or an earlier import of the app did: not an unknown one.
    exercise_known: bool = False
    cardio_values: dict[str, float | int | None] | None = None
    cardio_session_values: dict[str, float | int | None] | None = None
    # The name the file used, when the import reads it as another, and the exercise (id, else
    # standard name) earlier imports filed that name under, to recognise sessions they saved.
    earlier_exercise_name: str | None = None
    earlier_exercise_key: str | None = None
    # The exercise (id, else standard name) an earlier release's aliases filed the name under.
    earlier_standard_key: str | None = None


@dataclass(frozen=True)
class ImportSession:
    workout_date: date
    name: str
    rows: list[ParsedRow]
    # Not added: the account has this workout, had it and the member deleted it, or the member
    # chose to leave out what looks like a workout the account has.
    duplicate: bool
    deleted: bool = False
    # Same day and sets as an imported workout, but under another exercise.
    similar: bool = False
    fingerprint: str = ""
    # The workout this session turned out to be, unless an earlier import already knows it.
    recognised_as: str | None = None
    # The deleted workouts that its workout stands for from now on.
    replaces: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ImportPlan:
    sessions: list[ImportSession]
    new_exercises: list[str]
    warnings: list[str]
    bodyweights: dict[date, list[float]] = field(default_factory=dict)
    body_measurements_to_create: int = 0
    body_measurements_to_skip: int = 0
    body_details: dict[date, tuple[float | None, str | None]] = field(default_factory=dict)
    exercise_matches: list[dict] = field(default_factory=list)
    # Each name in the file, and the id or else the name of the exercise it is imported as.
    exercise_names: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class ImportSummary:
    workouts_created: int
    workouts_skipped: int
    exercises_created: int
    sets_imported: int
    body_measurements_created: int
    body_measurements_updated: int
    warnings: list[str]
    batch_id: str | None = None


def plural(count: int, noun: str) -> str:
    return f"{count:,} {noun}{'' if count == 1 else 's'}"


def optional_float(value: str | None, field: str, row_number: int) -> float | None:
    clean = (value or "").strip()
    if not clean:
        return None
    if DECIMAL_COMMA.fullmatch(clean):
        clean = clean.replace(",", ".")
    try:
        parsed = float(clean)
    except ValueError as error:
        raise CsvImportError(f"Row {row_number}: {field} must be a number.") from error
    if not math.isfinite(parsed):
        raise CsvImportError(f"Row {row_number}: {field} must be a finite number.")
    return parsed


def optional_int(value: str | None, field: str, row_number: int) -> int | None:
    parsed = optional_float(value, field, row_number)
    if parsed is None:
        return None
    if not parsed.is_integer():
        raise CsvImportError(f"Row {row_number}: {field} must be a whole number.")
    return int(parsed)


def parse_rows(
    raw: bytes, *, allow_negative_assisted: bool = False
) -> tuple[list[ParsedRow], list[str]]:
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise CsvImportError(
            "The file must be UTF-8 encoded. Save it as CSV UTF-8 and try again."
        ) from error
    if not text.strip():
        raise CsvImportError("The CSV file is empty.")
    first_line = text.splitlines()[0]
    delimiter = max(DELIMITERS, key=first_line.count)
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter, strict=True)
    fieldnames: list[str] = []
    ignored: list[str] = []
    for index, supplied in enumerate(reader.fieldnames or []):
        header = (supplied or "").strip()
        known = KNOWN_HEADERS.get(header_key(header))
        if known in fieldnames:
            raise CsvImportError(f"The CSV contains the {known} column more than once.")
        if known is None and header:
            ignored.append(header)
        # Unknown and blank headers, such as a spreadsheet's empty trailing columns, are skipped.
        fieldnames.append(known or f"\0ignored-{index}")
    reader.fieldnames = fieldnames
    missing = [header for header in REQUIRED_HEADERS if header not in fieldnames]
    if missing:
        raise CsvImportError(
            f"Missing required columns: {', '.join(missing)}. The first row must name the "
            "columns, such as Date Lifted, Exercise, Weight (kg) and Reps."
        )

    rows: list[ParsedRow] = []
    warnings: list[str] = []
    if ignored:
        shown = ", ".join(ignored[:8]) + (
            f" and {len(ignored) - 8} more" if len(ignored) > 8 else ""
        )
        warnings.append(f"These columns are not imported: {shown}.")
    if not any(header in fieldnames for header in WEIGHT_HEADERS):
        warnings.append(
            "There is no Weight (kg) or Weight (lb) column, so sets are imported without weights."
        )
    converted_weights = 0
    converted_bodyweights = 0
    converted_assisted = 0
    assisted_exercises: dict[str, str] = {}
    legacy_dates: set[date] = set()
    session_dates: dict[str, date] = {}
    session_names: dict[tuple[date, str], str] = {}
    session_types: dict[tuple[date, str], tuple[str, str]] = {}
    for row_number, row in enumerate(reader, start=2):
        if None in row:
            raise CsvImportError(f"Row {row_number}: there are more values than columns.")
        if not any((value or "").strip() for value in row.values()):
            continue
        for text_field in ("Exercise", "Workout name", "Workout type"):
            row[text_field] = decode_text(row, text_field)
        exercise_name = (row.get("Exercise") or "").strip()
        if not exercise_name:
            raise CsvImportError(f"Row {row_number}: Exercise is required.")
        if len(exercise_name) > 200:
            raise CsvImportError(f"Row {row_number}: Exercise can be up to 200 characters.")
        raw_date = (row.get("Date Lifted") or "").strip()
        match = ISO_DATE.fullmatch(raw_date)
        try:
            workout_date = date.fromisoformat(match.group(1)) if match else None
        except ValueError:
            workout_date = None
        if workout_date is None:
            found = f' (found "{raw_date[:40]}")' if raw_date else ""
            raise CsvImportError(
                f"Row {row_number}: Date Lifted must use YYYY-MM-DD format, "
                f"such as 2026-10-17{found}."
            )
        session_id = (row.get("Workout ID") or "").strip()
        session_name = (row.get("Workout name") or "").strip()
        type_name = (row.get("Workout type") or "").strip()
        type_color = (row.get("Workout type color") or "").strip()
        if type_name or type_color:
            if (
                not type_name
                or len(type_name) > 40
                or not re.fullmatch(r"#[0-9a-fA-F]{6}", type_color)
            ):
                raise CsvImportError(
                    f"Row {row_number}: Workout type needs a name up to 40 characters "
                    "and a #RRGGBB color."
                )
        type_key = (workout_date, session_id)
        type_details = (type_name, type_color)
        if session_types.setdefault(type_key, type_details) != type_details:
            raise CsvImportError(f"Row {row_number}: Workout types disagree for one session.")
        if len(session_id) > 128 or len(session_name) > 200:
            raise CsvImportError(f"Row {row_number}: Workout ID or name is too long.")
        if session_id:
            if session_dates.setdefault(session_id, workout_date) != workout_date:
                raise CsvImportError(f"Row {row_number}: Workout ID is used on different dates.")
        else:
            legacy_dates.add(workout_date)
        if session_name:
            key = (workout_date, session_id)
            if session_names.setdefault(key, session_name) != session_name:
                raise CsvImportError(f"Row {row_number}: Workout names disagree for one session.")
        weight_kg = optional_float(row.get("Weight (kg)"), "Weight (kg)", row_number)
        weight_lb = optional_float(row.get("Weight (lb)"), "Weight (lb)", row_number)
        weight_from_lb = weight_kg is None and weight_lb is not None
        if weight_from_lb:
            weight_kg = round(weight_lb / KG_TO_LB, 3)
            converted_weights += 1
        if weight_kg is not None:
            if allow_negative_assisted and -10_000 <= weight_kg < 0:
                weight_kg = abs(weight_kg)
                exercise_name = assisted_exercise_name(exercise_name)
                converted_assisted += 1
                assisted_exercises.setdefault(exercise_name.casefold(), exercise_name)
            elif not 0 <= weight_kg <= 10_000:
                if allow_negative_assisted:
                    raise CsvImportError(
                        f"Row {row_number}: Weight must be between -10000 and 10000 kg."
                    )
                if weight_kg < 0:
                    raise CsvImportError(
                        f"Row {row_number}: Weight must be between 0 and 10000 kg. "
                        "For negative assisted weights from Strength Level, Hevy or Strong, "
                        "choose that app as the import source."
                    )
                raise CsvImportError(f"Row {row_number}: Weight must be between 0 and 10000 kg.")
            elif weight_kg == 0:
                weight_kg = 0.0
        bodyweight_kg = optional_float(row.get("Bodyweight (kg)"), "Bodyweight (kg)", row_number)
        bodyweight_lb = optional_float(row.get("Bodyweight (lb)"), "Bodyweight (lb)", row_number)
        bodyweight_from_lb = bodyweight_kg is None and bodyweight_lb is not None
        if bodyweight_from_lb:
            bodyweight_kg = round(bodyweight_lb / KG_TO_LB, 3)
            converted_bodyweights += 1
        if bodyweight_kg is not None and not 0 < bodyweight_kg <= 500:
            raise CsvImportError(f"Row {row_number}: Bodyweight must be between 0 and 500 kg.")
        percentile = optional_float(row.get("Percentile (%)"), "Percentile (%)", row_number)
        if percentile is not None and not 0 <= percentile <= 100:
            raise CsvImportError(f"Row {row_number}: Percentile (%) must be between 0 and 100.")
        warmup_value = (row.get("Warmup") or "").strip().casefold()
        if warmup_value not in {"", "0", "1", "false", "true", "no", "yes", "n", "y"}:
            raise CsvImportError(f"Row {row_number}: Warmup must be 1/0, true/false, or yes/no.")
        reps = optional_int(row.get("Reps"), "Reps", row_number)
        if reps is not None and not 0 <= reps <= 10_000:
            raise CsvImportError(f"Row {row_number}: Reps must be between 0 and 10000.")
        kind = (row.get("Exercise kind") or "").strip().casefold()
        if kind and kind not in {item.value for item in ExerciseKind}:
            raise CsvImportError(f"Row {row_number}: Exercise kind must be strength or cardio.")
        metrics = []
        for specs in (
            {**SET_METRICS, **REP_METRICS, **STEP_SET_METRICS},
            {**SESSION_METRICS, **STEP_SESSION_METRICS},
        ):
            values = {}
            for header, (attribute, number_type, minimum, maximum) in specs.items():
                if header not in fieldnames:
                    continue
                parser = optional_int if number_type is int else optional_float
                value = parser(row.get(header), header, row_number)
                if value is not None and (
                    not minimum <= value <= maximum or (attribute == "average_mets" and value == 0)
                ):
                    raise CsvImportError(
                        f"Row {row_number}: {header} must be between {minimum} and {maximum}."
                    )
                values[attribute] = value
            metrics.append(values or None)
        set_values, session_values = metrics
        rows.append(
            ParsedRow(
                workout_date=workout_date,
                exercise_name=exercise_name,
                weight_kg=weight_kg,
                reps=reps,
                bodyweight_kg=bodyweight_kg,
                percentile=percentile,
                warmup=warmup_value in {"1", "true", "yes", "y"},
                session_id=session_id,
                session_name=session_name,
                workout_type_name=type_name,
                workout_type_color=type_color,
                weight_from_lb=weight_from_lb,
                bodyweight_from_lb=bodyweight_from_lb,
                exercise_kind=ExerciseKind(kind) if kind else None,
                cardio_values=set_values,
                cardio_session_values=session_values,
                duration_seconds=(set_values or {}).get("duration_seconds"),
                distance_km=(set_values or {}).get("distance_km"),
            )
        )
    if not rows:
        raise CsvImportError("The CSV contains no workout rows.")
    if converted_weights:
        warnings.append(
            f"Converted Weight (lb) to kilograms on {plural(converted_weights, 'row')}."
        )
    if converted_bodyweights:
        warnings.append(
            f"Converted Bodyweight (lb) to kilograms on {plural(converted_bodyweights, 'row')}."
        )
    if converted_assisted:
        names = list(assisted_exercises.values())
        shown = ", ".join(names[:5]) + (f" and {len(names) - 5} more" if len(names) > 5 else "")
        warnings.append(
            f"Converted {plural(converted_assisted, 'negative assisted weight')} to positive "
            f"assistance weights under {shown}."
        )
    if legacy_dates:
        warnings.insert(
            0,
            "Rows without a Workout ID are grouped into one session per date, so separate "
            "morning and evening workouts on one date are combined.",
        )
    return rows, warnings


def has_any(text: str, *phrases: str) -> bool:
    return any(phrase in text for phrase in phrases)


def infer_exercise(name: str) -> tuple[WorkoutCategory, ExerciseKind, str, str | None]:
    """Guess a new custom exercise's kind and muscle from its name.

    Checked in order, most specific first: a leg curl is not a biceps curl, an upright row is a
    shoulder exercise, and a walking lunge is not cardio.
    """
    lowered = name.casefold()
    strength = ExerciseKind.STRENGTH
    if "neck" in lowered:
        if any(word in lowered for word in ("lateral", "side")):
            return WorkoutCategory.UPPER, strength, "Lateral neck flexors", None
        if any(word in lowered for word in ("extension", "reverse")):
            return WorkoutCategory.UPPER, strength, "Neck extensors", None
        if any(word in lowered for word in ("flexion", "curl")):
            return WorkoutCategory.UPPER, strength, "Neck flexors", None
    if has_any(
        lowered,
        "crunch",
        "sit up",
        "sit-up",
        "knee raise",
        "leg raise",
        "plank",
        "ab wheel",
        "rollout",
        "russian twist",
        "cable twist",
        "torso rotation",
        "side bend",
        "v up",
        "v-up",
        "toes to bar",
        "knees to elbow",
        "elbow to knee",
        "dead bug",
        "hollow",
        "flutter kick",
        "dragon flag",
        "l-sit",
        "jack knife",
        "bird dog",
        "heel tap",
        "toe touch",
        "pallof",
        "woodchop",
        "wood chop",
        "ab scissor",
    ):
        return WorkoutCategory.FULL_BODY, strength, "Core", None
    if has_any(lowered, "lunge", "step up", "step-up"):
        return WorkoutCategory.LOWER, strength, "Quads", None
    if has_any(
        lowered, "farmer", "carry", "wrist curl", "wrist extension", "wrist roller", "dead hang"
    ):
        return WorkoutCategory.PULL, strength, "Forearms", None
    if re.search(
        r"\b(treadmill|run|running|jog|jogging|walk|walking|hike|hiking|cycling|bike|bicycle"
        r"|spinning|cardio|rowing|elliptical|swimming|stairmaster)\b",
        lowered,
    ) or has_any(lowered, "stair climber", "stair machine", "ski erg"):
        return WorkoutCategory.CARDIO, ExerciseKind.CARDIO, "Cardio", None
    if has_any(lowered, "reverse fly", "face pull", "rear delt", "pull apart", "pullapart"):
        return WorkoutCategory.PULL, strength, "Rear Delts", None
    if "shrug" in lowered:
        return WorkoutCategory.PULL, strength, "Upper traps", None
    if has_any(
        lowered,
        "upright row",
        "front raise",
        "plate raise",
        "y raise",
        "arnold",
        "landmine press",
        "push press",
        "handstand hold",
        "halo",
    ):
        return WorkoutCategory.PUSH, strength, "Shoulders", None
    if has_any(
        lowered,
        "pulldown",
        "pull down",
        "pull-up",
        "pullup",
        "pull up",
        "chin-up",
        "chin up",
        "chinup",
        "pullover",
        "pull over",
        "muscle up",
        "muscle-up",
        "front lever",
    ):
        return WorkoutCategory.PULL, strength, "Lats", None
    if "row" in lowered:
        return WorkoutCategory.PULL, strength, "Mid / Upper Back", None
    if has_any(lowered, "leg curl", "nordic", "hamstring", "glute ham"):
        return WorkoutCategory.LOWER, strength, "Hamstrings", None
    if "reverse curl" in lowered:
        return WorkoutCategory.PULL, strength, "Forearms", None
    if has_any(lowered, "curl", "bicep", "grip squeezer"):
        return WorkoutCategory.PULL, strength, "Biceps", None
    if has_any(lowered, "tricep", "skull", "jm press", "bench dip") or (
        "close grip" in lowered.replace("-", " ") and has_any(lowered, "bench", "press")
    ):
        return WorkoutCategory.PUSH, strength, "Triceps", None
    if has_any(
        lowered, "romanian deadlift", "stiff leg", "stiff-leg", "straight leg", "good morning"
    ):
        return WorkoutCategory.LOWER, strength, "Hamstrings", None
    if has_any(lowered, "adduction", "adductor"):
        return WorkoutCategory.LOWER, strength, "Adductors", None
    if has_any(
        lowered,
        "hip thrust",
        "abduction",
        "abductor",
        "glute",
        "kickback",
        "pull through",
        "bridge",
        "clamshell",
        "fire hydrant",
        "frog pump",
        "band walk",
        "rear kick",
    ):
        return WorkoutCategory.LOWER, strength, "Glutes", None
    if has_any(lowered, "back extension", "hyperextension", "superman"):
        return WorkoutCategory.LOWER, strength, "Lower Back", None
    # Olympic lifts and swings drive from the hips.
    if has_any(lowered, "clean", "snatch", "high pull", "swing"):
        return WorkoutCategory.FULL_BODY, strength, "Posterior chain", None
    if "jerk" in lowered:
        return WorkoutCategory.PUSH, strength, "Shoulders", None
    if "calf" in lowered:
        return WorkoutCategory.LOWER, strength, "Calves", None
    if has_any(lowered, "squat", "leg press", "leg extension", "thruster", "wall ball", "wall sit"):
        return WorkoutCategory.LOWER, strength, "Quads", None
    if has_any(lowered, "shoulder", "overhead press", "military press", "lateral raise"):
        return WorkoutCategory.PUSH, strength, "Shoulders", None
    if (
        has_any(
            lowered,
            "bench",
            "chest",
            "pec ",
            "crossover",
            "butterfly",
            "push up",
            "push-up",
            "pushup",
            "press",
        )
        or re.search(r"\bfl(?:y|ys|ye|yes|ies)\b", lowered)
        or re.search(r"\bdips?\b", lowered)
    ):
        return WorkoutCategory.PUSH, strength, "Chest", None
    if has_any(lowered, "deadlift", "rack pull"):
        return WorkoutCategory.PULL, strength, "Posterior chain", None
    if "external rotation" in lowered:
        return WorkoutCategory.UPPER, strength, "Shoulders", None
    return WorkoutCategory.OTHER, strength, "Other", None


def sync_imported_bodyweights(
    db: Session,
    user_id: str,
    bodyweights: dict[date, list[float]],
    details: dict[date, tuple[float | None, str | None]] | None = None,
    created_entries: list[BodyMeasurement] | None = None,
) -> tuple[int, int]:
    """Create missing graph check-ins without replacing any existing entries."""
    if not bodyweights:
        return 0, 0
    existing = {
        item.measurement_date: item
        for item in db.scalars(
            select(BodyMeasurement).where(
                BodyMeasurement.user_id == user_id,
                BodyMeasurement.measurement_date.in_(bodyweights),
            )
        )
    }
    created = 0
    updated = 0
    for measurement_date, values in sorted(bodyweights.items()):
        weight_kg = round(float(median(values)), 3)
        measurement = existing.get(measurement_date)
        if measurement is None:
            body_fat, notes = (details or {}).get(
                measurement_date, (None, IMPORTED_BODYWEIGHT_NOTE)
            )
            measurement = BodyMeasurement(
                user_id=user_id,
                measurement_date=measurement_date,
                weight_kg=weight_kg,
                body_fat_pct=body_fat,
                notes=notes,
                is_sample=False,
            )
            db.add(measurement)
            if created_entries is not None:
                created_entries.append(measurement)
            created += 1
    return created, updated


def same_number(left: float | None, right: float | None, *, from_lb: bool = False) -> bool:
    if left is None or right is None:
        return left is right
    # Old pound-only exports round to 0.1 lb; allow only that conversion precision.
    return (
        math.isclose(left, right, rel_tol=0, abs_tol=0.0233)
        if from_lb
        else round(left, 3) == round(right, 3)
    )


def row_exercise_key(row: ParsedRow) -> str:
    return row.exercise_id or canonical_exercise_name(row.exercise_name).casefold()


def matching_session(
    rows: list[ParsedRow],
    workout: TrainingWorkout,
    cardio: dict[int, CardioSession] | None = None,
) -> bool:
    """Whether a workout holds these rows, as filed now or as an earlier import filed them."""
    return (
        same_session(rows, workout, cardio, row_exercise_key)
        or (
            any(row.earlier_standard_key for row in rows)
            and same_session(
                rows, workout, cardio, lambda row: row.earlier_standard_key or row_exercise_key(row)
            )
        )
        or (
            any(row.earlier_exercise_key for row in rows)
            and same_session(
                rows, workout, cardio, lambda row: row.earlier_exercise_key or row_exercise_key(row)
            )
        )
    )


def same_session(
    rows: list[ParsedRow],
    workout: TrainingWorkout,
    cardio: dict[int, CardioSession] | None,
    exercise_key: Callable[[ParsedRow], str],
    filed_under: Callable[[str], str] = str,
) -> bool:
    if rows[0].workout_type_name:
        if workout.workout_type is None or (
            workout.workout_type.name.casefold() != rows[0].workout_type_name.casefold()
        ):
            return False
    existing: dict[str, list[WorkoutSet]] = defaultdict(list)
    incoming: dict[str, list[ParsedRow]] = defaultdict(list)
    cardio_by_set = {}
    for movement in workout.movements:
        completed = [item for item in movement.sets if item.completed]
        if completed:
            existing[filed_under(movement.exercise_id)].extend(completed)
            for item in completed:
                cardio_by_set[id(item)] = (cardio or {}).get(movement.order_index)
    for row in rows:
        incoming[exercise_key(row)].append(row)
    if existing.keys() != incoming.keys():
        return False
    for name, set_rows in incoming.items():
        candidates = list(existing[name])
        if len(candidates) != len(set_rows):
            return False
        for row in set_rows:
            match = next(
                (
                    index
                    for index, item in enumerate(candidates)
                    if item.reps == row.reps
                    and item.warmup == row.warmup
                    and same_number(row.weight_kg, item.weight_kg, from_lb=row.weight_from_lb)
                    and same_number(
                        row.bodyweight_kg, item.bodyweight_kg, from_lb=row.bodyweight_from_lb
                    )
                    and same_number(row.percentile, item.percentile)
                    and all(
                        value == getattr(item, key)
                        for key, value in (row.cardio_values or {}).items()
                    )
                    and all(
                        value == getattr(cardio_by_set[id(item)], key, None)
                        for key, value in (row.cardio_session_values or {}).items()
                    )
                    and (
                        not row.detailed
                        or (
                            same_number(row.rpe, item.rpe)
                            and row.duration_seconds == item.duration_seconds
                            and same_number(row.distance_km, item.distance_km)
                            and row.set_type == item.set_type
                            and row.failed == item.failed
                        )
                    )
                ),
                None,
            )
            if match is None:
                return False
            candidates.pop(match)
    return True


SessionKey = tuple[date, str]


def session_name(rows: list[ParsedRow]) -> str:
    """The name of the workout a session is imported as."""
    name = next((row.session_name for row in rows if row.session_name), "")
    return name or f"Imported workout · {rows[0].workout_date.isoformat()}"


def recognise_sessions(
    grouped: dict[SessionKey, list[ParsedRow]],
    existing: dict[date, list[TrainingWorkout]],
    cardio: dict[str, dict[int, CardioSession]],
    *,
    taken: set[str],
) -> dict[SessionKey, str]:
    """The workout each session of a file already is: same day, exercises and sets.

    Each workout is used once, to keep intentionally separate, identical sessions. Those have only
    their names to tell them apart, so a workout goes to the session with its name first.
    """
    found: dict[SessionKey, str] = {}
    taken = set(taken)
    for by_name in (True, False):
        for key, rows in grouped.items():
            if key in found:
                continue
            for workout in existing.get(key[0], ()):
                if (
                    workout.id not in taken
                    and (not by_name or workout.name == session_name(rows))
                    and matching_session(rows, workout, cardio.get(workout.id))
                ):
                    found[key] = workout.id
                    taken.add(workout.id)
                    break
    return found


def similar_sessions(
    grouped: dict[SessionKey, list[ParsedRow]],
    existing: dict[date, list[TrainingWorkout]],
    cardio: dict[str, dict[int, CardioSession]],
    memory: ImportMemory,
    *,
    taken: set[str],
) -> dict[SessionKey, str]:
    """An imported workout each session looks like: same day and sets, under another exercise.

    That exercise may have been matched by hand or merged before imports remembered it, or renamed
    in the other app. It may as well be another workout with the same numbers, so the member
    decides, and every session that fits a workout is named.
    """

    def looks_like(rows: list[ParsedRow], workout: TrainingWorkout) -> bool:
        if workout.id in taken or workout.id not in memory.imported:
            return False
        # Where the import kept what its names became, only a new name can be one of the others.
        known = (
            set()
            if workout.id in memory.unrecorded
            else {row.exercise_id for row in rows if row.exercise_known}
        )
        return same_session(
            rows,
            workout,
            cardio.get(workout.id),
            lambda row: row.exercise_id if row.exercise_id in known else "",
            lambda exercise_id: exercise_id if exercise_id in known else "",
        )

    return {
        key: workouts[0].id
        for key, rows in grouped.items()
        if (workouts := [item for item in existing.get(key[0], ()) if looks_like(rows, item)])
    }


def comparison_warnings(sessions: list[ImportSession], last_import: date | None) -> list[str]:
    """What the member should know about sessions that may be in Relay already."""
    similar = sum(session.similar and not session.duplicate for session in sessions)
    # The import's time is in UTC, and the member's own day may already be the next one.
    earlier = sum(
        last_import is not None
        and (session.workout_date - last_import).days <= 1
        and not (session.duplicate or session.deleted or session.similar)
        for session in sessions
    )
    warnings = []
    if similar:
        look, are = ("looks like one", "it is") if similar == 1 else ("look like ones", "they are")
        warnings.append(
            f"{plural(similar, 'session')} {look} you already have: same day and sets, under "
            f"another exercise. If {are} the same, match that exercise."
        )
    if earlier:
        them, come = ("it", "it comes") if earlier == 1 else ("them", "they come")
        warnings.append(
            f"{plural(earlier, 'session')} to add {'is' if earlier == 1 else 'are'} from before "
            f"or around your last import from this app. If you corrected or deleted {them} since, "
            f"{come} in again."
        )
    return warnings


def review_order(sessions: list[ImportSession]) -> list[ImportSession]:
    """What an import adds first, newest first: apps list only the start of a long history."""

    def group(session: ImportSession) -> int:
        if session.duplicate:
            return 3 if session.deleted else 2 if session.similar else 4
        return 1 if session.similar else 0

    newest_first = sorted(sessions, key=lambda session: session.workout_date, reverse=True)
    return sorted(newest_first, key=group)


def saved_workout_id(workout_id: str | None) -> str | None:
    """Leave out standalone cardio, which is compared as a workout but is not saved as one."""
    return None if workout_id is None or workout_id.startswith("cardio:") else workout_id


def is_body_measurement_export(raw: bytes) -> bool:
    """Recognize the native check-in schema without mistaking workout/app exports for it."""
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return False  # The selected parser reports the encoding error.
    if not text.strip():
        return False
    reader = csv.reader(
        io.StringIO(text), delimiter=max(DELIMITERS, key=text.splitlines()[0].count), strict=True
    )
    headers = {header.strip() for header in next(reader, [])}
    return {"Date", "Weight (kg)"} <= headers and not {
        "Date Lifted",
        "Exercise",
        "Measurement Type",
        "Exercise Name",
    } & headers


def plan_import(
    db: Session,
    user_id: str,
    raw: bytes,
    *,
    source: str = "gym",
    weight_unit: str = "kg",
    distance_unit: str = "km",
    exercise_mappings: dict[str, str] | None = None,
    restore_deleted: bool = False,
    leave_out_similar: bool = False,
) -> ImportPlan:
    """Read and compare only; no pending database writes, even on a rejected file.

    Sessions the member deleted after an earlier import stay out unless `restore_deleted`. Ones
    that only look like a workout the account has are added unless `leave_out_similar`.
    """
    try:
        bodyweights: dict[date, list[float]] = {}
        body_details: dict[date, tuple[float | None, str | None]] = {}
        if source in {"hevy", "strong"}:
            from .workout_app_csv import app_exercise_name, parse_app_export

            rows, warnings, bodyweights = parse_app_export(raw, source, weight_unit, distance_unit)
            rows = [
                replace(row, exercise_name=name, earlier_exercise_name=row.exercise_name)
                if (name := app_exercise_name(source, row.exercise_name)) != row.exercise_name
                else row
                for row in rows
            ]
        elif source == "gym" and is_body_measurement_export(raw):
            from .body_measurement_csv import parse_body_measurement_rows

            measurements = parse_body_measurement_rows(raw)
            bodyweights = {row.measurement_date: [row.weight_kg] for row in measurements}
            body_details = {
                row.measurement_date: (row.body_fat_pct, row.notes) for row in measurements
            }
            rows, warnings = [], []
        else:
            rows, warnings = parse_rows(raw, allow_negative_assisted=source == "strengthlevel")
    except csv.Error as error:
        raise CsvImportError("The CSV has malformed quoting or an oversized field.") from error
    owned_exercises = list(db.scalars(select(Exercise).where(Exercise.user_id == user_id)))
    find_exercise = owned_exercise_finder(owned_exercises)
    by_id = {item.id: item for item in owned_exercises}
    memory = load_import_memory(db, user_id, source, by_id)
    mappings = exercise_mappings or {}
    incoming_names = {row.exercise_name for row in rows}
    if mappings.keys() - incoming_names:
        raise CsvImportError("An exercise mapping does not belong to this file. Review it again.")
    matches = {}
    names: dict[str, str] = {}
    performed: dict[SessionKey, list[tuple]] = defaultdict(list)
    resolved_rows = []
    for row in rows:
        file_name = row.earlier_exercise_name or row.exercise_name
        performed[(row.workout_date, row.session_id)].append(
            (
                row.workout_date,
                name_key(file_name),
                None if row.weight_kg is None else round(row.weight_kg, 3),
                row.reps,
                row.duration_seconds,
                row.distance_km,
                *sorted(item for item in (row.cardio_values or {}).items() if item[1] is not None),
            )
        )
        target = by_name = find_exercise(row.exercise_name, kind=row.exercise_kind)
        remembered = by_id.get(memory.exercise_id(file_name, row.exercise_name) or "")
        if remembered and row.exercise_kind in (None, remembered.kind):
            target = remembered
        if row.exercise_name in mappings:
            target = by_id.get(mappings[row.exercise_name])
            if target is None:
                raise CsvImportError("A mapped exercise is unavailable. Review the import again.")
            kind = row.exercise_kind or infer_exercise(row.exercise_name)[1]
            if not row.exercise_kind and (
                row.duration_seconds is not None or row.distance_km is not None
            ):
                kind = ExerciseKind.CARDIO
            if target.kind != kind:
                raise CsvImportError(
                    "Map strength exercises to strength entries and cardio to cardio entries."
                )
        if target and row.exercise_kind and target.kind != row.exercise_kind:
            raise CsvImportError("Exercise kind disagrees with the selected exercise.")
        if by_name and target is remembered and by_name is not remembered:
            # Workouts logged in Relay under the exercise that has this name now.
            row = replace(row, earlier_exercise_key=by_name.id)
        names[name_key(file_name)] = target.id if target else created_key(row.exercise_name)
        exact = find_exercise(row.exercise_name, earlier=True)
        row = replace(row, exercise_known=target is not None and target in (remembered, exact))
        matches[row.exercise_name] = {
            "incoming_name": row.exercise_name,
            "exercise_id": target.id if target else None,
            "exercise_name": target.name if target else canonical_exercise_name(row.exercise_name),
        }
        if row.earlier_exercise_name:
            earlier = find_exercise(row.earlier_exercise_name, earlier=True)
            row = replace(
                row,
                earlier_exercise_key=earlier.id
                if earlier
                else canonical_exercise_name(row.earlier_exercise_name).casefold(),
            )
        if standard := earlier_standard_name(row.exercise_name):
            earlier = find_exercise(standard, earlier=True)
            row = replace(row, earlier_standard_key=earlier.id if earlier else standard.casefold())
        resolved_rows.append(
            replace(row, exercise_name=target.name, exercise_id=target.id) if target else row
        )
    rows = resolved_rows
    grouped: dict[SessionKey, list[ParsedRow]] = defaultdict(list)
    for row in rows:
        grouped[(row.workout_date, row.session_id)].append(row)
    existing: dict[date, list[TrainingWorkout]] = defaultdict(list)
    cardio_by_workout: dict[str, dict[int, CardioSession]] = defaultdict(dict)
    for session in db.scalars(
        select(CardioSession).where(
            CardioSession.user_id == user_id,
            CardioSession.session_date.in_({row.workout_date for row in rows}),
        )
    ):
        if session.source_workout_id:
            cardio_by_workout[session.source_workout_id][session.source_movement_index] = session
        else:
            workout = standalone_cardio_workout(session, find_exercise(session.activity_type))
            existing[session.session_date].append(workout)
            cardio_by_workout[workout.id][0] = session
    standalone = any(row.session_id.startswith("cardio:") for row in rows)
    if standalone:
        warnings.append("Standalone cardio is imported as cardio-only workouts.")
    for workout in db.scalars(
        select(TrainingWorkout)
        .where(
            TrainingWorkout.user_id == user_id,
            TrainingWorkout.workout_date.in_({row.workout_date for row in rows}),
        )
        .options(
            selectinload(TrainingWorkout.movements).selectinload(WorkoutMovement.exercise),
            selectinload(TrainingWorkout.movements).selectinload(WorkoutMovement.sets),
        )
        .order_by(TrainingWorkout.created_at, TrainingWorkout.id)
    ):
        existing[workout.workout_date].append(workout)
    grouped = dict(sorted(grouped.items()))
    fingerprints = {key: session_fingerprint(performed[key]) for key in grouped}
    known: dict[SessionKey, str] = {}
    for by_name in (True, False):
        for key, fingerprint in fingerprints.items():
            if key not in known:
                name = session_name(grouped[key]) if by_name else None
                if workout_id := memory.take(fingerprint, present=True, name=name):
                    known[key] = workout_id
    recognised = known | recognise_sessions(
        {key: session_rows for key, session_rows in grouped.items() if key not in known},
        existing,
        cardio_by_workout,
        taken=set(known.values()),
    )
    deleted_since = {
        key: workout_id
        for key, fingerprint in fingerprints.items()
        if key not in recognised
        and (workout_id := memory.take(fingerprint, present=False)) is not None
    }
    # Logged again by hand, or brought back by another app's file: here already, so not deleted.
    here_again = {
        key: workout_id
        for key in recognised
        if key not in known
        and saved_workout_id(recognised[key])
        and (workout_id := memory.take(fingerprints[key], present=False)) is not None
    }
    similar = similar_sessions(
        {
            key: session_rows
            for key, session_rows in grouped.items()
            if key not in recognised and key not in deleted_since
        },
        existing,
        cardio_by_workout,
        memory,
        taken=set(recognised.values()),
    )
    left_out = similar if leave_out_similar else {}
    sessions: list[ImportSession] = []
    new_exercises: dict[str, str] = {}
    for key, session_rows in grouped.items():
        workout_date = key[0]
        movement_details = {}
        exercise_kinds = {}
        for row in session_rows:
            exercise_key = row.exercise_id or canonical_exercise_name(row.exercise_name).casefold()
            if row.exercise_kind:
                if exercise_kinds.setdefault(exercise_key, row.exercise_kind) != row.exercise_kind:
                    raise CsvImportError("Exercise kinds disagree for one exercise.")
            details = row.cardio_session_values
            if movement_details.setdefault(exercise_key, details) != details:
                raise CsvImportError("Cardio session metrics disagree for one exercise.")
        for exercise_key, details in movement_details.items():
            if not details or not any(value is not None for value in details.values()):
                continue
            movement_rows = [
                row
                for row in session_rows
                if (row.exercise_id or canonical_exercise_name(row.exercise_name).casefold())
                == exercise_key
            ]
            first = movement_rows[0]
            exercise = by_id.get(first.exercise_id)
            kind = (
                exercise.kind
                if exercise
                else first.exercise_kind or infer_exercise(first.exercise_name)[1]
            )
            if (
                kind != ExerciseKind.CARDIO
                or sum(row.duration_seconds or 0 for row in movement_rows) < 60
            ):
                raise CsvImportError(
                    "Cardio session metrics need a cardio exercise with at least 60 seconds "
                    "of completed duration."
                )
        deleted = key in deleted_since
        earlier = deleted_since.get(key) or here_again.get(key)
        duplicate = key in recognised or key in left_out or (deleted and not restore_deleted)
        sessions.append(
            ImportSession(
                workout_date=workout_date,
                name=session_name(session_rows),
                rows=session_rows,
                duplicate=duplicate,
                deleted=deleted,
                similar=key in similar,
                fingerprint=fingerprints[key],
                recognised_as=(
                    None if key in known else saved_workout_id((recognised | left_out).get(key))
                ),
                replaces=[*memory.before.get(earlier, ()), earlier] if earlier else [],
            )
        )
        if not duplicate:
            for row in session_rows:
                if find_exercise(row.exercise_name, kind=row.exercise_kind) is None:
                    name = canonical_exercise_name(row.exercise_name)
                    new_exercises.setdefault(name.casefold(), name)
    warnings = [*comparison_warnings(sessions, memory.last_import), *warnings]
    for session in sessions:
        if not session.duplicate:
            for row in session.rows:
                if row.bodyweight_kg is not None:
                    bodyweights.setdefault(row.workout_date, []).append(row.bodyweight_kg)
    existing_dates = (
        set(
            db.scalars(
                select(BodyMeasurement.measurement_date).where(
                    BodyMeasurement.user_id == user_id,
                    BodyMeasurement.measurement_date.in_(bodyweights),
                )
            )
        )
        if bodyweights
        else set()
    )
    return ImportPlan(
        sessions,
        list(new_exercises.values()),
        warnings[:50],
        bodyweights,
        len(bodyweights.keys() - existing_dates),
        len(existing_dates),
        body_details,
        list(matches.values()),
        names,
    )


def import_workouts(
    db: Session,
    user_id: str,
    raw: bytes,
    *,
    plan: ImportPlan | None = None,
    on_workout: Callable[[Session, TrainingWorkout], None] | None = None,
    batch: ImportBatch | None = None,
) -> ImportSummary:
    # Always build a fresh plan at commit, never accept a client-supplied preview.
    plan = plan or plan_import(db, user_id, raw)
    owned_exercises = list(db.scalars(select(Exercise).where(Exercise.user_id == user_id)))
    exercises = {canonical_exercise_name(item.name).casefold(): item for item in owned_exercises}
    by_id = {item.id: item for item in owned_exercises}
    created_exercises = []
    created_workouts = []
    created_measurements = []
    exercises_created = 0
    workout_types = {
        item.name.casefold(): item
        for item in db.scalars(select(WorkoutType).where(WorkoutType.user_id == user_id))
    }
    bodyweights = plan.bodyweights
    sessions = [session for session in plan.sessions if not session.duplicate]
    for session in sessions:
        movement_groups: dict[str, list[ParsedRow]] = defaultdict(list)
        for row in session.rows:
            movement_groups[
                row.exercise_id or canonical_exercise_name(row.exercise_name).casefold()
            ].append(row)
        movement_categories: list[WorkoutCategory] = []
        workout = TrainingWorkout(
            user_id=user_id,
            name=session.name,
            workout_date=session.workout_date,
            category=WorkoutCategory.OTHER,
            notes=next(
                (row.workout_notes for row in session.rows if row.workout_notes),
                "Imported from CSV.",
            ),
            duration_minutes=next(
                (row.duration_minutes for row in session.rows if row.duration_minutes is not None),
                None,
            ),
            is_sample=False,
        )
        db.add(workout)
        created_workouts.append(workout)
        for movement_index, (exercise_key, set_rows) in enumerate(movement_groups.items()):
            exercise_name = canonical_exercise_name(set_rows[0].exercise_name)
            exercise = by_id.get(exercise_key) or exercises.get(exercise_key)
            if not exercise:
                category, kind, muscle_group, equipment = infer_exercise(exercise_name)
                if set_rows[0].exercise_kind == ExerciseKind.CARDIO:
                    category, kind, muscle_group = (
                        WorkoutCategory.CARDIO,
                        ExerciseKind.CARDIO,
                        "Cardio",
                    )
                exercise = Exercise(
                    user_id=user_id,
                    name=exercise_name,
                    category=category,
                    kind=kind,
                    muscle_group=muscle_group,
                    equipment=equipment,
                    is_custom=True,
                )
                db.add(exercise)
                created_exercises.append(exercise)
                exercises[exercise_name.casefold()] = exercise
                exercises_created += 1
            movement_categories.append(exercise.category)
            movement = WorkoutMovement(
                exercise=exercise,
                order_index=movement_index,
                notes="\n".join(
                    dict.fromkeys(row.exercise_notes for row in set_rows if row.exercise_notes)
                )
                or None,
            )
            for set_index, row in enumerate(set_rows):
                movement.sets.append(
                    WorkoutSet(
                        order_index=set_index,
                        reps=row.reps,
                        weight_kg=row.weight_kg,
                        bodyweight_kg=row.bodyweight_kg,
                        percentile=row.percentile,
                        warmup=row.warmup,
                        rpe=row.rpe,
                        duration_seconds=row.duration_seconds,
                        distance_km=row.distance_km,
                        **{
                            key: value
                            for key, value in (row.cardio_values or {}).items()
                            if key not in {"duration_seconds", "distance_km"}
                        },
                        set_type=row.set_type,
                        failed=row.failed,
                        completed=True,
                    )
                )
            workout.movements.append(movement)
        type_row = session.rows[0]
        if type_row.workout_type_name:
            type_key = type_row.workout_type_name.casefold()
            custom_type = workout_types.get(type_key)
            if custom_type is None:
                if type_key in {name.casefold() for name in DEFAULT_NAMES.values()}:
                    raise CsvImportError("A custom workout type cannot use a built-in type's name.")
                if len(workout_types) >= MAX_CUSTOM_TYPES:
                    raise CsvImportError(
                        f"You can save up to {MAX_CUSTOM_TYPES} custom workout types."
                    )
                custom_type = WorkoutType(
                    user_id=user_id,
                    name=type_row.workout_type_name,
                    color=type_row.workout_type_color,
                )
                db.add(custom_type)
                workout_types[type_key] = custom_type
            workout.workout_type = custom_type
        else:
            workout.category = infer_workout_category(movement_categories) or WorkoutCategory.OTHER
        if on_workout and any(m.exercise.kind == ExerciseKind.CARDIO for m in workout.movements):
            db.flush()
            on_workout(db, workout)
            db.flush()
            for movement, set_rows in zip(workout.movements, movement_groups.values(), strict=True):
                if movement.exercise.kind != ExerciseKind.CARDIO:
                    continue
                values = set_rows[0].cardio_session_values
                if not values:
                    continue
                session = db.scalar(
                    select(CardioSession).where(
                        CardioSession.source_workout_id == workout.id,
                        CardioSession.source_movement_index == movement.order_index,
                    )
                )
                if session is not None:
                    for key, value in values.items():
                        setattr(session, key, value)
                    classify_session(session, cardio_preferences(db, user_id))
    body_measurements_created, body_measurements_updated = sync_imported_bodyweights(
        db, user_id, bodyweights, plan.body_details, created_measurements
    )
    db.flush()
    if batch is not None and (created_workouts or created_measurements):
        batch.workout_ids = [item.id for item in created_workouts]
        batch.measurements = [measurement_snapshot(item) for item in created_measurements]
        batch.exercises = [exercise_snapshot(item) for item in created_exercises]
        db.add(batch)
        db.flush()
        became = [
            *((item, item.recognised_as) for item in plan.sessions if item.recognised_as),
            *((item, workout.id) for item, workout in zip(sessions, created_workouts, strict=True)),
        ]
        # What the next export of this app is compared with.
        remember_import(
            db,
            batch,
            {
                name: exercises[target].id if target in exercises else target
                for name, target in plan.exercise_names.items()
                if target in exercises or target in by_id
            },
            [(item.fingerprint, workout_id) for item, workout_id in became],
            {old: workout_id for item, workout_id in became for old in item.replaces},
        )
    return ImportSummary(
        batch_id=batch.id if batch is not None else None,
        workouts_created=len(sessions),
        workouts_skipped=len(plan.sessions) - len(sessions),
        exercises_created=exercises_created,
        sets_imported=sum(len(session.rows) for session in sessions),
        body_measurements_created=body_measurements_created,
        body_measurements_updated=body_measurements_updated,
        warnings=plan.warnings,
    )


def format_number(value: float | int | None) -> str:
    if value is None:
        return ""
    return f"{value:.3f}".rstrip("0").rstrip(".") if isinstance(value, float) else str(value)


def standalone_cardio_workout(
    session: CardioSession, exercise: Exercise | None = None
) -> TrainingWorkout:
    """Represent legacy standalone cardio in the same one-row-per-set CSV schema.

    These transient objects are never added to a database session. Imported rows
    use the normal cardio-workout path, including limits, history and undo.
    """
    exercise = Exercise(
        id=exercise.id if exercise else canonical_exercise_name(session.activity_type).casefold(),
        name=session.activity_type,
        kind=ExerciseKind.CARDIO,
        category=WorkoutCategory.CARDIO,
    )
    return TrainingWorkout(
        id=f"cardio:{session.id}",
        workout_date=session.session_date,
        created_at=session.created_at,
        name=f"{session.activity_type} cardio",
        movements=[
            WorkoutMovement(
                order_index=0,
                exercise=exercise,
                exercise_id=exercise.id,
                sets=[
                    WorkoutSet(
                        order_index=0,
                        completed=True,
                        warmup=False,
                        duration_seconds=session.duration_minutes * 60,
                        distance_km=session.distance_km,
                        calories_kcal=session.calories_kcal,
                        average_heart_rate_bpm=session.average_heart_rate_bpm,
                        speed_kph=session.average_speed_kph,
                        steps_per_minute=session.average_steps_per_minute,
                        incline_percent=session.incline_percent,
                    )
                ],
            )
        ],
    )


def export_workouts(
    workouts: list[TrainingWorkout], cardio_sessions: list[CardioSession] | None = None
) -> str:
    cardio = {}
    workouts = list(workouts)
    for session in cardio_sessions or []:
        if session.source_workout_id:
            cardio[(session.source_workout_id, session.source_movement_index)] = session
        else:
            workout = standalone_cardio_workout(session)
            workouts.append(workout)
            cardio[(workout.id, 0)] = session
    workouts.sort(key=lambda item: (item.workout_date, str(item.created_at), item.id))
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\r\n")
    encoded = any(
        encode_text(text) != text
        for workout in workouts
        for text in (
            workout.name,
            workout.workout_type.name if workout.workout_type else "",
            *(movement.exercise.name for movement in workout.movements),
        )
    )
    writer.writerow(
        (
            *CSV_HEADERS,
            *SESSION_HEADERS,
            *WORKOUT_TYPE_HEADERS,
            *CARDIO_HEADERS,
            *REP_METRICS,
            *STEP_HEADERS,
            *((TEXT_ENCODING_HEADER,) if encoded else ()),
        )
    )
    for workout in workouts:
        for movement in sorted(workout.movements, key=lambda item: item.order_index):
            session = cardio.get((workout.id, movement.order_index))
            for item in sorted(movement.sets, key=lambda entry: entry.order_index):
                if not item.completed:
                    continue
                writer.writerow(
                    (
                        workout.workout_date.isoformat(),
                        encode_text(movement.exercise.name),
                        format_number(item.weight_kg),
                        format_number(
                            round(item.weight_kg * KG_TO_LB, 1)
                            if item.weight_kg is not None
                            else None
                        ),
                        format_number(item.reps),
                        format_number(item.bodyweight_kg),
                        format_number(
                            round(item.bodyweight_kg * KG_TO_LB, 1)
                            if item.bodyweight_kg is not None
                            else None
                        ),
                        format_number(item.percentile),
                        "1" if item.warmup else "0",
                        workout.id,
                        encode_text(workout.name),
                        encode_text(workout.workout_type.name) if workout.workout_type else "",
                        workout.workout_type.color if workout.workout_type else "",
                        movement.exercise.kind.value,
                        *(
                            str(value) if value is not None else ""
                            for value in (getattr(item, spec[0]) for spec in SET_METRICS.values())
                        ),
                        *(
                            str(value) if value is not None else ""
                            for value in (
                                getattr(session, spec[0], None) for spec in SESSION_METRICS.values()
                            )
                        ),
                        *(format_number(getattr(item, spec[0])) for spec in REP_METRICS.values()),
                        *(
                            str(value) if value is not None else ""
                            for value in (
                                getattr(item, spec[0]) for spec in STEP_SET_METRICS.values()
                            )
                        ),
                        *(
                            str(value) if value is not None else ""
                            for value in (
                                getattr(session, spec[0], None)
                                for spec in STEP_SESSION_METRICS.values()
                            )
                        ),
                        *((TEXT_ENCODING,) if encoded else ()),
                    )
                )
    return output.getvalue()


def measurement_snapshot(item: BodyMeasurement) -> dict:
    return {
        "id": item.id,
        "measurement_date": item.measurement_date.isoformat(),
        "weight_kg": item.weight_kg,
        "body_fat_pct": item.body_fat_pct,
        "notes": item.notes,
    }


def exercise_snapshot(item: Exercise) -> dict:
    return {
        "id": item.id,
        "name": item.name,
        "category": item.category.value,
        "kind": item.kind.value,
        "muscle_group": item.muscle_group,
        "equipment": item.equipment,
        "is_favorite": item.is_favorite,
    }

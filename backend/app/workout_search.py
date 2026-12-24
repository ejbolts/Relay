"""Find past workouts by their name, an exercise or a word in their notes.

SQLite's LIKE only ignores the case of A to Z and never accents, so the account's own names and
notes are read and compared here. That also makes %, _ and \\ ordinary characters.
"""

import re
import unicodedata
from collections.abc import Sequence
from datetime import date
from typing import Annotated, NamedTuple

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, load_only, selectinload

from .accounts import no_store
from .auth import CurrentUser, api_error, get_current_user
from .database import get_db
from .exercise_aliases import alternative_exercise_names
from .models import (
    Exercise,
    TrainingWorkout,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutSet,
    WorkoutType,
)
from .one_moment import one_moment
from .workout_types import DEFAULT_NAMES

MIN_SEARCH_LETTERS = 2
MAX_SEARCH_LENGTH = 100
RESULTS_PER_PAGE = 10
# Far more than typing needs, since the app waits for a pause before it asks.
SEARCHES_PER_MINUTE = 120
UNNAMED = re.compile(r"\s*(imported workout\b|$)", re.IGNORECASE)
# Marks that spell the sounds of other scripts, such as Hindi's vowels, are not among them.
ACCENTS = re.compile("[\u0300-\u036f]")

router = APIRouter(
    prefix="/api/workout-search",
    tags=["workout tracking"],
    dependencies=[Depends(no_store), Depends(get_current_user)],
)


class WorkoutSearchMatch(BaseModel):
    """A place in a workout where the words were found."""

    # The exercise it is about; all null for the workout's own name or notes.
    movement_id: str | None = None
    exercise_id: str | None = None
    exercise_name: str | None = None
    # The exercise's other name that has the words, such as Military Press for Overhead Press.
    other_name: str | None = None
    # The note that has them.
    note: str | None = None


class WorkoutSearchResult(BaseModel):
    id: str
    name: str
    workout_date: date
    category: WorkoutCategory
    workout_type_id: str | None
    duration_minutes: int | None
    is_sample: bool
    # Its exercises in order, as the app names a workout with both strength and cardio after them.
    exercise_ids: list[str]
    # Empty when only the workout's name has the words.
    matches: list[WorkoutSearchMatch]


class WorkoutSearchRead(BaseModel):
    total: int
    page: int
    page_size: int
    results: list[WorkoutSearchResult]


def folded(text: str) -> str:
    """Text without case or accents, so "ruckentag" finds "Rückentag"."""
    if text.isascii():
        return text.lower()
    return ACCENTS.sub("", unicodedata.normalize("NFKD", text)).casefold()


def search_words(query: str) -> list[str]:
    """The words to look for, or none when there is too little to search with."""
    words = list(dict.fromkeys(folded(query).split()))
    return words if len("".join(words)) >= MIN_SEARCH_LETTERS else []


class ExerciseNames(NamedTuple):
    name: str
    folded: str
    # The name that has every word: its own, or another name people use for it.
    found: str | None


def exercise_names(db: Session, user_id: str, words: Sequence[str]) -> dict[str, ExerciseNames]:
    names = {}
    for exercise_id, name, is_custom in db.execute(
        select(Exercise.id, Exercise.name, Exercise.is_custom).where(Exercise.user_id == user_id)
    ):
        others = [] if is_custom else alternative_exercise_names(name)
        found = next(
            (item for item in (name, *others) if has_every(words, folded(item))),
            None,
        )
        names[exercise_id] = ExerciseNames(name, folded(name), found)
    return names


def has_every(words: Sequence[str], *texts: str) -> bool:
    return all(any(word in text for text in texts) for word in words)


def has_any(words: Sequence[str], text: str) -> bool:
    return any(word in text for word in words)


def shown_name(name: str, category: WorkoutCategory, workout_type: str | None) -> str:
    """The name the app shows: its type for an unnamed import (``workoutDisplayName``)."""
    return (workout_type or DEFAULT_NAMES[category.value]) if UNNAMED.match(name) else name


def matching_workouts(
    db: Session, user_id: str, words: Sequence[str], exercises: dict[str, ExerciseNames]
) -> list[str]:
    """The account's workouts with every word, newest first.

    The words belong together: they are in a workout's own name and notes, or in one exercise's
    name and one of its notes. "Leg press" does not find a day with leg curls and a bench press.
    """
    found: set[str] = set()
    named = [exercise_id for exercise_id, names in exercises.items() if names.found]
    if named:
        found.update(
            db.scalars(
                select(WorkoutMovement.workout_id)
                .where(WorkoutMovement.exercise_id.in_(named))
                .distinct()
            )
        )
    for notes in (WorkoutMovement.notes, WorkoutSet.notes):
        query = (
            select(WorkoutMovement.workout_id, WorkoutMovement.exercise_id, notes)
            .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
            .where(TrainingWorkout.user_id == user_id, notes > "")
        )
        if notes is WorkoutSet.notes:
            query = query.join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        for workout_id, exercise_id, note in db.execute(query):
            if workout_id not in found and has_every(
                words, exercises[exercise_id].folded, folded(note)
            ):
                found.add(workout_id)
    return [
        workout_id
        for workout_id, name, category, workout_type, note in db.execute(
            select(
                TrainingWorkout.id,
                TrainingWorkout.name,
                TrainingWorkout.category,
                WorkoutType.name,
                TrainingWorkout.notes,
            )
            .outerjoin(WorkoutType, WorkoutType.id == TrainingWorkout.workout_type_id)
            .where(TrainingWorkout.user_id == user_id)
            .order_by(
                TrainingWorkout.workout_date.desc(),
                TrainingWorkout.created_at.desc(),
                TrainingWorkout.id,
            )
        )
        if workout_id in found
        or has_every(words, folded(shown_name(name, category, workout_type)), folded(note or ""))
    ]


def search_result(
    workout: TrainingWorkout, words: Sequence[str], exercises: dict[str, ExerciseNames]
) -> WorkoutSearchResult:
    """A found workout and the places in it that have the words."""
    matches = []
    name = shown_name(
        workout.name, workout.category, workout.workout_type and workout.workout_type.name
    )
    if (
        workout.notes
        and has_any(words, folded(workout.notes))
        and has_every(words, folded(name), folded(workout.notes))
    ):
        matches.append(WorkoutSearchMatch(note=workout.notes))
    for movement in workout.movements:
        names = exercises[movement.exercise_id]
        note = next(
            (
                note
                for note in (movement.notes, *(item.notes for item in movement.sets))
                if note
                and has_any(words, folded(note))
                and has_every(words, names.folded, folded(note))
            ),
            None,
        )
        if note or names.found:
            matches.append(
                WorkoutSearchMatch(
                    movement_id=movement.id,
                    exercise_id=movement.exercise_id,
                    exercise_name=names.name,
                    other_name=names.found if names.found != names.name else None,
                    note=note,
                )
            )
    return WorkoutSearchResult(
        id=workout.id,
        name=workout.name,
        workout_date=workout.workout_date,
        category=workout.category,
        workout_type_id=workout.workout_type_id,
        duration_minutes=workout.duration_minutes,
        is_sample=workout.is_sample,
        exercise_ids=[movement.exercise_id for movement in workout.movements],
        matches=matches,
    )


def search_page(db: Session, user_id: str, words: Sequence[str], page: int) -> WorkoutSearchRead:
    """One page of the account's workouts that have every word. Its reads must share one moment."""
    exercises = exercise_names(db, user_id, words)
    found = matching_workouts(db, user_id, words, exercises)
    shown = found[(page - 1) * RESULTS_PER_PAGE : page * RESULTS_PER_PAGE]
    workouts = {
        workout.id: workout
        for workout in db.scalars(
            select(TrainingWorkout)
            .where(TrainingWorkout.id.in_(shown))
            .options(
                joinedload(TrainingWorkout.workout_type),
                selectinload(TrainingWorkout.movements).options(
                    load_only(
                        WorkoutMovement.workout_id,
                        WorkoutMovement.exercise_id,
                        WorkoutMovement.order_index,
                        WorkoutMovement.notes,
                    ),
                    selectinload(WorkoutMovement.sets).load_only(
                        WorkoutSet.movement_id, WorkoutSet.order_index, WorkoutSet.notes
                    ),
                ),
            )
        )
    }
    return WorkoutSearchRead(
        total=len(found),
        page=page,
        page_size=RESULTS_PER_PAGE,
        results=[search_result(workouts[workout_id], words, exercises) for workout_id in shown],
    )


@router.get("", response_model=WorkoutSearchRead)
def search_workouts(
    request: Request,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str, Query(max_length=MAX_SEARCH_LENGTH)],
    page: Annotated[int, Query(ge=1)] = 1,
) -> WorkoutSearchRead:
    """The signed-in account's own workouts that have every word of ``q``, newest first."""
    words = search_words(q)
    if not words:
        return WorkoutSearchRead(total=0, page=page, page_size=RESULTS_PER_PAGE, results=[])
    if not request.app.state.save_rate_limiter.allow(
        f"workout-search:{user.id}", SEARCHES_PER_MINUTE
    ):
        raise api_error(
            429, "search_rate_limited", "That was a lot of searches. Try again in a moment."
        )
    # An import can add a workout and its new exercise while the search reads.
    return one_moment(db, lambda: search_page(db, user.id, words, page))

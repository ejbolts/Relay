"""Dated bodyweight lookup and unit-independent lift/bodyweight ratios."""

import re
from bisect import bisect_left, bisect_right
from datetime import date
from functools import lru_cache
from math import floor, isfinite
from typing import NamedTuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import BodyMeasurement

KG_TO_LB = 2.2046226218


class BodyweightHistory:
    def __init__(self, db: Session, user_id: str):
        # Two columns rather than objects: this can be years of daily weigh-ins.
        rows = db.execute(
            select(BodyMeasurement.measurement_date, BodyMeasurement.weight_kg)
            .where(BodyMeasurement.user_id == user_id)
            .order_by(BodyMeasurement.measurement_date)
        ).all()
        self.dates = [day for day, _ in rows]
        self.weights = [weight for _, weight in rows]

    def on(self, day: date, recorded: float | None = None) -> float | None:
        if recorded is not None:
            return recorded if isfinite(recorded) and recorded > 0 else None
        index = bisect_right(self.dates, day)
        return self.weights[index - 1] if index else None

    def nearest(self, day: date) -> float | None:
        """Return the nearest weigh-in, preferring the earlier one on a tie."""
        index = bisect_left(self.dates, day)
        if index and (
            index == len(self.dates) or day - self.dates[index - 1] <= self.dates[index] - day
        ):
            index -= 1
        return self.weights[index] if index < len(self.weights) else None


def carries_bodyweight(equipment: str | None) -> bool:
    """Whether an exercise lifts the body itself (pull-ups, dips), so its sets log added weight."""
    return _equipment_key(equipment) == "bodyweight"


# The word an import gives exercises logged with help (see tracker_csv.assisted_exercise_name).
ASSISTED_WORD = re.compile(r"\bassisted\b", re.IGNORECASE | re.ASCII)
# On these the logged weight is what was lifted, whatever helped: a band-assisted bench press.
FREE_WEIGHTS = frozenset(
    {"barbell", "dumbbell", "ezbar", "kettlebell", "smithmachine", "trapbar", "weightplate"}
)


def _equipment_key(equipment: str | None) -> str:
    return re.sub(r"\s", "", equipment or "").lower()


def is_assisted(name: str, equipment: str | None) -> bool:
    """Whether an exercise's sets log help rather than load: an assisted pull-up's 20 kg takes
    20 kg off the body. Only its name says so. Shared rule: relativeStrength.ts in the frontend."""
    return bool(ASSISTED_WORD.search(name)) and _equipment_key(equipment) not in FREE_WEIGHTS


def typed_weight(kg: float) -> float:
    """One value for a weight, however it was entered. An import rounds pounds to grams and typing
    them does not, so 185 lb is stored as 83.915 kg or 83.91459 kg, and one beat the other: half
    pounds count as typed and anything else to the gram. A weight that rounds to a quarter kilogram
    counts as that, since it can be kilograms: 167 lb rounds to 75.75 kg."""
    grams = floor(kg * 1000 + 0.5) / 1000
    if not grams * 4 % 1:
        return grams
    typed = floor(kg * KG_TO_LB * 2 + 0.5) / 2 / KG_TO_LB
    return typed if floor(typed * 1000 + 0.5) / 1000 == grams else grams


class BodyLoad(NamedTuple):
    """How a strength exercise's logged weights count in a record."""

    # Its sets lift the body too: more by the logged weight, or less by it when assisted.
    carries_body: bool
    assisted: bool

    def weight(self, logged: float | None) -> float | None:
        """A set's weight as a record counts it: help is negative, and an empty weight is 0 on a
        bodyweight exercise. None when the set says too little to compare."""
        if logged is None:
            return 0.0 if self.carries_body and not self.assisted else None
        if logged < 0:
            return None
        weight = typed_weight(logged)
        return 0 - weight if self.assisted else weight


@lru_cache(maxsize=4096)
def body_load(name: str, equipment: str | None) -> BodyLoad:
    assisted = is_assisted(name, equipment)
    return BodyLoad(assisted or carries_bodyweight(equipment), assisted)


def strength_for_size(
    weight: float | None,
    reps: int | None,
    bodyweight: float | None,
    *,
    bodyweight_exercise: bool = False,
) -> float | None:
    """Estimated 1RM / bodyweight: what relative strength records compare.

    Epley, as everywhere else, for 1-30 reps; other sets have no ratio. A bodyweight exercise
    lifts the body plus its logged (added) weight, so 9 pull-ups beat 8 at the same bodyweight.
    Help on an assisted one is a negative weight (see BodyLoad); as much as the body, no ratio.
    The body weight too counts the same however it was entered.
    """
    if weight is None or reps is None or reps < 1 or reps > 30:
        return None
    bodyweight = None if bodyweight is None else typed_weight(bodyweight)
    load = weight + bodyweight if bodyweight_exercise and bodyweight is not None else weight
    return relative_strength(load * (1 + reps / 30), bodyweight)


def estimated_max(weight: float | None, reps: int | None) -> float | None:
    """Epley estimated 1RM of the logged weight, for 1-30 reps: what a set without a known
    bodyweight is compared on. Rounded to four decimals, as ratios are."""
    if weight is None or reps is None or reps < 1 or reps > 30:
        return None
    if weight < 0 or not isfinite(weight):
        return None
    return floor(weight * (1 + reps / 30) * 10_000 + 0.5) / 10_000


def relative_strength(weight: float | None, bodyweight: float | None) -> float | None:
    if weight is None or bodyweight is None or weight <= 0 or bodyweight <= 0:
        return None
    if not isfinite(weight) or not isfinite(bodyweight):
        return None
    return floor(weight / bodyweight * 10_000 + 0.5) / 10_000

"""Dated bodyweight lookup and unit-independent lift/bodyweight ratios."""

from bisect import bisect_left, bisect_right
from datetime import date
from math import floor, isfinite

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import BodyMeasurement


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
    return (equipment or "").replace(" ", "").lower() == "bodyweight"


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
    """
    if weight is None or reps is None or reps < 1 or reps > 30:
        return None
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

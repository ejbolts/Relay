"""Weeks trained in a row, with room for rest, illness and travel."""

from bisect import bisect_left
from collections.abc import Iterable, Sequence
from datetime import date

from .tracker_schemas import WeekStreakRead
from .training_metrics import start_of_week

# The eight weeks up to any trained week of a streak may hold two without training. A third ends
# it, so training every other week, or every third, doesn't build a streak.
WEEKS_OFF = 2
SPAN_WEEKS = 8


def week_streak(days: Iterable[date], today: date, week_start: str) -> WeekStreakRead:
    """The streak an account's training days make, in weeks that begin on ``week_start``.

    Its length counts trained weeks only. The current week never ends it, and a session logged
    late can only lengthen it. Days up to tomorrow count, for people whose date is ahead of
    ``today``.
    """
    this_week = start_of_week(today, week_start)
    # Trained weeks as numbers: 0 is the current week, -1 the one before it. Counted in days, as the
    # week around the earliest date there is starts before it.
    weeks = sorted({(day - this_week).days // 7 for day in days if (day - today).days <= 1})
    if not weeks:
        return WeekStreakRead()
    if weeks[-1] >= 0:
        lengths = run_lengths(weeks)
        current = lengths[-1]
    else:
        # Nothing yet this week: the open streak is the one that training now would carry on.
        *lengths, extended = run_lengths([*weeks, 0])
        current = extended - 1
    return WeekStreakRead(weeks=current, best=max(lengths), this_week=0 in weeks)


def run_lengths(weeks: Sequence[int]) -> list[int]:
    """The length of the longest run ending at each of these trained weeks, oldest first."""
    lengths = []
    first = 0
    for last in range(len(weeks)):
        while weeks_missed(weeks, first, last) > WEEKS_OFF:
            first += 1
        lengths.append(last - first + 1)
    return lengths


def weeks_missed(weeks: Sequence[int], first: int, last: int) -> int:
    """Weeks without training in the eight up to ``weeks[last]``, none before ``weeks[first]``."""
    since = max(weeks[first], weeks[last] - SPAN_WEEKS + 1)
    trained = last - bisect_left(weeks, since, first, last) + 1
    return weeks[last] - since + 1 - trained

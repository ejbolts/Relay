"""Runs of weeks, Mondays or months in a row, with room for rest, illness and travel."""

from bisect import bisect_left
from collections.abc import Sequence
from typing import NamedTuple


class TimeOff(NamedTuple):
    """How much a run may miss: at most this many of the `span` up to any one it counts."""

    missed: int
    span: int


# Two weeks (or Mondays) off in the eight up to any that counts, and two months in the twelve up to
# one. A third ends the run, so training every other week, or every third, doesn't build one. Three
# can still fall in eight that end on one off: only those that end on a counted one are looked at.
WEEKS_OFF = TimeOff(missed=2, span=8)
MONTHS_OFF = TimeOff(missed=2, span=12)
NONE_OFF = TimeOff(missed=0, span=2)


def run_lengths(counted: Sequence[int], off: TimeOff) -> list[int]:
    """The length of the longest run ending at each of these, oldest first.

    They are numbered so that ones in a row have numbers in a row. Only counted ones add to a
    run's length, and one counted late can only lengthen it.
    """
    lengths = []
    first = 0
    for last in range(len(counted)):
        while _missed(counted, first, last, off.span) > off.missed:
            first += 1
        lengths.append(last - first + 1)
    return lengths


def _missed(counted: Sequence[int], first: int, last: int, span: int) -> int:
    """How many the `span` up to ``counted[last]`` miss, none before ``counted[first]``."""
    since = max(counted[first], counted[last] - span + 1)
    return counted[last] - since - (last - bisect_left(counted, since, first, last))

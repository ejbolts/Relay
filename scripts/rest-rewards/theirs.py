from bisect import bisect_left
from collections.abc import Sequence
WEEKS_OFF=2
SPAN_WEEKS=8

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

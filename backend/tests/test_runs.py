"""Runs with room for time off, which the weekly, Monday and monthly borders count."""

import random

import pytest

from app.runs import MONTHS_OFF, NONE_OFF, WEEKS_OFF, TimeOff, run_lengths


def in_a_row(length: int, *missed: int) -> list[int]:
    return [number for number in range(length) if number not in missed]


@pytest.mark.parametrize(
    ("missed", "off", "expected"),
    [
        ((), WEEKS_OFF, 30),
        # Two off, and a third once the first of them is more than eight back.
        ((10, 11, 17), WEEKS_OFF, 27),
        # One sooner makes three in eight, so the run starts again after the first of them.
        ((10, 11, 16), WEEKS_OFF, 17),
        ((10, 11, 12), WEEKS_OFF, 17),
        ((10, 11, 21), MONTHS_OFF, 27),
        ((10, 11, 20), MONTHS_OFF, 17),
        ((10,), NONE_OFF, 19),
    ],
)
def test_the_time_off_a_run_allows(missed, off, expected):
    assert run_lengths(in_a_row(30, *missed), off)[-1] == expected


def test_counting_one_now_and_then_builds_no_run():
    assert max(run_lengths(range(0, 60, 2), WEEKS_OFF)) == 3
    assert max(run_lengths(range(0, 60, 3), WEEKS_OFF)) == 2
    assert max(run_lengths(range(0, 60, 4), WEEKS_OFF)) == 1
    assert run_lengths([], WEEKS_OFF) == []


def allowed(run: set[int], off: TimeOff) -> bool:
    """The rule in full: from any one in the run, look back over the span within the run."""
    return all(
        sum(number not in run for number in range(max(min(run), last - off.span + 1), last))
        <= off.missed
        for last in run
    )


@pytest.mark.parametrize("off", [WEEKS_OFF, MONTHS_OFF, NONE_OFF])
def test_random_runs_follow_the_rule_and_only_gain_from_one_more(off):
    chance = random.Random(11)
    for _ in range(150):
        share = 0.3 + chance.random() * 0.7
        counted = [number for number in range(30) if chance.random() < share]
        lengths = run_lengths(counted, off)
        for last, length in enumerate(lengths):
            starts = (
                first for first in range(last + 1) if allowed({*counted[first : last + 1]}, off)
            )
            assert length == last + 1 - next(starts)
        late = chance.randrange(30)
        more = sorted({*counted, late})
        gained = dict(zip(more, run_lengths(more, off), strict=True))
        assert all(
            gained[number] >= length for number, length in zip(counted, lengths, strict=True)
        )
        # Never shorter than the same run without any time off.
        strict = run_lengths(counted, NONE_OFF)
        assert all(length >= least for length, least in zip(lengths, strict, strict=True))

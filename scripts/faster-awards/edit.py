import re
p='backend/app/profile_borders.py'; t=open(p).read()
def sub(a,b,n=1):
    global t
    assert t.count(a)==n,(t.count(a),a); t=t.replace(a,b)

sub("from sqlalchemy import delete, exists, or_, select\n","from sqlalchemy import case, delete, exists, func, or_, select\n")
sub("with the body weight recorded on those sets), Gravity Defier (see BorderHistory.lift_sets), and","with the body weight recorded on those sets), Gravity Defier (see BorderHistory.lifts), and")
sub('''@dataclass
class BorderHistory:
    week_of: Callable[[date], date]
    workouts: list[tuple[date, time | None, int | None, datetime]]
    cardio: list[AwardCardio]
    weigh_in_days: list[date]
    # (day, lift, weight, reps, Gravity Defier movement) for each set of a counted workout:
    # what counts as lifting (tonnes, lifting days).
    sets: list[tuple[date, str | None, float, int, str | None]]
    records: list[tuple[date, int]]
''','''class LiftBest(NamedTuple):
    """The best working sets of one strength-standard exercise in one workout. The heaviest set
    and the one with the most reps can be two different sets."""

    day: date
    # Which barbell lift it is (see LIFT_NAMES), or which Gravity Defier movement.
    lift: str | None
    kg: float
    reps: int
    movement: str | None
    workout_id: str


class Lifting(NamedTuple):
    """What an account's working sets of strength exercises come to; see read_lifting."""

    lifted: list[tuple[date, float]]
    region_days: list[tuple[date, frozenset[str]]]
    lifts: list[LiftBest]
    body_weights: dict[date, float]


@dataclass
class BorderHistory:
    week_of: Callable[[date], date]
    workouts: list[tuple[date, time | None, int | None, datetime]]
    cardio: list[AwardCardio]
    weigh_in_days: list[date]
    # (day, kg lifted) for each day with a working set in a counted workout: what counts as
    # lifting (tonnes, lifting days). A day of bodyweight sets alone is there with 0 kg.
    lifted: list[tuple[date, float]]
    records: list[tuple[date, int]]
''')
sub('''    set_sources: list[str] = field(default_factory=list)
    pr_sources: list[tuple[date, str]] = field(default_factory=list)
    # The sets the lift standards read, in the same shape as `sets`: every set of a barbell lift
    # or a Gravity Defier movement in a non-sample workout, imported and backdated ones included.
    lift_sets: list[tuple[date, str | None, float, int, str | None]] = field(default_factory=list)
    lift_set_sources: list[str] = field(default_factory=list)
''','''    pr_sources: list[tuple[date, str]] = field(default_factory=list)
    # What the lift standards read: the best of every barbell lift and Gravity Defier movement
    # in each non-sample workout, imported and backdated ones included.
    lifts: list[LiftBest] = field(default_factory=list)
''')
sub("            | {day for day, *_ in self.lift_sets}\n","            | {best.day for best in self.lifts}\n")
# the loop moves to read_lifting
a=t.index("    # Completed working sets of strength exercises: what counts as lifting.\n    sets = db.execute(")
b=t.index("    body_weights = [\n        (day, weight)\n        for day, weight in db.execute(")
t=t[:a]+'''    lifting = read_lifting(
        db,
        user.id,
        today,
        {row.id: (row.workout_date, row.id) for row in all_workout_rows},
        skipped_workouts,
    )
'''+t[b:]
sub('''        weigh_in_days,
        prepared_sets,
''','''        weigh_in_days,
        lifting.lifted,
''')
sub('''        set_body_weights,
        [(day, frozenset(regions)) for day, regions in regions_by_day.items()],
''','''        lifting.body_weights,
        lifting.region_days,
''')
sub('''        efforts,
        set_sources,
        [(day, wid) for day, wid in pr_sources if wid not in skipped_workouts],
        lift_sets,
        lift_set_sources,
        workout_durations,
    )
''','''        efforts,
        [(day, wid) for day, wid in pr_sources if wid not in skipped_workouts],
        lifting.lifts,
        workout_durations,
    )


def read_lifting(
    db: Session,
    user_id: str,
    today: date,
    workouts: dict[str, tuple[date, str]],
    skipped: set[str],
) -> Lifting:
    """The completed working sets of strength exercises, added up by the database: one row for
    each exercise of a workout, however many sets it has.

    `workouts` holds the (day, id) of every workout to read. Those in `skipped` count for the
    lift standards only.
    """
    kg = func.max(func.coalesce(WorkoutSet.weight_kg, 0), 0)
    rows = db.execute(
        select(
            WorkoutMovement.workout_id,
            WorkoutMovement.exercise_id,
            Exercise.name,
            func.sum(kg * WorkoutSet.reps),
            func.max(kg),
            # Assisted sets (negative weight) earn no Gravity Defier reps.
            func.max(case((func.coalesce(WorkoutSet.weight_kg, 0) >= 0, WorkoutSet.reps))),
            func.max(WorkoutSet.bodyweight_kg),
        )
        .select_from(TrainingWorkout)
        .join(WorkoutMovement, WorkoutMovement.workout_id == TrainingWorkout.id)
        .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
        .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
        .where(
            TrainingWorkout.user_id == user_id,
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date <= today,
            Exercise.kind == ExerciseKind.STRENGTH,
            WorkoutSet.completed.is_(True),
            WorkoutSet.warmup.is_(False),
            WorkoutSet.set_type != SetType.WARMUP,
            WorkoutSet.failed.is_(False),
            WorkoutSet.reps >= 1,
        )
        .group_by(WorkoutMovement.id)
    )

    @cache
    def standard(name: str) -> tuple[str | None, str | None]:
        return lift_of(name), BODYWEIGHT_MOVES.get(canonical_exercise_name(name).casefold())

    regions_of = exercise_regions(db, user_id)
    lifted: dict[date, float] = defaultdict(float)
    regions: dict[date, set[str]] = defaultdict(set)
    lifts: list[LiftBest] = []
    # Body weights recorded on Pound for Pound lift sets, by day: from counted workouts, and from
    # imported or backdated ones (used only on days without a counted Pound for Pound lift, so
    # a day an account already earned on keeps the body weight it was earned at).
    counted_body_weights: dict[date, float] = {}
    other_body_weights: dict[date, float] = {}
    counted_total_days: set[date] = set()
    for workout_id, exercise_id, name, total_kg, heaviest, most_reps, body_weight in rows:
        if workout_id not in workouts:
            continue
        day, workout_id = workouts[workout_id]
        lift, movement = standard(name)
        if most_reps is None:
            movement = None
        if lift is not None or movement is not None:
            lifts.append(LiftBest(day, lift, heaviest, most_reps or 0, movement, workout_id))
        counted = workout_id not in skipped
        if lift in TOTAL_LIFTS:
            if counted:
                counted_total_days.add(day)
            if body_weight is not None and body_weight > 0:
                found = counted_body_weights if counted else other_body_weights
                found[day] = max(body_weight, found.get(day, 0))
        # Imported and backdated sets count for the lift standards only.
        if counted:
            lifted[day] += total_kg
            regions[day] |= regions_of.get(exercise_id, frozenset())
    return Lifting(
        list(lifted.items()),
        [(day, frozenset(names)) for day, names in regions.items()],
        lifts,
        {
            **{day: kg for day, kg in other_body_weights.items() if day not in counted_total_days},
            **counted_body_weights,
        },
    )
''')
# readers
sub('''    lift_sets = zip(history.lift_sets, history.lift_set_sources, strict=True)
    if border.metric in PLATE_LIFTS:
        return unique_source(
            wid
            for (d, lift, weight, _, _), wid in lift_sets
            if d == day and lift == border.metric.removesuffix("_kg") and weight + 1e-9 >= target
        )
''','''    lifts = [best for best in history.lifts if best.day == day]
    if border.metric in PLATE_LIFTS:
        return unique_source(
            best.workout_id
            for best in lifts
            if best.lift == border.metric.removesuffix("_kg") and best.kg + 1e-9 >= target
        )
''')
sub('''        return unique_source(
            wid
            for (d, _, _, reps, move), wid in lift_sets
            if d == day
            and ((move == "pull-ups" and reps >= target) or (move == "dips" and reps >= dips))
        )
''','''        return unique_source(
            best.workout_id
            for best in lifts
            if (best.movement == "pull-ups" and best.reps >= target)
            or (best.movement == "dips" and best.reps >= dips)
        )
''')
sub('''        return unique_source(
            wid for (d, lift, *_), wid in lift_sets if d == day and lift in TOTAL_LIFTS
        )
''','''        return unique_source(best.workout_id for best in lifts if best.lift in TOTAL_LIFTS)
''')
sub('''    for day, _, weight, reps, _ in history.sets:
        if day <= through:
            lifting_days.add(day)
            lifted_kg += weight * reps
    # The lift standards read every lift set, imported and backdated ones included.
    for day, lift, weight, reps, movement in history.lift_sets:
''','''    for day, kg in history.lifted:
        if day <= through:
            lifting_days.add(day)
            lifted_kg += kg
    # The lift standards read every lift, imported and backdated ones included.
    for day, lift, weight, reps, movement, _ in history.lifts:
''')
sub('''        "tonnes": lifted_kg / 1000,
''','''        # To the gram: a sum of many sets can end a hair either side of the kilos it adds up to.
        "tonnes": round(lifted_kg, 3) / 1000,
''')
open(p,'w').write(t)

p='backend/app/profile_badges.py'; t=open(p).read()
sub("imported and backdated ones included (BorderHistory.lift_sets).","imported and backdated ones included (BorderHistory.lifts).")
sub('''        day
        for day, lift, weight, _, _ in history.lift_sets
        if lift == "bench"
        and (body := body_weight_on(history, day))
        and weight + 1e-9 >= body * share
''','''        best.day
        for best in history.lifts
        if best.lift == "bench"
        and (body := body_weight_on(history, best.day))
        and best.kg + 1e-9 >= body * share
''')
sub('''            day for day, _, _, _, movement in history.lift_sets if movement == "pull-ups"
''','''            best.day for best in history.lifts if best.movement == "pull-ups"
''')
sub('''            wid
            for (d, lift, weight, _, move), wid in zip(
                history.lift_sets, history.lift_set_sources, strict=True
            )
            if day == d
            and (
                move == "pull-ups"
                if badge.key == "first-pull-up"
                else lift == "bench"
                and body
                and weight + 1e-9 >= body * BODYWEIGHT_BAR_SHARE[sex == "female"]
            )
''','''            best.workout_id
            for best in history.lifts
            if best.day == day
            and (
                best.movement == "pull-ups"
                if badge.key == "first-pull-up"
                else best.lift == "bench"
                and body
                and best.kg + 1e-9 >= body * BODYWEIGHT_BAR_SHARE[sex == "female"]
            )
''')
open(p,'w').write(t)

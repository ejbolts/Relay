"""Every other name a standard exercise goes by, in one place.

A name listed here is the same exercise as its standard one everywhere: imports file it under
the standard exercise, new exercises take the standard name, the merge suggestions offer it with
full confidence, and borders, badges and lift comparisons count it as that lift. List only names
that cannot mean another exercise: "Shoulder Press" alone can be a dumbbell or machine press, so
it is left to the merge suggestions, which ask the user first.

Strong and Hevy put the equipment last, as in "Bench Press (Barbell)"; an import reads that form
itself (see `owned_exercise_finder`), so only names that differ in more than word order are listed.
"""

import re

EXERCISE_ALIAS_GROUPS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Barbell Bench Press", ("Bench Press",)),
    ("Incline Barbell Bench Press", ("Incline Bench Press", "Barbell Incline Bench Press")),
    (
        "Incline Dumbbell Press",
        ("Incline Dumbbell Bench Press", "Dumbbell Incline Bench Press", "Dumbbell Incline Press"),
    ),
    (
        "Pec Deck",
        (
            "Machine Chest Fly",
            "Machine Fly",
            "Pec Deck Fly",
            "Pec Deck Machine",
            "Butterfly",
            "Butterfly (Pec Deck)",
        ),
    ),
    (
        "Reverse Pec Deck",
        (
            "Machine Reverse Fly",
            "Reverse Machine Fly",
            "Machine Rear Delt Fly",
            "Rear Delt Reverse Fly (Machine)",
            "Reverse Pec Deck Fly",
        ),
    ),
    (
        "Cable Fly",
        ("Cable Crossover", "Cable Crossovers", "Cable Fly Crossovers", "Cable Chest Fly"),
    ),
    ("Dumbbell Fly", ("Dumbbell Chest Fly", "Flat Dumbbell Fly")),
    (
        "Dumbbell Reverse Fly",
        ("Dumbbell Rear Delt Reverse Fly", "Dumbbell Rear Delt Fly", "Rear Delt Dumbbell Fly"),
    ),
    (
        "Hip Abduction Machine",
        ("Machine Hip Abduction", "Machine Hip Abductor", "Hip Abductor Machine"),
    ),
    ("Machine Chest Press", ("Chest Press", "Machine bench press")),
    ("Pull-up", ("Pull Up", "Pull Ups", "Pull-ups", "Pullups")),
    ("Chin-up", ("Chin Up", "Chin Ups", "Chin-ups", "Chinups")),
    ("Dips", ("Dip", "Chest Dip", "Triceps Dip", "Tricep Dip", "Parallel Bar Dip")),
    (
        "Single-Arm Cable Lat Pulldown",
        ("One Arm Lat Pulldown", "One Arm Pulldown"),
    ),
    (
        "Single-Arm Cable Biceps Curl",
        (
            "Single arm cable bicep curl",
            "One Arm Cable Bicep Curl",
            "Single Arm Cable Curl",
            "One Arm Cable Curl",
        ),
    ),
    ("Single-Arm Preacher Curl", ("One Arm Dumbbell Preacher Curl",)),
    ("Machine Bicep Preacher Curl", ("Machine Preacher Curl", "Preacher Curl Machine")),
    ("Incline Dumbbell Curl", ("Seated Incline Dumbbell Curl",)),
    ("Standing Calf Raise", ("Machine Calf Raise",)),
    ("Back Extension Machine", ("Back Extension",)),
    ("Seated Ab Crunch Machine", ("Machine Seated Crunch", "Machine Crunch", "Ab Crunch Machine")),
    ("Barbell Row", ("Bent Over Row",)),
    ("Seated Machine Row", ("Machine Row", "Iso-Lateral Row", "Iso-Lateral Low Row")),
    ("Seated Cable Row", ("Seated Cable Row - Bar Grip", "Seated Cable Row - V Grip")),
    (
        "Chest-Supported Dumbbell Row",
        (
            "Chest Supported Dumbbell Row",
            "Dumbbell Incline Row",
            "Incline Dumbbell Row",
            "Dumbbell Seal Row",
            "Chest Supported Incline Row (Dumbbell)",
        ),
    ),
    (
        "Dumbbell Row",
        ("One Arm Dumbbell Row", "Single Arm Dumbbell Row", "Bent Over One Arm Row"),
    ),
    ("Machine Lat Pulldown", ("Vertical Traction",)),
    ("Cable Glute Kickback", ("Standing Cable Glute Kickback",)),
    ("Back Squat", ("Squat", "Barbell Squat", "Barbell Back Squat")),
    ("Bulgarian Split Squat", ("Dumbbell Bulgarian Split Squat",)),
    ("Lateral Raise", ("Dumbbell Lateral Raise", "Seated lateral raise")),
    (
        "Dumbbell Shoulder Press",
        (
            "Seated Dumbbell Shoulder Press",
            "Dumbbell Overhead Press",
            "Seated Dumbbell Overhead Press",
        ),
    ),
    ("Machine Shoulder Press", ("Seated Machine Shoulder Press", "Shoulder Press Machine")),
    ("Smith Machine Shoulder Press", ("Smith Machine Overhead Press",)),
    (
        "Overhead Press",
        (
            "Military Press",
            "Barbell Overhead Press",
            "Standing Overhead Press",
            "Barbell Military Press",
            "Standing Military Press",
            "Barbell Shoulder Press",
            "Strict Press",
            "Strict Military Press",
            "OHP",
        ),
    ),
    ("Deadlift", ("Conventional Deadlift", "Barbell Deadlift")),
    (
        "Single-Arm Cable Triceps Pushdown",
        ("Single Arm Tricep Pushdown (Cable)", "One Arm Tricep Rope Pushdown"),
    ),
    ("Triceps Machine Extension", ("Machine Tricep Extension",)),
    (
        "Triceps Pushdown",
        (
            "Tricep Pushdown",
            "Triceps Pressdown",
            "Tricep Pressdown",
            "Triceps Pushdown (Cable - Straight Bar)",
        ),
    ),
    (
        "Straight-Arm Cable Pulldown",
        (
            "Straight Arm Pulldown",
            "Straight Bar Pull Down",
            "Rope Straight Arm Pulldown",
            "Straight Arm Lat Pulldown",
        ),
    ),
    (
        "Single-Arm Cable Pullover",
        ("Single Arm Cable Pull Over", "One Arm Side Straight Arm Pulldown"),
    ),
    ("Dumbbell Curl", ("Seated Dumbbell Curl", "Dumbbell Bicep Curl", "Dumbbell Biceps Curl")),
    ("Cable Biceps Curl", ("Cable Curl", "Cable Bicep Curl")),
    ("Barbell Curl", ("Barbell Bicep Curl", "Barbell Biceps Curl")),
    ("Push-up", ("Push Up", "Push Ups", "Pushups")),
    ("EZ Bar Curl", ("EZ-Bar Curl", "EZ Bar Biceps Curl")),
    ("EZ Bar Preacher Curl", ("EZ-Bar Preacher Curl", "EZ Curl Bar Preacher Curl")),
    ("Face Pull", ("Cable Crossover Face Pull",)),
    ("Plate Neck Flexion", ("Neck Curl", "Lying Neck Flexion", "Lying Neck Curl")),
    ("Plate Lateral Neck Flexion", ("Side Neck Curl", "Lying Lateral Neck Flexion")),
    ("Plate Neck Extension", ("Reverse Neck Curl", "Lying Neck Extension")),
    ("Rowing", ("Rowing Machine", "Rowing (Machine)", "Rower", "Indoor Rowing", "Indoor Rower")),
    (
        "Stair Climber",
        (
            "Stair Machine",
            "Stair Machine (Floors)",
            "Stair Machine (Steps)",
            "Stairmaster",
            "Stair Stepper",
        ),
    ),
    (
        "Cycling (Indoor)",
        (
            "Indoor Cycling",
            "Spinning",
            "Spin Bike",
            "Stationary Bike",
            "Exercise Bike",
            "Recumbent Bike",
        ),
    ),
    ("Running", ("Running (Treadmill)", "Treadmill Running", "Treadmill Run")),
)


EXERCISE_NAME_ALIASES = {
    name.casefold(): canonical_name
    for canonical_name, aliases in EXERCISE_ALIAS_GROUPS
    for name in (canonical_name, *aliases)
}


def canonical_exercise_name(name: str) -> str:
    clean = " ".join(name.split())
    return EXERCISE_NAME_ALIASES.get(clean.casefold(), clean)


ALTERNATIVE_EXERCISE_NAMES = {
    canonical_name.casefold(): aliases for canonical_name, aliases in EXERCISE_ALIAS_GROUPS
}


def alternative_exercise_names(name: str) -> list[str]:
    """Other names people use for a standard exercise, such as Military Press for Overhead Press."""
    return list(ALTERNATIVE_EXERCISE_NAMES.get(" ".join(name.split()).casefold(), ()))


def _singular(word: str) -> str:
    plural = len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us"))
    return word[:-1] if plural else word


def exercise_name_words(name: str) -> frozenset[str]:
    """A name's words in any order, singular: "Seated Row Cable" and "Seated Cable Rows" agree."""
    return frozenset(_singular(word) for word in re.findall(r"[^\W_]+", name.casefold()))

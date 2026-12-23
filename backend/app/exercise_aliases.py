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
    (
        "Running (Indoor)",
        (
            "Running (Treadmill)",
            "Treadmill Running",
            "Treadmill Run",
            "Indoor Running",
            "Indoor Run",
        ),
    ),
    ("Hiking", ("Hike",)),
    (
        "Elliptical",
        ("Elliptical Trainer", "Elliptical Machine", "Cross Trainer", "Cross-Trainer"),
    ),
    ("Swimming", ("Swim", "Lap Swimming")),
    ("Ski Erg", ("SkiErg", "Skierg (Machine)", "Ski Erg Machine")),
    ("Air Bike", ("Airbike", "Assault Bike", "Fan Bike")),
    ("Jump Rope", ("Jumping Rope", "Skipping", "Skipping Rope", "Rope Skipping")),
    ("Battle Ropes", ("Battle Rope", "Battling Ropes")),
    (
        "Decline Barbell Bench Press",
        ("Decline Bench Press", "Barbell Decline Bench Press"),
    ),
    (
        "Close-Grip Bench Press",
        (
            "Close Grip Bench Press",
            "Close-Grip Barbell Bench Press",
            "Close Grip Barbell Bench Press",
            "Barbell Close Grip Bench Press",
        ),
    ),
    ("Arnold Press", ("Dumbbell Arnold Press", "Arnold Dumbbell Press")),
    ("Push Press", ("Barbell Push Press",)),
    ("Landmine Press", ("Barbell Landmine Press", "Landmine Shoulder Press")),
    (
        "Handstand Push-up",
        ("Handstand Push Up", "Handstand Push Ups", "Handstand Push-ups", "HSPU"),
    ),
    ("Dumbbell Front Raise", ("Dumbbell Front Raises",)),
    ("Barbell Upright Row", ("Barbell Upright Rows",)),
    ("Bench Dip", ("Bench Dips", "Triceps Bench Dip", "Tricep Bench Dip")),
    ("Dumbbell Triceps Kickback", ("Dumbbell Tricep Kickback", "Dumbbell Tricep Kickbacks")),
    ("Sumo Deadlift", ("Barbell Sumo Deadlift", "Sumo Deadlifts")),
    ("Rack Pull", ("Rack Pulls", "Barbell Rack Pull")),
    ("T-Bar Row", ("T Bar Row", "TBar Row", "T-Bar Rows", "T Bar Rows")),
    (
        "Inverted Row",
        ("Inverted Rows", "Bodyweight Row", "Australian Pull-up", "Australian Pull Up"),
    ),
    ("Muscle-up", ("Muscle Up", "Muscle Ups", "Muscle-ups")),
    ("Barbell Shrug", ("Barbell Shrugs",)),
    ("Dumbbell Shrug", ("Dumbbell Shrugs",)),
    (
        "Band Pull-Apart",
        (
            "Band Pull Apart",
            "Band Pull Aparts",
            "Band Pull-Aparts",
            "Band Pullapart",
            "Band Pullaparts",
        ),
    ),
    ("Concentration Curl", ("Concentration Curls", "Dumbbell Concentration Curl")),
    ("Barbell Reverse Curl", ("Reverse Barbell Curl", "Barbell Reverse Curls")),
    ("Dumbbell Wrist Curl", ("Dumbbell Wrist Curls",)),
    (
        "Dumbbell Reverse Wrist Curl",
        ("Dumbbell Reverse Wrist Curls", "Dumbbell Wrist Extension"),
    ),
    (
        "Farmer's Carry",
        (
            "Farmers Carry",
            "Farmer Carry",
            "Farmer's Walk",
            "Farmers Walk",
            "Farmer Walk",
        ),
    ),
    ("Dead Hang", ("Dead Hangs", "Bar Hang")),
    # As Hevy and Strong name them, the plain step-up is done with body weight.
    ("Step-up", ("Step Up", "Step Ups", "Step-ups", "Bodyweight Step-up", "Bodyweight Step Up")),
    ("Dumbbell Step-up", ("Dumbbell Step Up", "Dumbbell Step Ups", "Dumbbell Step-ups")),
    ("Dumbbell Walking Lunge", ("Dumbbell Walking Lunges",)),
    (
        "Dumbbell Lateral Lunge",
        ("Dumbbell Lateral Lunges", "Dumbbell Side Lunge", "Dumbbell Side Lunges"),
    ),
    ("Pistol Squat", ("Pistol Squats",)),
    ("Wall Sit", ("Wall Sits",)),
    ("Box Jump", ("Box Jumps",)),
    ("Sled Push", ("Sled Pushes", "Prowler Push")),
    ("Good Morning", ("Good Mornings", "Barbell Good Morning")),
    (
        "Single-Leg Dumbbell Romanian Deadlift",
        (
            "Single Leg Dumbbell Romanian Deadlift",
            "Dumbbell Single Leg Romanian Deadlift",
            "Single Leg Dumbbell RDL",
            "Dumbbell Single Leg RDL",
        ),
    ),
    (
        "Nordic Hamstring Curl",
        ("Nordic Hamstring Curls", "Nordic Curl", "Nordic Curls"),
    ),
    ("Cable Pull-Through", ("Cable Pull Through", "Cable Pull Throughs")),
    ("Glute Bridge", ("Glute Bridges", "Bodyweight Glute Bridge")),
    (
        "Hip Adduction Machine",
        ("Machine Hip Adduction", "Machine Hip Adductor", "Hip Adductor Machine"),
    ),
    ("Superman", ("Supermans",)),
    ("Pallof Press", ("Cable Pallof Press", "Pallof Presses", "Paloff Press")),
    (
        "Cable Woodchop",
        ("Cable Wood Chop", "Cable Woodchops", "Cable Woodchopper", "Cable Wood Chopper"),
    ),
    ("Side Plank", ("Side Planks",)),
    ("Russian Twist", ("Russian Twists",)),
    (
        "Ab Wheel Rollout",
        ("Ab Wheel", "Ab Wheel Rollouts", "Ab Wheel Roll Out", "Ab Rollout"),
    ),
    ("Sit-up", ("Sit Up", "Sit Ups", "Sit-ups", "Situp", "Situps")),
    ("Bicycle Crunch", ("Bicycle Crunches",)),
    ("Lying Leg Raise", ("Lying Leg Raises", "Flat Leg Raise", "Floor Leg Raise")),
    ("Hanging Knee Raise", ("Hanging Knee Raises",)),
    ("Dumbbell Side Bend", ("Dumbbell Side Bends",)),
    ("Dead Bug", ("Dead Bugs", "Deadbug", "Deadbugs")),
    ("Bird Dog", ("Bird Dogs",)),
    ("Mountain Climber", ("Mountain Climbers",)),
    ("Kettlebell Swing", ("Kettlebell Swings",)),
    ("Power Clean", ("Power Cleans", "Barbell Power Clean")),
    ("Snatch", ("Barbell Snatch",)),
    ("Clean and Jerk", ("Clean & Jerk", "Barbell Clean and Jerk")),
    ("Barbell Thruster", ("Barbell Thrusters",)),
    (
        "Turkish Get-up",
        ("Turkish Get Up", "Turkish Getup", "Turkish Get-ups", "Kettlebell Turkish Get Up"),
    ),
    ("Burpee", ("Burpees",)),
    ("Medicine Ball Slam", ("Medicine Ball Slams", "Med Ball Slam", "Ball Slam", "Ball Slams")),
)


EXERCISE_NAME_ALIASES = {
    name.casefold(): canonical_name
    for canonical_name, aliases in EXERCISE_ALIAS_GROUPS
    for name in (canonical_name, *aliases)
}

# Other names an earlier release filed under a different standard exercise. An import still
# recognises the sessions it saved then, so importing the same file again adds nothing twice.
EARLIER_STANDARD_NAMES = {
    name: "Running" for name in ("running (treadmill)", "treadmill running", "treadmill run")
}


def earlier_standard_name(name: str) -> str | None:
    return EARLIER_STANDARD_NAMES.get(" ".join(name.split()).casefold())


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

from app.exercise_aliases import alternative_exercise_names, canonical_exercise_name


def test_known_aliases_use_standardized_exercise_names():
    assert canonical_exercise_name("Bench Press") == "Barbell Bench Press"
    assert canonical_exercise_name("  one   arm cable bicep curl ") == (
        "Single-Arm Cable Biceps Curl"
    )
    assert canonical_exercise_name("machine seated crunch") == "Seated Ab Crunch Machine"
    assert canonical_exercise_name("Machine Tricep Extension") == ("Triceps Machine Extension")
    assert canonical_exercise_name("Pull Up") == "Pull-up"
    assert canonical_exercise_name("Pull Ups") == "Pull-up"
    assert canonical_exercise_name("Chin Ups") == "Chin-up"
    assert canonical_exercise_name("Dip") == "Dips"


def test_unknown_exercise_names_are_only_whitespace_normalized():
    assert canonical_exercise_name("  My   custom movement ") == "My custom movement"


def test_curl_aliases_preserve_equipment_variants():
    assert canonical_exercise_name("Dumbbell Bicep Curl") == "Dumbbell Curl"
    assert canonical_exercise_name("Cable Curl") == "Cable Biceps Curl"
    assert canonical_exercise_name("Barbell Biceps Curl") == "Barbell Curl"
    assert canonical_exercise_name("EZ-Bar Curl") == "EZ Bar Curl"


def test_alternative_names_list_known_names_for_a_standard_exercise():
    assert alternative_exercise_names("Overhead Press")[0] == "Military Press"
    assert alternative_exercise_names(" barbell  row ") == ["Bent Over Row"]
    assert alternative_exercise_names("My custom movement") == []


def test_barbell_press_names_are_the_overhead_press():
    for name in (
        "Military Press",
        "Barbell Overhead Press",
        "standing overhead press",
        "Barbell Military Press",
        "Barbell Shoulder Press",
        "Strict Press",
        "OHP",
    ):
        assert canonical_exercise_name(name) == "Overhead Press", name
    assert canonical_exercise_name("Conventional Deadlift") == "Deadlift"
    assert canonical_exercise_name("Barbell Back Squat") == "Back Squat"


def test_names_that_could_be_another_press_stay_as_written():
    # A plain shoulder press is as often a dumbbell or machine press: the merge suggestions ask.
    for name in ("Shoulder Press", "Seated Shoulder Press", "Machine Shoulder Press"):
        assert canonical_exercise_name(name) == name


def test_strength_lifts_list_standard_names_so_every_other_name_counts():
    from app.profile_borders import LIFT_NAMES, lift_of

    for names in LIFT_NAMES.values():
        for name in names:
            # Another name in this list would bypass the alias groups: add it there instead.
            assert canonical_exercise_name(name).casefold() == name
    assert lift_of("Barbell Shoulder Press") == "press"
    assert lift_of("standing overhead press") == "press"
    assert lift_of("Conventional Deadlift") == lift_of("Sumo Deadlift") == "deadlift"
    assert lift_of("Barbell Squat") == "squat"
    assert lift_of("Shoulder Press") is None
    assert lift_of("Dumbbell Shoulder Press") is None

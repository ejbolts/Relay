import pytest
from test_profile_borders import borders, set_sex, stats, wear, workout

from app import profile_borders


@pytest.fixture(autouse=True)
def backdates_allowed(monkeypatch):
    monkeypatch.setattr(profile_borders, "BACKDATES_PER_WEEK", 10_000)


@pytest.mark.parametrize(
    ("sex", "earned", "progress"),
    [
        ("male", 2, {"current": 18, "target": 25, "unit": "dips"}),
        ("female", 3, {"current": 18, "target": 28, "unit": "dips"}),
    ],
)
def test_rep_tiers(client, sex, earned, progress):
    workout(client, "2026-01-05", "Pull-up", [{"reps": 7}, {"reps": 9}])
    workout(
        client,
        "2026-01-07",
        "Dips",
        [
            {"weight_kg": 16, "reps": 18},
            {"reps": 40, "set_type": "warmup"},
            {"reps": 40, "failed": True},
            {"reps": 40, "completed": False},
        ],
    )

    unknown = borders(client)["gravity-defier-1"]
    assert unknown["needs_sex"] and not unknown["unlocked"]
    assert unknown["requirement"] == (
        "Do 1 pull-up or chin-up, or 5 dips (men), or 1 pull-up or chin-up, "
        "or 3 dips (women), in one set"
    )
    assert borders(client)["gravity-defier-5"]["requirement"] == (
        "Do 40 pull-ups or chin-ups, or 60 dips (men), or 25 pull-ups or chin-ups, "
        "or 38 dips (women), in one set"
    )
    assert borders(client)["gravity-defier-4"]["requirement"] == (
        "Do 30 pull-ups or chin-ups, or 45 dips (men), or 18 pull-ups or chin-ups, "
        "or 28 dips (women), in one set"
    )
    set_sex(client, sex)
    listed = borders(client)
    assert [listed[f"gravity-defier-{n}"]["unlocked"] for n in range(1, 6)] == [
        n <= earned for n in range(1, 6)
    ]
    assert listed[f"gravity-defier-{earned + 1}"]["progress"] == progress
    assert listed["gravity-defier-5"]["rarity"] == "mythic"


def test_top_tiers_count_reps_in_one_set_whatever_weight_is_added(client):
    set_sex(client, "male")
    # Added weight earns nothing extra, and reps across sets do not add up.
    workout(client, "2026-01-05", "Pull-up", [{"reps": 12, "weight_kg": 40}])
    workout(client, "2026-01-06", "Chin-up", [{"reps": 20}, {"reps": 20}])
    assert stats(client)["bodyweight_reps"] == 20
    legendary = borders(client)["gravity-defier-4"]
    assert legendary["requirement"] == "Do 30 pull-ups or chin-ups, or 45 dips, in one set"
    assert legendary["progress"] == {"current": 20, "target": 30, "unit": "pull-ups"}
    assert not legendary["unlocked"]

    # Either movement earns a tier: 45 dips reach Legendary without 30 pull-ups.
    workout(client, "2026-01-07", "Dips", [{"reps": 45}])
    listed = borders(client)
    assert listed["gravity-defier-4"]["unlocked"]
    mythic = listed["gravity-defier-5"]
    assert mythic["requirement"] == "Do 40 pull-ups or chin-ups, or 60 dips, in one set"
    assert mythic["progress"] == {"current": 45, "target": 60, "unit": "dips"}
    assert not mythic["unlocked"]

    workout(client, "2026-01-08", "Pull-up", [{"reps": 40}])
    mythic = borders(client)["gravity-defier-5"]
    assert mythic["progress"] == {"current": 40, "target": 40, "unit": "pull-ups"}
    assert mythic["unlocked"]
    assert wear(client, "gravity-defier-5").status_code == 200

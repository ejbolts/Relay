from __future__ import annotations

from typing import Annotated, Any, Literal, get_args

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, ValidationError, model_validator
from sqlalchemy.orm import Session

from .account_limits import limit_save_rate
from .auth import CurrentUser
from .client_versions import ClientVersion, fields_unknown_to, preserve_fields
from .database import get_db
from .training_metrics import get_setting, set_setting

# The default order for an account that has not arranged Home: the next workout leads, and the
# sections up to Friends are the ones it shows (DEFAULT_HIDDEN_SECTIONS hides the rest).
HomeSection = Literal[
    "next-workout",
    "this-week",
    "training-block",
    "muscle-sets",
    "combined-check-in",
    "friends",
    "profile",
    "workouts",
    "cardio-sessions",
    "weekly-bodyweight",
    "consistency",
    "zone2",
    "bodyweight-trend",
    "records",
    "weekly-review",
    "body-goal",
    "exercise-spotlight",
    "muscle-freshness",
    "cardio-distance",
    "friends-week",
]
SECTION_IDS = list(get_args(HomeSection))
# Opt-in sections start hidden, both in the default layout and when a saved layout first meets
# them, so a release adding one does not change anyone's Home until they add it.
OPTIONAL_SECTIONS: list[str] = [
    "body-goal",
    "exercise-spotlight",
    "muscle-freshness",
    "cardio-distance",
    "friends-week",
]
# What an account that has never saved a layout starts without. A saved layout keeps showing the
# sections it showed, so only OPTIONAL_SECTIONS are ever hidden for it.
DEFAULT_HIDDEN_SECTIONS: list[str] = [
    "profile",
    "workouts",
    "cardio-sessions",
    "weekly-bodyweight",
    "consistency",
    "zone2",
    "bodyweight-trend",
    "records",
    "weekly-review",
    *OPTIONAL_SECTIONS,
]
# The earlier name, kept for callers that predate the opt-in sections.
OPTIONAL_CHECK_INS = OPTIONAL_SECTIONS
LAYOUT_KEY = "home_layout"


class CardioGoalCardSettings(BaseModel):
    # None tracks every configured goal; a zone tracks that zone's goal only.
    zone: int | None = Field(default=None, ge=1, le=5)
    style: Literal["progress", "ring", "list"] = "progress"


class TrainingBlockCardSettings(BaseModel):
    style: Literal["progress", "timeline", "both"] = "both"


class BodyCheckInSettings(BaseModel):
    mode: Literal["weight", "fat", "combined", "combined-single"] = "combined"


class ActivityCardSettings(BaseModel):
    weeks: Literal[4, 8, 12] = 8


class ExerciseSpotlightSettings(BaseModel):
    # None follows the most-trained exercise.
    exercise_id: str | None = Field(default=None, min_length=1, max_length=64)


class CardioDistanceSettings(BaseModel):
    period: Literal["week", "month"] = "month"


class HomeSectionSettings(BaseModel):
    """Per-section display options. Add a field here when a section becomes configurable."""

    check_in: BodyCheckInSettings = Field(default_factory=BodyCheckInSettings)
    zone2: CardioGoalCardSettings = Field(default_factory=CardioGoalCardSettings)
    training_block: TrainingBlockCardSettings = Field(default_factory=TrainingBlockCardSettings)
    workouts: ActivityCardSettings = Field(default_factory=ActivityCardSettings)
    cardio_sessions: ActivityCardSettings = Field(default_factory=ActivityCardSettings)
    exercise_spotlight: ExerciseSpotlightSettings = Field(default_factory=ExerciseSpotlightSettings)
    cardio_distance: CardioDistanceSettings = Field(default_factory=CardioDistanceSettings)


class HomeLayout(BaseModel):
    order: list[HomeSection] = Field(
        default_factory=lambda: SECTION_IDS.copy(), max_length=len(SECTION_IDS)
    )
    hidden: list[HomeSection] = Field(
        default_factory=lambda: OPTIONAL_SECTIONS.copy(), max_length=len(SECTION_IDS)
    )
    widths: dict[HomeSection, Literal["compact", "full", "third"]] = Field(
        default_factory=dict, max_length=len(SECTION_IDS)
    )
    settings: HomeSectionSettings = Field(default_factory=HomeSectionSettings)

    @model_validator(mode="before")
    @classmethod
    def migrate_check_in_sections(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        result = dict(value)
        legacy_modes = {
            "daily-check-in": "combined",
            "combined-check-in": "combined",
            "bodyweight-check-in": "weight",
            "body-fat-check-in": "fat",
        }
        order = result.get("order", [])
        hidden = result.get("hidden", [])
        if not isinstance(order, list) or not isinstance(hidden, list):
            return result
        if any(not isinstance(item, str) for item in [*order, *hidden]):
            return result
        if len(order) != len(set(order)) or len(hidden) != len(set(hidden)):
            raise ValueError("Sections must not be repeated.")
        candidates = [item for item in order if item in legacy_modes]
        chosen = next((item for item in candidates if item not in hidden), None)
        chosen = chosen or next(iter(candidates), None)
        if chosen:
            # Keep the first visible check-in's position and width; all-hidden stays hidden.
            result["order"] = [
                "combined-check-in" if item == chosen else item
                for item in order
                if item not in legacy_modes or item == chosen
            ]
            # The combined card takes the first hidden check-in's place, so saving a migrated
            # layout again leaves the hidden list unchanged.
            all_hidden = all(item in hidden for item in candidates)
            result["hidden"] = []
            for item in hidden:
                if item not in legacy_modes:
                    result["hidden"].append(item)
                elif all_hidden and "combined-check-in" not in result["hidden"]:
                    result["hidden"].append("combined-check-in")
            settings = result.get("settings", {})
            if isinstance(settings, dict):
                result["settings"] = {"check_in": {"mode": legacy_modes[chosen]}, **settings}
        elif any(item in legacy_modes for item in hidden):
            result["hidden"] = [item for item in hidden if item not in legacy_modes]
            result["hidden"].append("combined-check-in")
        if isinstance(result.get("widths"), dict):
            widths = result["widths"]
            result["widths"] = {
                key: width for key, width in widths.items() if key not in legacy_modes
            }
            width_source = chosen or "combined-check-in"
            if width_source in widths:
                result["widths"]["combined-check-in"] = widths[width_source]
        return result

    @model_validator(mode="after")
    def validate_sections(self) -> HomeLayout:
        if len(self.order) != len(set(self.order)) or len(self.hidden) != len(set(self.hidden)):
            raise ValueError("Sections must not be repeated.")
        # The profile header leads layouts saved before it existed; other new sections are
        # appended unless placed below. Neither changes the relative positions of saved sections.
        if "profile" not in self.order:
            self.order.insert(0, "profile")
        # The block indicator belongs beside the next workout rather than at the end. It only
        # renders while a training block exists.
        if "training-block" not in self.order and "next-workout" in self.order:
            self.order.insert(self.order.index("next-workout") + 1, "training-block")
        # This week's strip used to lead the consistency calendar. Layouts saved before it became
        # its own section keep it in that place, hidden whenever the calendar was hidden.
        if "this-week" not in self.order and "consistency" in self.order:
            self.order.insert(self.order.index("consistency"), "this-week")
            if "consistency" in self.hidden and "this-week" not in self.hidden:
                self.hidden.append("this-week")
        # Newer apps show the calendar as this week's other view and no longer name its own card.
        # Added back as a new section it would appear, unasked, on older apps, so it stays hidden.
        elif "consistency" not in self.order and "this-week" in self.order:
            self.order.append("consistency")
            if "consistency" not in self.hidden:
                self.hidden.append("consistency")
        # Append newly introduced sections without changing existing saved positions. Opt-in
        # sections arrive hidden; once in the order, their hidden state is the account's choice.
        # A layout without an order predates every opt-in section, so it starts without them.
        unseen = [section for section in SECTION_IDS if section not in self.order]
        if "order" not in self.model_fields_set:
            unseen = OPTIONAL_SECTIONS
            if "hidden" not in self.model_fields_set:
                # Nothing was ever arranged: the default Home.
                self.hidden = DEFAULT_HIDDEN_SECTIONS.copy()
        self.order.extend(section for section in SECTION_IDS if section not in self.order)
        self.hidden.extend(
            section
            for section in OPTIONAL_SECTIONS
            if section in unseen and section not in self.hidden
        )
        return self


router = APIRouter(prefix="/api/home-layout", tags=["home layout"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=HomeLayout)
def get_home_layout(db: DbSession, user: CurrentUser) -> HomeLayout:
    try:
        return HomeLayout.model_validate_json(get_setting(db, user.id, LAYOUT_KEY, "{}"))
    except ValidationError:
        return HomeLayout()


@router.put("", response_model=HomeLayout, dependencies=[Depends(limit_save_rate)])
def save_home_layout(
    payload: HomeLayout, db: DbSession, user: CurrentUser, client_version: ClientVersion = None
) -> HomeLayout:
    # An explicit setting also supports feature previews before their release version is assigned.
    unknown = [
        field
        for field in fields_unknown_to(client_version, "home_section_settings")
        if field not in payload.settings.model_fields_set
    ]
    if unknown:
        stored = get_home_layout(db, user)
        payload.settings = HomeSectionSettings.model_validate(
            preserve_fields(payload.settings.model_dump(), stored.settings, unknown)
        )
    set_setting(db, user.id, LAYOUT_KEY, payload.model_dump_json())
    db.commit()
    return payload

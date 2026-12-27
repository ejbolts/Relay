"""Profile sharing and friendships between members.

Each account chooses who can see its profile: nobody (``private``), its friends (stored as
``followers`` and shown as "Friends only"), or every sharing member (``public``). Only accounts
that share their own profile can see or add others. A shared profile always includes its workouts,
cardio sessions and profile photo; notes, body weight, goals and machine photos are optional.

Friendships are mutual: one member sends a request and both become friends once the other accepts
it. Requests always need accepting, even for public profiles, so nobody gains friends they did not
choose.

New accounts start public; existing accounts retain their choices, including private defaults.

Private, disabled and missing profiles all answer "not found". A friends-only profile shows only
its name and photo until the two members are friends. Public friend suggestions and people search
results for public profiles include usernames; other shared-profile responses omit them. Videos and
sample data are never shared.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Annotated, Literal, NamedTuple
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import AfterValidator, BaseModel, ConfigDict
from sqlalchemy import ColumnElement, and_, case, delete, exists, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from . import friend_activity, workout_order
from .account_limits import limit_save_rate
from .accounts import no_store
from .auth import AppSettings, CurrentUser, as_utc, get_current_user
from .body_sizes import PREFIX as BODY_SIZES_PREFIX
from .body_sizes import BodySizeLog
from .cardio_records import CARDIO_RECORD_TYPES
from .cardio_zones import CardioGoalWeek, cardio_goal_weeks, cardio_preferences, classify_session
from .database import get_db
from .errors import api_error
from .imported_entries import imported_workout_ids
from .member_day import earlier_day, latest_day, member_today
from .models import (
    BodyMeasurement,
    BodyWeightGoal,
    CardioSession,
    CommentNotification,
    Exercise,
    ExerciseKind,
    Friendship,
    MachinePhoto,
    PersonalRecord,
    PersonalRecordType,
    ProfileBlock,
    ProfileBorderUnlock,
    ProfileSharing,
    SetType,
    TrainingWorkout,
    User,
    UserSetting,
    WorkoutCategory,
    WorkoutMovement,
    WorkoutPhoto,
    WorkoutReaction,
    WorkoutSet,
    movement_machine_photos,
    utc_now,
)
from .one_moment import one_moment
from .photo_storage import profile_photo_path
from .photo_variants import medium_copy, small_profile_copy
from .presence import FriendPresence, hub, presence_by_member
from .profile_badges import (
    BADGES,
    BadgeKind,
    PinnedBadge,
    pinned_badges,
    sync_badges,
)
from .profile_badges import requirement_for as badge_requirement
from .profile_borders import (
    Rarity,
    borders_for,
    find_border,
    requirement_for,
    worn_border,
    worn_border_name,
)
from .profile_history_cache import read_border_history
from .profile_sex import Sex, known_sex
from .reactions import ordered_counts, reaction_key
from .read_cache import conditional_read, generations
from .relative_strength import BodyweightHistory
from .tracker import training_preferences, workout_options, workouts_by_id, zone2_week
from .tracker_schemas import (
    HeatmapDay,
    MachinePhotoRead,
    PersonalRecordRead,
    TrainingSplitRead,
    TrainingTimeRead,
    TrainingWorkoutRead,
    WeekStreakRead,
    WorkoutTypeRead,
    Zone2WeekRead,
)
from .training_metrics import preferred_weight_unit, start_of_week
from .training_split import saved_training_split, split_read
from .training_time import (
    is_cardio_only_workout,
    past_year_start,
    training_time_totals_pair,
)
from .week_streak import week_streak
from .workout_types import workout_type_catalog

Db = Annotated[Session, Depends(get_db)]
sharing_router = APIRouter(
    prefix="/api/sharing",
    tags=["sharing"],
    dependencies=[Depends(no_store), Depends(get_current_user), Depends(limit_save_rate)],
)
PRIVATE, FOLLOWERS, PUBLIC = "private", "followers", "public"
PENDING, ACCEPTED = "pending", "accepted"
MAX_WORKOUT_PAGE = 50
FEED_SIZE = 5
MAX_REACTION_NOTICES = 20
PROFILE_CARDIO_PAGE_SIZE = 5
RECENT_DAYS = 30
# Friends list training days; one spare day covers members in time zones ahead of the server.
ACTIVITY_DAYS = 8

Visibility = Literal["private", "followers", "public"]
FriendStatus = Literal["none", "incoming", "outgoing", "friends"]


class SharingChoices(BaseModel):
    """Who can see the profile, and what it shares beyond its workouts, cardio and photo."""

    model_config = ConfigDict(from_attributes=True)

    visibility: Visibility = PRIVATE
    share_notes: bool = False
    share_body_weight: bool = False
    share_body_sizes: bool = False
    share_goals: bool = False
    share_machine_photos: bool = False
    share_online_status: bool = True
    share_live_workouts: bool = True


class SharingRead(SharingChoices):
    pending_requests: int = 0


class SharedContent(BaseModel):
    notes: bool
    body_weight: bool
    body_sizes: bool = False
    goals: bool
    machine_photos: bool


class SharedProfileSummary(BaseModel):
    id: str
    display_name: str
    profile_photo_url: str | None
    # The earned border worn around the photo, and its name for the profile itself.
    profile_border: str | None = None
    profile_border_name: str | None = None
    profile_border_unlocked_on: date | None = None
    # Shown only to those who can view the profile.
    sex: Sex | None = None
    member_since: datetime
    # Private profiles are returned only to their owner.
    visibility: Visibility
    is_you: bool
    # Requests are ``incoming`` when they asked you, ``outgoing`` when you asked them.
    friend_status: FriendStatus
    friends_since: datetime | None = None
    # A friends-only profile of someone who is not your friend shows only its name and photo.
    can_view: bool
    workout_count: int | None = None
    recent_workout_count: int | None = None
    last_workout_date: date | None = None
    # Shared cardio sessions and PR sets, as counted on the member's Today.
    cardio_count: int | None = None
    record_count: int | None = None
    # Workouts other than cardio-only sessions, which add up with ``cardio_count``.
    strength_workout_count: int | None = None
    # How many of ``strength_workout_count`` and ``recent_workout_count`` came from a CSV import.
    imported_workout_count: int | None = None
    imported_recent_workout_count: int | None = None
    # The last 30 days without cardio-only workouts, as ``strength_workout_count`` counts them.
    recent_strength_workout_count: int | None = None
    imported_recent_strength_workout_count: int | None = None
    shares: SharedContent | None = None
    # Badges pinned under the name, on a single profile only; dated for those who can view it.
    profile_badges: list[PinnedBadge] | None = None


class SharedCollectionBorder(BaseModel):
    key: str
    name: str
    group: str
    rarity: Rarity
    family: str | None = None
    tier: int | None = None
    unlocked: bool
    unlocked_on: date | None = None
    # At the member's standard, in the viewer's unit; older servers omit it.
    requirement: str | None = None


class SharedCollectionBadge(BaseModel):
    key: str
    name: str
    kind: BadgeKind
    requirement: str
    family: str | None = None
    tier: int | None = None
    earned_on: date | None = None


class SharedCollectionRead(BaseModel):
    """A member's borders and badges, earned or not, without their progress."""

    borders: list[SharedCollectionBorder]
    badges: list[SharedCollectionBadge]


class SuggestedProfileSummary(SharedProfileSummary):
    username: str


class SearchedProfileSummary(SharedProfileSummary):
    # Public profiles only, as in friend suggestions, so same-named people can be told apart.
    username: str | None = None


class SuggestedProfilePage(BaseModel):
    profiles: list[SuggestedProfileSummary]
    total: int
    page: int
    page_size: int = 8


class SharedBodyMeasurement(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    measurement_date: date
    weight_kg: float
    body_fat_pct: float | None


class SharedBodyWeightGoal(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    start_date: date
    target_date: date
    start_weight_kg: float
    target_weight_kg: float
    maintenance_min_kg: float | None = None
    maintenance_max_kg: float | None = None


class SharedGoals(BaseModel):
    cardio_goals: list[CardioGoalWeek]
    body_weight: SharedBodyWeightGoal | None
    zone2: Zone2WeekRead


class SharedCardioSession(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_date: date
    activity_type: str
    duration_minutes: int
    calories_kcal: int | None
    average_heart_rate_bpm: int | None
    distance_km: float | None
    average_speed_kph: float | None
    average_steps_per_minute: float | None
    incline_percent: float | None
    average_power_watts: int | None
    average_mets: float | None
    zone: str | None
    qualifies_zone2: bool
    notes: str | None


class SharedCardioPage(BaseModel):
    total: int
    sessions: list[SharedCardioSession]


class SharedConsistencyRead(BaseModel):
    heatmap: list[HeatmapDay]
    # Days in a row, for apps from before ``week_streak``.
    current_streak: int
    week_streak: WeekStreakRead | None = None
    training_days: int
    workout_types: list[WorkoutTypeRead]
    # The member's split while it is on, so their calendar can show planned and missed days.
    training_split: TrainingSplitRead | None = None


class SharedProfileRead(SharedProfileSummary):
    # The worn border's challenge, at the member's standard in the viewer's unit; viewable only.
    profile_border_requirement: str | None = None
    # None when the profile cannot be viewed or does not share that part.
    body_weight: list[SharedBodyMeasurement] | None = None
    # Newest first, without the ankle, which the app no longer shows.
    body_sizes: list[BodySizeLog] | None = None
    goals: SharedGoals | None = None
    cardio_sessions: list[SharedCardioSession] | None = None
    cardio_total: int | None = None
    training_time: TrainingTimeRead | None = None
    training_time_past_year: TrainingTimeRead | None = None
    consistency: SharedConsistencyRead | None = None


class SharedWorkoutPage(BaseModel):
    total: int
    workouts: list[TrainingWorkoutRead]
    personal_records: list[PersonalRecordRead]
    reactions: dict[str, WorkoutReactions] = {}


class SharedExerciseOption(BaseModel):
    id: str
    name: str


class SharedWorkoutFiltersRead(BaseModel):
    exercises: list[SharedExerciseOption]
    machines: list[MachinePhotoRead]
    workout_types: list[WorkoutTypeRead] = []


class FriendRequestRead(BaseModel):
    status: FriendStatus


class ConnectionRead(BaseModel):
    id: str
    display_name: str
    profile_photo_url: str | None
    profile_border: str | None = None
    since: datetime


# Any single emoji. The seven original reactions keep their names, which older apps read.
Reaction = Annotated[str, AfterValidator(reaction_key)]


class ReactionChoice(BaseModel):
    reaction: Reaction


class ReactionCount(BaseModel):
    reaction: Reaction
    count: int


class WorkoutReactions(BaseModel):
    counts: list[ReactionCount]
    yours: Reaction | None = None
    comment_count: int = 0


class FeedFriend(BaseModel):
    id: str
    display_name: str
    profile_photo_url: str | None
    profile_border: str | None = None
    presence: FriendPresence | None = None


class FriendFeedItem(BaseModel):
    friend: FeedFriend
    workout: TrainingWorkoutRead
    reactions: WorkoutReactions


class FriendFeedRead(BaseModel):
    """Each friend's latest session, plus how many friends share their profile."""

    items: list[FriendFeedItem]
    friends: int
    with_sessions: int


class TimelineMember(BaseModel):
    id: str
    display_name: str
    profile_photo_url: str | None
    profile_border: str | None = None
    is_you: bool = False


class TimelineItem(BaseModel):
    member: TimelineMember
    workout: TrainingWorkoutRead
    reactions: WorkoutReactions
    # Sets in the workout that earned a record, as counted on the member's history.
    record_count: int = 0


class TimelineRead(BaseModel):
    """Social's feed: your workouts and your friends', newest first, a page at a time."""

    items: list[TimelineItem]
    has_more: bool = False


class FriendLatest(BaseModel):
    workout: TrainingWorkoutRead
    reactions: WorkoutReactions


class FriendActivity(ConnectionRead):
    """A friend, ``since`` you became friends, with their latest session and recent training."""

    latest: FriendLatest | None = None
    recent_workout_count: int = 0
    recent_strength_workout_count: int = 0
    # Days with a shared workout in the last week or so, for a compact activity strip.
    training_dates: list[date] = []
    presence: FriendPresence | None = None


class FriendsRead(BaseModel):
    """Friends with their latest activity, requests sent to you or by you, and blocked members.

    A private account is ``locked``: it sees only its blocked members, so it can still unblock.
    """

    locked: bool = False
    friends: list[FriendActivity] = []
    requests: list[ConnectionRead] = []
    sent: list[ConnectionRead] = []
    blocked: list[ConnectionRead] = []


class ReactionNotice(ConnectionRead):
    """A member's reaction to one of your workouts; ``since`` is when they reacted."""

    workout_id: str
    workout_name: str
    reaction: Reaction
    is_read: bool = False


class FriendNotice(ConnectionRead):
    is_read: bool = False


class NotificationsRead(BaseModel):
    # Requests waiting for you, and your requests that were accepted.
    requests: list[FriendNotice]
    accepted: list[FriendNotice]
    reactions: list[ReactionNotice] = []
    comments: list[dict] = []


def sharing_choices(db: Session, user_id: str) -> ProfileSharing:
    """The account's stored choices, or unsaved private defaults when it has none."""
    return db.get(ProfileSharing, user_id) or ProfileSharing(
        user_id=user_id,
        visibility=PRIVATE,
        share_notes=False,
        share_body_weight=False,
        share_body_sizes=False,
        share_goals=False,
        share_machine_photos=False,
        share_online_status=True,
        share_live_workouts=True,
    )


def require_sharing(db: Session, viewer: User) -> None:
    if sharing_choices(db, viewer.id).visibility == PRIVATE:
        raise api_error(
            403,
            "sharing_required",
            "Share your profile with friends or everyone to see other members' profiles.",
        )


def member_pair(first_id: str, second_id: str) -> tuple[str, str]:
    """A friendship's key: the two account ids, lowest first."""
    return (first_id, second_id) if first_id < second_id else (second_id, first_id)


def find_friendship(db: Session, user_id: str, other_id: str) -> Friendship | None:
    return db.get(Friendship, member_pair(user_id, other_id))


def friend_status(friendship: Friendship | None, viewer_id: str) -> FriendStatus:
    if friendship is None:
        return "none"
    if friendship.status == ACCEPTED:
        return "friends"
    return "outgoing" if friendship.requested_by_id == viewer_id else "incoming"


def involves(user_id: str):
    return or_(Friendship.member_a_id == user_id, Friendship.member_b_id == user_id)


def other_member(user_id: str):
    """The other member of a friendship row, as a SQL expression."""
    return case(
        (Friendship.member_a_id == user_id, Friendship.member_b_id),
        else_=Friendship.member_a_id,
    )


def friendships_of(db: Session, user_id: str) -> dict[str, Friendship]:
    """Every friendship and request involving the account, keyed by the other member."""
    return {
        friendship.other(user_id): friendship
        for friendship in db.scalars(select(Friendship).where(involves(user_id)))
    }


def blocked_member_ids(db: Session, user_id: str) -> set[str]:
    """A block prevents discovery and shared-data access in both directions."""
    return set(
        db.scalars(
            select(ProfileBlock.blocked_id)
            .where(ProfileBlock.blocker_id == user_id)
            .union(select(ProfileBlock.blocker_id).where(ProfileBlock.blocked_id == user_id))
        )
    )


def visible_member(db: Session, viewer: User, user_id: str) -> tuple[User, ProfileSharing]:
    """A sharing member the viewer can find: their name and photo, but maybe not their training."""
    # An owner can preview their own profile without making it visible to anyone else.
    if user_id == viewer.id:
        return viewer, sharing_choices(db, viewer.id)
    require_sharing(db, viewer)
    member = db.get(User, user_id)
    sharing = db.get(ProfileSharing, user_id)
    if (
        member is None
        or member.disabled_at is not None
        or sharing is None
        or sharing.visibility == PRIVATE
        or user_id in blocked_member_ids(db, viewer.id)
    ):
        raise api_error(404, "profile_not_found", "That profile is not shared.")
    return member, sharing


def can_view(
    viewer: User, member: User, sharing: ProfileSharing, friendship: Friendship | None
) -> bool:
    return (
        member.id == viewer.id
        or sharing.visibility == PUBLIC
        or (friendship is not None and friendship.status == ACCEPTED)
    )


def viewable_member(db: Session, viewer: User, user_id: str) -> tuple[User, ProfileSharing]:
    member, sharing = visible_member(db, viewer, user_id)
    if not can_view(viewer, member, sharing, find_friendship(db, viewer.id, member.id)):
        raise api_error(
            403,
            "friend_required",
            f"{member.display_name} shares with friends only. Send them a friend request first.",
        )
    return member, sharing


# Records counted as PRs; a set that earns several of them counts once. Weight and
# reps-at-weight records are no longer created; an estimated 1RM record is a set without a
# known bodyweight.
COUNTED_RECORD_TYPES = (
    PersonalRecordType.WEIGHT,
    PersonalRecordType.REPS_AT_WEIGHT,
    PersonalRecordType.RELATIVE_STRENGTH,
    PersonalRecordType.ESTIMATED_1RM,
    *CARDIO_RECORD_TYPES,
)


def photo_url(user: User) -> str | None:
    if not user.profile_photo_filename:
        return None
    version = user.profile_photo_filename.removesuffix(".webp")
    return f"/api/sharing/profiles/{user.id}/photo?v={version}"


class ActivityStats(NamedTuple):
    workouts: int = 0
    recent_workouts: int = 0
    last_workout_date: date | None = None
    cardio_sessions: int = 0
    records: int = 0
    strength_workouts: int = 0
    imported_workouts: int = 0
    imported_recent_workouts: int = 0
    recent_strength_workouts: int = 0
    imported_recent_strength_workouts: int = 0


def workout_stats(db: Session, user_ids: list[str]) -> dict[str, ActivityStats]:
    """Per account: shared workouts, those in the last 30 days, the latest workout date, and
    totals of shared cardio sessions, PR sets and strength workouts, as counted on Today, and
    how many of the strength and recent workouts came from a CSV import."""
    if not user_ids:
        return {}
    cutoff = member_today() - timedelta(days=RECENT_DAYS)
    rows = db.execute(
        select(
            TrainingWorkout.user_id,
            func.count(TrainingWorkout.id),
            func.sum(case((TrainingWorkout.workout_date >= cutoff, 1), else_=0)),
            func.max(TrainingWorkout.workout_date),
            func.sum(case((is_cardio_only_workout(), 0), else_=1)),
            func.sum(
                case(
                    (is_cardio_only_workout(), 0),
                    (TrainingWorkout.workout_date >= cutoff, 1),
                    else_=0,
                )
            ),
        )
        .where(TrainingWorkout.user_id.in_(user_ids), TrainingWorkout.is_sample.is_(False))
        .group_by(TrainingWorkout.user_id)
    )
    workouts, strength, recent_strength = {}, {}, {}
    for user_id, count, recent, latest, strength_count, recent_strength_count in rows:
        workouts[user_id] = (count, recent or 0, latest)
        strength[user_id] = strength_count or 0
        recent_strength[user_id] = recent_strength_count or 0
    cardio = dict(
        db.execute(
            select(CardioSession.user_id, func.count(CardioSession.id))
            .where(
                CardioSession.user_id.in_(user_ids),
                or_(
                    CardioSession.source_workout_id.is_(None),
                    CardioSession.source_workout_id.not_in(sample_workout_ids()),
                ),
            )
            .group_by(CardioSession.user_id)
        ).all()
    )
    records = dict(
        db.execute(
            select(PersonalRecord.user_id, func.count(func.distinct(PersonalRecord.set_id)))
            .where(
                PersonalRecord.user_id.in_(user_ids),
                PersonalRecord.value > 0,
                PersonalRecord.record_type.in_(COUNTED_RECORD_TYPES),
                PersonalRecord.workout_id.not_in(sample_workout_ids()),
            )
            .group_by(PersonalRecord.user_id)
        ).all()
    )
    imported_ids = imported_workout_ids(db, user_ids)
    # Each imported workout's day, and whether it counts as a strength workout as above.
    imported: defaultdict[str, list[tuple[date, bool]]] = defaultdict(list)
    if imported_ids:
        for user_id, workout_id, day, cardio_only in db.execute(
            select(
                TrainingWorkout.user_id,
                TrainingWorkout.id,
                TrainingWorkout.workout_date,
                is_cardio_only_workout(),
            ).where(
                TrainingWorkout.user_id.in_(list(imported_ids)),
                TrainingWorkout.is_sample.is_(False),
            )
        ):
            if workout_id in imported_ids[user_id]:
                imported[user_id].append((day, not cardio_only))
    return {
        user_id: ActivityStats(
            *workouts.get(user_id, (0, 0, None)),
            cardio_sessions=cardio.get(user_id, 0),
            records=records.get(user_id, 0),
            strength_workouts=strength.get(user_id, 0),
            imported_workouts=sum(strength for _, strength in imported[user_id]),
            imported_recent_workouts=sum(day >= cutoff for day, _ in imported[user_id]),
            recent_strength_workouts=recent_strength.get(user_id, 0),
            imported_recent_strength_workouts=sum(
                strength and day >= cutoff for day, strength in imported[user_id]
            ),
        )
        for user_id in user_ids
    }


def friends_since(friendship: Friendship) -> datetime:
    return as_utc(friendship.accepted_at or friendship.created_at)


def worn_unlock_dates(db: Session, member_ids: list[str]) -> dict[str, date]:
    if not member_ids:
        return {}
    return dict(
        db.execute(
            select(ProfileBorderUnlock.user_id, ProfileBorderUnlock.unlocked_on)
            .join(User, User.id == ProfileBorderUnlock.user_id)
            .where(User.id.in_(member_ids), User.profile_border == ProfileBorderUnlock.border_key)
        ).all()
    )


def profile_summary(
    viewer: User,
    member: User,
    sharing: ProfileSharing,
    friendship: Friendship | None,
    stats: ActivityStats | None,
    border_unlocked_on: date | None,
) -> SharedProfileSummary:
    viewable = can_view(viewer, member, sharing, friendship)
    stats = stats or ActivityStats()
    status = "none" if member.id == viewer.id else friend_status(friendship, viewer.id)
    return SharedProfileSummary(
        id=member.id,
        display_name=member.display_name,
        profile_photo_url=photo_url(member),
        profile_border=worn_border(member),
        profile_border_name=worn_border_name(member),
        profile_border_unlocked_on=border_unlocked_on if viewable and worn_border(member) else None,
        sex=known_sex(member.sex) if viewable else None,
        member_since=as_utc(member.created_at),
        visibility=sharing.visibility,
        is_you=member.id == viewer.id,
        friend_status=status,
        friends_since=friends_since(friendship) if friendship and status == "friends" else None,
        can_view=viewable,
        workout_count=stats.workouts if viewable else None,
        recent_workout_count=stats.recent_workouts if viewable else None,
        last_workout_date=stats.last_workout_date if viewable else None,
        cardio_count=stats.cardio_sessions if viewable else None,
        record_count=stats.records if viewable else None,
        strength_workout_count=stats.strength_workouts if viewable else None,
        imported_workout_count=stats.imported_workouts if viewable else None,
        imported_recent_workout_count=stats.imported_recent_workouts if viewable else None,
        recent_strength_workout_count=stats.recent_strength_workouts if viewable else None,
        imported_recent_strength_workout_count=(
            stats.imported_recent_strength_workouts if viewable else None
        ),
        shares=(
            SharedContent(
                notes=sharing.share_notes,
                body_weight=sharing.share_body_weight,
                body_sizes=sharing.share_body_sizes,
                goals=sharing.share_goals,
                machine_photos=sharing.share_machine_photos,
            )
            if viewable
            else None
        ),
    )


def sample_workout_ids():
    return select(TrainingWorkout.id).where(TrainingWorkout.is_sample.is_(True))


def shared_machine_photo(photo: MachinePhotoRead, user_id: str) -> MachinePhotoRead:
    for image in [photo, *photo.images]:
        base = f"/api/sharing/profiles/{user_id}/machine-photos/{image.id}"
        image.thumbnail_url = f"{base}?variant=thumbnail"
        image.medium_url = f"{base}?variant=medium"
        image.full_url = f"{base}?variant=full"
    return photo


def with_trained_with(db: Session, viewer: User, workouts):
    """Who each workout was trained with (train together), for one page in one query."""
    from . import train_together  # train_together builds on this module

    return train_together.attach_trained_with(db, viewer, workouts)


def partner_relationship_changed(db: Session, user_id: str, other_id: str | None = None) -> set:
    """Train together, before the change commits: unfriending or blocking a partner leaves the
    shared session, and saved histories that name these accounts are refreshed. Pass the result
    to ``hub.train_together_changed`` after the commit."""
    from . import train_together  # train_together builds on this module

    trained = train_together.friendship_ended(db, user_id, other_id) if other_id else set()
    train_together.refresh_shared_histories(db, user_id)
    return trained


def shared_workout(workout: TrainingWorkout, sharing: ProfileSharing) -> TrainingWorkoutRead:
    """A workout with only what its owner shares: notes, body weight and photos on request."""
    shared = TrainingWorkoutRead.model_validate(workout)
    if not sharing.share_notes:
        shared.notes = None
    # Photos of the session are part of the workout: whoever can see it sees them.
    for photo in shared.photos:
        base = f"/api/sharing/profiles/{sharing.user_id}/workout-photos/{photo.id}"
        photo.thumbnail_url = f"{base}?variant=thumbnail"
        photo.medium_url = f"{base}?variant=medium"
        photo.full_url = f"{base}?variant=full"
    for movement in shared.movements:
        movement.exercise.is_favorite = False
        # How the owner logs an exercise is theirs; the sets still show the reps they recorded.
        movement.exercise.extra_reps_enabled = False
        if sharing.share_machine_photos:
            for photo in movement.machine_photos:
                shared_machine_photo(photo, sharing.user_id)
        else:
            movement.machine_photos = []
        if not sharing.share_notes:
            movement.notes = None
            movement.machine_settings = []
        for item in movement.sets:
            if not sharing.share_machine_photos:
                item.machine_photo_id = None
            if not sharing.share_notes:
                item.notes = None
            if not sharing.share_body_weight:
                item.bodyweight_kg = None
    return shared


def shared_goals(db: Session, user_id: str) -> SharedGoals:
    goal = db.scalar(
        select(BodyWeightGoal)
        .where(BodyWeightGoal.user_id == user_id, BodyWeightGoal.active.is_(True))
        .order_by(BodyWeightGoal.created_at.desc())
        .limit(1)
    )
    preferences = training_preferences(db, user_id)
    week = start_of_week(member_today(), preferences.week_start)
    sessions = list(
        db.scalars(
            select(CardioSession).where(
                CardioSession.user_id == user_id,
                CardioSession.session_date >= week,
                CardioSession.session_date <= week + timedelta(days=6),
            )
        )
    )
    return SharedGoals(
        cardio_goals=cardio_goal_weeks(
            sessions, week, cardio_preferences(db, user_id), member_today()
        ),
        body_weight=SharedBodyWeightGoal.model_validate(goal) if goal else None,
        zone2=zone2_week(
            sessions, week, preferences.zone2_goal_minutes, cardio_preferences(db, user_id)
        ),
    )


def is_cardio_of(user_id: str) -> ColumnElement[bool]:
    """Picks a member's cardio sessions, without those from sample workouts."""
    return and_(
        CardioSession.user_id == user_id,
        or_(
            CardioSession.source_workout_id.is_(None),
            CardioSession.source_workout_id.not_in(sample_workout_ids()),
        ),
    )


def shared_cardio(
    db: Session,
    user_id: str,
    sharing: ProfileSharing,
    offset: int = 0,
    limit: int = PROFILE_CARDIO_PAGE_SIZE,
) -> SharedCardioPage:
    owned = is_cardio_of(user_id)
    total = db.scalar(select(func.count(CardioSession.id)).where(owned)) or 0
    sessions = db.scalars(
        select(CardioSession)
        .where(owned)
        .order_by(
            CardioSession.session_date.desc(),
            CardioSession.created_at.desc(),
            CardioSession.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    )
    personal = cardio_preferences(db, user_id)
    shared = []
    for session in sessions:
        classify_session(session, personal)
        shared.append(SharedCardioSession.model_validate(session))
    if not sharing.share_notes:
        for session in shared:
            session.notes = None
    return SharedCardioPage(total=total, sessions=shared)


def pending_request_count(db: Session, user_id: str) -> int:
    """Friend requests other members sent this account, waiting for its answer."""
    return (
        db.scalar(
            select(func.count())
            .select_from(Friendship)
            .join(User, User.id == Friendship.requested_by_id)
            .where(
                involves(user_id),
                Friendship.status == PENDING,
                Friendship.requested_by_id != user_id,
                User.disabled_at.is_(None),
                User.id.not_in(blocked_member_ids(db, user_id)),
            )
        )
        or 0
    )


def shared_body_sizes(db: Session, user_id: str) -> list[BodySizeLog]:
    """The member's tape measurements, newest first, leaving out days with only an ankle."""
    rows = db.scalars(
        select(UserSetting.value)
        .where(UserSetting.user_id == user_id, UserSetting.key.startswith(BODY_SIZES_PREFIX))
        .order_by(UserSetting.key.desc())
    )
    logs = [BodySizeLog.model_validate_json(value) for value in rows]
    return [
        log.model_copy(update={"ankle_cm": None})
        for log in logs
        if any(
            value is not None
            for key, value in log.model_dump().items()
            if key not in ("measurement_date", "ankle_cm")
        )
    ]


def sharing_read(db: Session, sharing: ProfileSharing) -> SharingRead:
    return SharingRead(
        **SharingChoices.model_validate(sharing).model_dump(),
        pending_requests=pending_request_count(db, sharing.user_id),
    )


@sharing_router.get("", response_model=SharingRead)
def get_sharing(user: CurrentUser, db: Db) -> SharingRead:
    return sharing_read(db, sharing_choices(db, user.id))


@sharing_router.put("", response_model=SharingRead)
def update_sharing(payload: SharingChoices, user: CurrentUser, db: Db) -> SharingRead:
    sharing = db.get(ProfileSharing, user.id)
    if sharing is None:
        sharing = ProfileSharing(user_id=user.id)
        db.add(sharing)
    for key, value in payload.model_dump().items():
        setattr(sharing, key, value)
    # Friend requests keep waiting: anyone can see a public profile, but friends are chosen.
    partner_relationship_changed(db, user.id)
    # Friends' feeds show or drop this member's workouts straight away.
    friend_activity.mark(db, user.id, audience=friend_activity.SHARING)
    db.commit()
    db.refresh(sharing)
    # Friends' open windows show or hide live activity straight away.
    hub.notify(user.id)
    return sharing_read(db, sharing)


@sharing_router.get("/suggestions", response_model=SuggestedProfilePage)
def suggested_profiles(user: CurrentUser, db: Db, page: int = Query(default=1, ge=1)):
    require_sharing(db, user)
    excluded = blocked_member_ids(db, user.id) | set(friendships_of(db, user.id))
    query = (
        select(User, ProfileSharing)
        .join(ProfileSharing, ProfileSharing.user_id == User.id)
        .where(
            ProfileSharing.visibility == PUBLIC,
            User.id != user.id,
            User.disabled_at.is_(None),
            User.id.not_in(excluded),
        )
    )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    # A request or privacy change can remove the last member on the current page.
    current_page = min(page, max(1, (total + 7) // 8))
    rows = db.execute(
        query.order_by(func.lower(User.display_name), User.id)
        .offset((current_page - 1) * 8)
        .limit(8)
    ).all()
    stats = workout_stats(db, [member.id for member, _ in rows])
    dates = worn_unlock_dates(db, [member.id for member, _ in rows])
    return SuggestedProfilePage(
        profiles=[
            SuggestedProfileSummary(
                **profile_summary(
                    user, member, sharing, None, stats.get(member.id), dates.get(member.id)
                ).model_dump(),
                username=member.username,
            )
            for member, sharing in rows
        ],
        total=total,
        page=current_page,
    )


@sharing_router.get("/profiles", response_model=list[SearchedProfileSummary])
def list_shared_profiles(
    user: CurrentUser, db: Db, q: str | None = Query(default=None, max_length=100)
) -> list[SearchedProfileSummary]:
    require_sharing(db, user)
    query = (
        select(User, ProfileSharing)
        .join(ProfileSharing, ProfileSharing.user_id == User.id)
        .where(
            ProfileSharing.visibility != PRIVATE,
            User.disabled_at.is_(None),
            User.id.not_in(blocked_member_ids(db, user.id)),
        )
    )
    if q is not None:
        term = q.strip()
        if not term:
            return []
        try:
            account_id = str(UUID(term))
        except ValueError:
            account_id = None
    rows = db.execute(query).all()
    if q is not None:
        # Casefold handles Unicode display names, unlike SQLite's ASCII-only lower().
        folded = term.casefold()
        rows = [
            (member, sharing)
            for member, sharing in rows
            if member.id == account_id
            or folded in member.display_name.casefold()
            or folded in member.username.casefold()
        ]
    friendships = friendships_of(db, user.id)
    viewable_ids = [
        member.id
        for member, sharing in rows
        if can_view(user, member, sharing, friendships.get(member.id))
    ]
    stats = workout_stats(db, viewable_ids)
    dates = worn_unlock_dates(db, viewable_ids)
    profiles = [
        SearchedProfileSummary(
            **profile_summary(
                user,
                member,
                sharing,
                friendships.get(member.id),
                stats.get(member.id),
                dates.get(member.id),
            ).model_dump(),
            username=member.username if q is not None and sharing.visibility == PUBLIC else None,
        )
        for member, sharing in rows
    ]

    def group(item: SharedProfileSummary) -> int:
        if item.is_you:
            return 0
        if item.friend_status == "friends":
            return 1
        return 2 if item.can_view else 3

    # You, your friends, other public profiles, then friends-only profiles to request.
    profiles.sort(key=lambda item: item.display_name.casefold())
    profiles.sort(key=lambda item: item.last_workout_date or date.min, reverse=True)
    profiles.sort(key=group)
    return profiles


def _day_categories(
    items: list[tuple[str, date, WorkoutCategory, str | None]],
    movement_categories_by_workout: dict[str, set[WorkoutCategory]],
) -> list[WorkoutCategory]:
    has_cardio = False
    strength_categories: list[WorkoutCategory] = []
    for workout_id, _workout_date, category, _type_id in items:
        movement_categories = movement_categories_by_workout.get(workout_id, set())
        has_cardio = has_cardio or WorkoutCategory.CARDIO in movement_categories
        non_cardio = movement_categories - {WorkoutCategory.CARDIO}
        if non_cardio:
            resolved = category
            if resolved == WorkoutCategory.CARDIO:
                resolved = (
                    next(iter(non_cardio)) if len(non_cardio) == 1 else WorkoutCategory.FULL_BODY
                )
            strength_categories.append(resolved)
        elif category == WorkoutCategory.CARDIO:
            has_cardio = True
        else:
            strength_categories.append(category)
    unique_strength = list(dict.fromkeys(strength_categories))
    if len(unique_strength) > 1:
        unique_strength = [WorkoutCategory.FULL_BODY]
    return [*unique_strength, *([WorkoutCategory.CARDIO] if has_cardio else [])]


def shared_consistency(db: Session, user_id: str) -> SharedConsistencyRead:
    # Calendar history must not depend on the paginated/filtered shared workout list.
    # Project lightweight rows instead of hydrating full workout/set/photo graphs that are cleared.
    # Within a day, match Home's order so a mixed day's colours sit in the same places.
    workout_rows = workout_order.newest_first(
        db.execute(
            select(
                *workout_order.ORDER_COLUMNS,
                TrainingWorkout.category,
                TrainingWorkout.workout_type_id,
            ).where(TrainingWorkout.user_id == user_id, TrainingWorkout.is_sample.is_(False))
        )
    )
    catalog = workout_type_catalog(db, user_id)
    builtin_types = {item.id: item for item in catalog if not item.is_custom}
    custom_types = {item.id: item for item in catalog if item.is_custom}
    workout_ids = [row.id for row in workout_rows]
    movement_categories_by_workout: dict[str, set[WorkoutCategory]] = defaultdict(set)
    cardio_kind_workouts: set[str] = set()
    working_sets_by_workout: dict[str, int] = {}
    if workout_ids:
        for wid, exercise_category, exercise_kind in db.execute(
            select(WorkoutMovement.workout_id, Exercise.category, Exercise.kind)
            .join(Exercise, Exercise.id == WorkoutMovement.exercise_id)
            .where(WorkoutMovement.workout_id.in_(workout_ids))
            .distinct()
        ):
            movement_categories_by_workout[wid].add(exercise_category)
            if exercise_kind == ExerciseKind.CARDIO:
                cardio_kind_workouts.add(wid)
        working_sets_by_workout = dict(
            db.execute(
                select(WorkoutMovement.workout_id, func.count(WorkoutSet.id))
                .join(WorkoutSet, WorkoutSet.movement_id == WorkoutMovement.id)
                .where(
                    WorkoutMovement.workout_id.in_(workout_ids),
                    WorkoutSet.completed.is_(True),
                    WorkoutSet.warmup.is_(False),
                    WorkoutSet.set_type != SetType.WARMUP,
                    or_(WorkoutSet.failed.is_(False), func.coalesce(WorkoutSet.reps, 0) > 0),
                )
                .group_by(WorkoutMovement.workout_id)
            ).all()
        )

    day_groups: dict[date, list[tuple[str, date, WorkoutCategory, str | None]]] = defaultdict(list)
    for row in workout_rows:
        day_groups[row.workout_date].append(
            (row.id, row.workout_date, row.category, row.workout_type_id)
        )

    heatmap: list[HeatmapDay] = []
    for workout_date, items in sorted(day_groups.items()):
        distinct: dict[str, WorkoutTypeRead] = {}
        for item in items:
            wid, _day, _cat, type_id = item
            custom = custom_types.get(type_id) if type_id is not None else None
            if custom is not None:
                distinct[custom.id] = custom
                if wid in cardio_kind_workouts:
                    distinct["cardio"] = builtin_types["cardio"]
            else:
                for category in _day_categories([item], movement_categories_by_workout):
                    distinct[category.value] = builtin_types[category.value]
        heatmap.append(
            HeatmapDay(
                workout_date=workout_date,
                categories=_day_categories(items, movement_categories_by_workout),
                workout_types=list(distinct.values()),
                workout_count=len(items),
                set_count=sum(working_sets_by_workout.get(item[0], 0) for item in items),
                # The grid needs counts and type colours only; never expose details.
                workouts=[],
            )
        )
    today = member_today()
    # The owner can be in a later day than the reader, or in an earlier one with time left to train.
    dates = {row.workout_date for row in workout_rows if row.workout_date <= latest_day()}
    since = earlier_day() - timedelta(days=1)
    cursor = max((day for day in dates if day >= since), default=today)
    streak = 0
    while cursor in dates:
        streak += 1
        cursor -= timedelta(days=1)
    week_start = training_preferences(db, user_id).week_start
    first_day = start_of_week(today, week_start) - timedelta(weeks=11)
    # Weeks count cardio too, as on the member's own Home; it is shared together with workouts.
    cardio_dates = db.scalars(
        select(CardioSession.session_date).where(is_cardio_of(user_id)).distinct()
    )
    split = saved_training_split(db, user_id)
    shared_split = split_read(db, user_id, split, today) if split and split.enabled else None
    if shared_split:
        # The calendar needs the cycle only; which routine it came from stays with its owner.
        shared_split.routine_id = None
    return SharedConsistencyRead(
        heatmap=heatmap,
        current_streak=streak,
        week_streak=week_streak(
            {*(row.workout_date for row in workout_rows), *cardio_dates}, today, week_start
        ),
        training_days=sum(first_day <= day <= today for day in dates),
        workout_types=catalog,
        training_split=shared_split,
    )


def shared_read(
    request: Request, response: Response, db: Session, user: User, compute: Callable
) -> Response:
    """The viewer, path (including target), filters and all members' activity name a page."""
    return conditional_read(request, response, db, user, compute, variation=generations.activity())


@sharing_router.get("/profiles/{user_id}", response_model=SharedProfileRead)
def get_shared_profile(
    request: Request, response: Response, user_id: str, user: CurrentUser, db: Db
) -> Response:
    return shared_read(request, response, db, user, lambda: shared_profile_data(user_id, user, db))


def shared_profile_data(user_id: str, user: User, db: Session) -> SharedProfileRead:
    member, sharing = visible_member(db, user, user_id)
    summary = profile_summary(
        user,
        member,
        sharing,
        find_friendship(db, user.id, member.id),
        workout_stats(db, [member.id]).get(member.id),
        worn_unlock_dates(db, [member.id]).get(member.id),
    )
    summary.profile_badges = pinned_badges(db, [member], dated=summary.can_view).get(member.id, [])
    if not summary.can_view:
        return SharedProfileRead(**summary.model_dump())
    worn = find_border(worn_border(member))
    border_requirement = (
        requirement_for(worn, known_sex(member.sex), preferred_weight_unit(db, user.id))
        if worn
        else None
    )
    body_weight = (
        [
            SharedBodyMeasurement.model_validate(measurement)
            for measurement in db.scalars(
                select(BodyMeasurement)
                .where(BodyMeasurement.user_id == member.id, BodyMeasurement.is_sample.is_(False))
                .order_by(BodyMeasurement.measurement_date.desc())
            )
        ]
        if sharing.share_body_weight
        else None
    )
    cardio = shared_cardio(db, member.id, sharing)
    all_time, past_year = training_time_totals_pair(db, member.id, past_year_start(member_today()))
    return SharedProfileRead(
        **summary.model_dump(),
        profile_border_requirement=border_requirement,
        body_weight=body_weight,
        body_sizes=shared_body_sizes(db, member.id) if sharing.share_body_sizes else None,
        goals=shared_goals(db, member.id) if sharing.share_goals else None,
        # Cardio is shared with workouts; its notes still follow the notes choice.
        cardio_sessions=cardio.sessions,
        cardio_total=cardio.total,
        training_time=all_time,
        training_time_past_year=past_year,
        consistency=shared_consistency(db, member.id),
    )


@sharing_router.get("/profiles/{user_id}/collection", response_model=SharedCollectionRead)
def get_shared_collection(
    request: Request, response: Response, user_id: str, user: CurrentUser, db: Db
) -> Response:
    return shared_read(
        request, response, db, user, lambda: shared_collection_data(user_id, user, db)
    )


def shared_collection_data(user_id: str, user: User, db: Session) -> SharedCollectionRead:
    member, _ = viewable_member(db, user, user_id)
    today = member_today()
    history = read_border_history(db, member, today)
    earned = sync_badges(db, member, today, history).earned
    sex = known_sex(member.sex)
    unit = preferred_weight_unit(db, user.id)
    return SharedCollectionRead(
        borders=[
            SharedCollectionBorder(
                **border.model_dump(
                    include={"key", "name", "group", "rarity", "family", "tier", "unlocked"}
                ),
                unlocked_on=border.unlocked_on,
                requirement=requirement_for(catalogued, sex, unit)
                if (catalogued := find_border(border.key))
                else None,
            )
            for border in borders_for(db, member, today, history).borders
            # A coming event is still to earn; only past events the member earned are listed.
            if border.unlocked or border.status != "upcoming"
        ],
        badges=[
            SharedCollectionBadge(
                key=badge.key,
                name=badge.name,
                kind=badge.kind,
                requirement=badge_requirement(badge, member.sex),
                family=badge.family,
                tier=badge.tier,
                earned_on=earned.get(badge.key),
            )
            for badge in BADGES
        ],
    )


@sharing_router.get("/profiles/{user_id}/cardio", response_model=SharedCardioPage)
def list_shared_cardio(
    request: Request,
    response: Response,
    user_id: str,
    user: CurrentUser,
    db: Db,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=PROFILE_CARDIO_PAGE_SIZE)] = PROFILE_CARDIO_PAGE_SIZE,
) -> Response:
    return shared_read(
        request, response, db, user, lambda: shared_cardio_data(user_id, user, db, offset, limit)
    )


def shared_cardio_data(
    user_id: str,
    user: User,
    db: Session,
    offset: int,
    limit: int,
) -> SharedCardioPage:
    member, sharing = viewable_member(db, user, user_id)
    return shared_cardio(db, member.id, sharing, offset, limit)


@sharing_router.get("/profiles/{user_id}/workouts", response_model=SharedWorkoutPage)
def list_shared_workouts(
    request: Request,
    response: Response,
    user_id: str,
    user: CurrentUser,
    db: Db,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=MAX_WORKOUT_PAGE)] = 10,
    category: WorkoutCategory | None = None,
    workout_type_id: str | None = None,
    exercise_id: str | None = None,
    machine_photo_id: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    # The profile's Workouts and Cardio tabs; a cardio-only workout is listed under Cardio.
    kind: Literal["strength", "cardio"] | None = None,
) -> Response:
    return shared_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(
            db,
            lambda: shared_workouts_data(
                user_id,
                user,
                db,
                offset,
                limit,
                category,
                workout_type_id,
                exercise_id,
                machine_photo_id,
                start_date,
                end_date,
                kind,
            ),
        ),
    )


def shared_workouts_data(
    user_id: str,
    user: User,
    db: Session,
    offset: int,
    limit: int,
    category: WorkoutCategory | None,
    workout_type_id: str | None,
    exercise_id: str | None,
    machine_photo_id: str | None,
    start_date: date | None,
    end_date: date | None,
    # The profile's Workouts and Cardio tabs; a cardio-only workout is listed under Cardio.
    kind: Literal["strength", "cardio"] | None,
) -> SharedWorkoutPage:
    member, sharing = viewable_member(db, user, user_id)
    if start_date and end_date and start_date > end_date:
        raise api_error(422, "invalid_date_range", "From date must not be after To date.")
    owned = [TrainingWorkout.user_id == member.id, TrainingWorkout.is_sample.is_(False)]
    if workout_type_id:
        owned.append(TrainingWorkout.workout_type_id == workout_type_id)
    elif category:
        owned.append(TrainingWorkout.category == category)
        owned.append(TrainingWorkout.workout_type_id.is_(None))
    if exercise_id:
        owned.append(TrainingWorkout.movements.any(WorkoutMovement.exercise_id == exercise_id))
    if machine_photo_id:
        if not sharing.share_machine_photos:
            raise api_error(
                403, "machine_photos_not_shared", "This member is not sharing machine photos."
            )
        owned.append(
            TrainingWorkout.movements.any(
                WorkoutMovement.machine_photos.any(MachinePhoto.id == machine_photo_id)
            )
        )
    if start_date:
        owned.append(TrainingWorkout.workout_date >= start_date)
    if end_date:
        owned.append(TrainingWorkout.workout_date <= end_date)
    if kind == "cardio":
        owned.append(is_cardio_only_workout())
    elif kind == "strength":
        owned.append(~is_cardio_only_workout())
    total = db.scalar(select(func.count(TrainingWorkout.id)).where(*owned)) or 0
    workout_ids = db.scalars(
        select(TrainingWorkout.id)
        .where(*owned)
        .order_by(*workout_order.LAST_SAVED_FIRST)
        .offset(offset)
        .limit(limit)
    ).all()
    workouts = workouts_by_id(db, workout_order.in_order(db, workout_ids, *owned))
    records = (
        db.scalars(
            select(PersonalRecord)
            .where(PersonalRecord.workout_id.in_([workout.id for workout in workouts]))
            .join(PersonalRecord.workout_set)
            .join(WorkoutSet.movement)
            .options(
                selectinload(PersonalRecord.exercise), selectinload(PersonalRecord.workout_set)
            )
            .order_by(
                PersonalRecord.workout_id,
                WorkoutMovement.order_index,
                WorkoutSet.order_index,
                PersonalRecord.created_at,
            )
        )
        if workouts
        else []
    )
    bodyweights = BodyweightHistory(db, member.id) if sharing.share_body_weight else None
    with_trained_with(db, user, workouts)
    return SharedWorkoutPage(
        total=total,
        workouts=[shared_workout(workout, sharing) for workout in workouts],
        personal_records=[
            PersonalRecordRead.model_validate(record).model_copy(
                update={
                    "bodyweight_kg": bodyweights.on(
                        record.achieved_date, record.workout_set.bodyweight_kg
                    )
                    if bodyweights and record.record_type not in CARDIO_RECORD_TYPES
                    else None
                }
            )
            for record in records
            if sharing.share_body_weight
            or record.record_type != PersonalRecordType.RELATIVE_STRENGTH
        ],
        reactions=reaction_summaries(db, user.id, [workout.id for workout in workouts]),
    )


@sharing_router.get("/profiles/{user_id}/workout-filters", response_model=SharedWorkoutFiltersRead)
def shared_workout_filters(
    request: Request, response: Response, user_id: str, user: CurrentUser, db: Db
) -> Response:
    return shared_read(
        request, response, db, user, lambda: shared_workout_filters_data(user_id, user, db)
    )


def shared_workout_filters_data(user_id: str, user: User, db: Session) -> SharedWorkoutFiltersRead:
    member, sharing = viewable_member(db, user, user_id)
    owned = [TrainingWorkout.user_id == member.id, TrainingWorkout.is_sample.is_(False)]
    exercises = db.execute(
        select(Exercise.id, Exercise.name)
        .join(WorkoutMovement, WorkoutMovement.exercise_id == Exercise.id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(*owned)
        .distinct()
        .order_by(Exercise.name)
    )
    machines = []
    if sharing.share_machine_photos:
        photos = db.scalars(
            select(MachinePhoto)
            .join(
                movement_machine_photos,
                movement_machine_photos.c.machine_photo_id == MachinePhoto.id,
            )
            .join(WorkoutMovement, WorkoutMovement.id == movement_machine_photos.c.movement_id)
            .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
            .where(*owned, MachinePhoto.user_id == member.id)
            .distinct()
            .order_by(MachinePhoto.caption)
            .options(selectinload(MachinePhoto.merged_photos))
        )
        for photo in photos:
            item = MachinePhotoRead.model_validate(photo)
            shared_machine_photo(item, member.id)
            machines.append(item)
    used_type_ids = set(db.scalars(select(TrainingWorkout.workout_type_id).where(*owned)))
    return SharedWorkoutFiltersRead(
        exercises=[SharedExerciseOption(id=row.id, name=row.name) for row in exercises],
        machines=machines,
        workout_types=[
            item
            for item in workout_type_catalog(db, member.id)
            if not item.is_custom or item.id in used_type_ids
        ],
    )


@sharing_router.get("/profiles/{user_id}/photo")
def get_shared_profile_photo(
    user_id: str,
    request: Request,
    user: CurrentUser,
    db: Db,
    settings: AppSettings,
    variant: Annotated[str, Query(pattern="^(small|full)$")] = "full",
) -> Response:
    # The profile photo is always shared, including on friends-only profiles of non-friends.
    member, _sharing = visible_member(db, user, user_id)
    filename = member.profile_photo_filename
    path = profile_photo_path(settings, filename) if filename else None
    if path is None or not path.is_file():
        raise api_error(404, "profile_photo_not_found", "This profile has no photo.")
    if variant == "small":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = small_profile_copy(path)
    # Revalidated on every use, so it disappears as soon as the owner stops sharing. Each upload
    # gets a new filename, so an unchanged photo can answer 304 without resending the bytes.
    headers = {"Cache-Control": "private, no-cache", "ETag": f'"{path.name}"'}
    if headers["ETag"] in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type="image/webp", headers=headers)


@sharing_router.get("/profiles/{user_id}/machine-photos/{photo_id}")
def get_shared_machine_photo(
    user_id: str,
    photo_id: str,
    request: Request,
    user: CurrentUser,
    db: Db,
    settings: AppSettings,
    variant: Annotated[str, Query(pattern="^(thumbnail|medium|full)$")] = "full",
) -> Response:
    member, sharing = viewable_member(db, user, user_id)
    in_shared_workout = exists(
        select(movement_machine_photos.c.movement_id)
        .join(WorkoutMovement, WorkoutMovement.id == movement_machine_photos.c.movement_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutMovement.workout_id)
        .where(
            movement_machine_photos.c.machine_photo_id
            == func.coalesce(MachinePhoto.merged_into_id, MachinePhoto.id),
            TrainingWorkout.user_id == member.id,
            TrainingWorkout.is_sample.is_(False),
        )
    )
    photo = (
        db.scalar(
            select(MachinePhoto).where(
                MachinePhoto.id == photo_id, MachinePhoto.user_id == member.id, in_shared_workout
            )
        )
        if sharing.share_machine_photos
        else None
    )
    if photo is None:
        raise api_error(404, "machine_photo_not_found", "That machine photo is not shared.")
    filename = photo.thumbnail_filename if variant == "thumbnail" else photo.full_filename
    root = settings.machine_photos_dir.resolve()
    path = (root / filename).resolve()
    if root not in path.parents or not path.is_file():
        raise api_error(404, "machine_photo_not_found", "That machine photo is not shared.")
    if variant == "medium":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = medium_copy(path)
    # Include the variant filename so archive restores (which keep photo.id with new bytes/names)
    # invalidate any previously cached ETag.
    headers = {"Cache-Control": "private, no-cache", "ETag": f'"{photo.id}-{path.name}"'}
    if headers["ETag"] in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type=photo.media_type, headers=headers)


@sharing_router.get("/profiles/{user_id}/workout-photos/{photo_id}")
def get_shared_workout_photo(
    user_id: str,
    photo_id: str,
    request: Request,
    user: CurrentUser,
    db: Db,
    settings: AppSettings,
    variant: Annotated[str, Query(pattern="^(thumbnail|medium|full)$")] = "full",
) -> Response:
    member, _sharing = viewable_member(db, user, user_id)
    photo = db.scalar(
        select(WorkoutPhoto)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutPhoto.workout_id)
        .where(
            WorkoutPhoto.id == photo_id,
            WorkoutPhoto.user_id == member.id,
            TrainingWorkout.user_id == member.id,
            TrainingWorkout.is_sample.is_(False),
        )
    )
    if photo is None:
        raise api_error(404, "workout_photo_not_found", "That workout photo is not shared.")
    filename = photo.thumbnail_filename if variant == "thumbnail" else photo.full_filename
    root = settings.machine_photos_dir.resolve()
    path = (root / filename).resolve()
    if root not in path.parents or not path.is_file():
        raise api_error(404, "workout_photo_not_found", "That workout photo is not shared.")
    if variant == "medium":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = medium_copy(path)
    # Checked again on every use, so it disappears as soon as the owner stops sharing. A stored
    # photo never changes, so a browser that already holds it is told so instead of sent it again.
    # Include the variant filename so archive restores (which keep photo.id with new bytes/names)
    # invalidate any previously cached ETag.
    headers = {"Cache-Control": "private, no-cache", "ETag": f'"{photo.id}-{path.name}"'}
    if headers["ETag"] in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type=photo.media_type, headers=headers)


def accept_request(friendship: Friendship) -> None:
    friendship.status = ACCEPTED
    friendship.accepted_at = utc_now()
    # The requester now has news: their request was accepted.
    friendship.notification_seen = False


@sharing_router.post("/friends/{user_id}", response_model=FriendRequestRead)
def add_friend(user_id: str, user: CurrentUser, db: Db) -> FriendRequestRead:
    """Send a friend request, or accept theirs when they already asked you."""
    if user_id == user.id:
        raise api_error(422, "cannot_friend_yourself", "You cannot add yourself as a friend.")
    member, _sharing = visible_member(db, user, user_id)
    friendship = find_friendship(db, user.id, member.id)
    if friendship is None:
        member_a, member_b = member_pair(user.id, member.id)
        db.add(
            Friendship(
                member_a_id=member_a,
                member_b_id=member_b,
                requested_by_id=user.id,
                status=PENDING,
            )
        )
        # Both members' request lists changed.
        friend_activity.mark(db, user.id, member.id, audience=friend_activity.OWN)
        try:
            db.commit()
            hub.notifications_changed(member.id)
        except IntegrityError:
            # A repeated tap, or their request, raced this one; that row stands.
            db.rollback()
        friendship = find_friendship(db, user.id, member.id)
    elif friendship.status == PENDING and friendship.requested_by_id != user.id:
        accept_request(friendship)
        # Each now sees the other's workouts.
        friend_activity.mark(db, user.id, member.id, audience=friend_activity.OWN)
        db.commit()
        hub.notifications_changed(user.id, member.id)
    return FriendRequestRead(status=friend_status(friendship, user.id))


@sharing_router.post("/friends/{user_id}/accept", response_model=FriendRequestRead)
def accept_friend(user_id: str, user: CurrentUser, db: Db) -> FriendRequestRead:
    friendship = find_friendship(db, user.id, user_id)
    if (
        friendship is None
        or (friendship.status == PENDING and friendship.requested_by_id == user.id)
        or user_id in blocked_member_ids(db, user.id)
    ):
        raise api_error(404, "friend_request_not_found", "That friend request was withdrawn.")
    if friendship.status == PENDING:
        accept_request(friendship)
        # Each now sees the other's workouts.
        friend_activity.mark(db, user.id, user_id, audience=friend_activity.OWN)
        db.commit()
        hub.notifications_changed(user.id, user_id)
    return FriendRequestRead(status="friends")


@sharing_router.delete("/friends/{user_id}", status_code=204)
def remove_friend(user_id: str, user: CurrentUser, db: Db) -> None:
    """Remove a friend, cancel your request or decline theirs. Always allowed."""
    db.execute(delete(Friendship).where(*friendship_key(user.id, user_id)))
    trained = partner_relationship_changed(db, user.id, user_id)
    friend_activity.mark(db, user.id, user_id, audience=friend_activity.OWN)
    db.commit()
    hub.notifications_changed(user.id, user_id)
    hub.train_together_changed(*trained)


def friendship_key(user_id: str, other_id: str):
    member_a, member_b = member_pair(user_id, other_id)
    return Friendship.member_a_id == member_a, Friendship.member_b_id == member_b


def reaction_summaries(
    db: Session,
    viewer_id: str,
    workout_ids: list[str],
    *,
    comment_counts: dict[str, int] | None = None,
) -> dict[str, WorkoutReactions]:
    """Reaction totals for each workout, plus the viewer's own reaction."""
    summaries = {workout_id: WorkoutReactions(counts=[]) for workout_id in workout_ids}
    if not workout_ids:
        return summaries
    counts: dict[str, Counter[str]] = {workout_id: Counter() for workout_id in workout_ids}
    rows = db.execute(
        select(WorkoutReaction.workout_id, WorkoutReaction.user_id, WorkoutReaction.reaction)
        .join(User, User.id == WorkoutReaction.user_id)
        .where(
            WorkoutReaction.workout_id.in_(workout_ids),
            User.disabled_at.is_(None),
            User.id.not_in(blocked_member_ids(db, viewer_id)),
        )
    ).all()
    for workout_id, user_id, reaction in rows:
        counts[workout_id][reaction] += 1
        if user_id == viewer_id:
            summaries[workout_id].yours = reaction
    for workout_id, counter in counts.items():
        summaries[workout_id].counts = [
            ReactionCount(reaction=reaction, count=count)
            for reaction, count in ordered_counts(counter)
        ]
    if comment_counts is None:
        from .comments import visible_comment_counts

        viewer = db.get(User, viewer_id)
        comment_counts = visible_comment_counts(db, viewer, workout_ids)
    for workout_id in workout_ids:
        summaries[workout_id].comment_count = comment_counts.get(workout_id, 0)
    return summaries


def shared_friend_ids(db: Session, user_id: str):
    """Friends who still share their profile and are neither disabled nor blocked."""
    friend_id = other_member(user_id)
    return (
        select(friend_id)
        .join(User, User.id == friend_id)
        .join(ProfileSharing, ProfileSharing.user_id == friend_id)
        .where(
            involves(user_id),
            Friendship.status == ACCEPTED,
            User.disabled_at.is_(None),
            ProfileSharing.visibility != PRIVATE,
            User.id.not_in(blocked_member_ids(db, user_id)),
        )
    )


def _latest_workout_subquery(user_ids):
    return (
        select(
            TrainingWorkout.id,
            func.row_number()
            .over(
                partition_by=TrainingWorkout.user_id,
                order_by=(
                    TrainingWorkout.workout_date.desc(),
                    TrainingWorkout.created_at.desc(),
                    TrainingWorkout.id.desc(),
                ),
            )
            .label("position"),
        )
        .where(TrainingWorkout.user_id.in_(user_ids), TrainingWorkout.is_sample.is_(False))
        .subquery()
    )


def latest_workouts(db: Session, user_ids) -> list[tuple[TrainingWorkout, User, ProfileSharing]]:
    """Each member's newest real workout, newest first."""
    newest = _latest_workout_subquery(user_ids)
    rows = db.execute(
        select(TrainingWorkout.id, User, ProfileSharing)
        .join(newest, newest.c.id == TrainingWorkout.id)
        .join(User, User.id == TrainingWorkout.user_id)
        .join(ProfileSharing, ProfileSharing.user_id == TrainingWorkout.user_id)
        .where(newest.c.position == 1)
        .order_by(*workout_order.LAST_SAVED_FIRST)
    ).all()
    members = {member.id: (member, sharing) for _, member, sharing in rows}
    latest = workout_order.in_order(
        db, [row.id for row in rows], TrainingWorkout.is_sample.is_(False)
    )
    return [(workout, *members[workout.user_id]) for workout in workouts_by_id(db, latest)]


PresenceSnapshot = dict[str, FriendPresence | None]


def read_with_presence(
    request: Request, response: Response, db: Session, user: User, compute: Callable
) -> Response:
    # Last-active timestamps, online windows and live workouts (including expiry) change
    # independently of the training data. Take the generation BEFORE querying friends,
    # and use the very same snapshot for the key, feed ordering and returned fields.
    activity = generations.activity()
    members = db.execute(
        select(User, ProfileSharing)
        .join(ProfileSharing, ProfileSharing.user_id == User.id)
        .where(User.id.in_(shared_friend_ids(db, user.id)))
        .order_by(User.id)
    ).all()
    presence = presence_by_member(db, members)
    return conditional_read(
        request, response, db, user, lambda: compute(presence), variation=(activity, presence)
    )


@sharing_router.get("/feed", response_model=FriendFeedRead)
def friend_feed(
    request: Request,
    response: Response,
    user: CurrentUser,
    db: Db,
    limit: int = Query(default=FEED_SIZE, ge=1),
) -> Response:
    """Home's Friends card: each friend's latest session, most recent first."""
    return read_with_presence(
        request,
        response,
        db,
        user,
        lambda presence: one_moment(
            db, lambda: friend_feed_data(user, db, limit, presence=presence)
        ),
    )


def friend_feed_data(
    user: User,
    db: Session,
    limit: int,
    *,
    presence: PresenceSnapshot,
) -> FriendFeedRead:
    require_sharing(db, user)
    friend_ids = shared_friend_ids(db, user.id)
    friends = db.scalar(select(func.count()).select_from(friend_ids.subquery())) or 0
    newest = _latest_workout_subquery(friend_ids)
    # Rank lightweight latest-session headers first, then hydrate full movements/sets only for
    # the returned slice instead of every friend's latest workout.
    candidates = list(
        db.execute(
            select(TrainingWorkout.id, User, ProfileSharing)
            .join(newest, newest.c.id == TrainingWorkout.id)
            .join(User, User.id == TrainingWorkout.user_id)
            .join(ProfileSharing, ProfileSharing.user_id == TrainingWorkout.user_id)
            .where(newest.c.position == 1)
            .order_by(
                TrainingWorkout.workout_date.desc(),
                TrainingWorkout.created_at.desc(),
                TrainingWorkout.id.desc(),
            )
        ).all()
    )

    def live_since(row: tuple[str, User, ProfileSharing]) -> float:
        current = presence.get(row[1].id)
        return -current.workout.started_at.timestamp() if current and current.workout else 0

    # Friends working out now come first, most recently started first; the rest stay newest first.
    candidates.sort(key=live_since)
    selected = candidates[:limit]
    selected_ids = workout_order.in_order(
        db, [workout_id for workout_id, _, _ in selected], TrainingWorkout.is_sample.is_(False)
    )
    hydrated = (
        {
            workout.id: workout
            for workout in db.scalars(
                select(TrainingWorkout)
                .where(TrainingWorkout.id.in_(selected_ids))
                .options(*workout_options())
            )
        }
        if selected_ids
        else {}
    )
    rows = [
        (hydrated[workout_id], member, sharing)
        for workout_id, (_, member, sharing) in zip(selected_ids, selected, strict=True)
        if workout_id in hydrated
    ]
    reactions = reaction_summaries(db, user.id, [workout.id for workout, _, _ in rows])
    with_trained_with(db, user, [workout for workout, _, _ in rows])
    return FriendFeedRead(
        friends=friends,
        with_sessions=len(candidates),
        items=[
            FriendFeedItem(
                friend=FeedFriend(
                    id=member.id,
                    display_name=member.display_name,
                    profile_photo_url=photo_url(member),
                    profile_border=worn_border(member),
                    presence=presence.get(member.id),
                ),
                workout=shared_workout(workout, sharing),
                reactions=reactions[workout.id],
            )
            for workout, member, sharing in rows
        ],
    )


@sharing_router.get("/timeline", response_model=TimelineRead)
def workout_timeline(
    request: Request,
    response: Response,
    user: CurrentUser,
    db: Db,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=MAX_WORKOUT_PAGE)] = 10,
) -> Response:
    """Social's feed: every shared workout by you and your friends, newest first."""
    return shared_read(
        request,
        response,
        db,
        user,
        lambda: one_moment(db, lambda: workout_timeline_data(user, db, offset, limit)),
    )


def workout_timeline_data(
    user: User,
    db: Session,
    offset: int,
    limit: int,
) -> TimelineRead:
    require_sharing(db, user)
    rows = db.execute(
        select(TrainingWorkout.id, User)
        .join(User, User.id == TrainingWorkout.user_id)
        .where(
            or_(
                TrainingWorkout.user_id == user.id,
                TrainingWorkout.user_id.in_(shared_friend_ids(db, user.id)),
            ),
            TrainingWorkout.is_sample.is_(False),
        )
        .order_by(*workout_order.LAST_SAVED_FIRST)
        .offset(offset)
        # One more than the page, to know whether another page follows.
        .limit(limit + 1)
    ).all()
    has_more = len(rows) > limit
    members = {member.id: member for _, member in rows[:limit]}
    workout_ids = workout_order.in_order(
        db, [workout_id for workout_id, _ in rows[:limit]], TrainingWorkout.is_sample.is_(False)
    )
    rows = [(workout, members[workout.user_id]) for workout in workouts_by_id(db, workout_ids)]
    sharings = {
        sharing.user_id: sharing
        for sharing in db.scalars(
            select(ProfileSharing).where(
                ProfileSharing.user_id.in_({member.id for _, member in rows})
            )
        )
    }
    reactions = reaction_summaries(db, user.id, workout_ids)
    with_trained_with(db, user, [workout for workout, _ in rows])
    records = (
        dict(
            db.execute(
                select(PersonalRecord.workout_id, func.count(func.distinct(PersonalRecord.set_id)))
                .where(
                    PersonalRecord.workout_id.in_(workout_ids),
                    PersonalRecord.record_type.in_(COUNTED_RECORD_TYPES),
                )
                .group_by(PersonalRecord.workout_id)
            ).all()
        )
        if workout_ids
        else {}
    )
    return TimelineRead(
        has_more=has_more,
        items=[
            TimelineItem(
                member=TimelineMember(
                    id=member.id,
                    display_name=member.display_name,
                    profile_photo_url=photo_url(member),
                    profile_border=worn_border(member),
                    is_you=member.id == user.id,
                ),
                workout=shared_workout(
                    workout, sharings.get(member.id) or sharing_choices(db, member.id)
                ),
                reactions=reactions[workout.id],
                record_count=records.get(workout.id, 0),
            )
            for workout, member in rows
        ],
    )


def reactable_workout(db: Session, user: User, workout_id: str) -> TrainingWorkout:
    """Another member's real workout that ``user`` is allowed to see."""
    workout = db.get(TrainingWorkout, workout_id)
    if workout is None or workout.is_sample or workout.user_id in (None, user.id):
        raise api_error(404, "workout_not_found", "That workout is not shared with you.")
    viewable_member(db, user, workout.user_id)
    return workout


class ReactionPerson(BaseModel):
    """Someone who reacted. Reactors can include non-friends, so no live presence."""

    id: str
    display_name: str
    profile_photo_url: str | None
    profile_border: str | None = None
    reaction: Reaction


class ReactionPeoplePage(BaseModel):
    items: list[ReactionPerson]
    total: int
    next_offset: int | None


@sharing_router.get("/workouts/{workout_id}/reactions", response_model=ReactionPeoplePage)
def workout_reaction_people(
    workout_id: str, user: CurrentUser, db: Db, offset: int = Query(0, ge=0)
) -> ReactionPeoplePage:
    from .comments import discussion_workout

    workout = discussion_workout(db, user, workout_id)
    visible = (
        WorkoutReaction.workout_id == workout.id,
        User.disabled_at.is_(None),
        User.id.not_in(blocked_member_ids(db, user.id)),
    )
    total = (
        db.scalar(
            select(func.count())
            .select_from(WorkoutReaction)
            .join(User, User.id == WorkoutReaction.user_id)
            .where(*visible)
        )
        or 0
    )
    rows = db.execute(
        select(WorkoutReaction, User)
        .join(User, User.id == WorkoutReaction.user_id)
        .where(*visible)
        .order_by(WorkoutReaction.created_at.desc(), User.id)
        .offset(offset)
        .limit(30)
    ).all()
    return ReactionPeoplePage(
        items=[
            ReactionPerson(
                id=member.id,
                display_name=member.display_name,
                profile_photo_url=photo_url(member),
                profile_border=worn_border(member),
                reaction=reaction.reaction,
            )
            for reaction, member in rows
        ],
        total=total,
        next_offset=offset + len(rows) if offset + len(rows) < total else None,
    )


@sharing_router.put("/workouts/{workout_id}/reaction", response_model=WorkoutReactions)
def react_to_workout(
    workout_id: str, payload: ReactionChoice, user: CurrentUser, db: Db
) -> WorkoutReactions:
    workout = reactable_workout(db, user, workout_id)
    reaction = db.get(WorkoutReaction, (workout.id, user.id))
    if reaction is None:
        db.add(WorkoutReaction(workout_id=workout.id, user_id=user.id, reaction=payload.reaction))
    elif reaction.reaction != payload.reaction:
        # A changed reaction is new to the owner again.
        reaction.reaction = payload.reaction
        reaction.created_at = utc_now()
        reaction.notification_seen = False
    friend_activity.mark(db, workout.user_id)
    try:
        db.commit()
        hub.notifications_changed(workout.user_id)
    except IntegrityError:
        # Another tab reacted first; that reaction stands.
        db.rollback()
    return reaction_summaries(db, user.id, [workout.id])[workout.id]


@sharing_router.delete("/workouts/{workout_id}/reaction", response_model=WorkoutReactions)
def remove_workout_reaction(workout_id: str, user: CurrentUser, db: Db) -> WorkoutReactions:
    workout = reactable_workout(db, user, workout_id)
    db.execute(
        delete(WorkoutReaction).where(
            WorkoutReaction.workout_id == workout.id, WorkoutReaction.user_id == user.id
        )
    )
    friend_activity.mark(db, workout.user_id)
    db.commit()
    hub.notifications_changed(workout.user_id)
    return reaction_summaries(db, user.id, [workout.id])[workout.id]


def connection(member: User, since: datetime) -> ConnectionRead:
    return ConnectionRead(
        id=member.id,
        display_name=member.display_name,
        profile_photo_url=photo_url(member),
        profile_border=worn_border(member),
        since=as_utc(since),
    )


def friend_requests(db: Session, user: User) -> list[tuple[User, Friendship]]:
    """Requests involving the account, newest first, from members who are still reachable."""
    other_id = other_member(user.id)
    return [
        (member, friendship)
        for member, friendship in db.execute(
            select(User, Friendship)
            .join(Friendship, User.id == other_id)
            .where(
                involves(user.id),
                Friendship.status == PENDING,
                User.disabled_at.is_(None),
                User.id.not_in(blocked_member_ids(db, user.id)),
            )
            .order_by(Friendship.created_at.desc())
        )
    ]


def training_dates(db: Session, user_ids: list[str]) -> dict[str, list[date]]:
    if not user_ids:
        return {}
    cutoff = member_today() - timedelta(days=ACTIVITY_DAYS - 1)
    dates: dict[str, list[date]] = {user_id: [] for user_id in user_ids}
    for user_id, day in db.execute(
        select(TrainingWorkout.user_id, TrainingWorkout.workout_date)
        .where(
            TrainingWorkout.user_id.in_(user_ids),
            TrainingWorkout.is_sample.is_(False),
            TrainingWorkout.workout_date >= cutoff,
        )
        .distinct()
        .order_by(TrainingWorkout.workout_date)
    ):
        dates[user_id].append(day)
    return dates


def blocked_connections(db: Session, user: User) -> list[ConnectionRead]:
    return [
        ConnectionRead(
            id=member.id,
            display_name=member.display_name,
            profile_photo_url=None,
            since=as_utc(block.created_at),
        )
        for member, block in db.execute(
            select(User, ProfileBlock)
            .join(ProfileBlock, ProfileBlock.blocked_id == User.id)
            .where(ProfileBlock.blocker_id == user.id)
            .order_by(ProfileBlock.created_at.desc())
        )
    ]


@sharing_router.get("/friends", response_model=FriendsRead)
def list_friends(request: Request, response: Response, user: CurrentUser, db: Db) -> Response:
    """Social's Friends and Find tabs: friends by latest activity, requests and blocks."""
    return read_with_presence(
        request,
        response,
        db,
        user,
        lambda presence: one_moment(db, lambda: friends_data(user, db, presence=presence)),
    )


def friends_data(user: User, db: Session, *, presence: PresenceSnapshot) -> FriendsRead:
    if sharing_choices(db, user.id).visibility == PRIVATE:
        return FriendsRead(locked=True, blocked=blocked_connections(db, user))
    friendships = friendships_of(db, user.id)
    members = list(db.scalars(select(User).where(User.id.in_(shared_friend_ids(db, user.id)))))
    ids = [member.id for member in members]
    latest = {
        workout.user_id: (workout, sharing) for workout, _, sharing in latest_workouts(db, ids)
    }
    reactions = reaction_summaries(db, user.id, [workout.id for workout, _ in latest.values()])
    with_trained_with(db, user, [workout for workout, _ in latest.values()])
    stats = workout_stats(db, ids)
    dates = training_dates(db, ids)
    friends = []
    for member in members:
        newest = latest.get(member.id)
        friends.append(
            FriendActivity(
                **connection(member, friends_since(friendships[member.id])).model_dump(),
                latest=(
                    FriendLatest(
                        workout=shared_workout(newest[0], newest[1]),
                        reactions=reactions[newest[0].id],
                    )
                    if newest
                    else None
                ),
                recent_workout_count=stats[member.id].recent_workouts,
                recent_strength_workout_count=stats[member.id].recent_strength_workouts,
                training_dates=dates[member.id],
                presence=presence.get(member.id),
            )
        )
    # Most recent activity first; friends without a session come last, by name.
    friends.sort(key=lambda item: item.display_name.casefold())
    friends.sort(
        key=lambda item: item.latest.workout.workout_date if item.latest else date.min,
        reverse=True,
    )
    requests = friend_requests(db, user)
    return FriendsRead(
        friends=friends,
        requests=[
            connection(member, friendship.created_at)
            for member, friendship in requests
            if friendship.requested_by_id != user.id
        ],
        sent=[
            connection(member, friendship.created_at)
            for member, friendship in requests
            if friendship.requested_by_id == user.id
        ],
        blocked=blocked_connections(db, user),
    )


@sharing_router.get("/notifications", response_model=NotificationsRead)
def friend_notifications(
    request: Request, response: Response, user: CurrentUser, db: Db
) -> Response:
    return shared_read(request, response, db, user, lambda: friend_notifications_data(user, db))


def friend_notifications_data(user: User, db: Session) -> NotificationsRead:
    from .comments import comment_notices

    blocked = blocked_member_ids(db, user.id)
    requests = [
        FriendNotice(
            **connection(member, friendship.created_at).model_dump(),
            is_read=friendship.notification_seen,
        )
        for member, friendship in friend_requests(db, user)
        if friendship.requested_by_id != user.id
    ]
    other_id = other_member(user.id)
    accepted = [
        FriendNotice(
            **connection(member, friends_since(friendship)).model_dump(),
            is_read=friendship.notification_seen,
        )
        for member, friendship in db.execute(
            select(User, Friendship)
            .join(Friendship, User.id == other_id)
            .where(
                involves(user.id),
                Friendship.status == ACCEPTED,
                Friendship.requested_by_id == user.id,
                User.disabled_at.is_(None),
                User.id.not_in(blocked),
            )
            .order_by(Friendship.accepted_at.desc())
            .limit(MAX_REACTION_NOTICES)
        )
    ]
    reactions = db.execute(
        select(WorkoutReaction, User, TrainingWorkout.name)
        .join(User, User.id == WorkoutReaction.user_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutReaction.workout_id)
        .where(
            TrainingWorkout.user_id == user.id,
            User.disabled_at.is_(None),
            User.id.not_in(blocked),
        )
        .order_by(WorkoutReaction.created_at.desc())
        .limit(MAX_REACTION_NOTICES)
    ).all()
    return NotificationsRead(
        requests=requests,
        accepted=accepted,
        comments=comment_notices(db, user),
        reactions=[
            ReactionNotice(
                id=member.id,
                display_name=member.display_name,
                profile_photo_url=photo_url(member),
                profile_border=worn_border(member),
                since=as_utc(reaction.created_at),
                workout_id=reaction.workout_id,
                workout_name=workout_name,
                reaction=reaction.reaction,
                is_read=reaction.notification_seen,
            )
            for reaction, member, workout_name in reactions
        ],
    )


class NotificationReadReference(BaseModel):
    kind: Literal["request", "accepted", "reaction", "comment"]
    id: str
    since: datetime
    workout_id: str | None = None


class NotificationsSeen(BaseModel):
    items: list[NotificationReadReference]


def notice_matches(friendship: Friendship | None, user_id: str, kind: str, since: datetime) -> bool:
    """Whether the friendship still is the request or acceptance the client saw."""
    if friendship is None:
        return False
    if kind == "request":
        return (
            friendship.status == PENDING
            and friendship.requested_by_id != user_id
            and as_utc(friendship.created_at) == as_utc(since)
        )
    return (
        friendship.status == ACCEPTED
        and friendship.requested_by_id == user_id
        and friends_since(friendship) == as_utc(since)
    )


@sharing_router.post("/notifications/read", status_code=204)
def mark_notifications_read(payload: NotificationsSeen, user: CurrentUser, db: Db) -> None:
    """Mark the displayed events read; newer events and other accounts stay unread."""
    friendships = friendships_of(db, user.id)
    workout_ids = {item.workout_id for item in payload.items if item.kind == "reaction"}
    reactions = {
        (reaction.workout_id, reaction.user_id): reaction
        for reaction in db.scalars(
            select(WorkoutReaction)
            .join(TrainingWorkout, TrainingWorkout.id == WorkoutReaction.workout_id)
            .where(TrainingWorkout.user_id == user.id, WorkoutReaction.workout_id.in_(workout_ids))
        )
    }
    comment_notice_ids = {item.id for item in payload.items if item.kind == "comment"}
    comment_notices_by_id = (
        {
            notice.id: notice
            for notice in db.scalars(
                select(CommentNotification).where(
                    CommentNotification.id.in_(comment_notice_ids),
                    CommentNotification.recipient_id == user.id,
                )
            )
        }
        if comment_notice_ids
        else {}
    )
    for item in payload.items:
        if item.kind == "comment":
            notice = comment_notices_by_id.get(item.id)
            if notice and as_utc(notice.created_at) == as_utc(item.since):
                notice.is_read = True
        elif item.kind == "reaction":
            reaction = reactions.get((item.workout_id, item.id))
            if reaction is not None and as_utc(reaction.created_at) == as_utc(item.since):
                reaction.notification_seen = True
        else:
            friendship = friendships.get(item.id)
            if notice_matches(friendship, user.id, item.kind, item.since):
                friendship.notification_seen = True
    changed = any(db.is_modified(row) for row in db.dirty)
    db.commit()
    if changed:
        hub.notifications_changed(user.id)


class NotificationDismiss(BaseModel):
    since: datetime


@sharing_router.post("/reactions/{workout_id}/{user_id}/dismiss", status_code=204)
def dismiss_reaction_notification(
    workout_id: str, user_id: str, payload: NotificationDismiss, user: CurrentUser, db: Db
) -> None:
    reaction = db.get(WorkoutReaction, (workout_id, user_id))
    workout = db.get(TrainingWorkout, workout_id)
    # Match the reaction the client saw, so a newer reaction from the same member stays unread.
    if (
        reaction is not None
        and workout is not None
        and workout.user_id == user.id
        and as_utc(reaction.created_at) == as_utc(payload.since)
    ):
        reaction.notification_seen = True
        db.commit()
        hub.notifications_changed(user.id)


@sharing_router.post("/notifications/{user_id}/dismiss", status_code=204)
def dismiss_friend_notification(
    user_id: str, payload: NotificationDismiss, user: CurrentUser, db: Db
) -> None:
    friendship = find_friendship(db, user.id, user_id)
    # Match the acceptance the client saw so a later friendship cannot be dismissed by a stale tab.
    if notice_matches(friendship, user.id, "accepted", payload.since):
        friendship.notification_seen = True
        db.commit()
        hub.notifications_changed(user.id)


@sharing_router.post("/blocks/{user_id}", status_code=204)
def block_member(user_id: str, user: CurrentUser, db: Db) -> None:
    if user_id == user.id:
        raise api_error(422, "cannot_block_yourself", "You cannot block yourself.")
    member = db.get(User, user_id)
    if member is None:
        raise api_error(404, "profile_not_found", "That account was not found.")
    if db.get(ProfileBlock, (user.id, user_id)) is None:
        db.add(ProfileBlock(blocker_id=user.id, blocked_id=user_id))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
    db.execute(delete(Friendship).where(*friendship_key(user.id, user_id)))
    # Reactions and their notifications between these two accounts disappear together.
    db.execute(
        delete(WorkoutReaction).where(
            or_(
                and_(
                    WorkoutReaction.user_id == user_id,
                    WorkoutReaction.workout_id.in_(
                        select(TrainingWorkout.id).where(TrainingWorkout.user_id == user.id)
                    ),
                ),
                and_(
                    WorkoutReaction.user_id == user.id,
                    WorkoutReaction.workout_id.in_(
                        select(TrainingWorkout.id).where(TrainingWorkout.user_id == user_id)
                    ),
                ),
            )
        )
    )
    trained = partner_relationship_changed(db, user.id, user_id)
    # Their friendship and reactions on each other's workouts are gone.
    friend_activity.mark(db, user.id, user_id)
    db.commit()
    hub.notifications_changed(user.id, user_id)
    hub.train_together_changed(*trained)


@sharing_router.delete("/blocks/{user_id}", status_code=204)
def unblock_member(user_id: str, user: CurrentUser, db: Db) -> None:
    db.execute(
        delete(ProfileBlock).where(
            ProfileBlock.blocker_id == user.id, ProfileBlock.blocked_id == user_id
        )
    )
    partner_relationship_changed(db, user.id)
    friend_activity.mark(db, user.id, user_id, audience=friend_activity.OWN)
    db.commit()
    hub.notifications_changed(user.id, user_id)

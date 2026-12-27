"""Registration, sign-in, profile management, and account deletion."""

from __future__ import annotations

import hmac
import itertools
import re
import shutil
import threading
from datetime import date, datetime
from functools import partial
from typing import Annotated, Literal

from anyio import from_thread
from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import presence
from .account_limits import load_account_limits
from .auth import (
    ACCOUNT_LOGIN_MAX_FAILURES,
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
    AppSettings,
    AuthContextDependency,
    CurrentUser,
    LoginThrottle,
    as_utc,
    burn_password_check,
    can_upload_videos,
    clear_session_cookie,
    client_ip,
    create_user_session,
    get_auth_context,
    get_login_throttle,
    hash_password,
    hash_token,
    password_needs_rehash,
    session_token,
    set_session_cookie,
    too_many_attempts,
    utc_now,
    verify_password,
)
from .client_versions import (
    CLIENT_VERSION_HEADER,
    NATIVE_CLIENT_HEADER,
    normalized_native_client,
    normalized_version,
)
from .config import Settings
from .database import get_db
from .errors import api_error
from .expo_push import remove_account_tokens, remove_session_tokens
from .member_day import member_today
from .models import (
    AccountBackup,
    ActiveWorkoutReminder,
    ActiveWorkoutSync,
    AppSetting,
    BodyMeasurement,
    BodyWeightGoal,
    CardioSession,
    Clip,
    Exercise,
    ExerciseMuscleContribution,
    ExpoPushToken,
    Friendship,
    ImportBatch,
    LiveWorkout,
    MachinePhoto,
    PersonalRecord,
    ProfileBadgeUnlock,
    ProfileBlock,
    ProfileBorderUnlock,
    ProfileChallengeRun,
    ProfileSharing,
    PushSubscription,
    SupersetGroup,
    Timestamp,
    TrainingWorkout,
    User,
    UserSession,
    UserSetting,
    WorkoutMovement,
    WorkoutPhoto,
    WorkoutSession,
    WorkoutSet,
    WorkoutType,
    YouTubeConnection,
    YouTubeOAuthState,
    movement_machine_photos,
)
from .photo_storage import (
    PhotoValidationError,
    delete_machine_photo_files,
    delete_profile_photo_file,
    profile_photo_path,
    store_profile_photo,
)
from .photo_variants import small_profile_copy
from .profile_badges import (
    BadgesRead,
    PinnedBadge,
    badges_for,
    pin_badges,
    pinned_badges,
    start_challenge,
    stop_challenge,
)
from .profile_borders import (
    BordersRead,
    borders_for,
    can_wear,
    find_border,
    worn_border,
    worn_border_name,
)
from .profile_collection import (
    CollectionProgressRead,
    ProfileCollectionRead,
    collection_for,
    collection_progress,
    progress_range,
)
from .profile_history_cache import read_border_history
from .profile_sex import Sex, known_sex
from .profile_unlocks import (
    UnlocksRead,
    UnlocksSeen,
    first_celebration_day,
    mark_seen,
    new_unlocks,
)
from .read_cache import conditional_read
from .server_settings import load_runtime_settings
from .session_events import session_events
from .storage import remove_session_files
from .tracker import (
    bump_workout_cache_revision,
    report_workout_revision,
    seed_default_exercises,
    sync_all_workout_cardio_sessions,
)
from .tracker_seed import seed_sample_body_measurements, seed_sample_workouts
from .training_metrics import rebuild_personal_records
from .workout_photos import workout_photo_files
from .youtube_connections import YouTubeConnectionError, decrypt_credentials, revoke_credentials

DbDependency = Annotated[Session, Depends(get_db)]
Throttle = Annotated[LoginThrottle, Depends(get_login_throttle)]
USERNAME_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{2,31}")
MAX_USERNAME_LENGTH = 32
# Sign-up checks one address may make within the sign-in throttle's window. Each reveals whether
# a name is in use, so there are enough for a few people signing up behind one address, typing
# with pauses, and too few to collect usernames.
MAX_SIGNUP_CHECKS_PER_ADDRESS = 60
REGISTRATION_LOCK = threading.Lock()

# Every table that carries its own user_id. Rows with a NULL user_id predate accounts and are
# claimed by the first account ever created.
LEGACY_OWNED_MODELS = (
    ImportBatch,
    WorkoutSession,
    PushSubscription,
    ActiveWorkoutReminder,
    BodyMeasurement,
    BodyWeightGoal,
    Exercise,
    MachinePhoto,
    TrainingWorkout,
    PersonalRecord,
    CardioSession,
)


class UsernameTakenError(Exception):
    pass


class DisplayNameTakenError(Exception):
    pass


def comparable_display_name(name: str) -> str:
    """A display name as uniqueness and Forgot username compare it, ignoring case and spacing."""
    return " ".join(name.split()).casefold()


def display_name_in_use(db: Session, name: str, *, except_user_id: str | None = None) -> bool:
    """Whether another account already goes by this name.

    Names must be unique so Forgot username can find the one account a name belongs to. Accounts
    that shared a name before this rule keep it until one of them changes it.
    """
    wanted = comparable_display_name(name)
    query = select(User.display_name)
    if except_user_id is not None:
        query = query.where(User.id != except_user_id)
    return any(comparable_display_name(existing) == wanted for existing in db.scalars(query))


def display_name_taken():
    return api_error(409, "display_name_taken", "Another account already uses that name.")


def free_username(db: Session, wanted: str) -> str:
    """``wanted``, or its first free variation: sam.sample2, sam.sample3 and so on.

    A name that already ends in a number gets a dot first, as in sam90.2.
    """
    separator = "." if wanted[-1].isdigit() else ""

    def variation(number: int) -> str:
        if number == 1:
            return wanted
        ending = f"{separator}{number}"
        return wanted[: MAX_USERNAME_LENGTH - len(ending)] + ending

    for first in itertools.count(1, 50):
        options = [variation(number) for number in range(first, first + 50)]
        taken = {
            name.lower()
            for name in db.scalars(select(User.username).where(User.username.in_(options)))
        }
        for option in options:
            if option not in taken:
                return option


def normalize_username(value: str) -> str:
    username = value.strip()
    if not USERNAME_PATTERN.fullmatch(username):
        raise ValueError(
            "Use 3-32 letters, numbers, dots, underscores or hyphens, "
            "starting with a letter or number."
        )
    return username.lower()


def _clean_display_name(value: object) -> object:
    return " ".join(value.split()) if isinstance(value, str) else value


class RegisterRequest(BaseModel):
    username: str
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)
    display_name: str = Field(min_length=1, max_length=80)
    invite_code: str | None = Field(default=None, max_length=200)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        return normalize_username(value)

    @field_validator("display_name", mode="before")
    @classmethod
    def clean_display_name(cls, value: object) -> object:
        return _clean_display_name(value)


class SignupCheckRequest(BaseModel):
    """What a sign-up form wants checked before it goes on. Leave out what is not known yet."""

    invite_code: str | None = Field(default=None, max_length=200)
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    username: str | None = None

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str | None) -> str | None:
        return None if value is None else normalize_username(value)

    @field_validator("display_name", mode="before")
    @classmethod
    def clean_display_name(cls, value: object) -> object:
        return _clean_display_name(value)


class SignupCheckRead(BaseModel):
    # None for a name that was not asked about.
    display_name_available: bool | None = None
    username_available: bool | None = None
    # The username asked about when it is free, or else a free one like it.
    username_suggestion: str | None = None


class LoginRequest(BaseModel):
    username: str = Field(max_length=320)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    # The native app asks for "token": the session comes back in the response body for it to
    # send as a bearer header, and no cookie is set. Browsers omit it and keep the cookie.
    session: Literal["cookie", "token"] = "cookie"


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    # Older apps send it from Edit profile. Only an administrator can change a username, so only
    # the account's current one is accepted here.
    username: str | None = None
    # Accepted once: after that only an administrator can change it.
    sex: Sex | None = None

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str | None) -> str | None:
        return None if value is None else normalize_username(value)

    @field_validator("display_name", mode="before")
    @classmethod
    def clean_display_name(cls, value: object) -> object:
        return _clean_display_name(value)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    new_password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)


class AccountDelete(BaseModel):
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)


class AuthConfigRead(BaseModel):
    registration_open: bool
    invite_code_required: bool


class FriendInviteRead(BaseModel):
    invite_code: str | None


class UserRead(BaseModel):
    id: str
    username: str
    display_name: str
    is_admin: bool
    can_upload_videos: bool
    created_at: datetime
    # True after an admin reset: the app asks for a new password before anything else.
    must_change_password: bool = False
    # Versioned by the stored file's name, so a new photo never shows a cached old one.
    profile_photo_url: str | None = None
    sex: Sex | None = None
    # The earned border worn around the photo, and its name; see profile_borders.
    profile_border: str | None = None
    profile_border_name: str | None = None
    # Earned badges pinned under the name, in order; see profile_badges.
    profile_badges: list[PinnedBadge] = []


class BorderChoice(BaseModel):
    # None goes back to the plain photo.
    border: str | None = Field(default=None, max_length=40)


class LoginRead(UserRead):
    # Only when the sign-in asked for a token (the native app); browsers get a cookie instead.
    session_token: str | None = None


def user_to_read(db: Session, user: User, settings: Settings) -> UserRead:
    video_uploads = load_runtime_settings(db, settings).video_uploads
    return UserRead(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        is_admin=user.is_admin,
        can_upload_videos=can_upload_videos(user, video_uploads),
        created_at=as_utc(user.created_at),
        must_change_password=user.must_change_password,
        profile_photo_url=(
            f"/api/profile/photo?v={user.profile_photo_filename.removesuffix('.webp')}"
            if user.profile_photo_filename
            else None
        ),
        sex=known_sex(user.sex),
        profile_border=worn_border(user),
        profile_border_name=worn_border_name(user),
        profile_badges=pinned_badges(db, [user]).get(user.id, []),
    )


def claim_legacy_data(db: Session, user: User) -> None:
    """Assign every pre-accounts row to ``user`` (no commit; runs in the caller's transaction)."""
    for model in LEGACY_OWNED_MODELS:
        db.execute(update(model).where(model.user_id.is_(None)).values(user_id=user.id))
    for setting in db.scalars(select(AppSetting)).all():
        db.add(UserSetting(user_id=user.id, key=setting.key, value=setting.value))
        db.delete(setting)
    db.flush()


def seed_new_account(db: Session, settings: Settings, user: User) -> None:
    """Give a new account the default exercise catalog and, optionally, sample data (no commit)."""
    seed_default_exercises(db, user.id)
    if settings.seed_sample_data and seed_sample_workouts(db, user.id):
        seed_sample_body_measurements(db, user.id)
        sync_all_workout_cardio_sessions(db, user.id)
        rebuild_personal_records(db, user.id)
        bump_workout_cache_revision(db, user.id)


def create_user(
    db: Session,
    settings: Settings,
    *,
    username: str,
    display_name: str,
    password: str,
    force_admin: bool = False,
) -> UserRead:
    """Create an account. The first account becomes admin and claims all legacy data."""
    username = normalize_username(username)
    password_hash = hash_password(password)
    with REGISTRATION_LOCK:
        first_user = db.scalar(select(func.count(User.id))) == 0
        if db.scalar(select(User.id).where(User.username == username)) is not None:
            raise UsernameTakenError
        if display_name_in_use(db, display_name):
            raise DisplayNameTakenError
        user = User(
            username=username,
            display_name=display_name,
            password_hash=password_hash,
            is_admin=first_user or force_admin,
            celebrations_since=first_celebration_day(),
        )
        db.add(user)
        try:
            db.flush()
            # Only newly created accounts start public. Missing choices on older accounts
            # continue to mean private; never widen an existing member's visibility.
            db.add(ProfileSharing(user_id=user.id, visibility="public"))
            if first_user:
                claim_legacy_data(db, user)
            # A unique starting revision stops one account's cached snapshot from ever being
            # mistaken for another's on a shared browser.
            bump_workout_cache_revision(db, user.id)
            db.flush()
        except IntegrityError as error:
            db.rollback()
            raise UsernameTakenError from error
        seed_new_account(db, settings, user)
        answer = user_to_read(db, user, settings)
        # The only commit, and the last step that can fail: a refused sign-up leaves nothing
        # behind, so the username is still free when it is sent again.
        db.commit()
    return answer


def delete_account(db: Session, settings: Settings, user: User, app_state=None) -> None:
    """Delete a user and everything they own, including files on disk."""
    user_id = user.id
    requested = user.password_reset_requested_at or user.username_reminder_requested_at
    youtube_credentials = None
    youtube_connection = db.get(YouTubeConnection, user_id)
    if youtube_connection:
        try:
            youtube_credentials = decrypt_credentials(settings, youtube_connection)
        except YouTubeConnectionError:
            pass
    # Nobody else saves from here on: a photo added after these lists are read would lose its row
    # below and leave its files behind.
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    profile_photo_filename = db.scalar(
        select(User.profile_photo_filename).where(User.id == user_id)
    )
    photo_files = [
        (row.full_filename, row.thumbnail_filename)
        for row in db.execute(
            select(MachinePhoto.full_filename, MachinePhoto.thumbnail_filename).where(
                MachinePhoto.user_id == user_id
            )
        )
    ] + workout_photo_files(db, WorkoutPhoto.user_id == user_id)
    session_ids = list(
        db.scalars(select(WorkoutSession.id).where(WorkoutSession.user_id == user_id))
    )
    endpoints = list(
        db.scalars(select(PushSubscription.endpoint).where(PushSubscription.user_id == user_id))
    )

    # Train together: leave a session first, so partners are told and it ends properly.
    from .profile_badges import keep_former_buddies
    from .train_together import account_removed, account_rows, notify

    trained = account_removed(db, user_id)
    keep_former_buddies(db, user_id)

    workout_ids = select(TrainingWorkout.id).where(TrainingWorkout.user_id == user_id)
    movement_ids = select(WorkoutMovement.id).where(WorkoutMovement.workout_id.in_(workout_ids))
    exercise_ids = select(Exercise.id).where(Exercise.user_id == user_id)
    video_session_ids = select(WorkoutSession.id).where(WorkoutSession.user_id == user_id)
    # Explicit, ordered deletes keep this correct even where SQLite foreign keys are not enforced.
    statements = (
        *account_rows(user_id),
        delete(PersonalRecord).where(PersonalRecord.user_id == user_id),
        delete(CardioSession).where(CardioSession.user_id == user_id),
        delete(movement_machine_photos).where(
            movement_machine_photos.c.movement_id.in_(movement_ids)
        ),
        delete(WorkoutSet).where(WorkoutSet.movement_id.in_(movement_ids)),
        delete(WorkoutMovement).where(WorkoutMovement.workout_id.in_(workout_ids)),
        delete(SupersetGroup).where(SupersetGroup.workout_id.in_(workout_ids)),
        delete(WorkoutPhoto).where(WorkoutPhoto.user_id == user_id),
        delete(TrainingWorkout).where(TrainingWorkout.user_id == user_id),
        delete(WorkoutType).where(WorkoutType.user_id == user_id),
        delete(MachinePhoto).where(MachinePhoto.user_id == user_id),
        delete(ExerciseMuscleContribution).where(
            ExerciseMuscleContribution.exercise_id.in_(exercise_ids)
        ),
        delete(Exercise).where(Exercise.user_id == user_id),
        delete(Timestamp).where(Timestamp.session_id.in_(video_session_ids)),
        delete(Clip).where(Clip.session_id.in_(video_session_ids)),
        delete(WorkoutSession).where(WorkoutSession.user_id == user_id),
        delete(ImportBatch).where(ImportBatch.user_id == user_id),
        delete(BodyMeasurement).where(BodyMeasurement.user_id == user_id),
        delete(BodyWeightGoal).where(BodyWeightGoal.user_id == user_id),
        delete(ActiveWorkoutReminder).where(ActiveWorkoutReminder.user_id == user_id),
        delete(LiveWorkout).where(LiveWorkout.user_id == user_id),
        delete(ActiveWorkoutSync).where(ActiveWorkoutSync.user_id == user_id),
        delete(PushSubscription).where(PushSubscription.user_id == user_id),
        delete(ExpoPushToken).where(ExpoPushToken.user_id == user_id),
        delete(UserSetting).where(UserSetting.user_id == user_id),
        delete(ProfileBorderUnlock).where(ProfileBorderUnlock.user_id == user_id),
        delete(ProfileBadgeUnlock).where(ProfileBadgeUnlock.user_id == user_id),
        delete(ProfileChallengeRun).where(ProfileChallengeRun.user_id == user_id),
        delete(ProfileSharing).where(ProfileSharing.user_id == user_id),
        delete(Friendship).where(
            (Friendship.member_a_id == user_id) | (Friendship.member_b_id == user_id)
        ),
        delete(ProfileBlock).where(
            (ProfileBlock.blocker_id == user_id) | (ProfileBlock.blocked_id == user_id)
        ),
        delete(YouTubeOAuthState).where(YouTubeOAuthState.user_id == user_id),
        delete(YouTubeConnection).where(YouTubeConnection.user_id == user_id),
        delete(UserSession).where(UserSession.user_id == user_id),
        delete(AccountBackup).where(AccountBackup.user_id == user_id),
        delete(User).where(User.id == user_id),
    )
    for statement in statements:
        db.execute(statement)
    db.commit()
    notify(trained)
    session_events.changed(user_id)
    if requested:
        presence.hub.admin_requests_changed()

    for full_filename, thumbnail_filename in photo_files:
        delete_machine_photo_files(settings, full_filename, thumbnail_filename)
    delete_profile_photo_file(settings, profile_photo_filename)
    for session_id in session_ids:
        remove_session_files(session_id, settings)
    shutil.rmtree(settings.account_backups_dir / user_id, ignore_errors=True)
    rest_timers = getattr(app_state, "rest_timer_notifications", None)
    if rest_timers is not None:
        for endpoint in endpoints:
            rest_timers.cancel_endpoint(endpoint)
    # Last, as it waits for Google: the account's files are gone by then.
    if youtube_credentials:
        revoke_credentials(youtube_credentials)


def browser_bootstrap_allowed(settings: Settings) -> bool:
    """Whether the first account may be created from the browser.

    The first account becomes admin and claims all pre-accounts data, so on a server that is
    reachable before its owner signs up it must not go to whoever arrives first. Without an
    invite code, the first account can only be created with the admin CLI.
    """
    return settings.registration_invite_code is not None


def no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


auth_router = APIRouter(prefix="/api/auth", tags=["auth"], dependencies=[Depends(no_store)])
profile_router = APIRouter(
    prefix="/api/profile",
    tags=["profile"],
    # Authenticates every route; the routes that take CurrentUser also refuse an account that
    # must choose a new password first, which the password change itself has to allow.
    dependencies=[Depends(no_store), Depends(get_auth_context)],
)


@auth_router.get("/config", response_model=AuthConfigRead)
def auth_config(db: DbDependency, settings: AppSettings) -> AuthConfigRead:
    has_users = db.scalar(select(func.count(User.id))) > 0
    return AuthConfigRead(
        registration_open=(
            load_runtime_settings(db, settings).allow_registration
            if has_users
            else browser_bootstrap_allowed(settings)
        ),
        invite_code_required=settings.registration_invite_code is not None,
    )


@auth_router.get("/friend-invite", response_model=FriendInviteRead)
def friend_invite(user: CurrentUser, db: DbDependency, settings: AppSettings) -> FriendInviteRead:
    """Let signed-in members include the registration code in their friend QR links."""
    return FriendInviteRead(
        invite_code=(
            settings.registration_invite_code
            if load_runtime_settings(db, settings).allow_registration
            else None
        )
    )


def require_registration_access(
    invite_code: str | None,
    request: Request,
    db: Session,
    settings: Settings,
    throttle: LoginThrottle,
) -> None:
    """Refuse unless sign-up is open and the invite code, when the server has one, is right.

    Wrong codes count towards one allowance per address wherever they are tried.
    """
    has_users = db.scalar(select(func.count(User.id))) > 0
    if not has_users and not browser_bootstrap_allowed(settings):
        raise api_error(
            403,
            "setup_required",
            "This server is not set up yet. Set GYM_REGISTRATION_INVITE_CODE, or create the "
            "first account with `python -m app.manage create-user`.",
        )
    if has_users and not load_runtime_settings(db, settings).allow_registration:
        raise api_error(403, "registration_closed", "Registration is closed.")
    expected = settings.registration_invite_code
    if expected is not None:
        ip_key = f"ip:{client_ip(request)}"
        if throttle.is_blocked(ip_key):
            raise too_many_attempts()
        supplied = (invite_code or "").encode("utf-8")
        if not hmac.compare_digest(supplied, expected.encode("utf-8")):
            throttle.record_failure(ip_key)
            raise api_error(403, "invalid_invite_code", "That invite code is not valid.")


@auth_router.post("/signup-check", response_model=SignupCheckRead)
def signup_check(
    payload: SignupCheckRequest,
    request: Request,
    db: DbDependency,
    settings: AppSettings,
    throttle: Throttle,
) -> SignupCheckRead:
    """Tell a sign-up form about its invite code and names before the account is created.

    Nothing is reserved and the invite code is not used up: ``register`` still decides. Whether
    a name is in use is only answered to someone with a valid invite code, and only so often.
    """
    require_registration_access(payload.invite_code, request, db, settings, throttle)
    if not throttle.allow(f"signup-check:ip:{client_ip(request)}", MAX_SIGNUP_CHECKS_PER_ADDRESS):
        # Unlike too_many_attempts, the invite code was right and registering still works.
        raise api_error(429, "too_many_checks", "Too many checks. Try again later.")
    answer = SignupCheckRead()
    if payload.display_name is not None:
        answer.display_name_available = not display_name_in_use(db, payload.display_name)
    if payload.username is not None:
        answer.username_suggestion = free_username(db, payload.username)
        answer.username_available = answer.username_suggestion == payload.username
    return answer


@auth_router.post("/register", response_model=UserRead, status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    db: DbDependency,
    settings: AppSettings,
    throttle: Throttle,
) -> UserRead:
    require_registration_access(payload.invite_code, request, db, settings, throttle)
    try:
        return create_user(
            db,
            settings,
            username=payload.username,
            display_name=payload.display_name,
            password=payload.password,
        )
    except UsernameTakenError as error:
        raise api_error(
            409, "username_taken", "An account with that username already exists."
        ) from error
    except DisplayNameTakenError as error:
        raise display_name_taken() from error


@auth_router.post("/login", response_model=LoginRead)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: DbDependency,
    settings: AppSettings,
    throttle: Throttle,
) -> LoginRead:
    username = payload.username.strip().lower()
    ip_key, username_key = f"ip:{client_ip(request)}", f"username:{username}"
    if throttle.is_blocked(ip_key) or throttle.is_blocked(
        username_key, max_failures=ACCOUNT_LOGIN_MAX_FAILURES
    ):
        raise too_many_attempts()
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        burn_password_check(payload.password)  # Equalize timing so unknown usernames look alike.
        valid = False
    else:
        valid = verify_password(payload.password, user.password_hash)
    if not valid or user is None:
        throttle.record_failure(ip_key, username_key)
        raise api_error(401, "invalid_credentials", "Incorrect username or password.")
    throttle.reset(username_key)
    if user.disabled_at is not None:
        # Only reported after a correct password, so it reveals nothing to a guesser.
        raise api_error(
            403, "account_disabled", "This account has been disabled. Contact the server's admin."
        )
    if password_needs_rehash(user.password_hash):
        # Upgrade hashes made with older cost settings; committed with the new session.
        user.password_hash = hash_password(payload.password)
    requested = user.password_reset_requested_at or user.username_reminder_requested_at
    # They remembered it, so an admin no longer needs to reset it; committed with the session.
    user.password_reset_requested_at = None
    # Likewise, they found their username.
    user.username_reminder_requested_at = None
    token = create_user_session(
        db,
        user,
        settings,
        request.headers.get("user-agent"),
        client_version=normalized_version(request.headers.get(CLIENT_VERSION_HEADER)),
        native_client=(
            normalized_native_client(request.headers.get(NATIVE_CLIENT_HEADER))
            if payload.session == "token"
            else None
        ),
    )
    if requested:
        presence.hub.admin_requests_changed()
    report_workout_revision(response, db, user.id)
    read = user_to_read(db, user, settings).model_dump()
    if payload.session == "token":
        return LoginRead(**read, session_token=token)
    set_session_cookie(response, token, settings)
    return LoginRead(**read)


@auth_router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DbDependency, settings: AppSettings) -> None:
    token = session_token(request, settings)
    user_id = (
        db.scalar(
            select(UserSession.user_id)
            .join(User, User.id == UserSession.user_id)
            .where(
                UserSession.token_hash == hash_token(token),
                UserSession.expires_at > utc_now(),
                User.disabled_at.is_(None),
            )
        )
        if token
        else None
    )
    # A stale/replayed cookie cannot end a subsequent sign-in on another device.
    if user_id is not None:
        endpoints = list(
            db.scalars(select(PushSubscription.endpoint).where(PushSubscription.user_id == user_id))
        )
        db.execute(delete(UserSession).where(UserSession.user_id == user_id))
        db.execute(delete(PushSubscription).where(PushSubscription.user_id == user_id))
        remove_account_tokens(db, user_id)
        db.execute(delete(ActiveWorkoutReminder).where(ActiveWorkoutReminder.user_id == user_id))
        db.commit()
        session_events.changed(user_id)
        for endpoint in endpoints:
            request.app.state.rest_timer_notifications.cancel_endpoint(endpoint)
            request.app.state.workout_reminders.cancel(endpoint=endpoint, user_id=user_id)
    clear_session_cookie(response, settings)


@auth_router.post("/logout-session", status_code=204)
def logout_session(
    request: Request, response: Response, db: DbDependency, settings: AppSettings
) -> None:
    """Sign out this browser or native app only; the account's other devices stay signed in.

    The app removes this browser's own push subscription first, while the session is valid.
    """
    token = session_token(request, settings)
    session = (
        db.scalar(select(UserSession).where(UserSession.token_hash == hash_token(token)))
        if token
        else None
    )
    if session is not None:
        user_id = session.user_id
        # The app's push token goes with its sign-in, even if the app could not remove it first.
        remove_session_tokens(db, session.id)
        db.delete(session)
        db.commit()
        session_events.changed(user_id)
    clear_session_cookie(response, settings)


@auth_router.get("/me", response_model=UserRead)
def me(
    context: AuthContextDependency, response: Response, db: DbDependency, settings: AppSettings
) -> UserRead:
    # Uses the auth context directly so it still answers while a new password is required.
    # The app loads its data as soon as it knows who is signed in, so the revision comes with it.
    report_workout_revision(response, db, context.user.id)
    return user_to_read(db, context.user, settings)


@profile_router.patch("", response_model=UserRead)
def update_profile(
    payload: ProfileUpdate, user: CurrentUser, db: DbDependency, settings: AppSettings
) -> UserRead:
    if payload.username is not None and payload.username != user.username:
        raise api_error(409, "username_locked", "Only an administrator can change your username.")
    if payload.display_name is not None:
        # Changing only the case or spacing of your own name is not a clash.
        renamed = comparable_display_name(payload.display_name) != comparable_display_name(
            user.display_name
        )
        if renamed and display_name_in_use(db, payload.display_name, except_user_id=user.id):
            raise display_name_taken()
        user.display_name = payload.display_name
    if payload.sex is not None and payload.sex != user.sex:
        if user.sex is not None:
            raise api_error(
                409, "sex_locked", "Your sex is already set. Ask an administrator to change it."
            )
        user.sex = payload.sex
    db.commit()
    db.refresh(user)
    return user_to_read(db, user, settings)


# The award reads below work everything out from the account's whole history, and record what
# is newly earned as they go. They answer If-None-Match, and repeat from the read cache, while
# nothing they read has changed (read_cache): then there is nothing new to record either.


@profile_router.get("/borders", response_model=BordersRead)
def profile_borders(
    request: Request, response: Response, user: CurrentUser, db: DbDependency
) -> Response:
    today: date = member_today()
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: borders_for(db, user, today, read_border_history(db, user, today)),
    )


@profile_router.get("/collection", response_model=ProfileCollectionRead)
def profile_collection(
    request: Request, response: Response, user: CurrentUser, db: DbDependency
) -> Response:
    return conditional_read(request, response, db, user, lambda: collection_for(db, user))


@profile_router.get("/collection/progress", response_model=CollectionProgressRead)
def profile_collection_progress(
    request: Request,
    response: Response,
    user: CurrentUser,
    db: DbDependency,
    start: str | None = None,
    end: str | None = None,
) -> Response:
    first, last = progress_range(start, end)
    return conditional_read(
        request, response, db, user, lambda: collection_progress(db, user, first, last)
    )


@profile_router.put("/border", response_model=UserRead)
def choose_profile_border(
    payload: BorderChoice, user: CurrentUser, db: DbDependency, settings: AppSettings
) -> UserRead:
    if payload.border is not None:
        if find_border(payload.border) is None:
            raise api_error(404, "border_not_found", "That border is not available.")
        if not can_wear(db, user, payload.border):
            raise api_error(403, "border_locked", "Earn this border before you wear it.")
    user.profile_border = payload.border
    db.commit()
    db.refresh(user)
    return user_to_read(db, user, settings)


class BadgePins(BaseModel):
    badges: list[str] = Field(default_factory=list, max_length=20)


@profile_router.get("/badges", response_model=BadgesRead)
def profile_badges(
    request: Request, response: Response, user: CurrentUser, db: DbDependency
) -> Response:
    today: date = member_today()
    return conditional_read(
        request,
        response,
        db,
        user,
        lambda: badges_for(db, user, today, read_border_history(db, user, today)),
    )


@profile_router.put("/badges/pins", response_model=BadgesRead)
def pin_profile_badges(payload: BadgePins, user: CurrentUser, db: DbDependency) -> BadgesRead:
    return pin_badges(db, user, payload.badges)


@profile_router.get("/unlocks", response_model=UnlocksRead)
def profile_unlocks(
    request: Request, response: Response, user: CurrentUser, db: DbDependency
) -> Response:
    # Marking unlocks seen writes this account's rows, which moves the key.
    return conditional_read(request, response, db, user, lambda: new_unlocks(db, user))


@profile_router.post("/unlocks/seen", status_code=204)
def profile_unlocks_seen(payload: UnlocksSeen, user: CurrentUser, db: DbDependency) -> None:
    if payload.account is not None and payload.account != user.id:
        # Refused rather than quietly dropped, so the app keeps its list for that account.
        raise api_error(
            409, "unlocks_account_mismatch", "These belong to an account that is not signed in."
        )
    mark_seen(db, user, payload)


@profile_router.post("/badges/{key}/run", response_model=BadgesRead)
def start_badge_challenge(key: str, user: CurrentUser, db: DbDependency) -> BadgesRead:
    return start_challenge(db, user, key)


@profile_router.delete("/badges/{key}/run", response_model=BadgesRead)
def stop_badge_challenge(key: str, user: CurrentUser, db: DbDependency) -> BadgesRead:
    return stop_challenge(db, user, key)


def current_profile_photo(db: Session, user: User) -> str | None:
    """The photo this save replaces, which another device may have added since the request began.

    Nobody else saves between this and the commit, so no photo is replaced unnoticed.
    """
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    db.refresh(user, ["profile_photo_filename"])
    return user.profile_photo_filename


@profile_router.put("/photo", response_model=UserRead)
def upload_profile_photo(
    user: CurrentUser,
    db: DbDependency,
    settings: AppSettings,
    file: Annotated[UploadFile, File(...)],
) -> UserRead:
    limits = load_account_limits(db, settings)
    try:
        # This handler waits for the database, so it keeps to a worker thread.
        filename = from_thread.run(
            partial(
                store_profile_photo,
                upload=file,
                settings=settings,
                max_bytes=limits.photo_upload_megabytes * 1024 * 1024,
            )
        )
    except PhotoValidationError as error:
        raise api_error(error.status_code, error.code, error.message) from error
    try:
        previous = current_profile_photo(db, user)
        user.profile_photo_filename = filename
        db.commit()
    except Exception:
        db.rollback()
        delete_profile_photo_file(settings, filename)
        raise
    delete_profile_photo_file(settings, previous)
    db.refresh(user)
    return user_to_read(db, user, settings)


@profile_router.delete("/photo", response_model=UserRead)
def delete_profile_photo(user: CurrentUser, db: DbDependency, settings: AppSettings) -> UserRead:
    previous = current_profile_photo(db, user)
    user.profile_photo_filename = None
    db.commit()
    delete_profile_photo_file(settings, previous)
    db.refresh(user)
    return user_to_read(db, user, settings)


@profile_router.get("/photo")
def get_profile_photo(
    user: CurrentUser,
    settings: AppSettings,
    db: DbDependency,
    variant: str = Query(default="full", pattern="^(small|full)$"),
) -> FileResponse:
    path = (
        profile_photo_path(settings, user.profile_photo_filename)
        if user.profile_photo_filename
        else None
    )
    if path is None or not path.is_file():
        raise api_error(404, "profile_photo_not_found", "No profile photo has been added.")
    if variant == "small":
        # A missing copy takes a moment to make and needs no database: free the connection first.
        db.close()
        path = small_profile_copy(path)
    # Each upload has a new URL, so the browser may keep this one; it is never shared.
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


def _check_current_password(user: User, password: str, throttle: LoginThrottle) -> None:
    key = f"user:{user.id}"
    if throttle.is_blocked(key):
        raise too_many_attempts()
    if not verify_password(password, user.password_hash):
        throttle.record_failure(key)
        raise api_error(400, "invalid_password", "That password is not correct.")
    throttle.reset(key)


@profile_router.put("/password", status_code=204)
def change_password(
    payload: PasswordChange,
    context: AuthContextDependency,
    db: DbDependency,
    throttle: Throttle,
) -> None:
    user = context.user
    _check_current_password(user, payload.current_password, throttle)
    if user.must_change_password and payload.new_password == payload.current_password:
        raise api_error(
            400, "password_unchanged", "Choose a different password from the temporary one."
        )
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    requested = user.password_reset_requested_at
    user.password_reset_requested_at = None
    # A password change signs out every other device.
    db.execute(
        delete(UserSession).where(
            UserSession.user_id == user.id, UserSession.id != context.session.id
        )
    )
    db.commit()
    session_events.changed(user.id)
    if requested:
        presence.hub.admin_requests_changed()


@profile_router.delete("", status_code=204)
def delete_profile(
    payload: AccountDelete,
    request: Request,
    response: Response,
    user: CurrentUser,
    db: DbDependency,
    settings: AppSettings,
    throttle: Throttle,
) -> None:
    _check_current_password(user, payload.password, throttle)
    delete_account(db, settings, user, request.app.state)
    clear_session_cookie(response, settings)

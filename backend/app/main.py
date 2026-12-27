from __future__ import annotations

import gc
import logging
import sqlite3
from contextlib import AsyncExitStack, asynccontextmanager
from functools import partial
from pathlib import Path
from typing import Annotated

from anyio import from_thread
from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    routing,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, selectinload

from . import (
    comments,  # noqa: F401 -- registers discussion routes on sharing_router
    lift_comparison,  # noqa: F401 -- registers lift comparison routes on sharing_router
)
from .account_archive import router as account_archive_router
from .account_limits import SaveRateLimiter
from .accounts import auth_router, profile_router
from .active_workouts import (
    DraftChange,
    WorkoutAutoSave,
    auto_save_minutes,
    change_draft,
    read_draft,
    set_auto_save_minutes,
)
from .admin import admin_router
from .app_links import router as app_links_router
from .app_notices import router as app_notices_router
from .auth import (
    CsrfOriginMiddleware,
    CurrentUser,
    LoginThrottle,
    get_current_user,
    require_video_access,
)
from .client_versions import ClientVersion, ClientVersionGateMiddleware, normalized_version
from .config import Settings, get_settings
from .database import Base, SessionLocal, database_is_busy, engine, get_db
from .derived_data import refresh_derived_data
from .errors import api_error, database_busy, format_validation_errors
from .expo_delivery import expo_dispatcher
from .expo_push import expo_push_router
from .feedback import admin_feedback_router, feedback_router
from .frontend import FrontendFiles
from .home_layout import router as home_layout_router
from .machine_settings import router as machine_settings_router
from .member_day import MemberDayMiddleware
from .models import (
    Clip,
    ClipUploadStatus,
    PushSubscription,
    SessionStatus,
    WorkoutSession,
)
from .notifications import (
    ActiveWorkoutReminderScheduler,
    RestTimerNotificationScheduler,
    push_available,
    send_push_notification,
    vapid_public_key,
)
from .password_reset_requests import admin_request_router, request_router
from .presence import presence_router
from .processing import ProcessingValidationError, SessionProcessor, validate_batch_ready
from .push_security import MAX_PUSH_SUBSCRIPTIONS
from .routines import router as routines_router
from .schemas import (
    ActiveWorkoutReminderCreate,
    ClipPatch,
    ClipRead,
    HealthRead,
    PushConfigRead,
    PushSubscriptionCreate,
    PushSubscriptionDelete,
    ReorderRequest,
    RestTimerNotificationCancel,
    RestTimerNotificationCreate,
    SessionCreate,
    SessionRead,
)
from .session_events import session_router
from .sharing import sharing_router
from .storage import (
    UploadValidationError,
    clean_abandoned_partials,
    remove_session_files,
    stream_upload_to_disk,
)
from .tip_state import router as tip_state_router
from .tracker import router as tracker_router
from .train_together import router as train_together_router
from .training_blocks import router as training_blocks_router
from .training_split import start_any_order
from .username_reminder_requests import admin_username_request_router, username_request_router
from .weight_mapping import router as weight_mapping_router
from .workout_search import router as workout_search_router
from .workout_type_exercises import router as workout_type_exercises_router
from .youtube_connections import (
    OAuthAccessLogFilter,
    OAuthStateSweeper,
    YouTubeConnectionError,
    require_connection,
)
from .youtube_connections import router as youtube_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger(__name__)


def load_session(db: Session, user_id: str, session_id: str) -> WorkoutSession:
    session = db.scalar(
        select(WorkoutSession)
        .where(WorkoutSession.id == session_id, WorkoutSession.user_id == user_id)
        .options(selectinload(WorkoutSession.clips), selectinload(WorkoutSession.timestamps))
    )
    if not session:
        raise api_error(404, "session_not_found", "Session was not found.")
    return session


ACCEPTING_UPLOADS = (SessionStatus.DRAFT, SessionStatus.UPLOADING, SessionStatus.UPLOAD_FAILED)


def can_accept_uploads(session: WorkoutSession) -> bool:
    return session.status in ACCEPTING_UPLOADS


def move_if_accepting(db: Session, session_id: str, status: SessionStatus) -> bool:
    """Moves the session to `status` only while it still accepts uploads, as one conditional
    write. A clip streams for a long time after its session was checked; if the session was
    cancelled or deleted meanwhile, nothing changes and the caller refuses the clip."""
    result = db.execute(
        update(WorkoutSession)
        .where(WorkoutSession.id == session_id, WorkoutSession.status.in_(ACCEPTING_UPLOADS))
        .values(status=status)
        .execution_options(synchronize_session=False)
    )
    return result.rowcount == 1


def check_youtube_connection(db: Session, settings: Settings, session: WorkoutSession) -> None:
    try:
        require_connection(db, settings, session.user_id, session.youtube_channel_id)
        if not settings.youtube_mock_mode and not session.youtube_channel_id:
            raise YouTubeConnectionError(
                "This older batch has no personal channel connection. Start a new upload."
            )
    except YouTubeConnectionError as error:
        raise api_error(409, "youtube_connection_required", str(error)) from error


def owns_subscription(db: Session, user_id: str, endpoint: str) -> bool:
    return (
        db.scalar(
            select(PushSubscription.id).where(
                PushSubscription.endpoint == endpoint, PushSubscription.user_id == user_id
            )
        )
        is not None
    )


def save_subscription(db: Session, user_id: str, payload: PushSubscriptionCreate) -> bool:
    """Whether the browser's alerts were another account's until now."""
    subscription = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint)
    )
    if subscription is None or subscription.user_id != user_id:
        count = db.scalar(
            select(func.count())
            .select_from(PushSubscription)
            .where(PushSubscription.user_id == user_id)
        )
        if count >= MAX_PUSH_SUBSCRIPTIONS:
            raise api_error(409, "push_device_limit", "The alert device limit has been reached.")
    reassigned = False
    if subscription:
        # A browser endpoint belongs to whoever registered it last (shared device, new login).
        reassigned = subscription.user_id != user_id
        subscription.user_id = user_id
        subscription.p256dh = payload.p256dh
        subscription.auth = payload.auth
    else:
        db.add(PushSubscription(user_id=user_id, **payload.model_dump()))
    db.commit()
    return reassigned


# Python looks for reference cycles each time this many more objects are alive (2,000 by default).
# One dashboard makes far more than that, so most of its searches found an answer half built.
GARBAGE_THRESHOLD = 50_000


def settle_garbage_collector() -> None:
    """Take what start-up built, about 280,000 objects that live as long as the server, out of the
    garbage collector's searches. A search through all of them took 0.2 s of CPU, close to a second
    on a small VM, and held up every request being answered. Once per process.
    """
    if gc.get_freeze_count():
        return
    gc.collect()
    gc.freeze()
    gc.set_threshold(GARBAGE_THRESHOLD)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    access_logger = logging.getLogger("uvicorn.access")
    if not any(isinstance(item, OAuthAccessLogFilter) for item in access_logger.filters):
        access_logger.addFilter(OAuthAccessLogFilter())

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        settings.ensure_directories()
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            refresh_derived_data(db)
            start_any_order(db)
        removed = clean_abandoned_partials(settings)
        if removed:
            logger.info("Removed abandoned partial uploads", extra={"count": removed})
        processor = SessionProcessor(SessionLocal, settings)
        rest_timer_notifications = RestTimerNotificationScheduler(SessionLocal, settings)
        workout_reminders = ActiveWorkoutReminderScheduler(SessionLocal, settings)
        # Expired YouTube connection attempts, with any Google credentials an abandoned one holds.
        oauth_states = OAuthStateSweeper(SessionLocal)
        app.state.workout_reminders = workout_reminders
        app.state.processor = processor
        app.state.rest_timer_notifications = rest_timer_notifications
        async with AsyncExitStack() as cleanup:
            # Each service's stop is registered before it starts, so a failed or partial startup
            # still stops whatever is running. They unwind in reverse, each even if an earlier
            # stop fails or is cancelled: the alert producers first, then the sweeper, and the
            # native alert workers last, so they outlive anything that could still queue an alert.
            cleanup.callback(expo_dispatcher.stop)
            expo_dispatcher.start()
            cleanup.push_async_callback(oauth_states.stop)
            oauth_states.start()
            cleanup.push_async_callback(processor.stop)
            cleanup.push_async_callback(rest_timer_notifications.stop)
            cleanup.push_async_callback(workout_reminders.stop)
            workout_reminders.start()
            await processor.start()
            settle_garbage_collector()
            yield

    # The interactive docs describe every endpoint, so a public server keeps them off by default.
    docs = settings.api_docs
    app = FastAPI(
        title="Relay",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs" if docs else None,
        redoc_url="/redoc" if docs else None,
        openapi_url="/openapi.json" if docs else None,
    )
    app.state.settings = settings
    app.state.login_throttle = LoginThrottle()
    app.state.save_rate_limiter = SaveRateLimiter()
    app.state.push_rate_limiter = SaveRateLimiter()
    app.add_middleware(MemberDayMiddleware)
    app.add_middleware(ClientVersionGateMiddleware)
    app.add_middleware(CsrfOriginMiddleware)

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail
        if not isinstance(detail, dict) or "error" not in detail:
            detail = {"error": {"code": "http_error", "message": str(detail)}}
        return JSONResponse(status_code=exc.status_code, content=detail, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        raw_details = exc.errors()
        message = format_validation_errors(raw_details) or "Request validation failed."
        details = [dict(detail) for detail in raw_details]
        for detail in details:
            detail.pop("ctx", None)
            # Malformed non-JSON requests can carry bytes, which JSONResponse cannot encode.
            if isinstance(detail.get("input"), bytes):
                detail.pop("input")
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "validation_error",
                    "message": message,
                    "details": details,
                }
            },
        )

    # Most saves wait for the database through SQLAlchemy; an archive restore uses SQLite directly.
    @app.exception_handler(OperationalError)
    @app.exception_handler(sqlite3.OperationalError)
    async def database_error_handler(request: Request, exc: Exception) -> JSONResponse:
        if not database_is_busy(exc):
            raise exc
        logger.warning("Gave up waiting to save: %s %s", request.method, request.url.path)
        return await http_exception_handler(request, database_busy())

    # Public routes are registered directly on the app (health) or through the auth router.
    # Everything else hangs off a router that requires a signed-in user, so a new endpoint is
    # protected unless someone deliberately moves it here.
    protected = APIRouter(dependencies=[Depends(get_current_user)])
    video = APIRouter(prefix="/api/sessions", dependencies=[Depends(require_video_access)])

    @protected.get("/api/active-workout")
    def active_workout(user: CurrentUser, db: Session = Depends(get_db)) -> dict:
        return read_draft(db, user.id)

    @protected.put("/api/active-workout")
    def save_active_workout(
        payload: DraftChange,
        user: CurrentUser,
        db: Session = Depends(get_db),
        client_version: ClientVersion = None,
    ) -> dict:
        if not app.state.save_rate_limiter.allow(f"active-workout:{user.id}", 240):
            raise api_error(429, "draft_rate_limited", "Wait a moment before syncing again.")
        return change_draft(db, user.id, payload, client_version=normalized_version(client_version))

    @protected.get("/api/workout-auto-save", response_model=WorkoutAutoSave)
    def workout_auto_save(user: CurrentUser, db: Session = Depends(get_db)) -> WorkoutAutoSave:
        return WorkoutAutoSave(after_minutes=auto_save_minutes(db, user.id))

    @protected.put("/api/workout-auto-save", response_model=WorkoutAutoSave)
    def update_workout_auto_save(
        payload: WorkoutAutoSave, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutAutoSave:
        set_auto_save_minutes(db, user.id, payload.after_minutes)
        db.commit()
        return WorkoutAutoSave(after_minutes=auto_save_minutes(db, user.id))

    @app.get("/api/health", response_model=HealthRead)
    def health() -> HealthRead:
        return HealthRead(
            status="ok",
            upload_concurrency=settings.upload_concurrency,
            youtube_mock_mode=settings.youtube_mock_mode,
        )

    @protected.get("/api/notifications/push/config", response_model=PushConfigRead)
    def push_config() -> PushConfigRead:
        enabled = push_available(settings)
        return PushConfigRead(
            enabled=enabled, public_key=vapid_public_key(settings) if enabled else None
        )

    def limit_push_changes(request: Request, user: CurrentUser) -> None:
        test = request.url.path.endswith("/test")
        key = f"{user.id}:{'test' if test else 'change'}"
        if not request.app.state.push_rate_limiter.allow(key, 3 if test else 60):
            raise api_error(429, "push_rate_limited", "Wait a moment before trying alerts again.")

    @protected.post(
        "/api/notifications/push/subscriptions",
        status_code=204,
        dependencies=[Depends(limit_push_changes)],
    )
    def save_push_subscription(
        payload: PushSubscriptionCreate,
        request: Request,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> None:
        try:
            reassigned = save_subscription(db, user.id, payload)
        except IntegrityError:
            # The same browser registered twice at once, and the other request was first.
            db.rollback()
            reassigned = save_subscription(db, user.id, payload)
        if reassigned:
            # Rest timers are tasks of the event loop, so they are cancelled there.
            from_thread.run_sync(
                request.app.state.rest_timer_notifications.cancel_endpoint, payload.endpoint
            )
            request.app.state.workout_reminders.cancel(endpoint=payload.endpoint)

    @protected.delete("/api/notifications/push/subscriptions", status_code=204)
    def delete_push_subscription(
        payload: PushSubscriptionDelete,
        request: Request,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> None:
        subscription = db.scalar(
            select(PushSubscription).where(
                PushSubscription.endpoint == payload.endpoint,
                PushSubscription.user_id == user.id,
            )
        )
        if subscription:
            db.delete(subscription)
            db.commit()
            from_thread.run_sync(
                request.app.state.rest_timer_notifications.cancel_endpoint, payload.endpoint
            )
            request.app.state.workout_reminders.cancel(endpoint=payload.endpoint, user_id=user.id)

    @protected.post(
        "/api/notifications/push/test", status_code=204, dependencies=[Depends(limit_push_changes)]
    )
    def send_test_push_notification(user: CurrentUser) -> None:
        send_push_notification(
            SessionLocal,
            settings,
            title="Relay alerts are ready",
            body="This phone will be notified when YouTube finishes processing a workout.",
            user_id=user.id,
        )

    @protected.put(
        "/api/notifications/push/rest-timer",
        status_code=204,
        dependencies=[Depends(limit_push_changes)],
    )
    async def schedule_rest_timer_notification(
        payload: RestTimerNotificationCreate,
        request: Request,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> None:
        if not owns_subscription(db, user.id, payload.endpoint):
            raise api_error(404, "push_subscription_not_found", "This phone is not subscribed.")
        request.app.state.rest_timer_notifications.schedule(**payload.model_dump(), user_id=user.id)

    @protected.post("/api/notifications/push/rest-timer/cancel", status_code=204)
    async def cancel_rest_timer_notification(
        payload: RestTimerNotificationCancel,
        request: Request,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> None:
        if owns_subscription(db, user.id, payload.endpoint):
            request.app.state.rest_timer_notifications.cancel(**payload.model_dump())

    @protected.put(
        "/api/notifications/push/active-workout",
        status_code=204,
        dependencies=[Depends(limit_push_changes)],
    )
    def schedule_workout_reminder(
        payload: ActiveWorkoutReminderCreate,
        request: Request,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> None:
        if not owns_subscription(db, user.id, payload.endpoint):
            raise api_error(404, "push_subscription_not_found", "This phone is not subscribed.")
        request.app.state.workout_reminders.schedule(**payload.model_dump(), user_id=user.id)

    @protected.post("/api/notifications/push/active-workout/cancel", status_code=204)
    def cancel_workout_reminder(
        payload: RestTimerNotificationCancel,
        request: Request,
        user: CurrentUser,
    ) -> None:
        request.app.state.workout_reminders.cancel(**payload.model_dump(), user_id=user.id)

    @video.post("", response_model=SessionRead, status_code=201)
    def create_session(
        payload: SessionCreate, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        try:
            connection = require_connection(db, settings, user.id)
        except YouTubeConnectionError as error:
            raise api_error(409, "youtube_connection_required", str(error)) from error
        session = WorkoutSession(
            user_id=user.id,
            youtube_channel_id=connection.channel_id if connection else None,
            **payload.model_dump(),
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        return session

    @video.get("", response_model=list[SessionRead])
    def list_sessions(user: CurrentUser, db: Session = Depends(get_db)) -> list[WorkoutSession]:
        return list(
            db.scalars(
                select(WorkoutSession)
                .where(WorkoutSession.user_id == user.id)
                .options(
                    selectinload(WorkoutSession.clips), selectinload(WorkoutSession.timestamps)
                )
                .order_by(WorkoutSession.workout_date.desc(), WorkoutSession.created_at.desc())
            )
        )

    @video.get("/{session_id}", response_model=SessionRead)
    def get_session(
        session_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        return load_session(db, user.id, session_id)

    @video.delete("/{session_id}", status_code=204)
    def delete_session(session_id: str, user: CurrentUser, db: Session = Depends(get_db)) -> None:
        session = load_session(db, user.id, session_id)
        if session.status in {
            SessionStatus.QUEUED,
            SessionStatus.NORMALIZING,
            SessionStatus.STITCHING,
            SessionStatus.UPLOADING_TO_YOUTUBE,
            SessionStatus.YOUTUBE_PROCESSING,
        }:
            raise api_error(409, "session_processing", "A processing session cannot be deleted.")
        db.delete(session)
        db.commit()
        remove_session_files(session_id, settings)

    @video.post("/{session_id}/clips", response_model=ClipRead)
    def upload_clip(
        session_id: str,
        user: CurrentUser,
        client_clip_id: Annotated[str, Form(min_length=1, max_length=100)],
        order_index: Annotated[int, Form(ge=0)],
        file: Annotated[UploadFile, File(...)],
        exercise_label: Annotated[str | None, Form(max_length=200)] = None,
        db: Session = Depends(get_db),
    ) -> Clip:
        session = load_session(db, user.id, session_id)
        if not can_accept_uploads(session):
            raise api_error(
                409, "uploads_not_allowed", "This session is no longer accepting uploads."
            )
        if order_index >= session.expected_clip_count:
            raise api_error(
                422, "invalid_order", "Clip order index is outside this session's expected range."
            )
        existing = db.scalar(
            select(Clip).where(Clip.session_id == session_id, Clip.client_clip_id == client_clip_id)
        )
        if existing:
            # A successful first request wins; the same client ID never creates a duplicate clip.
            return existing
        occupied_order = db.scalar(
            select(Clip.id).where(Clip.session_id == session_id, Clip.order_index == order_index)
        )
        if occupied_order:
            raise api_error(
                409, "duplicate_order", "Another clip already uses this order position."
            )
        existing_bytes = db.scalar(
            select(func.coalesce(func.sum(Clip.file_size), 0)).where(
                Clip.session_id == session_id, Clip.upload_status == ClipUploadStatus.UPLOADED
            )
        )
        try:
            # This handler waits for the database, so it keeps to a worker thread.
            stored = from_thread.run(
                partial(
                    stream_upload_to_disk,
                    upload=file,
                    session_id=session_id,
                    existing_session_bytes=int(existing_bytes or 0),
                    settings=settings,
                )
            )
        except UploadValidationError as error:
            # Marks the batch failed unless it was cancelled or deleted while the clip streamed.
            move_if_accepting(db, session_id, SessionStatus.UPLOAD_FAILED)
            db.commit()
            raise api_error(400, error.code, error.message) from error

        if (int(existing_bytes or 0) + stored.file_size) > settings.max_session_size_bytes:
            stored.path.unlink(missing_ok=True)
            move_if_accepting(db, session_id, SessionStatus.UPLOAD_FAILED)
            db.commit()
            raise api_error(413, "session_too_large", "This upload exceeds the session size limit.")

        # The session was checked before the clip streamed. Record the clip only if it still
        # accepts uploads: a cancel or delete that landed meanwhile wins, and the file goes.
        try:
            accepted = move_if_accepting(db, session_id, SessionStatus.UPLOADING)
        except Exception:
            # The app sends a refused clip again, as a new file.
            db.rollback()
            stored.path.unlink(missing_ok=True)
            raise
        if not accepted:
            db.rollback()
            stored.path.unlink(missing_ok=True)
            if db.scalar(select(WorkoutSession.id).where(WorkoutSession.id == session_id)) is None:
                remove_session_files(session_id, settings)
            raise api_error(
                409, "uploads_not_allowed", "This session is no longer accepting uploads."
            )

        clip = Clip(
            client_clip_id=client_clip_id,
            session_id=session_id,
            original_filename=stored.original_filename,
            stored_filename=stored.stored_filename,
            order_index=order_index,
            exercise_label=exercise_label.strip() or None if exercise_label else None,
            file_size=stored.file_size,
            upload_status=ClipUploadStatus.UPLOADED,
            duration_ms=stored.duration_ms,
            original_path=str(stored.path),
        )
        try:
            db.add(clip)
            db.flush()
            session.uploaded_clip_count = (
                db.scalar(
                    select(func.count(Clip.id)).where(
                        Clip.session_id == session_id,
                        Clip.upload_status == ClipUploadStatus.UPLOADED,
                    )
                )
                or 0
            )
            db.commit()
        except IntegrityError as error:
            db.rollback()
            stored.path.unlink(missing_ok=True)
            # Concurrent retries can hit either unique constraint.
            # Preserve the existing idempotent clip if present.
            existing = db.scalar(
                select(Clip).where(
                    Clip.session_id == session_id, Clip.client_clip_id == client_clip_id
                )
            )
            if existing:
                return existing
            raise api_error(
                409, "duplicate_order", "Another clip already uses this order position."
            ) from error
        except Exception:
            db.rollback()
            stored.path.unlink(missing_ok=True)
            raise
        db.refresh(clip)
        return clip

    @video.patch("/{session_id}/clips/{clip_id}", response_model=ClipRead)
    def patch_clip(
        session_id: str,
        clip_id: str,
        payload: ClipPatch,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> Clip:
        session = load_session(db, user.id, session_id)
        if not can_accept_uploads(session):
            raise api_error(
                409, "clips_locked", "Clips cannot be changed after processing is queued."
            )
        clip = db.get(Clip, clip_id)
        if not clip or clip.session_id != session.id:
            raise api_error(404, "clip_not_found", "Clip was not found in this session.")
        clip.exercise_label = payload.exercise_label
        db.commit()
        db.refresh(clip)
        return clip

    @video.delete("/{session_id}/clips/{clip_id}", status_code=204)
    def delete_clip(
        session_id: str, clip_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> None:
        session = load_session(db, user.id, session_id)
        if not can_accept_uploads(session):
            raise api_error(
                409, "clips_locked", "Clips cannot be changed after processing is queued."
            )
        clip = db.get(Clip, clip_id)
        if not clip or clip.session_id != session.id:
            raise api_error(404, "clip_not_found", "Clip was not found in this session.")
        path = Path(clip.original_path) if clip.original_path else None
        db.delete(clip)
        db.flush()
        session.uploaded_clip_count = (
            db.scalar(
                select(func.count(Clip.id)).where(
                    Clip.session_id == session_id, Clip.upload_status == ClipUploadStatus.UPLOADED
                )
            )
            or 0
        )
        db.commit()
        if path:
            path.unlink(missing_ok=True)

    @video.post("/{session_id}/clips/reorder", response_model=SessionRead)
    def reorder_clips(
        session_id: str,
        payload: ReorderRequest,
        user: CurrentUser,
        db: Session = Depends(get_db),
    ) -> WorkoutSession:
        session = load_session(db, user.id, session_id)
        if not can_accept_uploads(session):
            raise api_error(
                409, "clips_locked", "Clips cannot be changed after processing is queued."
            )
        clips = sorted(session.clips, key=lambda clip: clip.order_index)
        supplied_ids = [item.clip_id for item in payload.clips]
        supplied_indexes = [item.order_index for item in payload.clips]
        if set(supplied_ids) != {clip.id for clip in clips} or len(supplied_ids) != len(
            set(supplied_ids)
        ):
            raise api_error(
                422, "invalid_reorder", "Reorder must include every session clip exactly once."
            )
        if sorted(supplied_indexes) != list(range(len(clips))):
            raise api_error(
                422, "invalid_reorder", "Order indexes must form a complete zero-based sequence."
            )
        for clip in clips:
            clip.order_index = -clip.order_index - 1
        db.flush()
        requested = {item.clip_id: item.order_index for item in payload.clips}
        for clip in clips:
            clip.order_index = requested[clip.id]
        db.commit()
        return load_session(db, user.id, session_id)

    @video.post("/{session_id}/process", response_model=SessionRead, status_code=202)
    def process_session(
        session_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        session = load_session(db, user.id, session_id)
        check_youtube_connection(db, settings, session)
        if session.status in {
            SessionStatus.QUEUED,
            SessionStatus.NORMALIZING,
            SessionStatus.STITCHING,
            SessionStatus.UPLOADING_TO_YOUTUBE,
            SessionStatus.YOUTUBE_PROCESSING,
        }:
            raise api_error(409, "already_processing", "This session is already processing.")
        if session.status == SessionStatus.COMPLETE:
            raise api_error(409, "already_complete", "This session has already completed.")
        if session.status in {SessionStatus.FAILED, SessionStatus.CANCELLED}:
            raise api_error(
                409, "use_retry_or_new_session", "Use retry processing or create a new session."
            )
        try:
            validate_batch_ready(session)
        except ProcessingValidationError as error:
            raise api_error(409, "incomplete_batch", str(error)) from error
        session.status = SessionStatus.QUEUED
        session.processing_error = None
        db.commit()
        app.state.processor.enqueue(session.id)
        return load_session(db, user.id, session.id)

    @video.post("/{session_id}/retry-processing", response_model=SessionRead, status_code=202)
    def retry_processing(
        session_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        session = load_session(db, user.id, session_id)
        check_youtube_connection(db, settings, session)
        if session.status != SessionStatus.FAILED:
            raise api_error(409, "not_failed", "Only failed sessions can be retried.")
        try:
            validate_batch_ready(session)
        except ProcessingValidationError as error:
            raise api_error(409, "incomplete_batch", str(error)) from error
        session.status = SessionStatus.QUEUED
        session.processing_error = None
        db.commit()
        app.state.processor.enqueue(session.id)
        return load_session(db, user.id, session.id)

    @video.post(
        "/{session_id}/retry-youtube-processing",
        response_model=SessionRead,
        status_code=202,
    )
    def retry_youtube_processing(
        session_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        session = load_session(db, user.id, session_id)
        check_youtube_connection(db, settings, session)
        if session.status != SessionStatus.FAILED or not session.youtube_video_id:
            raise api_error(
                409,
                "not_youtube_processing_failure",
                "Only a failed session with an uploaded YouTube video can be checked again.",
            )
        session.status = SessionStatus.YOUTUBE_PROCESSING
        session.processing_error = None
        db.commit()
        return load_session(db, user.id, session.id)

    @video.post("/{session_id}/cancel", response_model=SessionRead)
    def cancel_session(
        session_id: str, user: CurrentUser, db: Session = Depends(get_db)
    ) -> WorkoutSession:
        session = load_session(db, user.id, session_id)
        if not can_accept_uploads(session):
            raise api_error(
                409, "cannot_cancel", "Only a session still uploading can be cancelled."
            )
        session.status = SessionStatus.CANCELLED
        session.processing_error = None
        db.commit()
        return load_session(db, user.id, session.id)

    app.include_router(auth_router)
    app.include_router(session_router)
    app.include_router(profile_router)
    app.include_router(admin_router)
    app.include_router(feedback_router)
    app.include_router(admin_feedback_router)
    app.include_router(request_router)
    app.include_router(admin_request_router)
    app.include_router(username_request_router)
    app.include_router(admin_username_request_router)
    app.include_router(sharing_router)
    app.include_router(presence_router)
    app.include_router(protected)
    app.include_router(expo_push_router)
    app.include_router(video)
    app.include_router(tracker_router)
    app.include_router(training_blocks_router)
    app.include_router(routines_router)
    app.include_router(account_archive_router)
    app.include_router(workout_type_exercises_router)
    app.include_router(workout_search_router)
    app.include_router(home_layout_router)
    app.include_router(tip_state_router)
    app.include_router(app_notices_router)
    app.include_router(machine_settings_router)
    app.include_router(weight_mapping_router)
    app.include_router(youtube_router)
    app.include_router(app_links_router)
    app.include_router(train_together_router)

    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if frontend_dist.is_dir():
        app.mount("/", FrontendFiles(directory=frontend_dist, html=True), name="frontend")

    return app


app = create_app()

# FastAPI versions with lazy router inclusion prepare handlers as routes are first
# matched. Build those contexts once for the server, before it accepts requests, so
# the first app opening doesn't block the event loop while walking all the routers.
# Older versions already build the handlers in include_router.
if hasattr(routing, "iter_route_contexts"):
    for _ in routing.iter_route_contexts(app.routes):
        pass

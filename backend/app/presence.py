"""Live friend activity: whether friends are online now, and the workout they are doing.

Each open, visible app window keeps a WebSocket to ``/api/presence/ws`` and reports its state.
Online status lives in memory: the server runs as one process, so a single hub sees every
connection. The workout in progress is stored, so friends still see it while a phone is locked
between sets. It ends when the app finishes or discards the workout, or once the app's inactivity
auto-finish time passes.

Only accepted friends who could see the member on their Friends list receive it, and each part can
be turned off in the sharing settings. Changes are pushed to friends' open windows; the Friends
and feed responses include the same presence, so a dropped socket only delays updates.

The same authenticated connection invalidates the account's own notification inbox after
committed changes. These messages carry no notification contents and do not depend on friend
status or live-activity sharing choices.

Admin windows can subscribe to an additional activity feed on the same socket. Its snapshot and
events include all accounts independently of friend-sharing settings. Each delivery rechecks the
receiver's administrator role and session. Closing the admin screen unsubscribes that window.

Keeping sockets cheap: each socket re-checks its session every ``SESSION_CHECK_SECONDS`` and at
once when the account's sessions change (logout, password change, disabling), and closes when it
has ended. A report that would change something re-checks it first, so an ended session never
writes. A heartbeat that repeats the socket's last report changes nothing, so it touches nothing.
Deliveries trust the socket's last check until that session's expiry or the next session change,
so a broadcast does not query the database once per receiver.

A window that reports itself hidden is closed after ``HIDDEN_CLOSE_SECONDS`` unless it reports
visible again first, so a phone in the background does not keep its socket (and its pushes) open
until it returns: the app cannot be relied on to close it, as an app in the background may not
run its timers. Clients treat the close like any dropped connection and reconnect when shown.
Windows that report visible, and older apps that never report hidden, are never closed for this.
The live workout is stored, so friends still see it.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import threading
from datetime import datetime, timedelta
from typing import Literal, NamedTuple
from uuid import uuid4

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from .auth import as_utc, hash_token, origin_matches_host, session_token
from .database import SessionLocal, begin_write_now, database_is_busy
from .models import LiveWorkout, ProfileSharing, User, UserSession, utc_now
from .session_events import session_events

logger = logging.getLogger(__name__)

PRIVATE = "private"
# Longer than any real session; caps a workout whose app never reports again.
MAX_WORKOUT = timedelta(hours=12)
MAX_MESSAGE_CHARACTERS = 2_000
SESSION_CHECK_SECONDS = 30
# How long a window may stay hidden before its socket is closed (see the module docstring).
HIDDEN_CLOSE_SECONDS = 60
# Close codes the app understands: sign in again, rather than reconnecting.
SIGNED_OUT = 4401
# Hidden for HIDDEN_CLOSE_SECONDS. Clients need not know it: like any other close, the window
# reconnects when it is shown again.
HIDDEN_TOO_LONG = 4408

WorkoutKind = Literal["strength", "cardio"]


class LiveWorkoutRead(BaseModel):
    name: str
    kind: WorkoutKind
    started_at: datetime


class FriendPresence(BaseModel):
    """What friends see. Online fields are empty when the member hides their online status."""

    online: bool | None = None
    last_active_at: datetime | None = None
    workout: LiveWorkoutRead | None = None


class LiveWorkoutReport(BaseModel):
    name: str = Field(max_length=120)
    kind: WorkoutKind
    started_at: datetime
    expires_at: datetime

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class AdminActivitySubscription(BaseModel):
    type: Literal["admin_activity"]
    enabled: bool


class PresenceReport(BaseModel):
    """A window's state: whether it is visible, and its device's workout in progress."""

    type: Literal["state"]
    device: str = Field(min_length=1, max_length=64)
    visible: bool
    workout: LiveWorkoutReport | None = None


class SignedInSession(NamedTuple):
    user_id: str
    is_admin: bool
    expires_at: datetime


class SessionRequest(BaseModel):
    """Asks which account the socket belongs to, so a window can tell it was signed out."""

    type: Literal["session"]


class Window:
    """An open presence socket, the event loop serving it, and whether its window is visible."""

    __slots__ = (
        "loop",
        "socket",
        "visible",
        "user_id",
        "token",
        "admin_activity",
        "wake",
        "changes",
        "checked",
        "session_expires_at",
    )

    def __init__(self, socket: WebSocket, user_id: str, token: str) -> None:
        self.socket = socket
        self.loop = asyncio.get_running_loop()
        self.visible = False
        self.admin_activity = False
        self.user_id = user_id
        self.token = token
        # Set when the account's sessions change, so the socket checks its own at once.
        self.wake: asyncio.Event | None = None
        # How many session changes the account has had while this window was open, and how many
        # the last successful session check had seen. Until they match, deliveries check again.
        self.changes = 0
        self.checked = -1
        self.session_expires_at: datetime | None = None

    def trusted(self) -> bool:
        """Whether the last session check still holds, without asking the database."""
        return (
            self.checked == self.changes
            and self.session_expires_at is not None
            and utc_now() < self.session_expires_at
        )


class PresenceHub:
    """Open presence sockets by account, and which of them belong to visible windows."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._windows: dict[str, dict[str, Window]] = {}

    def connect(self, user_id: str, socket_id: str, socket: WebSocket, token: str) -> Window:
        window = Window(socket, user_id, token)
        with self._lock:
            self._windows.setdefault(user_id, {})[socket_id] = window
        return window

    def sessions_changed(self, user_id: str) -> None:
        """The account's sessions changed: distrust its windows' checks and wake their sockets.

        Runs synchronously from ``session_events.changed`` after the change commits, so any
        delivery that starts afterwards checks the session again.
        """
        with self._lock:
            windows = list(self._windows.get(user_id, {}).values())
            for window in windows:
                window.changes += 1
        for window in windows:
            if window.wake is not None and not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    window.loop.call_soon_threadsafe(window.wake.set)

    def _online(self, user_id: str) -> bool:
        return any(window.visible for window in self._windows.get(user_id, {}).values())

    def set_visible(self, user_id: str, socket_id: str, visible: bool) -> bool:
        """Record a window's visibility; whether the account's online status changed."""
        with self._lock:
            window = self._windows.get(user_id, {}).get(socket_id)
            if window is None:
                return False
            was_online = self._online(user_id)
            window.visible = visible
            return was_online != self._online(user_id)

    def disconnect(self, user_id: str, socket_id: str) -> bool:
        """Forget a socket; whether the account went offline as a result."""
        with self._lock:
            windows = self._windows.get(user_id, {})
            window = windows.pop(socket_id, None)
            if not windows:
                self._windows.pop(user_id, None)
            return window is not None and window.visible and not self._online(user_id)

    def is_online(self, user_id: str) -> bool:
        with self._lock:
            return self._online(user_id)

    def online_ids(self, user_ids: list[str]) -> set[str]:
        with self._lock:
            return {user_id for user_id in user_ids if self._online(user_id)}

    def connected_ids(self, user_ids: list[str]) -> list[str]:
        with self._lock:
            return [user_id for user_id in user_ids if user_id in self._windows]

    def windows_for(self, user_ids: list[str]) -> list[Window]:
        with self._lock:
            return [
                window for user_id in user_ids for window in self._windows.get(user_id, {}).values()
            ]

    def admin_requests_changed(self) -> None:
        """Refresh both request lists on every admin window, including outside the console."""
        with self._lock:
            if not self._windows:
                return
        with SessionLocal() as db:
            admins = list(
                db.scalars(
                    select(User.id).where(User.is_admin.is_(True), User.disabled_at.is_(None))
                )
            )
        for window in self.windows_for(admins):
            if not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(
                        deliver(window, {"type": "admin_requests"}, admin_only=True), window.loop
                    )

    def subscribe_admin(self, user_id: str, socket_id: str, enabled: bool) -> None:
        with self._lock:
            window = self._windows.get(user_id, {}).get(socket_id)
            if window is not None:
                window.admin_activity = enabled

    def admin_windows(self) -> list[Window]:
        with self._lock:
            return [
                window
                for windows in self._windows.values()
                for window in windows.values()
                if window.admin_activity
            ]

    def notify(self, user_id: str) -> None:
        """Push a member's presence to friends; safe to call from request threads."""
        with self._lock:
            loop = next(
                (window.loop for windows in self._windows.values() for window in windows.values()),
                None,
            )
        if loop is None or loop.is_closed():
            return
        with contextlib.suppress(RuntimeError):
            asyncio.run_coroutine_threadsafe(broadcast(user_id), loop)

    def active_workout_changed(self, user_id: str) -> None:
        """Invalidate private drafts only on this account's authenticated windows."""
        for window in self.windows_for([user_id]):
            if not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(
                        deliver(window, {"type": "active_workout"}), window.loop
                    )

    def notifications_changed(self, *user_ids: str) -> None:
        """Invalidate only recipients' inboxes, after the request's transaction commits.

        No notice contents travel over the socket. Each window fetches its own authenticated
        snapshot, including requests from people who are not friends yet.
        """
        for window in self.windows_for(list(set(user_ids))):
            if not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(
                        deliver(window, {"type": "notifications"}), window.loop
                    )

    def train_together_changed(self, *user_ids: str) -> None:
        """Ask train-together members to refetch their session, after the change commits.

        Like inboxes, nothing about the session travels over the socket; each window fetches
        what its own account may see.
        """
        for window in self.windows_for(list(set(user_ids))):
            if not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(
                        deliver(window, {"type": "train_together"}), window.loop
                    )

    def training_revision_changed(self, user_id: str, revision: str) -> None:
        """Push the new training revision to this account's open windows after commit.

        Additive event: older clients ignore unknown message types and keep polling.
        """
        for window in self.windows_for([user_id]):
            if not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(
                        deliver(window, {"type": "training_revision", "revision": revision}),
                        window.loop,
                    )

    def friend_activity(self, members: dict[str, int]) -> None:
        """Hint that members' shared activity changed, after the change commits.

        ``members`` maps each member to who should hear (see ``friend_activity``). Additive
        event: older clients ignore unknown message types and keep polling.
        """
        with self._lock:
            loop = next(
                (window.loop for windows in self._windows.values() for window in windows.values()),
                None,
            )
        if loop is None or loop.is_closed():
            return
        with contextlib.suppress(RuntimeError):
            asyncio.run_coroutine_threadsafe(announce_friend_activity(dict(members)), loop)


hub = PresenceHub()


@contextlib.contextmanager
def after_commit_notice():
    """For notices sent as a save commits. The save is stored, so a notice that fails is logged
    and the request still succeeds: open windows catch up with their next timed read."""
    try:
        yield
    except Exception:
        logger.exception("Could not tell open windows about a saved change")


session_events.on_change(hub.sessions_changed)


def friend_presence(
    member: User,
    sharing: ProfileSharing | None,
    live: LiveWorkout | None,
    online: bool,
    now: datetime | None = None,
) -> FriendPresence | None:
    """A member's presence as friends see it, or ``None`` when there is nothing to show."""
    if sharing is None or sharing.visibility == PRIVATE or member.disabled_at is not None:
        return None
    now = now or utc_now()
    workout = (
        LiveWorkoutRead(name=live.name, kind=live.kind, started_at=as_utc(live.started_at))
        if sharing.share_live_workouts and live is not None and as_utc(live.expires_at) > now
        else None
    )
    if not sharing.share_online_status:
        return FriendPresence(workout=workout) if workout else None
    return FriendPresence(
        online=online,
        last_active_at=as_utc(member.last_active_at) if member.last_active_at else None,
        workout=workout,
    )


def presence_by_member(
    db: Session, members: list[tuple[User, ProfileSharing]]
) -> dict[str, FriendPresence | None]:
    """Presence for several members at once, keyed by account id."""
    ids = [member.id for member, _ in members]
    live = {
        workout.user_id: workout
        for workout in db.scalars(select(LiveWorkout).where(LiveWorkout.user_id.in_(ids)))
    }
    online = hub.online_ids(ids)
    now = utc_now()
    return {
        member.id: friend_presence(member, sharing, live.get(member.id), member.id in online, now)
        for member, sharing in members
    }


def admin_presence(member: User, live: LiveWorkout | None, online: bool) -> FriendPresence:
    """Admin-only activity, independent of the member's friend-sharing choices."""
    now = utc_now()
    enabled = member.disabled_at is None
    workout = (
        LiveWorkoutRead(name=live.name, kind=live.kind, started_at=as_utc(live.started_at))
        if enabled and live is not None and as_utc(live.expires_at) > now
        else None
    )
    return FriendPresence(
        online=enabled and online,
        workout=workout,
        last_active_at=as_utc(member.last_active_at) if member.last_active_at else None,
    )


def admin_presence_by_member(db: Session, members: list[User]) -> dict[str, FriendPresence]:
    ids = [member.id for member in members]
    live = {
        workout.user_id: workout
        for workout in db.scalars(select(LiveWorkout).where(LiveWorkout.user_id.in_(ids)))
    }
    online = hub.online_ids(ids)
    return {
        member.id: admin_presence(member, live.get(member.id), member.id in online)
        for member in members
    }


def admin_presence_update(user_id: str) -> FriendPresence | None:
    with SessionLocal() as db:
        member = db.get(User, user_id)
        return (
            admin_presence(member, db.get(LiveWorkout, user_id), hub.is_online(user_id))
            if member
            else None
        )


def session_details(token: str) -> SignedInSession | None:
    """The live session behind a token, without extending it."""
    with SessionLocal() as db:
        row = db.execute(
            select(UserSession.expires_at, User.id, User.disabled_at, User.is_admin)
            .join(User, User.id == UserSession.user_id)
            .where(UserSession.token_hash == hash_token(token))
        ).first()
    if row is None:
        return None
    expires_at, user_id, disabled_at, is_admin = row
    expires_at = as_utc(expires_at)
    if expires_at <= utc_now() or disabled_at is not None:
        return None
    return SignedInSession(user_id, bool(is_admin), expires_at)


def signed_in_session(token: str) -> tuple[str, bool] | None:
    """Return ``(user_id, is_admin)`` for a live session token without extending it."""
    session = session_details(token)
    return None if session is None else (session.user_id, session.is_admin)


def signed_in_user_id(token: str, *, admin_only: bool = False) -> str | None:
    """The account behind a live session cookie, without extending the session."""
    session = signed_in_session(token)
    if session is None:
        return None
    user_id, is_admin = session
    return user_id if (not admin_only or is_admin) else None


def save_live_workout(user_id: str, device: str, report: LiveWorkoutReport | None) -> bool:
    """Store or clear a device's workout in progress; whether friends would see a change.

    Nothing is written when the stored workout already matches, so a repeated report costs one
    read rather than a committed (synced to disk) write.
    """
    with SessionLocal() as db:
        current = db.get(LiveWorkout, user_id)
        before = (current.name, current.kind, as_utc(current.started_at)) if current else None
        now = utc_now()
        if report is not None:
            started_at = min(as_utc(report.started_at), now)
            expires_at = min(as_utc(report.expires_at), started_at + MAX_WORKOUT)
            if expires_at <= now:
                report = None
        if report is None:
            # Another device without a workout open must not end the one in progress.
            if current is None or current.device_id != device:
                return False
            db.delete(current)
            db.commit()
            return True
        if (
            current is not None
            and current.device_id == device
            and before == (report.name, report.kind, started_at)
            and as_utc(current.expires_at) == expires_at
        ):
            return False
        if current is None:
            current = LiveWorkout(user_id=user_id)
            db.add(current)
        current.device_id = device
        current.name = report.name
        current.kind = report.kind
        current.started_at = started_at
        current.expires_at = expires_at
        db.commit()
        return before != (report.name, report.kind, started_at)


def record_last_active(user_id: str) -> None:
    """Never waits for another save: the account's next request or report records it instead."""
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is not None and begin_write_now(db):
            user.last_active_at = utc_now()
            db.commit()


def presence_update(user_id: str) -> tuple[list[str], FriendPresence | None]:
    """Friends with an open window who can see ``user_id``, and what they should see."""
    from .sharing import shared_friend_ids

    with SessionLocal() as db:
        member = db.get(User, user_id)
        if member is None:
            return [], None
        viewers = hub.connected_ids(list(db.scalars(shared_friend_ids(db, user_id))))
        if not viewers:
            return [], None
        presence = friend_presence(
            member,
            db.get(ProfileSharing, user_id),
            db.get(LiveWorkout, user_id),
            hub.is_online(user_id),
        )
        return viewers, presence


async def broadcast(user_id: str) -> None:
    viewers, presence = await run_in_threadpool(presence_update, user_id)
    message = {
        "type": "presence",
        "user_id": user_id,
        "presence": presence.model_dump(mode="json") if presence else None,
    }
    current = asyncio.get_running_loop()
    here = []
    for window in hub.windows_for(viewers):
        # Production serves every socket from one loop; test clients give each socket its own.
        if window.loop is current:
            here.append(deliver(window, message))
        elif not window.loop.is_closed():
            with contextlib.suppress(RuntimeError):
                asyncio.run_coroutine_threadsafe(deliver(window, message), window.loop)
    # One slow receiver must not hold up the others.
    await asyncio.gather(*here)

    admins = hub.admin_windows()
    if admins:
        activity = await run_in_threadpool(admin_presence_update, user_id)
        if activity is not None:
            message = {
                "type": "admin_activity",
                "user_id": user_id,
                "presence": activity.model_dump(mode="json"),
            }
            here = []
            for window in admins:
                if window.loop is current:
                    here.append(deliver(window, message, admin_only=True))
                elif not window.loop.is_closed():
                    with contextlib.suppress(RuntimeError):
                        asyncio.run_coroutine_threadsafe(
                            deliver(window, message, admin_only=True), window.loop
                        )
            await asyncio.gather(*here)


async def confirm_session(window: Window) -> SignedInSession | None:
    """Check the window's session in the database; close the socket if it has ended."""
    changes = window.changes
    session = await run_in_threadpool(session_details, window.token)
    if session is None or session.user_id != window.user_id:
        # It may already be closing; its own handler cleans up either way.
        with contextlib.suppress(Exception):
            await window.socket.close(code=SIGNED_OUT)
        return None
    # A session change during the check leaves the window distrusted, to be checked again.
    window.checked = changes
    window.session_expires_at = session.expires_at
    return session


async def deliver(window: Window, message: dict, *, admin_only: bool = False) -> None:
    # A socket closing mid-send is cleaned up by its own handler.
    with contextlib.suppress(Exception):
        # Admin activity checks the role every time; other messages trust a recent check.
        if admin_only or not window.trusted():
            session = await confirm_session(window)
            if session is None or (admin_only and not session.is_admin):
                return
        await window.socket.send_json(message)


async def leave(user_id: str, socket_id: str) -> None:
    """Forget a closed socket; when it was the last visible window, tell friends."""
    if hub.disconnect(user_id, socket_id):
        await run_in_threadpool(record_last_active, user_id)
        await broadcast(user_id)


def friend_activity_audience(members: dict[str, int]) -> dict[str, list[str]]:
    """For each member, the accounts with an open window that shows the member's workouts.

    That is the member and, as ``sharing.shared_friend_ids`` decides for feeds, friends who share
    and are not blocked either way, provided the member shares too (audience 1) or regardless
    (audience 2, for a change of sharing choices).
    """
    from .sharing import shared_friend_ids

    audiences: dict[str, list[str]] = {}
    with SessionLocal() as db:
        for user_id, audience in members.items():
            viewers = [user_id]
            if audience > 0:
                member = db.get(User, user_id)
                sharing = db.get(ProfileSharing, user_id)
                shares = (
                    member is not None
                    and member.disabled_at is None
                    and sharing is not None
                    and sharing.visibility != PRIVATE
                )
                if shares or (audience > 1 and member is not None):
                    viewers += db.scalars(shared_friend_ids(db, user_id))
            audiences[user_id] = hub.connected_ids(viewers)
    return audiences


async def announce_friend_activity(members: dict[str, int]) -> None:
    audiences = await run_in_threadpool(friend_activity_audience, members)
    current = asyncio.get_running_loop()
    here = []
    for user_id, viewers in audiences.items():
        message = {"type": "friend_activity", "user_id": user_id}
        for window in hub.windows_for(viewers):
            if window.loop is current:
                here.append(deliver(window, message))
            elif not window.loop.is_closed():
                with contextlib.suppress(RuntimeError):
                    asyncio.run_coroutine_threadsafe(deliver(window, message), window.loop)
    await asyncio.gather(*here)


presence_router = APIRouter()


@presence_router.websocket("/api/presence/ws")
async def presence_socket(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    if origin is not None and not origin_matches_host(origin, websocket.headers.get("host")):
        await websocket.close(code=1008)
        return
    token = session_token(websocket, websocket.app.state.settings)
    user_id = await run_in_threadpool(signed_in_user_id, token) if token else None
    if user_id is None:
        await websocket.accept()
        await websocket.close(code=SIGNED_OUT)
        return
    socket_id = uuid4().hex
    # Registered before the handshake completes, so the window counts as soon as it opens.
    window = hub.connect(user_id, socket_id, websocket, token)
    window.wake = asyncio.Event()
    loop = asyncio.get_running_loop()
    receive: asyncio.Future[str] | None = None
    # The last report this socket acted on. Heartbeats repeat it unchanged.
    last_report: str | None = None
    try:
        await websocket.accept()
        # A sign-out between the first check and registering is not missed: the window is not
        # trusted until checked, so its first report and its first delivery each check the
        # session, and a silent socket is checked within SESSION_CHECK_SECONDS. Opening asks
        # no more than before.
        next_check = loop.time() + SESSION_CHECK_SECONDS
        # When the window reported itself hidden (loop time), until it reports visible again.
        hidden_since: float | None = None
        while True:
            # Open sockets must obey logout, password changes, account disabling and expiry.
            if window.wake.is_set() or loop.time() >= next_check:
                window.wake.clear()
                if await confirm_session(window) is None:
                    break
                next_check = loop.time() + SESSION_CHECK_SECONDS
            if receive is None:
                receive = asyncio.ensure_future(websocket.receive_text())
            wait_until = next_check
            if hidden_since is not None:
                wait_until = min(wait_until, hidden_since + HIDDEN_CLOSE_SECONDS)
            woken = asyncio.ensure_future(window.wake.wait())
            try:
                await asyncio.wait(
                    {receive, woken},
                    timeout=max(0.0, wait_until - loop.time()),
                    return_when=asyncio.FIRST_COMPLETED,
                )
            finally:
                woken.cancel()
            if not receive.done():
                if hidden_since is not None and loop.time() >= hidden_since + HIDDEN_CLOSE_SECONDS:
                    # It may already be closing; its own handler cleans up either way.
                    with contextlib.suppress(Exception):
                        await websocket.close(code=HIDDEN_TOO_LONG)
                    break
                continue
            message = receive.result()
            receive = None
            if len(message) > MAX_MESSAGE_CHARACTERS or message == last_report:
                continue
            # Anything that may write or reply checks the session first.
            session = await confirm_session(window)
            if session is None:
                break
            next_check = loop.time() + SESSION_CHECK_SECONDS
            try:
                SessionRequest.model_validate_json(message)
            except ValidationError:
                pass
            else:
                await websocket.send_json({"type": "session", "user_id": user_id})
                continue
            try:
                subscription = AdminActivitySubscription.model_validate_json(message)
            except ValidationError:
                subscription = None
            if subscription is not None:
                enabled = subscription.enabled and session.is_admin
                hub.subscribe_admin(user_id, socket_id, enabled)
                if enabled:
                    await websocket.send_json({"type": "admin_activity_sync"})
                continue
            try:
                report = PresenceReport.model_validate_json(message)
            except ValidationError:
                continue
            try:
                workout_changed = await run_in_threadpool(
                    save_live_workout, user_id, report.device, report.workout
                )
                last_report = message
            except OperationalError as error:
                if not database_is_busy(error):
                    raise
                # A long import is saving. The app repeats its report, which then stores it.
                workout_changed = False
            # Reporting hidden starts the clock; reporting hidden again (a changed workout) does
            # not restart it, and reporting visible stops it.
            if report.visible:
                hidden_since = None
            elif hidden_since is None:
                hidden_since = loop.time()
            online_changed = hub.set_visible(user_id, socket_id, report.visible)
            if online_changed:
                await run_in_threadpool(record_last_active, user_id)
            if online_changed or workout_changed:
                await broadcast(user_id)
    except WebSocketDisconnect:
        pass
    finally:
        if receive is not None:
            # Collected even when it already failed, so its error is not reported as unread.
            receive.cancel()
            with contextlib.suppress(Exception, asyncio.CancelledError):
                await receive
        await leave(user_id, socket_id)

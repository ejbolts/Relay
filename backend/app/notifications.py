from __future__ import annotations

import asyncio
import base64
import json
import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import RLock
from typing import TYPE_CHECKING

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from requests import RequestException
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .config import Settings
from .expo_delivery import (
    INACTIVE_WORKOUT_ALERT,
    ExpoAlert,
    LocalReminder,
    collapse_id_for,
    expo_dispatcher,
)
from .models import ActiveWorkoutReminder, ActiveWorkoutSync, PushSubscription, User
from .push_security import MAX_PUSH_SUBSCRIPTIONS, PushSession, validate_push_endpoint

if TYPE_CHECKING:
    from collections.abc import Callable

logger = logging.getLogger(__name__)


def _vapid_private_key(path: Path) -> ec.EllipticCurvePrivateKey:
    if path.exists():
        return serialization.load_pem_private_key(path.read_bytes(), password=None)
    path.parent.mkdir(parents=True, exist_ok=True)
    key = ec.generate_private_key(ec.SECP256R1())
    path.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    return key


def vapid_public_key(settings: Settings) -> str:
    key = _vapid_private_key(settings.web_push_vapid_private_key_path)
    raw = key.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def push_available(settings: Settings) -> bool:
    try:
        import pywebpush  # noqa: F401
    except ImportError:
        return False
    vapid_public_key(settings)
    return True


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def send_push_notification(
    session_factory: Callable[[], Session],
    settings: Settings,
    *,
    title: str,
    body: str,
    user_id: str,
    endpoint: str | None = None,
    url: str = "/",
    tag: str | None = None,
    data: dict | None = None,
    local_reminder: LocalReminder | None = None,
    ttl_seconds: int | None = None,
    native_title: str | None = None,
    native_body: str | None = None,
    dedupe_key: str | None = None,
    native_expires_at_ms: int | None = None,
) -> bool:
    """Alerts one account's devices: its web push subscriptions and its native apps.

    With an ``endpoint`` only that browser is alerted, as for the rest timer it started. The
    native apps are alerted in the background (``expo_delivery``); the result is Web Push's alone,
    so a native alert never changes when the browsers' alert is retried. ``native_title`` and
    ``native_body`` replace text the phone would show even after its account signed out there.
    """
    if endpoint is None:
        expo_dispatcher.submit(
            session_factory,
            settings,
            ExpoAlert(
                user_id=user_id,
                title=native_title or title,
                body=native_body or body,
                data={"url": url, "tag": tag, **(data or {})},
                local_reminder=local_reminder,
                ttl_seconds=ttl_seconds,
                dedupe_key=dedupe_key,
                expires_at_ms=native_expires_at_ms,
                collapse_id=collapse_id_for(tag),
            ),
        )
    return _send_web_push(
        session_factory,
        settings,
        title=title,
        body=body,
        user_id=user_id,
        endpoint=endpoint,
        url=url,
        tag=tag,
    )


def _send_web_push(
    session_factory: Callable[[], Session],
    settings: Settings,
    *,
    title: str,
    body: str,
    user_id: str,
    endpoint: str | None,
    url: str,
    tag: str | None,
) -> bool:
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        logger.warning("Push notification skipped because pywebpush is not installed")
        return False

    key_path = settings.web_push_vapid_private_key_path
    _vapid_private_key(key_path)
    with session_factory() as db:
        # Notifications always belong to exactly one account; never fan out to everyone.
        query = select(PushSubscription).where(PushSubscription.user_id == user_id)
        if endpoint is not None:
            query = query.where(PushSubscription.endpoint == endpoint)
        subscriptions = list(db.scalars(query.limit(MAX_PUSH_SUBSCRIPTIONS)))

    delivered = False
    stale_ids: list[str] = []
    for subscription in subscriptions:
        try:
            validate_push_endpoint(subscription.endpoint)
        except ValueError:
            stale_ids.append(subscription.id)
            continue
        try:
            with PushSession() as transport:
                response = webpush(
                    subscription_info={
                        "endpoint": subscription.endpoint,
                        "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                    },
                    data=json.dumps({"title": title, "body": body, "url": url, "tag": tag}),
                    vapid_private_key=str(key_path),
                    vapid_claims={"sub": settings.web_push_contact_email},
                    timeout=10,
                    requests_session=transport,
                )
            delivered = delivered or (response is None or 200 <= response.status_code < 300)
        except (WebPushException, RequestException, ValueError) as error:
            response = getattr(error, "response", None)
            if response is not None and response.status_code in {404, 410}:
                stale_ids.append(subscription.id)
            else:
                logger.warning("Could not deliver push notification (%s)", type(error).__name__)

    if stale_ids:
        with session_factory() as db:
            db.execute(delete(PushSubscription).where(PushSubscription.id.in_(stale_ids)))
            db.commit()

    return delivered


INACTIVE_AFTER = timedelta(minutes=45)


def workout_reminder_data(started_at: str | None) -> dict:
    """Which workout a reminder is about, as the app's own reminder records it."""
    try:
        return {"kind": "workout", "startedAt": int(started_at) if started_at else None}
    except ValueError:
        return {"kind": "workout", "startedAt": None}


def _due_reminders(now: datetime):
    return select(ActiveWorkoutReminder).where(
        ActiveWorkoutReminder.due_at <= now,
        ActiveWorkoutReminder.delivered.is_(False),
        ActiveWorkoutReminder.cancelled.is_(False),
    )


def _inactive_workouts(now: datetime):
    return (
        select(ActiveWorkoutSync)
        .join(User)
        .where(
            ActiveWorkoutSync.draft.is_not(None),
            ActiveWorkoutSync.last_activity_at <= now - INACTIVE_AFTER,
            ActiveWorkoutSync.reminder_delivered.is_(False),
            User.disabled_at.is_(None),
        )
    )


class ActiveWorkoutReminderScheduler:
    def __init__(self, session_factory: Callable[[], Session], settings: Settings) -> None:
        self.session_factory = session_factory
        self.settings = settings
        self._task: asyncio.Task[None] | None = None
        self._lock = RLock()

    def start(self) -> None:
        self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)

    def schedule(self, *, endpoint: str, timer_id: str, started_at: float, user_id: str) -> None:
        with self._lock, self.session_factory() as db:
            reminder = db.get(ActiveWorkoutReminder, endpoint)
            if reminder and reminder.timer_id == timer_id and reminder.user_id == user_id:
                return  # Reconnecting must not postpone or repeat the same reminder.
            if reminder is None:
                reminder = ActiveWorkoutReminder(endpoint=endpoint)
                db.add(reminder)
            reminder.user_id = user_id
            reminder.timer_id = timer_id
            reminder.due_at = datetime.fromtimestamp(started_at, UTC) + timedelta(hours=2)
            reminder.delivered = False
            reminder.cancelled = False
            db.commit()

    def cancel(
        self, *, endpoint: str, timer_id: str | None = None, user_id: str | None = None
    ) -> None:
        with self._lock, self.session_factory() as db:
            reminder = db.get(ActiveWorkoutReminder, endpoint)
            if (
                reminder
                and (user_id is None or reminder.user_id == user_id)
                and (timer_id is None or reminder.timer_id == timer_id)
            ):
                reminder.cancelled = True
                db.commit()

    def deliver_due(self) -> None:
        self.deliver_inactive()
        with self._lock, self.session_factory() as db:
            reminders = list(db.scalars(_due_reminders(datetime.now(UTC))))
            for reminder in reminders:
                shared = db.get(ActiveWorkoutSync, reminder.user_id) if reminder.user_id else None
                if shared is not None and shared.started_at == reminder.timer_id:
                    # Updated clients use activity across all devices instead of elapsed time.
                    reminder.cancelled = True
                    db.commit()
                    continue
                if (
                    reminder.user_id is None
                    or db.scalar(
                        select(PushSubscription.id).where(
                            PushSubscription.endpoint == reminder.endpoint,
                            PushSubscription.user_id == reminder.user_id,
                        )
                    )
                    is None
                ):
                    reminder.cancelled = True
                    db.commit()
                    continue
                delivered = send_push_notification(
                    self.session_factory,
                    self.settings,
                    title="Workout still active",
                    body=(
                        "Your workout has been running for 2 hours. Still training? "
                        "Finish and save it when you're done."
                    ),
                    user_id=reminder.user_id,
                    endpoint=reminder.endpoint,
                    url="/#log",
                    tag="active-workout",
                )
                reminder.delivered = delivered
                db.commit()

    def deliver_inactive(self) -> None:
        """One push per inactivity period, including when all app windows are closed."""
        with self.session_factory() as db:
            candidates = list(db.scalars(_inactive_workouts(datetime.now(UTC))))
            for row in candidates:
                if row.draft is None:
                    continue
                claimed = db.execute(
                    update(ActiveWorkoutSync)
                    .where(
                        ActiveWorkoutSync.user_id == row.user_id,
                        ActiveWorkoutSync.revision == row.revision,
                        ActiveWorkoutSync.reminder_delivered.is_(False),
                    )
                    .values(reminder_delivered=True)
                )
                db.commit()
                if claimed.rowcount != 1:
                    continue
                due_ms = int((_aware(row.last_activity_at) + INACTIVE_AFTER).timestamp() * 1000)
                delivered = send_push_notification(
                    self.session_factory,
                    self.settings,
                    title="Still working out?",
                    body=(
                        "No workout activity for 45 minutes. "
                        "Resume your workout or finish and save it."
                    ),
                    user_id=row.user_id,
                    url="/#log",
                    tag=INACTIVE_WORKOUT_ALERT,
                    # The app opens the workout it is about, as for its own reminder.
                    data=workout_reminder_data(row.started_at),
                    local_reminder=LocalReminder(workout=row.started_at, due_ms=due_ms),
                    # A reminder that reaches a phone long after it was due only confuses.
                    native_expires_at_ms=due_ms + 30 * 60_000,
                    # Retried for the browsers until they get it; the apps get it once.
                    dedupe_key=f"inactive:{row.user_id}:{row.revision}",
                )
                if not delivered:
                    db.execute(
                        update(ActiveWorkoutSync)
                        .where(
                            ActiveWorkoutSync.user_id == row.user_id,
                            ActiveWorkoutSync.revision == row.revision,
                        )
                        .values(reminder_delivered=False)
                    )
                    db.commit()

    def deliver_auto_saves(self) -> None:
        """Save workouts left running past their owner's auto-save time, then tell them."""
        # Imported here: the save path depends on the tracker, which loads after this module.
        from .workout_auto_save import save_due_workouts

        for saved in save_due_workouts(self.session_factory, self.settings):
            send_push_notification(
                self.session_factory,
                self.settings,
                title="Workout saved",
                body=f"{saved.name} was saved automatically.",
                native_body="Your workout was saved automatically.",
                user_id=saved.user_id,
                url="/#history",
                # Replaces the earlier "Still working out?" alert on the phone.
                tag="inactive-workout",
            )

    def _pending_work(self) -> tuple[bool, bool]:
        """One query on quiet ticks. Delivery still rechecks eligibility after any saves."""
        now = datetime.now(UTC)
        prepared = select(ActiveWorkoutSync.user_id).where(
            ActiveWorkoutSync.draft.is_not(None), ActiveWorkoutSync.auto_save.is_not(None)
        )
        with self.session_factory() as db:
            save, remind = db.execute(
                select(
                    prepared.exists(),
                    _inactive_workouts(now).exists() | _due_reminders(now).exists(),
                )
            ).one()
        return save, remind

    async def _poll(self) -> None:
        save, remind = await asyncio.to_thread(self._pending_work)
        if save:
            try:
                await asyncio.to_thread(self.deliver_auto_saves)
            except Exception:
                logger.exception("Could not auto-save unfinished workouts")
        if remind:
            await asyncio.to_thread(self.deliver_due)

    async def _run(self) -> None:
        while True:
            try:
                await self._poll()
            except Exception:
                logger.exception("Could not deliver active workout reminders")
            await asyncio.sleep(15)


class RestTimerNotificationScheduler:
    def __init__(
        self,
        session_factory: Callable[[], Session],
        settings: Settings,
    ) -> None:
        self.session_factory = session_factory
        self.settings = settings
        self._tasks: dict[str, tuple[str, asyncio.Task[None]]] = {}

    def schedule(self, *, endpoint: str, timer_id: str, delay_seconds: int, user_id: str) -> None:
        self._cancel_endpoint(endpoint)
        task = asyncio.create_task(
            self._deliver(endpoint=endpoint, delay_seconds=delay_seconds, user_id=user_id)
        )
        self._tasks[endpoint] = (timer_id, task)
        task.add_done_callback(lambda completed: self._discard(endpoint, completed))

    def cancel(self, *, endpoint: str, timer_id: str) -> None:
        current = self._tasks.get(endpoint)
        if current is not None and current[0] == timer_id:
            self._cancel_endpoint(endpoint)

    def cancel_endpoint(self, endpoint: str) -> None:
        self._cancel_endpoint(endpoint)

    async def stop(self) -> None:
        tasks = [task for _, task in self._tasks.values()]
        self._tasks.clear()
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

    def _cancel_endpoint(self, endpoint: str) -> None:
        current = self._tasks.pop(endpoint, None)
        if current is not None:
            current[1].cancel()

    def _discard(self, endpoint: str, completed: asyncio.Task[None]) -> None:
        current = self._tasks.get(endpoint)
        if current is not None and current[1] is completed:
            self._tasks.pop(endpoint, None)

    async def _deliver(self, *, endpoint: str, delay_seconds: int, user_id: str) -> None:
        await asyncio.sleep(delay_seconds)
        await asyncio.to_thread(
            send_push_notification,
            self.session_factory,
            self.settings,
            title="Rest complete",
            body="Time for your next set.",
            user_id=user_id,
            endpoint=endpoint,
            url="/#log",
            tag="rest-timer",
        )

"""Hint to friends' open windows that what they can see of a member just changed.

A friend's saved, edited or deleted workout, its photos, reactions and comments, the name, photo
and border shown beside it, and changes to who can see what, all change friends' Social feed,
Home's friends card and the member's shared profile. Those screens used to find out on their next
timed read (one to one and a half minutes). Now each committed change sends
``{"type": "friend_activity", "user_id": <member>}`` over the presence socket to the windows that
show that member's workouts: the member's own, and those of friends whose feed includes them (the
rules of ``sharing.shared_friend_ids``). The app then reads again only what it has on screen.
Nothing else travels: each window reads what its own account may see.

Changes are noted on the database session (``mark``) and sent only after it commits, so a
rolled-back change never announces anything. Saved workouts, their photos and the member's shown
name, photo, border and disabling are noted automatically whenever the session writes them;
reactions, comments, friendships and sharing choices note themselves where they are changed.
Older apps ignore the unknown message type and keep their timed reads.
"""

from __future__ import annotations

from itertools import chain

from sqlalchemy import event, inspect
from sqlalchemy.orm import Session

from .models import TrainingWorkout, User, WorkoutPhoto
from .presence import after_commit_notice, hub

_PENDING_KEY = "pending_friend_activity"

# Who hears about a member's change, widest last (``mark`` keeps the widest asked for):
#   OWN      the member's own windows (their friend requests and friends changed),
#   FRIENDS  also friends whose feed shows the member, while the member shares,
#   SHARING  also those friends when the member does not share (or just stopped): their feeds
#            must drop what they can no longer see.
OWN, FRIENDS, SHARING = 0, 1, 2


def mark(db: Session, *user_ids: str | None, audience: int = FRIENDS) -> None:
    """Announce, once ``db`` commits, that these members' activity changed for ``audience``."""
    if not db.in_transaction():
        # A rollback only forgets marks inside a transaction, so start one here.
        db.begin()
    pending: dict[str, int] = db.info.setdefault(_PENDING_KEY, {})
    for user_id in user_ids:
        if user_id:
            pending[user_id] = max(pending.get(user_id, OWN), audience)


# What friends' feeds show of the member themselves.
_SHOWN_PROFILE = ("display_name", "profile_photo_filename", "profile_border")


@event.listens_for(Session, "before_flush")
def _note_written_activity(session: Session, _context, _instances) -> None:
    for item in chain(session.new, session.dirty, session.deleted):
        if isinstance(item, User):
            if item in session.dirty:
                changed = inspect(item).attrs
                if changed.disabled_at.history.has_changes():
                    mark(session, item.id, audience=SHARING)
                elif any(changed[name].history.has_changes() for name in _SHOWN_PROFILE):
                    mark(session, item.id)
            continue
        if isinstance(item, TrainingWorkout):
            if item.is_sample:
                continue
        elif not isinstance(item, WorkoutPhoto):
            continue
        if item in session.dirty and not session.is_modified(item):
            continue
        mark(session, item.user_id)


@event.listens_for(Session, "after_commit")
def _announce(session: Session) -> None:
    pending = session.info.pop(_PENDING_KEY, None)
    if pending:
        with after_commit_notice():
            hub.friend_activity(pending)


@event.listens_for(Session, "after_rollback")
def _discard(session: Session) -> None:
    session.info.pop(_PENDING_KEY, None)

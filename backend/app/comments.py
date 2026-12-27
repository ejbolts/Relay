"""Workout discussion, always checked against current sharing access.

Who sees a comment: on your own workout you see, are told about and can delete every comment;
everyone else sees only those by members whose profile they can see. A disabled member's comments,
and those of a member blocked by or blocking the workout's owner, are hidden from everyone. So
nobody ever sees a comment on your workout that you don't.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass

from fastapi import HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, delete, or_, select
from sqlalchemy.exc import IntegrityError

from . import friend_activity
from .auth import CurrentUser, as_utc
from .errors import api_error
from .models import (
    CommentNotification,
    CommentReaction,
    ProfileBlock,
    ProfileSharing,
    TrainingWorkout,
    User,
    WorkoutComment,
    WorkoutReaction,
    utc_now,
)
from .presence import hub
from .profile_borders import worn_border
from .reactions import ordered_counts
from .sharing import (
    ACCEPTED,
    PRIVATE,
    PUBLIC,
    Db,
    FeedFriend,
    Reaction,
    ReactionChoice,
    ReactionCount,
    WorkoutReactions,
    blocked_member_ids,
    friendships_of,
    photo_url,
    reaction_summaries,
    sharing_choices,
    sharing_router,
    viewable_member,
)


class CommentBody(BaseModel):
    body: str = Field(min_length=1, max_length=280)

    @field_validator("body")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Enter a comment.")
        return value.strip()


class CommentCreate(CommentBody):
    reply_to_id: str | None = None
    reaction: Reaction | None = None


def discussion_workout(db, user, workout_id):
    workout = db.get(TrainingWorkout, workout_id)
    if workout is None or workout.is_sample or workout.user_id is None:
        raise api_error(404, "workout_not_found", "That workout is not shared with you.")
    if workout.user_id != user.id:
        viewable_member(db, user, workout.user_id)
    return workout


def member_visibility_map(
    db, user: User, member_ids: Iterable[str]
) -> tuple[dict[str, bool], dict[str, User]]:
    """Batch-resolve which ``member_ids`` ``user`` can view, matching ``viewable_member`` rules."""
    unique_ids = set(member_ids)
    visible: dict[str, bool] = {}
    users: dict[str, User] = {}
    if user.id in unique_ids:
        visible[user.id] = True
        users[user.id] = user
    others = unique_ids - {user.id}
    if not others:
        return visible, users
    locked = sharing_choices(db, user.id).visibility == PRIVATE
    blocked = blocked_member_ids(db, user.id)
    friendships = friendships_of(db, user.id)
    rows = db.execute(
        select(User, ProfileSharing)
        .outerjoin(ProfileSharing, ProfileSharing.user_id == User.id)
        .where(User.id.in_(others))
    ).all()
    for member, sharing in rows:
        users[member.id] = member
        if (
            locked
            or member.disabled_at is not None
            or sharing is None
            or sharing.visibility == PRIVATE
            or member.id in blocked
        ):
            visible[member.id] = False
            continue
        friendship = friendships.get(member.id)
        visible[member.id] = sharing.visibility == PUBLIC or (
            friendship is not None and friendship.status == ACCEPTED
        )
    for member_id in others:
        visible.setdefault(member_id, False)
    return visible, users


@dataclass(frozen=True)
class CommentAudience:
    """The rule at the top of this module, for one viewer and a batch of workouts and authors."""

    viewer_id: str
    # Whose profile the viewer can see, and the members themselves.
    visible: dict[str, bool]
    members: dict[str, User]
    # (workout owner, author) pairs with a block between them, whoever blocked whom.
    blocked: set[tuple[str, str]]

    def sees(self, owner_id: str, author_id: str) -> bool:
        """Whether the viewer sees what ``author_id`` writes on ``owner_id``'s workouts."""
        author = self.members.get(author_id)
        if (
            author is None
            or author.disabled_at is not None
            or (owner_id, author_id) in self.blocked
        ):
            return False
        return owner_id == self.viewer_id or self.visible.get(author_id, False)


def comment_audience(
    db, viewer: User, owner_ids: Iterable[str], author_ids: Iterable[str]
) -> CommentAudience:
    owners, authors = set(owner_ids), set(author_ids)
    visible, members = member_visibility_map(db, viewer, owners | authors)
    blocks = db.execute(
        select(ProfileBlock.blocker_id, ProfileBlock.blocked_id).where(
            or_(
                and_(ProfileBlock.blocker_id.in_(owners), ProfileBlock.blocked_id.in_(authors)),
                and_(ProfileBlock.blocker_id.in_(authors), ProfileBlock.blocked_id.in_(owners)),
            )
        )
    )
    blocked = {pair for one, other in blocks for pair in ((one, other), (other, one))}
    return CommentAudience(viewer.id, visible, members, blocked)


def member_visible(db, user, member_id):
    if member_id == user.id:
        return True
    try:
        viewable_member(db, user, member_id)
        return True
    except HTTPException:
        return False


def _filter_visible_comments(
    rows: list[WorkoutComment], owner_id: str, audience: CommentAudience
) -> list[WorkoutComment]:
    """One workout's comments the viewer sees; a reply needs the comments it answers."""
    cache: dict[str, bool] = {}
    pending = list(rows)
    while pending:
        remaining = []
        for row in pending:
            targets = {row.parent_id, row.reply_to_id} - {None}
            if not audience.sees(owner_id, row.user_id):
                cache[row.id] = False
            elif targets.issubset(cache):
                cache[row.id] = all(cache[target] for target in targets)
            else:
                remaining.append(row)
        if len(remaining) == len(pending):
            break
        pending = remaining
    return [row for row in rows if cache.get(row.id, False)]


def visible_comments_by_workout(
    db, user: User | None, workout_ids: list[str]
) -> dict[str, list[WorkoutComment]]:
    """Batch-resolve visible comments for multiple workouts in a fixed number of queries."""
    grouped: dict[str, list[WorkoutComment]] = {workout_id: [] for workout_id in workout_ids}
    if not workout_ids or user is None:
        return grouped
    owners: dict[str, str] = {}
    by_workout: dict[str, list[WorkoutComment]] = defaultdict(list)
    for row, owner_id in db.execute(
        select(WorkoutComment, TrainingWorkout.user_id)
        .join(TrainingWorkout, TrainingWorkout.id == WorkoutComment.workout_id)
        .where(WorkoutComment.workout_id.in_(workout_ids), TrainingWorkout.user_id.is_not(None))
    ):
        owners[row.workout_id] = owner_id
        by_workout[row.workout_id].append(row)
    if not by_workout:
        return grouped
    authors = {row.user_id for rows in by_workout.values() for row in rows}
    audience = comment_audience(db, user, owners.values(), authors)
    for workout_id, rows in by_workout.items():
        grouped[workout_id] = _filter_visible_comments(rows, owners[workout_id], audience)
    return grouped


def visible_comment_counts(db, user: User | None, workout_ids: list[str]) -> dict[str, int]:
    """Visible comment counts for a batch of workouts."""
    by_workout = visible_comments_by_workout(db, user, workout_ids)
    return {workout_id: len(by_workout.get(workout_id, ())) for workout_id in workout_ids}


def visible_comments(db, user, workout_id):
    return visible_comments_by_workout(db, user, [workout_id]).get(workout_id, [])


def checked_comment(db, user, comment_id):
    comment = db.get(WorkoutComment, comment_id)
    if comment is not None:
        discussion_workout(db, user, comment.workout_id)
        if any(row.id == comment_id for row in visible_comments(db, user, comment.workout_id)):
            return comment
    raise api_error(404, "comment_not_found", "That comment is not available.")


def member_cards(db, viewer: User, member_ids: Iterable[str]) -> dict[str, FeedFriend]:
    """The members as ``viewer`` sees them beside what they wrote: always their name, but their
    photo and border only when the viewer can find their profile, as in ``visible_member``."""
    locked = sharing_choices(db, viewer.id).visibility == PRIVATE
    cards = {}
    for member, visibility in db.execute(
        select(User, ProfileSharing.visibility)
        .outerjoin(ProfileSharing, ProfileSharing.user_id == User.id)
        .where(User.id.in_(set(member_ids)))
    ):
        found = member.id == viewer.id or not (locked or visibility in (None, PRIVATE))
        cards[member.id] = FeedFriend(
            id=member.id,
            display_name=member.display_name,
            profile_photo_url=photo_url(member) if found else None,
            profile_border=worn_border(member) if found else None,
        )
    return cards


def read_comments(
    db,
    user: User,
    rows: list[WorkoutComment],
    *,
    workout_owner_id: str | None = None,
    all_comments_by_id: dict[str, WorkoutComment] | None = None,
) -> list[dict]:
    """Serialize a batch of comments without per-row reaction, author or workout lookups."""
    if not rows:
        return []
    comment_ids = [row.id for row in rows]
    if workout_owner_id is not None:
        workout_owners = {row.workout_id: workout_owner_id for row in rows}
    else:
        workout_owners = dict(
            db.execute(
                select(TrainingWorkout.id, TrainingWorkout.user_id).where(
                    TrainingWorkout.id.in_({row.workout_id for row in rows})
                )
            ).all()
        )
    # Reactions follow the rule for comments: a block with the workout's owner hides them too.
    blocked_with = {
        member_id: blocked_member_ids(db, member_id)
        for member_id in {user.id, *workout_owners.values()}
    }
    hidden_from_comment = {
        row.id: blocked_with[user.id] | blocked_with[workout_owners[row.workout_id]] for row in rows
    }
    counts_by_comment: dict[str, Counter[str]] = {cid: Counter() for cid in comment_ids}
    yours_by_comment: dict[str, str | None] = {cid: None for cid in comment_ids}
    for comment_id, actor_id, reaction_kind in db.execute(
        select(CommentReaction.comment_id, CommentReaction.user_id, CommentReaction.reaction)
        .join(User, User.id == CommentReaction.user_id)
        .where(
            CommentReaction.comment_id.in_(comment_ids),
            User.disabled_at.is_(None),
        )
    ):
        if actor_id in hidden_from_comment[comment_id]:
            continue
        counts_by_comment[comment_id][reaction_kind] += 1
        if actor_id == user.id:
            yours_by_comment[comment_id] = reaction_kind

    targets: dict[str, WorkoutComment] = dict(all_comments_by_id or {})
    missing_targets = {
        row.reply_to_id for row in rows if row.reply_to_id and row.reply_to_id not in targets
    }
    if missing_targets:
        for target in db.scalars(
            select(WorkoutComment).where(WorkoutComment.id.in_(missing_targets))
        ):
            targets[target.id] = target

    user_ids = {row.user_id for row in rows}
    for row in rows:
        target = targets.get(row.reply_to_id) if row.reply_to_id else None
        if target is not None:
            user_ids.add(target.user_id)
    cards = member_cards(db, user, user_ids)

    result = []
    for row in rows:
        target = targets.get(row.reply_to_id) if row.reply_to_id else None
        result.append(
            dict(
                id=row.id,
                author=cards[row.user_id],
                body=row.body,
                reaction=row.reaction,
                parent_id=row.parent_id,
                reply_to=cards[target.user_id] if target else None,
                created_at=as_utc(row.created_at),
                edited_at=as_utc(row.edited_at) if row.edited_at else None,
                can_edit=row.user_id == user.id,
                can_delete=row.user_id == user.id or workout_owners.get(row.workout_id) == user.id,
                reactions=WorkoutReactions(
                    counts=[
                        ReactionCount(reaction=kind, count=count)
                        for kind, count in ordered_counts(counts_by_comment[row.id])
                    ],
                    yours=yours_by_comment[row.id],
                ),
            )
        )
    return result


def read_comment(db, user, row):
    return read_comments(db, user, [row])[0]


@sharing_router.get("/workouts/{workout_id}/comments")
def comments(workout_id: str, user: CurrentUser, db: Db, offset: int = Query(0, ge=0)):
    workout = discussion_workout(db, user, workout_id)
    rows = sorted(visible_comments(db, user, workout_id), key=lambda row: (row.created_at, row.id))
    roots = [row for row in rows if row.parent_id is None]
    page = roots[offset : offset + 20]
    ids = {row.id for row in page}
    page_rows = [row for row in rows if row.id in ids or row.parent_id in ids]
    summary = reaction_summaries(db, user.id, [workout_id], comment_counts={workout_id: len(rows)})[
        workout_id
    ]
    return dict(
        total=len(rows),
        reactions=summary,
        next_offset=offset + 20 if len(roots) > offset + 20 else None,
        items=read_comments(
            db,
            user,
            page_rows,
            workout_owner_id=workout.user_id,
            all_comments_by_id={row.id: row for row in rows},
        ),
    )


def notify(db, row, actor_id, recipient_id, kind, reaction=None):
    if actor_id != recipient_id:
        db.add(
            CommentNotification(
                comment_id=row.id,
                actor_id=actor_id,
                recipient_id=recipient_id,
                kind=kind,
                reaction=reaction,
            )
        )


@sharing_router.post("/workouts/{workout_id}/comments", status_code=201)
def create_comment(workout_id: str, payload: CommentCreate, user: CurrentUser, db: Db):
    workout = discussion_workout(db, user, workout_id)
    target = checked_comment(db, user, payload.reply_to_id) if payload.reply_to_id else None
    if target and target.workout_id != workout_id:
        raise api_error(404, "comment_not_found", "That comment is not available.")
    row = WorkoutComment(
        workout_id=workout_id,
        user_id=user.id,
        body=payload.body,
        reaction=payload.reaction,
        parent_id=(target.parent_id or target.id) if target else None,
        reply_to_id=target.id if target else None,
    )
    db.add(row)
    db.flush()
    if payload.reaction and workout.user_id != user.id:
        existing = db.get(WorkoutReaction, (workout_id, user.id))
        if existing is None:
            db.add(
                WorkoutReaction(workout_id=workout_id, user_id=user.id, reaction=payload.reaction)
            )
        elif existing.reaction != payload.reaction:
            existing.reaction = payload.reaction
            existing.created_at = utc_now()
            existing.notification_seen = False
    recipients = {workout.user_id, target.user_id if target else workout.user_id}
    for recipient in recipients:
        notify(db, row, user.id, recipient, "reply" if target else "comment")
    # Comment counts (and any reaction the comment carried) show on feeds.
    friend_activity.mark(db, workout.user_id)
    db.commit()
    hub.notifications_changed(*(recipients - {user.id}))
    return read_comment(db, user, row)


@sharing_router.patch("/comments/{comment_id}")
def edit_comment(comment_id: str, payload: CommentBody, user: CurrentUser, db: Db):
    row = checked_comment(db, user, comment_id)
    if row.user_id != user.id:
        raise api_error(403, "comment_owner_required", "You can only edit your own comments.")
    row.body, row.edited_at = payload.body, utc_now()
    db.commit()
    hub.notifications_changed(*notice_recipients(db, row.workout_id))
    return read_comment(db, user, row)


@sharing_router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(comment_id: str, user: CurrentUser, db: Db):
    row = checked_comment(db, user, comment_id)
    if row.user_id != user.id and db.get(TrainingWorkout, row.workout_id).user_id != user.id:
        raise api_error(403, "comment_owner_required", "You cannot delete that comment.")
    recipients = notice_recipients(db, row.workout_id)
    friend_activity.mark(db, db.get(TrainingWorkout, row.workout_id).user_id)
    db.delete(row)
    db.commit()
    hub.notifications_changed(*recipients)


@sharing_router.put("/comments/{comment_id}/reaction")
def react(comment_id: str, payload: ReactionChoice, user: CurrentUser, db: Db):
    row = checked_comment(db, user, comment_id)
    current = db.get(CommentReaction, (comment_id, user.id))
    if current is None or current.reaction != payload.reaction:
        if current:
            current.reaction = payload.reaction
        else:
            db.add(
                CommentReaction(comment_id=comment_id, user_id=user.id, reaction=payload.reaction)
            )
        db.execute(
            delete(CommentNotification).where(
                CommentNotification.comment_id == comment_id,
                CommentNotification.actor_id == user.id,
                CommentNotification.kind == "comment_reaction",
            )
        )
        notify(db, row, user.id, row.user_id, "comment_reaction", payload.reaction)
        try:
            db.commit()
            if row.user_id != user.id:
                hub.notifications_changed(row.user_id)
        except IntegrityError:
            db.rollback()
    return read_comment(db, user, row)


@sharing_router.delete("/comments/{comment_id}/reaction")
def unreact(comment_id: str, user: CurrentUser, db: Db):
    row = checked_comment(db, user, comment_id)
    db.execute(
        delete(CommentReaction).where(
            CommentReaction.comment_id == comment_id, CommentReaction.user_id == user.id
        )
    )
    db.execute(
        delete(CommentNotification).where(
            CommentNotification.comment_id == comment_id,
            CommentNotification.actor_id == user.id,
            CommentNotification.kind == "comment_reaction",
        )
    )
    db.commit()
    if row.user_id != user.id:
        hub.notifications_changed(row.user_id)
    return read_comment(db, user, row)


def notice_recipients(db, workout_id):
    """Include reply recipients whose notices change when a thread is edited or deleted."""
    return set(
        db.scalars(
            select(CommentNotification.recipient_id)
            .join(WorkoutComment, WorkoutComment.id == CommentNotification.comment_id)
            .where(WorkoutComment.workout_id == workout_id)
        )
    )


def comment_notices(db, user):
    notices = list(
        db.scalars(
            select(CommentNotification)
            .where(CommentNotification.recipient_id == user.id)
            .order_by(CommentNotification.created_at.desc())
            .limit(100)
        )
    )
    if not notices:
        return []
    comment_ids = {notice.comment_id for notice in notices}
    target_comments = {
        row.id: row
        for row in db.scalars(select(WorkoutComment).where(WorkoutComment.id.in_(comment_ids)))
    }
    workout_ids = {row.workout_id for row in target_comments.values()}
    workouts = {
        workout.id: workout
        for workout in db.scalars(
            select(TrainingWorkout).where(
                TrainingWorkout.id.in_(workout_ids),
                TrainingWorkout.is_sample.is_(False),
                TrainingWorkout.user_id.is_not(None),
            )
        )
    }
    valid_workout_ids = list(workouts)
    all_workout_comments = (
        list(
            db.scalars(
                select(WorkoutComment).where(WorkoutComment.workout_id.in_(valid_workout_ids))
            )
        )
        if valid_workout_ids
        else []
    )
    audience = comment_audience(
        db,
        user,
        {workout.user_id for workout in workouts.values()},
        {notice.actor_id for notice in notices} | {row.user_id for row in all_workout_comments},
    )
    comments_by_workout: dict[str, list[WorkoutComment]] = defaultdict(list)
    for row in all_workout_comments:
        comments_by_workout[row.workout_id].append(row)
    visible_ids_by_workout = {
        wid: {row.id for row in _filter_visible_comments(rows, workouts[wid].user_id, audience)}
        for wid, rows in comments_by_workout.items()
    }
    cards = member_cards(db, user, {notice.actor_id for notice in notices})
    result = []
    for notice in notices:
        row = target_comments.get(notice.comment_id)
        if row is None:
            continue
        workout = workouts.get(row.workout_id)
        if workout is None:
            continue
        if workout.user_id != user.id and not audience.visible.get(workout.user_id, False):
            continue
        if row.id not in visible_ids_by_workout.get(row.workout_id, ()):
            continue
        if not audience.sees(workout.user_id, notice.actor_id):
            continue
        result.append(
            dict(
                **cards[notice.actor_id].model_dump(),
                notice_id=notice.id,
                kind=notice.kind,
                since=as_utc(notice.created_at),
                is_read=notice.is_read,
                comment_id=row.id,
                workout_id=row.workout_id,
                workout_name=workout.name,
                body=row.body,
                reaction=notice.reaction,
            )
        )
        if len(result) == 20:
            break
    return result

"""Account-owned date boundaries. Workouts and lifetime records are never moved or reset.

Besides the blocks, the account can keep fresh-start dates: training fresh starts are PR
baselines outside blocks, and body fresh starts are where body graphs open.
"""

from __future__ import annotations

from bisect import bisect_right
from datetime import date
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from .account_limits import limit_save_rate
from .auth import CurrentUser, get_current_user
from .database import get_db
from .member_day import member_today
from .models import TrainingWorkout
from .read_cache import conditional_read
from .training_metrics import get_setting, set_setting
from .training_time import is_cardio_only_workout

KEY = "training_blocks"


class BlockInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    start_date: date
    # Optional inclusive target used for "days left"; it never ends the block by itself.
    planned_end_date: date | None = None
    # A lighter recovery block. Its summary has no comparison and later blocks compare with the
    # last regular block instead. Older apps omit it, so updates keep the saved value.
    deload: bool = False
    # The block's colour on timelines, as #rrggbb; none uses the app's palette. Older apps omit
    # it, so updates keep the saved value.
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Enter a block name.")
        return value.strip()

    @model_validator(mode="after")
    def planned_end_after_start(self) -> BlockInput:
        if self.planned_end_date and self.planned_end_date <= self.start_date:
            raise ValueError("The planned end must be after the start date.")
        return self


class TrainingBlock(BlockInput):
    id: str
    end_date: date | None = None  # Exclusive; the next block owns its start date.


class TrainingBlocks(BaseModel):
    blocks: list[TrainingBlock] = Field(default_factory=list)
    # Account-wide PR baselines that work with or without blocks. Each fresh start's records
    # compare with workouts from its date until the next fresh start; all-time records stay.
    fresh_starts: list[date] = Field(default_factory=list)
    # Body graphs open at the latest one. Kept apart from the training fresh starts above, so a
    # new body phase never resets PR baselines and a training break never hides body history.
    body_fresh_starts: list[date] = Field(default_factory=list)


class TrainingBlockRead(TrainingBlock):
    workout_count: int = 0
    # Without cardio-only workouts, as every count shown as "workouts"; older apps read the above.
    strength_workout_count: int = 0


class TrainingBlocksRead(BaseModel):
    """Response-only view: counts are derived on read and never saved with the boundaries."""

    blocks: list[TrainingBlockRead]
    earlier_workout_count: int = 0
    earlier_strength_workout_count: int = 0
    history_start: date | None = None
    fresh_starts: list[date] = Field(default_factory=list)
    body_fresh_starts: list[date] = Field(default_factory=list)


class FreshStartInput(BaseModel):
    """A day PR baselines, or body graphs, start again."""

    start_date: date


def training_blocks(db: Session, user_id: str) -> TrainingBlocks:
    saved = get_setting(db, user_id, KEY, "")
    # Blocks are only ever created by the user; unknown saved keys are ignored.
    config = TrainingBlocks.model_validate_json(saved) if saved else TrainingBlocks()
    blocks = sorted(config.blocks, key=lambda block: block.start_date)
    for index, block in enumerate(blocks):
        block.end_date = blocks[index + 1].start_date if index + 1 < len(blocks) else None
    return TrainingBlocks(
        blocks=blocks,
        fresh_starts=sorted(set(config.fresh_starts)),
        body_fresh_starts=sorted(set(config.body_fresh_starts)),
    )


def block_on(config: TrainingBlocks, day: date) -> TrainingBlock | None:
    return next((block for block in reversed(config.blocks) if block.start_date <= day), None)


def fresh_start_on(config: TrainingBlocks, day: date) -> date | None:
    """The latest fresh start on or before ``day``, whose baseline that day belongs to."""
    index = bisect_right(config.fresh_starts, day)
    return config.fresh_starts[index - 1] if index else None


def with_counts(db: Session, user_id: str, config: TrainingBlocks) -> TrainingBlocksRead:
    rows = db.execute(
        select(
            TrainingWorkout.workout_date,
            func.count(),
            func.sum(case((is_cardio_only_workout(), 0), else_=1)),
        )
        .where(TrainingWorkout.user_id == user_id)
        .group_by(TrainingWorkout.workout_date)
    ).all()
    starts = [block.start_date for block in config.blocks]
    counts = [0] * (len(starts) + 1)  # Index 0 holds workouts before the first block.
    strength = [0] * (len(starts) + 1)
    for day, count, strength_count in rows:
        index = bisect_right(starts, day)
        counts[index] += count
        strength[index] += strength_count
    return TrainingBlocksRead(
        blocks=[
            TrainingBlockRead(
                **block.model_dump(),
                workout_count=counts[index + 1],
                strength_workout_count=strength[index + 1],
            )
            for index, block in enumerate(config.blocks)
        ],
        earlier_workout_count=counts[0],
        earlier_strength_workout_count=strength[0],
        history_start=min((day for day, *_ in rows), default=None),
        fresh_starts=config.fresh_starts,
        body_fresh_starts=config.body_fresh_starts,
    )


def save_blocks(db: Session, user_id: str, config: TrainingBlocks) -> TrainingBlocksRead:
    set_setting(db, user_id, KEY, config.model_dump_json())
    set_setting(db, user_id, "workout_cache_revision", str(uuid4()))
    db.commit()
    return with_counts(db, user_id, training_blocks(db, user_id))


router = APIRouter(
    prefix="/api/training-blocks",
    tags=["training blocks"],
    dependencies=[Depends(get_current_user), Depends(limit_save_rate)],
)
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=TrainingBlocksRead)
def list_blocks(request: Request, response: Response, db: DbSession, user: CurrentUser) -> Response:
    return conditional_read(
        request, response, db, user, lambda: with_counts(db, user.id, training_blocks(db, user.id))
    )


@router.post("", response_model=TrainingBlocksRead, status_code=201)
def create_block(payload: BlockInput, db: DbSession, user: CurrentUser) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    if payload.start_date > member_today():
        raise HTTPException(422, "The start date cannot be in the future.")
    if len(config.blocks) >= 200:
        raise HTTPException(422, "You can save up to 200 training blocks.")
    if any(block.start_date == payload.start_date for block in config.blocks):
        raise HTTPException(422, "A training block already starts on that date.")
    config.blocks.append(TrainingBlock(id=str(uuid4()), **payload.model_dump()))
    return save_blocks(db, user.id, config)


def add_start(starts: list[date], day: date) -> None:
    if day > member_today():
        raise HTTPException(422, "A fresh start cannot be in the future.")
    if day in starts:
        raise HTTPException(422, "A fresh start already begins on that date.")
    if len(starts) >= 100:
        raise HTTPException(422, "You can save up to 100 fresh starts.")
    starts.append(day)


def remove_start(starts: list[date], day: date) -> None:
    if day not in starts:
        raise HTTPException(404, "Fresh start was not found.")
    starts.remove(day)


@router.post("/fresh-starts", response_model=TrainingBlocksRead, status_code=201)
def add_fresh_start(
    payload: FreshStartInput, db: DbSession, user: CurrentUser
) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    add_start(config.fresh_starts, payload.start_date)
    return save_blocks(db, user.id, config)


@router.delete("/fresh-starts/{start_date}", response_model=TrainingBlocksRead)
def remove_fresh_start(start_date: date, db: DbSession, user: CurrentUser) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    remove_start(config.fresh_starts, start_date)
    return save_blocks(db, user.id, config)


@router.post("/body-fresh-starts", response_model=TrainingBlocksRead, status_code=201)
def add_body_fresh_start(
    payload: FreshStartInput, db: DbSession, user: CurrentUser
) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    add_start(config.body_fresh_starts, payload.start_date)
    return save_blocks(db, user.id, config)


@router.delete("/body-fresh-starts/{start_date}", response_model=TrainingBlocksRead)
def remove_body_fresh_start(
    start_date: date, db: DbSession, user: CurrentUser
) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    remove_start(config.body_fresh_starts, start_date)
    return save_blocks(db, user.id, config)


@router.put("/{block_id}", response_model=TrainingBlocksRead)
def update_block(
    block_id: str, payload: BlockInput, db: DbSession, user: CurrentUser
) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    block = next((block for block in config.blocks if block.id == block_id), None)
    if block is None:
        raise HTTPException(404, "Training block was not found.")
    # A block begun on a later day, in another time zone, keeps its start (see member_day).
    if payload.start_date > max(member_today(), block.start_date) or any(
        other.id != block_id and other.start_date == payload.start_date for other in config.blocks
    ):
        raise HTTPException(422, "Choose a unique start date that is not in the future.")
    block.name, block.start_date = payload.name, payload.start_date
    block.planned_end_date = payload.planned_end_date
    if "deload" in payload.model_fields_set:
        block.deload = payload.deload
    if "color" in payload.model_fields_set:
        block.color = payload.color
    return save_blocks(db, user.id, config)


@router.delete("/{block_id}", response_model=TrainingBlocksRead)
def delete_block(block_id: str, db: DbSession, user: CurrentUser) -> TrainingBlocksRead:
    config = training_blocks(db, user.id)
    if not any(block.id == block_id for block in config.blocks):
        raise HTTPException(404, "Training block was not found.")
    config.blocks = [block for block in config.blocks if block.id != block_id]
    return save_blocks(db, user.id, config)

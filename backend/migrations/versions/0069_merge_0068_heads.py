"""Join the two 0068 revisions, which were written in parallel on 0067.

Partial assisted reps and Train together each revise ``0067_custom_reactions``. This revision
changes nothing; it gives ``alembic upgrade head`` a single head again.

Revision ID: 0069_merge_0068_heads
Revises: 0068_partial_assisted_reps, 0068_train_together
"""

revision = "0069_merge_0068_heads"
down_revision = ("0068_partial_assisted_reps", "0068_train_together")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass

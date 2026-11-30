"""Profile badges: the days they were earned, timed challenge runs and the pinned badges."""

import sqlalchemy as sa
from alembic import op

revision = "0071_profile_badges"
down_revision = "0070_profile_border_unlocks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A plain column change: rebuilding the users table would disturb every table that refers to it.
    op.add_column("users", sa.Column("profile_badges", sa.JSON(), nullable=True))
    op.create_table(
        "profile_badge_unlocks",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("badge_key", sa.String(40)),
        sa.Column("earned_on", sa.Date(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("user_id", "badge_key"),
    )
    op.create_table(
        "profile_challenge_runs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("badge_key", sa.String(40), nullable=False),
        sa.Column("started_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_profile_challenge_runs_user_id", "profile_challenge_runs", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_profile_challenge_runs_user_id", table_name="profile_challenge_runs")
    op.drop_table("profile_challenge_runs")
    op.drop_table("profile_badge_unlocks")
    op.drop_column("users", "profile_badges")

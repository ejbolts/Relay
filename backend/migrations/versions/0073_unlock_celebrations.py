"""Unlock celebrations: when each border and badge unlock was celebrated, and from when."""

from datetime import date

import sqlalchemy as sa
from alembic import op

revision = "0073_unlock_celebrations"
down_revision = "0072_profile_badges"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain column changes: rebuilding the users table would disturb every table that refers to it.
    op.add_column("users", sa.Column("celebrations_since", sa.Date(), nullable=True))
    # Accounts that already exist celebrate only what they unlock from now on, so the first
    # visit after this release doesn't replay everything they earned before. The server's own
    # day, as unlock days are.
    op.execute(
        sa.text("UPDATE users SET celebrations_since = :today").bindparams(
            sa.bindparam("today", date.today(), type_=sa.Date())
        )
    )
    for table in ("profile_border_unlocks", "profile_badge_unlocks"):
        op.add_column(table, sa.Column("celebrated_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for table in ("profile_badge_unlocks", "profile_border_unlocks"):
        op.drop_column(table, "celebrated_at")
    op.drop_column("users", "celebrations_since")

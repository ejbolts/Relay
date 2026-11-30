"""Store the earned profile border each account wears.

It also joins the two 0068 migrations, which both follow 0067, back into one line.
"""

import sqlalchemy as sa
from alembic import op

revision = "0069_profile_borders"
down_revision = ("0068_partial_assisted_reps", "0068_train_together")
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A plain column change: rebuilding the users table would disturb every table that refers to it.
    op.add_column("users", sa.Column("profile_border", sa.String(length=40), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "profile_border")

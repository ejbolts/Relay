"""Remember which devices' live-workout saves arrived."""

import sqlalchemy as sa
from alembic import op

revision = "0076_active_workout_recent_saves"
down_revision = "0075_step_rate"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("active_workout_sync", sa.Column("recent_saves", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("active_workout_sync", "recent_saves")

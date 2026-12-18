"""Keep step rate separate from linear speed."""

import sqlalchemy as sa
from alembic import op

revision = "0075_step_rate"
down_revision = "0074_performance_indexes"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("workout_sets", sa.Column("steps_per_minute", sa.Float()))
    op.add_column("cardio_sessions", sa.Column("average_steps_per_minute", sa.Float()))


def downgrade():
    op.drop_column("cardio_sessions", "average_steps_per_minute")
    op.drop_column("workout_sets", "steps_per_minute")

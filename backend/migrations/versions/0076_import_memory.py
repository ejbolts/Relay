"""Remember which exercise and workout each name and session of an import became."""

import sqlalchemy as sa
from alembic import op

revision = "0076_import_memory"
down_revision = "0075_step_rate"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("import_batches", sa.Column("exercise_names", sa.JSON()))
    op.add_column("import_batches", sa.Column("sessions", sa.JSON()))


def downgrade():
    op.drop_column("import_batches", "sessions")
    op.drop_column("import_batches", "exercise_names")

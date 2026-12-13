"""Add composite SQLite indexes for workout windows, progress, photos, cardio, and notices."""

from alembic import op

revision = "0074_performance_indexes"
down_revision = "0073_unlock_celebrations"
branch_labels = None
depends_on = None

INDEXES = (
    (
        "ix_training_workouts_user_date",
        "training_workouts",
        ["user_id", "workout_date", "created_at"],
    ),
    ("ix_workout_movements_exercise_workout", "workout_movements", ["exercise_id", "workout_id"]),
    (
        "ix_movement_machine_photos_photo_movement",
        "movement_machine_photos",
        ["machine_photo_id", "movement_id"],
    ),
    ("ix_cardio_sessions_user_date", "cardio_sessions", ["user_id", "session_date"]),
    (
        "ix_comment_notifications_recipient_created",
        "comment_notifications",
        ["recipient_id", "created_at"],
    ),
)


def upgrade() -> None:
    for name, table, columns in INDEXES:
        op.create_index(name, table, columns, if_not_exists=True)


def downgrade() -> None:
    for name, table, _columns in reversed(INDEXES):
        op.drop_index(name, table_name=table, if_exists=True)

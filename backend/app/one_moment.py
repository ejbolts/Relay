"""Reads whose queries all see the database as it was at the first of them.

Each query normally sees whatever is saved by the time it runs. A list of workouts takes about
ten: the workouts, their exercises, their sets and so on. When another device merged two
exercises in between, a workout named an exercise that was gone and the read failed; when it saved
the workout again, the read showed it empty.
"""

from __future__ import annotations

from collections.abc import Callable

from sqlalchemy.orm import Session

from .user_settings import settings_of_one_moment


def one_moment[T](db: Session, read: Callable[[], T]) -> T:
    """Answer ``read()`` from one moment of the database. Saves by others carry on meanwhile.

    ``read`` must load everything its answer needs, and must not save: SQLite refuses a save based
    on an older moment as soon as anybody else has saved, without waiting. Any save in here fails
    the read, so that a test finds it rather than two people using the app at once.
    """
    connection = db.connection().connection.driver_connection
    saved_before = connection.total_changes
    connection.execute("BEGIN")
    try:
        with settings_of_one_moment(db):
            answer = read()
        if connection.total_changes != saved_before:
            raise RuntimeError("A read of one moment must not save anything.")
        return answer
    finally:
        connection.rollback()

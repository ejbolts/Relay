"""The real app for generated sequences: only its per-minute save limit is lifted."""
from app.main import app


class NoLimit:
    def allow(self, *_args, **_kwargs):
        return True


app.state.save_rate_limiter = NoLimit()

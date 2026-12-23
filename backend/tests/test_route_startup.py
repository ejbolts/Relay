from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.main import app


def test_opening_does_not_build_handlers_after_startup(monkeypatch):
    built = []
    original = APIRoute.get_route_handler

    def record(route):
        built.append(route.path)
        return original(route)

    with TestClient(app) as client:
        monkeypatch.setattr(APIRoute, "get_route_handler", record)
        # A route near the end of the table exercises the routers before it, too.
        assert client.get("/api/train-together").status_code == 401
        assert client.get("/api/health").status_code == 200
        assert not built

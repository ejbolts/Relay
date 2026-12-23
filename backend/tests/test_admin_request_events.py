"""Admins on Home hear about account requests without subscribing to the activity console."""

import pytest
from fastapi.testclient import TestClient
from test_password_reset_requests import ask, login
from test_presence import SOCKET
from test_username_reminder_requests import ask as ask_name

from app import password_reset_requests
from app.presence import hub


@pytest.mark.parametrize(
    ("request_name", "submit", "value"),
    [
        ("password-reset", ask, "other"),
        ("username-reminder", ask_name, "Other"),
    ],
)
def test_admin_request_socket(client, other_client, monkeypatch, request_name, submit, value):
    monkeypatch.setattr(password_reset_requests, "send_push_notification", lambda *a, **kw: None)
    path = f"/api/admin/{request_name}-requests"
    with (
        client.websocket_connect(SOCKET) as admin,
        other_client.websocket_connect(SOCKET) as member,
    ):
        submit(TestClient(client.app), value).raise_for_status()
        assert admin.receive_json() == {"type": "admin_requests"}
        assert len(client.get(path).json()) == 1
        # An ordinary inbox hint is a marker behind any erroneous delivery to the member.
        hub.notifications_changed(other_client.user["id"])
        assert member.receive_json() == {"type": "notifications"}
        client.delete(f"{path}/{other_client.user['id']}").raise_for_status()
        assert admin.receive_json() == {"type": "admin_requests"}
        assert client.get(path).json() == []


def test_one_hint_per_change_and_login_clears_both(client, other_client, monkeypatch):
    hints = []
    monkeypatch.setattr(password_reset_requests, "send_push_notification", lambda *a, **kw: None)
    monkeypatch.setattr(hub, "admin_requests_changed", lambda: hints.append(True))
    signed_out = TestClient(client.app)
    ask(signed_out, "missing").raise_for_status()
    assert not hints
    ask(signed_out, "other").raise_for_status()
    ask(signed_out, "other").raise_for_status()
    ask_name(signed_out, "Other").raise_for_status()
    assert len(hints) == 2
    login(signed_out, "other").raise_for_status()
    assert len(hints) == 3
    login(signed_out, "other").raise_for_status()
    assert len(hints) == 3

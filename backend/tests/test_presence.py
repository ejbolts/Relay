import asyncio
import time
from datetime import UTC, datetime, timedelta

import pytest
from conftest import TEST_PASSWORD, register_user
from fastapi.testclient import TestClient
from sqlalchemy import select
from starlette.websockets import WebSocketDisconnect
from test_auth import named, workout_payload
from test_sharing import befriend, share

from app import presence
from app.config import get_settings
from app.database import SessionLocal
from app.models import LiveWorkout, User, UserSession
from app.presence import LiveWorkoutReport, hub, leave, presence_update, save_live_workout

SOCKET = "/api/presence/ws"
STARTED = datetime.now(UTC) - timedelta(minutes=20)


def live(name="Push day", kind="strength", expires_in=timedelta(hours=1)) -> dict:
    return {
        "name": name,
        "kind": kind,
        "started_at": STARTED.isoformat(),
        "expires_at": (datetime.now(UTC) + expires_in).isoformat(),
    }


def report(device="phone", visible=True, workout=None) -> dict:
    return {"type": "state", "device": device, "visible": visible, "workout": workout}


def friend_presence(viewer: TestClient, member: TestClient):
    friends = viewer.get("/api/sharing/friends").json()["friends"]
    return next(item for item in friends if item["id"] == member.user["id"])["presence"]


def start_workout(member: TestClient, **choices) -> None:
    assert save_live_workout(member.user["id"], "phone", LiveWorkoutReport(**live(**choices)))


def test_friends_see_online_status_and_a_workout_that_outlasts_a_locked_phone(client, other_client):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live()))
            message = viewer.receive_json()
            assert message["type"] == "presence"
            assert message["user_id"] == other_client.user["id"]
            assert message["presence"]["online"] is True
            assert message["presence"]["workout"] == {
                "name": "Push day",
                "kind": "strength",
                "started_at": STARTED.isoformat().replace("+00:00", "Z"),
            }
            presence = friend_presence(client, other_client)
            assert presence["online"] is True
            assert presence["workout"]["name"] == "Push day"

            phone.send_json(report(visible=False, workout=live()))
            hidden = viewer.receive_json()["presence"]
            assert hidden["online"] is False and hidden["last_active_at"] is not None

            phone.send_json(report(workout=live()))
            assert viewer.receive_json()["presence"]["online"] is True
    # Locking the phone closes its socket: offline, but the workout is still in progress.
    locked = friend_presence(client, other_client)
    assert locked["online"] is False
    assert locked["workout"]["name"] == "Push day"


def test_closing_the_last_window_records_last_active_and_tells_friends(client, other_client):
    befriend(client, other_client)
    owner = other_client.user["id"]
    sent = []

    class Window:
        async def send_json(self, message):
            sent.append(message)

    async def close_phone():
        viewer_token = client.cookies.get(get_settings().session_cookie)
        owner_token = other_client.cookies.get(get_settings().session_cookie)
        hub.connect(client.user["id"], "viewer", Window(), viewer_token)
        hub.connect(owner, "phone", Window(), owner_token)
        hub.connect(owner, "desktop", Window(), owner_token)
        hub.set_visible(owner, "phone", True)
        await leave(owner, "desktop")  # still online on the phone
        await leave(owner, "phone")
        await leave(client.user["id"], "viewer")

    asyncio.run(close_phone())
    assert [message["user_id"] for message in sent] == [owner]
    assert sent[0]["presence"]["online"] is False
    with SessionLocal() as db:
        last_active = db.get(User, owner).last_active_at.replace(tzinfo=UTC)
    assert datetime.now(UTC) - last_active < timedelta(minutes=1)


def test_finishing_clears_the_workout_but_other_devices_cannot(client, other_client):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live("Easy 5k run", "cardio")))
            assert viewer.receive_json()["presence"]["workout"]["kind"] == "cardio"
            phone.send_json(report(workout=None))
            finished = viewer.receive_json()["presence"]
            assert finished["online"] is True and finished["workout"] is None

    owner = other_client.user["id"]
    workout = LiveWorkoutReport(**live())
    assert save_live_workout(owner, "phone", workout) is True
    assert save_live_workout(owner, "phone", workout) is False  # nothing friends see changed
    assert save_live_workout(owner, "desktop", None) is False
    with SessionLocal() as db:
        assert db.get(LiveWorkout, owner) is not None
    assert save_live_workout(owner, "phone", None) is True
    with SessionLocal() as db:
        assert db.get(LiveWorkout, owner) is None


def test_expired_and_future_workouts_are_bounded(client, other_client):
    befriend(client, other_client)
    start_workout(other_client)
    with SessionLocal() as db:
        db.get(LiveWorkout, other_client.user["id"]).expires_at = datetime.now(UTC)
        db.commit()
    assert friend_presence(client, other_client)["workout"] is None
    ended = LiveWorkoutReport(**live(expires_in=timedelta(seconds=-1)))
    assert save_live_workout(other_client.user["id"], "phone", ended) is True  # clears it

    future = {**live(), "started_at": (datetime.now(UTC) + timedelta(hours=2)).isoformat()}
    assert save_live_workout(other_client.user["id"], "phone", LiveWorkoutReport(**future))
    with SessionLocal() as db:
        stored = db.get(LiveWorkout, other_client.user["id"])
        assert stored.started_at.replace(tzinfo=UTC) <= datetime.now(UTC)


def test_sharing_switches_hide_online_status_and_workouts_separately(client, other_client):
    befriend(client, other_client)
    start_workout(other_client)
    with SessionLocal() as db:
        db.get(User, other_client.user["id"]).last_active_at = datetime.now(UTC)
        db.commit()
    both = friend_presence(client, other_client)
    assert both["online"] is False and both["last_active_at"] is not None
    assert both["workout"]["name"] == "Push day"

    share(other_client, share_online_status=False)
    assert friend_presence(client, other_client) == {
        "online": None,
        "last_active_at": None,
        "workout": both["workout"],
    }
    share(other_client, share_live_workouts=False)
    without_workout = friend_presence(client, other_client)
    assert without_workout["workout"] is None and without_workout["online"] is False
    share(other_client, share_online_status=False, share_live_workouts=False)
    assert friend_presence(client, other_client) is None


def test_only_friends_who_share_receive_presence(client, other_client):
    share(client)
    share(other_client)
    owner = other_client.user["id"]
    with client.websocket_connect(SOCKET):
        # A public profile is not enough: presence is for friends.
        assert presence_update(owner)[0] == []
        befriend(client, other_client)
        assert presence_update(owner)[0] == [client.user["id"]]
        share(client, "private")
        assert presence_update(owner)[0] == []
    share(client)
    share(other_client, "private")
    assert client.get("/api/sharing/friends").json()["friends"] == []


def test_feed_lists_friends_working_out_first(client, other_client):
    third = TestClient(client.app)
    third.user = register_user(third, "third", "Third")
    befriend(client, other_client)
    befriend(client, third)
    for member in (other_client, third):
        member.post("/api/workouts", json=workout_payload(named(member, "Back Squat")["id"]))
    names = [item["friend"]["id"] for item in client.get("/api/sharing/feed").json()["items"]]
    assert names == [third.user["id"], other_client.user["id"]]

    start_workout(other_client, name="Legs")
    items = client.get("/api/sharing/feed").json()["items"]
    assert [item["friend"]["id"] for item in items] == [other_client.user["id"], third.user["id"]]
    assert items[0]["friend"]["presence"]["workout"]["name"] == "Legs"
    assert items[1]["friend"]["presence"]["workout"] is None
    third.close()


def test_presence_socket_requires_a_signed_in_same_origin_window(client):
    signed_out = TestClient(client.app)
    with signed_out.websocket_connect(SOCKET) as socket:
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_text()
    assert closed.value.code == 4401
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(SOCKET, headers={"origin": "https://evil.example"}):
            pass
    signed_out.close()


def test_bearer_socket_reports_friend_presence_and_receives_workout_invalidations(
    client, other_client
):
    befriend(client, other_client)
    with TestClient(client.app) as native:
        login = native.post(
            "/api/auth/login",
            json={
                "username": other_client.user["username"],
                "password": TEST_PASSWORD,
                "session": "token",
            },
        )
        assert login.status_code == 200 and not native.cookies
        headers = {
            "authorization": f"Bearer {login.json()['session_token']}",
            "origin": "http://testserver",
        }
        with (
            client.websocket_connect(SOCKET) as viewer,
            native.websocket_connect(SOCKET, headers=headers) as phone,
        ):
            phone.send_json(report(workout=live()))
            assert viewer.receive_json()["presence"]["workout"]["name"] == "Push day"
            hub.active_workout_changed(other_client.user["id"])
            assert phone.receive_json() == {"type": "active_workout"}
            phone.send_json(report())
            assert viewer.receive_json()["presence"]["workout"] is None


def test_malformed_reports_are_ignored(client, other_client):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_text("not json")
            phone.send_json({"type": "state", "device": "phone", "visible": "maybe"})
            phone.send_json(report(workout={**live(), "name": "   "}))
            phone.send_text("x" * 5_000)
            phone.send_json(report())
            presence = viewer.receive_json()["presence"]
            assert presence["online"] is True and presence["workout"] is None


@pytest.mark.parametrize("revoke", ["logout", "expired", "disabled"])
def test_open_socket_cannot_write_after_session_ends(client, revoke):
    with client.websocket_connect(SOCKET) as socket:
        if revoke == "logout":
            assert client.post("/api/auth/logout").status_code == 204
        else:
            with SessionLocal() as db:
                if revoke == "expired":
                    db.scalar(
                        select(UserSession).where(UserSession.user_id == client.user["id"])
                    ).expires_at = datetime.now(UTC) - timedelta(seconds=1)
                else:
                    db.get(User, client.user["id"]).disabled_at = datetime.now(UTC)
                db.commit()
        socket.send_json(report(workout=live("Must not be saved")))
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_json()
        assert closed.value.code == 4401
    with SessionLocal() as db:
        assert db.get(LiveWorkout, client.user["id"]) is None
    assert not hub.is_online(client.user["id"])


def test_signed_out_viewer_cannot_receive_friend_updates(client, other_client):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        assert client.post("/api/auth/logout").status_code == 204
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live()))
            with pytest.raises(WebSocketDisconnect) as closed:
                viewer.receive_json()
            assert closed.value.code == 4401


def test_idle_socket_closes_after_session_ends(client, monkeypatch):
    monkeypatch.setattr(presence, "SESSION_CHECK_SECONDS", 0.01)
    with client.websocket_connect(SOCKET) as socket:
        assert client.post("/api/auth/logout").status_code == 204
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_json()
        assert closed.value.code == 4401


def still_open(socket) -> bool:
    socket.send_json({"type": "session"})
    return socket.receive_json()["type"] == "session"


def test_a_window_hidden_too_long_is_closed_and_friends_keep_its_workout(
    client, other_client, monkeypatch
):
    monkeypatch.setattr(presence, "HIDDEN_CLOSE_SECONDS", 0.2)
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live()))
            assert viewer.receive_json()["presence"]["online"] is True
            phone.send_json(report(visible=False, workout=live()))  # the app went to the background
            assert viewer.receive_json()["presence"]["online"] is False
            with pytest.raises(WebSocketDisconnect) as closed:
                phone.receive_json()
            assert closed.value.code == presence.HIDDEN_TOO_LONG
            # The viewer never reported hidden, so it stays open, and closing a window that was
            # already offline told it nothing (the next message is the session answer).
            assert still_open(viewer)
    # As with a locked phone, friends still see the workout in progress.
    presence_now = friend_presence(client, other_client)
    assert presence_now["online"] is False
    assert presence_now["workout"]["name"] == "Push day"


def test_visible_windows_and_windows_that_never_report_hidden_stay_open(
    client, other_client, monkeypatch
):
    monkeypatch.setattr(presence, "HIDDEN_CLOSE_SECONDS", 0.1)
    # Older apps report only while visible and close their socket when they leave.
    with client.websocket_connect(SOCKET) as silent:
        with other_client.websocket_connect(SOCKET) as shown:
            shown.send_json(report())
            time.sleep(0.5)
            assert still_open(silent)
            assert still_open(shown)


def test_showing_the_window_again_in_time_stops_the_clock(client, monkeypatch):
    monkeypatch.setattr(presence, "HIDDEN_CLOSE_SECONDS", 1.0)
    with client.websocket_connect(SOCKET) as phone:
        phone.send_json(report(visible=False))
        time.sleep(0.1)
        phone.send_json(report())  # back within the limit
        time.sleep(1.3)  # past where the first clock would have ended
        assert still_open(phone)
        phone.send_json(report(visible=False))  # leaving again starts a new clock
        with pytest.raises(WebSocketDisconnect) as closed:
            phone.receive_json()
        assert closed.value.code == presence.HIDDEN_TOO_LONG


def test_reporting_hidden_again_does_not_restart_the_clock(client, monkeypatch):
    monkeypatch.setattr(presence, "HIDDEN_CLOSE_SECONDS", 1.0)
    with client.websocket_connect(SOCKET) as phone:
        started = time.monotonic()
        phone.send_json(report(visible=False))
        time.sleep(0.9)
        phone.send_json(report(visible=False, workout=live()))  # a set logged while away
        with pytest.raises(WebSocketDisconnect) as closed:
            phone.receive_json()
        assert closed.value.code == presence.HIDDEN_TOO_LONG
        # Closed on the first report's clock (1.0 s), not a restarted one (1.9 s).
        assert time.monotonic() - started < 1.6


def count_calls(monkeypatch, name: str) -> list:
    calls = []
    original = getattr(presence, name)

    def counted(*args, **kwargs):
        calls.append(args)
        return original(*args, **kwargs)

    monkeypatch.setattr(presence, name, counted)
    return calls


def test_unchanged_heartbeats_touch_nothing(client, other_client, monkeypatch):
    befriend(client, other_client)
    checks = count_calls(monkeypatch, "session_details")
    saves = count_calls(monkeypatch, "save_live_workout")
    workout = live()
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=workout))
            assert viewer.receive_json()["presence"]["workout"]["name"] == "Push day"
            checks_after_first, saves_after_first = len(checks), len(saves)
            for _ in range(5):
                phone.send_json(report(workout=workout))  # the 25 s heartbeat resends its state
            # A change afterwards is processed in order, so the heartbeats were handled first.
            phone.send_json(report(workout=None))
            assert viewer.receive_json()["presence"]["workout"] is None
    # The heartbeats asked nothing: one session check and one save for the final change only.
    assert len(saves) == saves_after_first + 1
    assert len(checks) <= checks_after_first + 1


def test_repeated_reports_do_not_write(client, monkeypatch):
    from sqlalchemy import event

    from app.database import engine

    owner = client.user["id"]
    workout = LiveWorkoutReport(**live())
    writes = []

    def record(conn, cursor, statement, parameters, context, executemany):
        verb = statement.split(None, 1)[0]
        if "live_workouts" in statement and verb in ("INSERT", "UPDATE", "DELETE"):
            writes.append(verb)

    event.listen(engine, "before_cursor_execute", record)
    try:
        assert save_live_workout(owner, "phone", workout) is True
        assert save_live_workout(owner, "phone", workout) is False
        assert save_live_workout(owner, "phone", workout) is False
        assert writes == ["INSERT"]
        # A later expiry (the app logged another set) is stored, but friends see no change.
        later = LiveWorkoutReport(**live(expires_in=timedelta(hours=2)))
        assert save_live_workout(owner, "phone", later) is False
        assert writes == ["INSERT", "UPDATE"]
        # Another device reporting the same workout takes it over.
        assert save_live_workout(owner, "tablet", later) is False
        assert writes == ["INSERT", "UPDATE", "UPDATE"]
    finally:
        event.remove(engine, "before_cursor_execute", record)


def test_broadcasts_trust_each_window_s_recent_session_check(client, other_client, monkeypatch):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live()))
            viewer.receive_json()
            checks = count_calls(monkeypatch, "session_details")
            phone.send_json(report(workout=live("Legs")))
            assert viewer.receive_json()["presence"]["workout"]["name"] == "Legs"
            phone.send_json(report(workout=live("Arms")))
            assert viewer.receive_json()["presence"]["workout"]["name"] == "Arms"
    # Only the sender's own changes are checked; the viewer's deliveries ask nothing.
    assert [args[0] for args in checks] == [
        other_client.cookies.get(get_settings().session_cookie)
    ] * 2


def test_opening_a_window_checks_its_session_once(client, other_client, monkeypatch):
    befriend(client, other_client)
    with client.websocket_connect(SOCKET) as viewer:
        viewer.send_json(report())
        viewer.send_json({"type": "session"})  # answered in order, so the report was handled
        assert viewer.receive_json()["type"] == "session"
        checks = count_calls(monkeypatch, "session_details")
        with other_client.websocket_connect(SOCKET) as phone:
            phone.send_json(report(workout=live()))
            assert viewer.receive_json()["presence"]["workout"]["name"] == "Push day"
    # The phone's session was asked twice, as before sockets became cheap: on the handshake and
    # for its first report (its window was not checked yet). Nothing else asked: the viewer's
    # delivery trusted the viewer's own earlier check.
    assert [args[0] for args in checks] == [
        other_client.cookies.get(get_settings().session_cookie)
    ] * 2


def test_logout_closes_an_idle_socket_at_once(client):
    import time

    with client.websocket_connect(SOCKET) as socket:
        # Nothing is sent, and the regular check is 30 s away.
        started = time.monotonic()
        assert client.post("/api/auth/logout").status_code == 204
        with pytest.raises(WebSocketDisconnect) as closed:
            socket.receive_json()
        assert closed.value.code == 4401
        assert time.monotonic() - started < 10


def test_password_change_closes_other_devices_sockets_only(client):
    from test_session_events import another_device

    phone, _ = another_device(client)
    with (
        client.websocket_connect(SOCKET) as current,
        phone.websocket_connect(SOCKET) as other,
    ):
        changed = client.put(
            "/api/profile/password",
            json={"current_password": TEST_PASSWORD, "new_password": "a new secure password"},
        )
        assert changed.status_code == 204, changed.text
        with pytest.raises(WebSocketDisconnect) as closed:
            other.receive_json()
        assert closed.value.code == 4401
        current.send_json({"type": "session"})
        assert current.receive_json() == {"type": "session", "user_id": client.user["id"]}
    phone.close()


def test_socket_says_which_account_it_belongs_to(client):
    with client.websocket_connect(SOCKET) as socket:
        socket.send_json({"type": "session"})
        assert socket.receive_json() == {"type": "session", "user_id": client.user["id"]}


def test_session_changes_distrust_open_windows_until_checked_again(client):
    token = client.cookies.get(get_settings().session_cookie)
    user_id = client.user["id"]

    class Socket:
        async def send_json(self, message):
            pass

    async def scenario():
        window = hub.connect(user_id, "check", Socket(), token)
        try:
            assert not window.trusted()  # never checked
            assert await presence.confirm_session(window) is not None
            assert window.trusted()
            hub.sessions_changed(user_id)
            assert not window.trusted()
            assert await presence.confirm_session(window) is not None
            assert window.trusted()
            window.session_expires_at = datetime.now(UTC) - timedelta(seconds=1)
            assert not window.trusted()  # past the session's expiry: ask again
        finally:
            hub.disconnect(user_id, "check")

    asyncio.run(scenario())

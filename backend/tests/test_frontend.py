import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.frontend import FrontendFiles


@pytest.fixture
def frontend_client(tmp_path):
    (tmp_path / "assets").mkdir()
    for name in [
        "index.html",
        "sw.js",
        "manifest.webmanifest",
        "push-notifications.js",
        "release.json",
    ]:
        (tmp_path / name).write_text("current app", encoding="utf-8")
    (tmp_path / "assets" / "index-abc123.js").write_text("current bundle", encoding="utf-8")
    app = FastAPI()
    app.mount("/", FrontendFiles(directory=tmp_path, html=True))
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize(
    "path",
    [
        "/",
        "/index.html",
        "/sw.js",
        "/manifest.webmanifest",
        "/push-notifications.js",
        "/release.json",
    ],
)
def test_app_shell_and_worker_revalidate(frontend_client, path):
    response = frontend_client.get(path)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-cache, max-age=0, must-revalidate"
    unchanged = frontend_client.get(path, headers={"If-None-Match": response.headers["etag"]})
    assert unchanged.status_code == 304
    assert "no-cache" in unchanged.headers["cache-control"]


def test_hashed_assets_can_be_cached(frontend_client):
    response = frontend_client.get("/assets/index-abc123.js")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"


def test_missing_old_bundle_is_not_served_as_html(frontend_client):
    assert frontend_client.get("/assets/old-design.js").status_code == 404


# The server never decodes the copy, so stand-in bytes keep the tests free of a Brotli package.
BROTLI_COPY = b"\x1b\x10brotli copy"


def raw_get(client, path, **headers):
    """The answer's body as sent, before any decoding by the test client."""
    with client.stream("GET", path, headers=headers) as response:
        return response, b"".join(response.iter_raw())


@pytest.fixture
def brotli_client(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("current app", encoding="utf-8")
    (tmp_path / "assets" / "App-abc123.js").write_text("the bundle itself", encoding="utf-8")
    (tmp_path / "assets" / "App-abc123.js.br").write_bytes(BROTLI_COPY)
    (tmp_path / "assets" / "home-abc123.css").write_text(".a{}", encoding="utf-8")
    (tmp_path / "assets" / "home-abc123.css.br").write_bytes(BROTLI_COPY)
    (tmp_path / "assets" / "small-abc123.js").write_text("export {}", encoding="utf-8")
    (tmp_path / "index.html.br").write_bytes(BROTLI_COPY)
    (tmp_path / "sw.js").write_text("the worker itself", encoding="utf-8")
    (tmp_path / "sw.js.br").write_bytes(BROTLI_COPY)
    app = FastAPI()
    app.mount("/", FrontendFiles(directory=tmp_path, html=True))
    with TestClient(app) as client:
        yield client


def test_hashed_assets_send_their_brotli_copy_to_browsers_that_accept_it(brotli_client):
    response, body = raw_get(
        brotli_client, "/assets/App-abc123.js", **{"Accept-Encoding": "gzip, br"}
    )
    assert response.status_code == 200
    assert body == BROTLI_COPY
    assert response.headers["content-encoding"] == "br"
    assert response.headers["content-length"] == str(len(BROTLI_COPY))
    assert response.headers["content-type"].split(";")[0] in {
        "text/javascript",
        "application/javascript",
    }
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert "accept-encoding" in response.headers["vary"].lower()
    style, _ = raw_get(brotli_client, "/assets/home-abc123.css", **{"Accept-Encoding": "br;q=0.5"})
    assert style.headers["content-encoding"] == "br"
    assert style.headers["content-type"] == "text/css; charset=utf-8"
    unchanged = brotli_client.get(
        "/assets/App-abc123.js",
        headers={"Accept-Encoding": "br", "If-None-Match": response.headers["etag"]},
    )
    assert unchanged.status_code == 304
    assert unchanged.headers["cache-control"] == "public, max-age=31536000, immutable"


@pytest.mark.parametrize("accept", ["", "gzip, deflate", "br;q=0, gzip", "identity", "brx"])
def test_other_browsers_get_the_file_itself(brotli_client, accept):
    response, body = raw_get(brotli_client, "/assets/App-abc123.js", **{"Accept-Encoding": accept})
    assert response.status_code == 200
    assert "content-encoding" not in response.headers
    assert body == b"the bundle itself"
    assert "accept-encoding" in response.headers["vary"].lower()
    # Its own validator, so a cache never swaps one representation for the other.
    encoded, _ = raw_get(brotli_client, "/assets/App-abc123.js", **{"Accept-Encoding": "br"})
    assert encoded.headers["etag"] != response.headers["etag"]


@pytest.mark.parametrize("path", ["/", "/index.html"])
def test_app_shell_sends_its_brotli_copy_and_still_revalidates(brotli_client, path):
    response, body = raw_get(brotli_client, path, **{"Accept-Encoding": "gzip, br"})
    assert response.status_code == 200
    assert body == BROTLI_COPY
    assert response.headers["content-encoding"] == "br"
    assert response.headers["content-type"] == "text/html; charset=utf-8"
    assert response.headers["cache-control"] == "no-cache, max-age=0, must-revalidate"
    assert "accept-encoding" in response.headers["vary"].lower()
    unchanged = brotli_client.get(
        path, headers={"Accept-Encoding": "br", "If-None-Match": response.headers["etag"]}
    )
    assert unchanged.status_code == 304
    assert unchanged.headers["cache-control"] == "no-cache, max-age=0, must-revalidate"
    plain, body = raw_get(brotli_client, path, **{"Accept-Encoding": "gzip"})
    assert "content-encoding" not in plain.headers
    assert body == b"current app"
    assert plain.headers["etag"] != response.headers["etag"]
    assert "accept-encoding" in plain.headers["vary"].lower()


def test_files_without_a_copy_and_other_files_are_sent_as_before(brotli_client):
    small, body = raw_get(brotli_client, "/assets/small-abc123.js", **{"Accept-Encoding": "br"})
    assert small.status_code == 200
    assert "content-encoding" not in small.headers
    assert body == b"export {}"
    worker, body = raw_get(brotli_client, "/sw.js", **{"Accept-Encoding": "br"})
    assert "content-encoding" not in worker.headers
    assert body == b"the worker itself"
    assert worker.headers["cache-control"] == "no-cache, max-age=0, must-revalidate"
    missing = brotli_client.get("/assets/old-abc123.js", headers={"Accept-Encoding": "br"})
    assert missing.status_code == 404

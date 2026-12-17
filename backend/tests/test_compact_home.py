"""Home can defer drill-down detail without changing the full reads on older clients."""

from test_read_cache import assert_not_modified, log_bench


def both_forms(client, path):
    full = client.get(path)
    full.raise_for_status()
    compact_path = path + "&compact=1"
    compact = client.get(compact_path, headers={"If-None-Match": full.headers["etag"]})
    assert compact.status_code == 200
    assert_not_modified(client, compact_path, compact.headers["etag"])
    assert_not_modified(client, path, full.headers["etag"])
    assert client.get(path + "&compact=0").content == full.content
    return full.json(), compact.json()


def test_dashboard_preserves_week_totals_and_current_week(client):
    log_bench(client, 80, "2026-01-05")
    log_bench(client, 85, "2026-01-12")
    full, compact = both_forms(client, "/api/dashboard?on_date=2026-01-13")
    assert full["weekly_sets"]["muscle_groups"][0]["contributions"]
    assert full["weekly_sets_history"][0]["muscle_groups"][0]["contributions"]
    for week in full["weekly_sets_history"]:
        for group in week["muscle_groups"]:
            group["contributions"] = []
    assert compact == full


def test_compact_records_defer_extra_scopes_and_keep_filters(client):
    client.post(
        "/api/training-blocks", json={"name": "Base", "start_date": "2026-01-01"}
    ).raise_for_status()
    client.post(
        "/api/training-blocks/fresh-starts", json={"start_date": "2026-01-16"}
    ).raise_for_status()
    log_bench(client, 100, "2025-12-25")
    log_bench(client, 80)
    log_bench(client, 85, "2026-01-12")
    log_bench(client, 60, "2026-01-19")
    log_bench(client, 65, "2026-01-26")
    workout = log_bench(client, 105, "2026-02-02")
    path = "/api/personal-records?include_blocks=1&include_fresh_start=1"
    full, compact = both_forms(client, path)
    assert {"all_time", "block", "fresh_start"} == {item["scope"] for item in full}
    assert compact == [item for item in full if item["scope"] == "all_time"]
    assert compact == client.get("/api/personal-records").json()
    _, filtered = both_forms(client, path + "&workout_id=" + workout["id"])
    assert filtered == [item for item in compact if item["workout_id"] == workout["id"]]

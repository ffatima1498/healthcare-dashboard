import pytest

from app.db import SessionLocal
from app.models import Patient, SeedHistory
from app.seed import seed
from sqlalchemy import func, select

from .conftest import make_payload


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_seeded_with_realistic_volume(client):
    body = client.get("/patients?page_size=5").json()
    assert body["total"] >= 15 and len(body["items"]) == 5
    assert {"age", "id", "last_visit", "status"} <= body["items"][0].keys()


def test_seed_runs_only_once():
    with SessionLocal() as db:
        before = db.scalar(select(func.count()).select_from(Patient))
        seed(db)
        assert db.scalar(select(func.count()).select_from(Patient)) == before
        assert db.get(SeedHistory, 1) is not None


@pytest.mark.parametrize(
    "query", ["page=0", "page_size=0", "page_size=101", "sort_by=password", "order=sideways", "status=gone"]
)
def test_list_rejects_bad_params(client, query):
    assert client.get(f"/patients?{query}").status_code == 422


def test_search_filter_and_sort(client, patient):
    name = patient["last_name"]
    assert client.get("/patients", params={"q": name}).json()["total"] == 1
    assert client.get("/patients", params={"q": name.upper()}).json()["total"] == 1  # case-insensitive
    assert client.get("/patients", params={"q": name, "status": "critical"}).json()["total"] == 0
    asc = [p["last_name"] for p in client.get("/patients?sort_by=name&order=asc&page_size=100").json()["items"]]
    desc = [p["last_name"] for p in client.get("/patients?sort_by=name&order=desc&page_size=100").json()["items"]]
    assert asc == sorted(asc) and desc == sorted(desc, reverse=True)


def test_advanced_search_filters(client, patient):
    base = {"q": patient["last_name"]}
    matches = client.get(
        "/patients",
        params={**base, "blood_type": "O+", "age_min": 30, "age_max": 50, "condition": "asthma"},
    ).json()
    assert matches["total"] == 1
    assert matches["items"][0]["id"] == patient["id"]

    for filters in (
        {"blood_type": "A+"},
        {"age_min": 50},
        {"condition": "copd"},
    ):
        result = client.get("/patients", params={**base, **filters}).json()
        assert result["total"] == 0

    assert client.get(
        "/patients",
        params={"age_min": 80, "age_max": 20},
    ).status_code == 422


def test_pagination_does_not_overlap(client):
    first = client.get("/patients?page=1&page_size=5").json()["items"]
    second = client.get("/patients?page=2&page_size=5").json()["items"]
    assert not {p["id"] for p in first} & {p["id"] for p in second}


def test_crud_round_trip(client, patient, payload):
    path = f"/patients/{patient['id']}"
    got = client.get(path).json()
    assert got["last_name"] == payload["last_name"] and got["age"] >= 40
    r = client.put(path, json={**payload, "status": "critical", "conditions": ["Asthma", "COPD"]})
    assert r.status_code == 200 and r.json()["status"] == "critical"
    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404


@pytest.mark.parametrize(
    "change",
    [
        {"date_of_birth": "2999-01-01"},
        {"last_visit": "2999-01-01"},
        {"email": "not-an-email"},
        {"phone": "abc"},
        {"blood_type": "Z+"},
        {"status": "unknown"},
        {"first_name": "   "},
    ],
)
def test_create_validation(client, change):
    r = client.post("/patients", json=make_payload(**change))
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"][-1] == next(iter(change))


def test_missing_patient_returns_404(client, payload):
    assert client.get("/patients/999999").status_code == 404
    assert client.put("/patients/999999", json=payload).status_code == 404
    assert client.delete("/patients/999999").status_code == 404
    assert client.get("/patients/999999/notes").status_code == 404
    assert client.get("/patients/999999/summary").status_code == 404


def test_notes_lifecycle_and_ordering(client, patient):
    path = f"/patients/{patient['id']}/notes"
    old = client.post(path, json={"content": "Older note.", "created_at": "2026-01-01T12:00:00Z"})
    new = client.post(path, json={"content": "Newer note."})  # timestamp defaults to now
    assert old.status_code == new.status_code == 201
    assert [n["content"] for n in client.get(path).json()] == ["Newer note.", "Older note."]
    assert client.post(path, json={"content": "  "}).status_code == 422
    assert client.delete(f"{path}/{old.json()['id']}").status_code == 204
    assert client.delete(f"{path}/{old.json()['id']}").status_code == 404
    assert len(client.get(path).json()) == 1


def test_note_cannot_be_deleted_through_another_patient(client, patient, payload):
    note = client.post(f"/patients/{patient['id']}/notes", json={"content": "Private."}).json()
    other = client.post("/patients", json=make_payload()).json()
    try:
        assert client.delete(f"/patients/{other['id']}/notes/{note['id']}").status_code == 404
    finally:
        client.delete(f"/patients/{other['id']}")


def test_summary_contains_profile_and_notes(client, patient):
    path = f"/patients/{patient['id']}"
    client.post(path + "/notes", json={"content": "Symptoms stable.", "created_at": "2026-01-01T12:00:00Z"})
    s = client.get(path + "/summary").json()
    for expected in ["Asthma", "Penicillin", "O+", "Symptoms stable."]:
        assert expected in s["narrative"]
    assert patient["last_name"] in s["headline"] and s["note_count"] == 1


def test_deleting_patient_cascades_to_notes(client, payload):
    p = client.post("/patients", json=payload).json()
    client.post(f"/patients/{p['id']}/notes", json={"content": "Gone soon."})
    assert client.delete(f"/patients/{p['id']}").status_code == 204
    assert client.get(f"/patients/{p['id']}/notes").status_code == 404


def test_stats(client):
    s = client.get("/patients/stats").json()
    assert s["total"] == sum(s["by_status"].values()) >= 15


def test_schema_matches_migrations(client):
    """Fails if a model changes without a new Alembic migration."""
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext

    from app.db import engine
    from app.models import Base

    with engine.connect() as conn:
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []


def test_summary_uses_llm_when_configured(client, patient, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr("app.summary._call_llm", lambda record: "LLM narrative. " + record.splitlines()[0])
    s = client.get(f"/patients/{patient['id']}/summary").json()
    assert s["method"] == "llm" and s["narrative"].startswith("LLM narrative.")


def test_summary_falls_back_to_template_when_llm_fails(client, patient, monkeypatch):
    def boom(record):
        raise RuntimeError("api down")

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr("app.summary._call_llm", boom)
    s = client.get(f"/patients/{patient['id']}/summary").json()
    assert s["method"] == "template" and "Asthma" in s["narrative"]


def test_summary_is_template_without_api_key(client, patient, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert client.get(f"/patients/{patient['id']}/summary").json()["method"] == "template"

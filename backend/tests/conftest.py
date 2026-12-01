import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    assert os.environ.get("DATABASE_URL"), "Set DATABASE_URL to a disposable test database"
    with TestClient(app) as c:  # runs startup: schema + one-time seed
        yield c


def make_payload(**over):
    return {
        "first_name": "Test",
        "last_name": f"Patient-{uuid4().hex[:10]}",  # unique so searches are exact
        "date_of_birth": "1980-01-01",
        "email": "test@example.com",
        "phone": "555-0100",
        "address": "123 Example Street",
        "blood_type": "O+",
        "allergies": ["Penicillin"],
        "conditions": ["Asthma"],
        "status": "active",
        "last_visit": "2026-01-15",
        **over,
    }


@pytest.fixture
def payload():
    return make_payload()


@pytest.fixture
def patient(client, payload):
    r = client.post("/patients", json=payload)
    assert r.status_code == 201, r.text
    p = r.json()
    yield p
    client.delete(f"/patients/{p['id']}")

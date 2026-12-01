"""End-to-end smoke test against the running Docker stack, standard library only.

Goes through the nginx proxy exactly like a browser would: SPA routes, then a full
create -> note -> summary -> delete round trip through /api.
"""
import json
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = "http://localhost:3000"


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=10) as res:
        raw = res.read().decode()
        return res.status, (json.loads(raw) if raw and res.headers.get_content_type() == "application/json" else raw)


def wait_for_api():
    for attempt in range(30):
        try:
            if call("GET", "/api/health")[1] == {"status": "ok"}:
                return
        except OSError:
            pass
        time.sleep(2)
    sys.exit("API never became healthy")


wait_for_api()

for route in ["/", "/patients", "/patients/1", "/does-not-exist"]:  # SPA fallback serves index.html
    status, html = call("GET", route)
    assert status == 200 and 'id="root"' in html, route

status, page = call("GET", "/api/patients?page_size=5")
assert status == 200 and len(page["items"]) == 5 and page["total"] >= 15

patient = {
    "first_name": "Smoke", "last_name": "Test", "date_of_birth": "1990-04-02", "email": "smoke@example.com",
    "phone": "555-0199", "address": "1 Test Way", "blood_type": "A+", "allergies": ["Latex"],
    "conditions": ["Asthma"], "status": "active", "last_visit": None,
}
status, created = call("POST", "/api/patients", patient)
assert status == 201, created
pid = created["id"]
try:
    status, _ = call("POST", f"/api/patients/{pid}/notes", {"content": "Smoke note."})
    assert status == 201
    _, summary = call("GET", f"/api/patients/{pid}/summary")
    assert "Smoke note." in summary["narrative"] and "Latex" in summary["narrative"]
    try:
        call("POST", "/api/patients", {**patient, "email": "bad"})
        raise AssertionError("invalid patient was accepted")
    except HTTPError as e:
        assert e.code == 422
finally:
    assert call("DELETE", f"/api/patients/{pid}")[0] == 204

print("Smoke test passed")

"""File Room portal + Hostel Warden portal: live ops collections and role access."""

import os

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["OTP_DEBUG"] = "true"
os.environ["JWT_SECRET"] = "test-secret-qmis-erp-fileroom-hostel-live"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


def _h(client, email, password):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _fileroom(client):
    return _h(client, "fileroom@qmis.edu", "fileroom123")


def _hostel(client):
    return _h(client, "hostelwarden@qmis.edu", "hostel123")


def test_hostel_warden_login_and_role_in_me(client):
    r = client.post("/api/v1/auth/login", json={"email": "hostelwarden@qmis.edu", "password": "hostel123"})
    assert r.status_code == 200, r.text
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    assert me.status_code == 200, me.text
    body = me.json()
    assert body.get("role") == "hostelwarden"
    assert "ops.write" in body.get("permissions", [])


def test_hostel_warden_saves_assignments_and_payments_one_record_at_a_time(client):
    warden = _hostel(client)
    saved = client.put(
        "/api/v1/ops/hostel-assignments/items/HAS-TEST-1",
        json={"id": "HAS-TEST-1", "studentName": "Test Student", "blockName": "Block A", "roomNumber": "101", "bedNumber": "1", "status": "Active"},
        headers=warden,
    )
    assert saved.status_code == 200, saved.text
    paid = client.put(
        "/api/v1/ops/hostel-payments/items/HPY-TEST-1",
        json={"id": "HPY-TEST-1", "studentId": "HAS-TEST-1", "amount": 5000, "status": "Pending"},
        headers=warden,
    )
    assert paid.status_code == 200, paid.text

    listed = client.get("/api/v1/ops/hostel-assignments", headers=warden)
    assert listed.status_code == 200, listed.text
    assert [row["id"] for row in listed.json()] == ["HAS-TEST-1"]


def test_hostel_warden_cannot_touch_other_portals(client):
    warden = _hostel(client)
    denied = client.put(
        "/api/v1/ops/fileroom-register/items/FILE-WARDEN-X",
        json={"id": "FILE-WARDEN-X", "recordKind": "file", "fileName": "Not mine"},
        headers=warden,
    )
    assert denied.status_code == 403, denied.text
    assert client.get("/api/v1/ops/fileroom-register", headers=warden).status_code == 403


def test_fileroom_cannot_read_or_write_hostel_records(client):
    fileroom = _fileroom(client)
    assert client.get("/api/v1/ops/hostel-payments", headers=fileroom).status_code == 403
    assert client.put(
        "/api/v1/ops/hostel-payments/items/HPY-X",
        json={"id": "HPY-X", "amount": 1},
        headers=fileroom,
    ).status_code == 403


def test_fileroom_saves_register_requisitions_disposals_and_activity_per_record(client):
    fileroom = _fileroom(client)
    file_saved = client.put(
        "/api/v1/ops/fileroom-register/items/FILE-TEST-1",
        json={"id": "FILE-TEST-1", "recordKind": "file", "fileRefNo": "EXAM/TEST/1", "fileName": "Test dossier"},
        headers=fileroom,
    )
    assert file_saved.status_code == 200, file_saved.text

    req_saved = client.put(
        "/api/v1/ops/fileroom-requisitions/items/REQ-FLR-TEST-1",
        json={"id": "REQ-FLR-TEST-1", "fileRefNo": "EXAM/TEST/1", "status": "Pending Dept Head"},
        headers=fileroom,
    )
    assert req_saved.status_code == 200, req_saved.text

    for collection, item_id in (("fileroom-disposals", "DISP-TEST-1"), ("fileroom-activities", "ACT-FLR-TEST-1")):
        saved = client.put(
            f"/api/v1/ops/{collection}/items/{item_id}",
            json={"id": item_id, "action": "FILE_REGISTERED", "fileRefNo": "EXAM/TEST/1"},
            headers=fileroom,
        )
        assert saved.status_code == 200, (collection, saved.text)

    register = client.get("/api/v1/ops/fileroom-register", headers=fileroom).json()
    assert {row["id"] for row in register} == {"FILE-TEST-1"}


def test_fileroom_record_save_does_not_clobber_other_rows(client):
    fileroom = _fileroom(client)
    for item_id in ("FILE-A", "FILE-B"):
        assert client.put(
            f"/api/v1/ops/fileroom-register/items/{item_id}",
            json={"id": item_id, "recordKind": "file", "fileName": item_id},
            headers=fileroom,
        ).status_code == 200
    # Saving FILE-A alone must leave FILE-B untouched.
    assert client.put(
        "/api/v1/ops/fileroom-register/items/FILE-A",
        json={"id": "FILE-A", "recordKind": "file", "fileName": "Renamed"},
        headers=fileroom,
    ).status_code == 200
    rows = {row["id"]: row for row in client.get("/api/v1/ops/fileroom-register", headers=fileroom).json()}
    assert rows["FILE-A"]["fileName"] == "Renamed"
    assert rows["FILE-B"]["fileName"] == "FILE-B"

"""Coordinator portal shared APIs (same staff academic bundle as teacher + exams.write)."""

import os

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["OTP_DEBUG"] = "true"
os.environ["JWT_SECRET"] = "test-secret-qmis-erp-phase0-local"
os.environ["ENVIRONMENT"] = "development"

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app

COORDINATOR = (settings.coordinator_seed_email, settings.coordinator_seed_password)


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


def _login(client, email, password):
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _ensure_campus_class(client, name: str) -> None:
    """Exams can only target classes in the campus catalogue (Admin Class Details)."""
    admin = _login(client, settings.admin_seed_email, settings.admin_seed_password)
    existing = client.get("/api/v1/masters/classes", headers=admin)
    assert existing.status_code == 200, existing.text
    if name.lower() in {str(row.get("name") or "").strip().lower() for row in existing.json()}:
        return
    created = client.post("/api/v1/masters/classes", json={"name": name, "section": "A"}, headers=admin)
    assert created.status_code == 201, created.text


def test_coordinator_shared_reads_and_exams_write(client):
    _ensure_campus_class(client, "Grade 6")
    # Coordinators only write for the grades in their band (set by the Principal).
    admin = _login(client, settings.admin_seed_email, settings.admin_seed_password)
    principal = _login(client, settings.principal_seed_email, settings.principal_seed_password)
    options = client.get("/api/v1/masters/class-teacher-options", headers=admin)
    assert options.status_code == 200, options.text
    uid = {row["email"]: row["user_id"] for row in options.json()}
    band = client.put(
        "/api/v1/students/coordinator-grade-bands",
        headers=principal,
        json={"userId": uid[settings.coordinator_seed_email], "gradeFrom": 1, "gradeTo": 8},
    )
    assert band.status_code == 200, band.text
    headers = _login(client, COORDINATOR[0], COORDINATOR[1])

    assert client.get("/api/v1/students", headers=headers).status_code == 200
    assert client.get("/api/v1/announcements", headers=headers).status_code == 200
    assert client.get("/api/v1/calendar", headers=headers).status_code == 200
    assert client.get("/api/v1/notifications", headers=headers).status_code == 200
    assert client.get("/api/v1/communication/conversations", headers=headers).status_code == 200
    assert client.get("/api/v1/lesson-plans", headers=headers).status_code == 200
    assert client.get("/api/v1/exams", headers=headers).status_code == 200
    assert client.get("/api/v1/attendance?date=2026-10-15", headers=headers).status_code == 200

    created = client.post(
        "/api/v1/exams",
        headers=headers,
        json={
            "name": "Coordinator Midterm",
            "examType": "MIDTERM",
            "className": "Grade 6",
            "startDate": "2026-11-01",
            "endDate": "2026-11-05",
        },
    )
    assert created.status_code == 201, created.text

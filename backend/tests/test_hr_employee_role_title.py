"""GET /hr/employees carries the portal role title, so Teacher Allocation can recognise teachers."""

import os

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["OTP_DEBUG"] = "true"
os.environ["JWT_SECRET"] = "test-secret-qmis-erp-hr-role-title"

from fastapi.testclient import TestClient

from app.main import app
from auth_test_helpers import login_headers
from tests.conftest import reset_sqlite_memory_schema


def test_employee_list_includes_role_title_for_principal():
    reset_sqlite_memory_schema()
    with TestClient(app) as c:
        admin = login_headers(c, "admin@qmis.edu", "admin123")
        principal = login_headers(c, "principal@qmis.edu", "principal123")
        created = c.post("/api/v1/hr/staff", headers=admin, json={
            "id": "EMP-ROLE-1", "name": "Anita Verma", "email": "anita.role@example.com",
            "role": "Teacher", "department": "", "designation": "",
        })
        assert created.status_code in (200, 201), created.text

        rows = c.get("/api/v1/hr/employees", headers=principal)
        assert rows.status_code == 200, rows.text
        anita = next(r for r in rows.json() if r["employee_code"] == "EMP-ROLE-1")
        assert anita["role_title"] == "Teacher"

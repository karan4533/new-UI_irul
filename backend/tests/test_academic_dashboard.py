"""Academic dashboard figures come from live records and respect a coordinator's scope.

Sample school (isolated SQLite):

Grade 6-A  Asha, Bala        Grade 11-A  Esha
Published marks   CA Maths 6-A (max 20): Asha 18, Bala 6        CA Maths 11-A (max 20): Esha 20
Submitted only    CA Science 6-A (awaiting the coordinator)
Attendance today  Asha Present, Bala Absent, Esha Present
Lesson plan       one Grade 6 plan submitted (awaiting the coordinator)
Coordinator band  grades 1-8 (so Grade 11 is out of scope)
"""

import os
from datetime import date, timedelta

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["OTP_DEBUG"] = "true"
os.environ["JWT_SECRET"] = "test-secret-qmis-erp-academic-dashboard"

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import academic_dashboard as svc
from auth_test_helpers import login_headers
from tests.conftest import reset_sqlite_memory_schema

STAFF = {
    "admin": ("admin@qmis.edu", "admin123"),
    "principal": ("principal@qmis.edu", "principal123"),
    "director": ("director@qmis.edu", "director123"),
    "coordinator": ("coordinator@qmis.edu", "coord123"),
    "teacher": ("teacher@qmis.edu", "teacher123"),
    "accounthead": ("accounthead@qmis.edu", "accounts123"),
}
PARENT_PW = "Parent-Dashboard-2026"
FUTURE = (date.today() + timedelta(days=40)).isoformat()
FUTURE_END = (date.today() + timedelta(days=44)).isoformat()
TODAY = date.today().isoformat()


def _ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json()


@pytest.fixture(scope="module")
def world():
    reset_sqlite_memory_schema()
    with TestClient(app) as c:
        h = {who: login_headers(c, *creds) for who, creds in STAFF.items()}
        # The seeded demo database already holds a student; count only what this test adds.
        baseline = _ok(c.get("/api/v1/dashboard/academic", headers=h["principal"]))["students"]["enrolled"]
        options = _ok(c.get("/api/v1/masters/class-teacher-options", headers=h["admin"]))
        teacher_id = next(o["user_id"] for o in options if o["email"] == "teacher@qmis.edu")
        coordinator_id = next(o["user_id"] for o in options if o["email"] == "coordinator@qmis.edu")

        sections = {}
        for cls in ("Grade 6", "Grade 11"):
            row = _ok(c.post("/api/v1/masters/classes", json={"name": cls}, headers=h["admin"]), 201)
            body = {"class_id": row["id"], "name": "A", "class_teacher_user_id": teacher_id}
            sections[cls] = _ok(c.post("/api/v1/masters/sections", json=body, headers=h["admin"]), 201)["id"]

        def enroll(first, cls):
            email = f"dash.parent.{first.lower()}@example.com"
            adm = _ok(c.post("/api/v1/admissions", headers=h["admin"], json={
                "first_name": first, "last_name": "Dash", "mobile_number": "9000066666",
                "class_name": cls, "parent_account_email": email}), 201)
            body = {"parent_account_email": email, "parent_account_password": PARENT_PW}
            sid = str(_ok(c.post(f"/api/v1/admissions/{adm['id']}/enroll", json=body, headers=h["admin"]))["student_id"])
            _ok(c.post(f"/api/v1/students/{sid}/place", json={"sectionId": sections[cls]}, headers=h["principal"]))
            return sid

        s = {"asha": enroll("Asha", "Grade 6"), "bala": enroll("Bala", "Grade 6"), "esha": enroll("Esha", "Grade 11")}
        # Full band while the marks are published; narrowed to grades 1-8 once the data is in place.
        def set_band(grade_to):
            _ok(c.put("/api/v1/students/coordinator-grade-bands", headers=h["principal"],
                      json={"userId": coordinator_id, "gradeFrom": 1, "gradeTo": grade_to}))

        set_band(12)

        def approved_exam(name, cls):
            exam = _ok(c.post("/api/v1/exams", headers=h["principal"], json={
                "name": name, "examType": "CA", "className": cls, "academicYear": "2026-27",
                "startDate": FUTURE, "endDate": FUTURE_END}), 201)
            sub = _ok(c.post(f"/api/v1/exams/{exam['id']}/submit", headers=h["principal"]))
            _ok(c.post(f"/api/v1/approvals/{sub['approvalId']}/decide", json={"decision": "approve"}, headers=h["director"]))
            return exam["id"]

        exam6, exam11 = approved_exam("CA G6", "Grade 6"), approved_exam("CA G11", "Grade 11")

        def batch(exam_id, subject, entries, *, publish):
            row = _ok(c.post("/api/v1/marks-batches", headers=h["teacher"], json={
                "examId": exam_id, "subject": subject, "section": "A", "maxMarks": 20,
                "entries": [{"studentId": s[who], "marks": marks} for who, marks in entries]}), 201)
            sent = _ok(c.post(f"/api/v1/marks-batches/{row['id']}/submit", headers=h["teacher"]))
            if publish:
                for who in ("coordinator", "principal", "director"):
                    _ok(c.post(f"/api/v1/approvals/{sent['approvalId']}/decide",
                               json={"decision": "approve"}, headers=h[who]))

        batch(exam6, "Maths", [("asha", 18), ("bala", 6)], publish=True)
        batch(exam11, "Maths", [("esha", 20)], publish=True)
        batch(exam6, "Science", [("asha", 15), ("bala", 12)], publish=False)

        for cls, marks in (
            ("Grade 6", [("asha", "Present"), ("bala", "Absent")]),
            ("Grade 11", [("esha", "Present")]),
        ):
            _ok(c.post("/api/v1/attendance", headers=h["admin"], json={
                "date": TODAY, "className": cls, "section": "A",
                "marks": [{"studentId": s[who], "status": status} for who, status in marks]}))

        plan = _ok(c.post("/api/v1/lesson-plans", headers=h["teacher"], json={
            "className": "Grade 6", "section": "A", "subject": "Maths", "month": "2099-03", "title": "Fractions"}), 201)
        _ok(c.post(f"/api/v1/lesson-plans/{plan['id']}/submit", headers=h["teacher"]))
        set_band(8)
        yield {"c": c, "h": h, "s": s, "baseline": baseline}


def _get(world, who):
    return world["c"].get("/api/v1/dashboard/academic", headers=world["h"][who])


def test_principal_sees_campus_wide_figures_from_records(world):
    data = _ok(_get(world, "principal"))
    assert data["role"] == "principal" and data["scope"] == "campus" and data["asOf"] == TODAY
    base = world["baseline"]
    assert data["students"]["enrolled"] == base + 3
    assert data["students"]["placed"] + data["students"]["unplaced"] == base + 3
    assert data["students"]["placed"] >= 3

    day = data["attendance"]["day"]
    assert day["date"] == TODAY and day["isToday"] is True
    assert (day["marked"], day["present"], day["absent"], day["percent"]) == (3, 2, 1, 66.7)
    trend = data["attendance"]["trend"]
    assert len(trend["categories"]) == len(trend["values"]) == svc.TREND_MONTHS
    assert trend["values"][-1] == 66.7 and all(v is None for v in trend["values"][:-1])

    assert data["lessonPlans"] == {"pending": 1, "awaitingByRole": {"coordinator": 1}}

    marks = data["marks"]
    assert marks["batches"]["total"] == 3
    assert (marks["batches"]["published"], marks["batches"]["submitted"]) == (2, 1)
    # (18 + 6 + 20) / (20 + 20 + 20) = 73.3 %; Grade 6 alone is 24 / 40 = 60 %.
    assert marks["averagePercent"] == 73.3
    assert marks["assessmentByClass"] == [
        {"className": "Grade 6", "percent": 60.0, "grade": 6},
        {"className": "Grade 11", "percent": 100.0, "grade": 11},
    ]
    assert marks["subjectAverages"] == [{"subject": "Maths", "percent": 73.3}]
    dist = marks["distribution"]
    assert dist["ratedStudents"] == 3
    assert (dist["above90"]["count"], dist["between80and90"]["count"], dist["below80"]["count"]) == (2, 0, 1)
    assert dist["above90"]["percent"] == 66.7 and dist["below80"]["percent"] == 33.3

    [pending] = marks["pendingEvaluations"]
    assert (pending["className"], pending["section"], pending["subject"]) == ("Grade 6", "A", "Science")
    assert pending["awaitingRole"] == "coordinator" and pending["examName"] == "CA G6"


def test_coordinator_only_sees_students_marks_and_attendance_in_their_band(world):
    data = _ok(_get(world, "coordinator"))
    assert data["scope"] == "grade-band"
    assert data["students"]["enrolled"] == 2
    day = data["attendance"]["day"]
    assert (day["marked"], day["present"], day["absent"], day["percent"]) == (2, 1, 1, 50.0)
    marks = data["marks"]
    assert (marks["batches"]["published"], marks["batches"]["submitted"]) == (1, 1)
    assert marks["averagePercent"] == 60.0
    assert [row["className"] for row in marks["assessmentByClass"]] == ["Grade 6"]
    assert data["lessonPlans"]["pending"] == 1


def test_director_and_admin_roles_are_allowed(world):
    assert _ok(_get(world, "director"))["students"]["enrolled"] == world["baseline"] + 3


def test_teacher_and_unrelated_staff_cannot_read_the_dashboard(world):
    assert _get(world, "teacher").status_code == 403
    assert _get(world, "accounthead").status_code in (401, 403)
    assert world["c"].get("/api/v1/dashboard/academic").status_code == 401


def test_percent_helper_never_invents_a_figure():
    assert svc._pct(0, 0) is None
    assert svc._pct(1, 3) == 33.3
    window = svc._month_window(date(2026, 2, 10))
    assert window[-1] == (2026, 2) and window[0] == (2025, 8) and len(window) == svc.TREND_MONTHS

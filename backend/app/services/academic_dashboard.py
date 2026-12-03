"""Academic dashboard figures for Principal, Director and Coordinator, from the live tables.

Everything here is computed from stored records only (students, attendance marks, lesson plans,
mark batches and their approvals). A figure with no records behind it is returned as ``None`` so the
screen can say "no data yet" instead of showing a made-up number.

Scope: campus-wide for Principal / Director / Admin roles; for a Coordinator the same rules the rest
of the academic APIs use (grade band plus teaching allocations) via ``staff_student_filter``.

Definitions the screen relies on:
- Enrolled: student records in scope. Placed: those with a section assigned.
- Attendance: per student, the FN mark (AN when there is no FN). Present and Late count as present;
  Absent and Half Day count against; Holiday marks are ignored. The day shown is today, or the most
  recent day with marks when nothing is marked yet today.
- Average published score: marks obtained / maximum marks over Director-published marks only
  (absent papers count in neither), the same basis as report cards.
- Lesson plans pending: submitted plans still inside their approval chain.
"""

from __future__ import annotations

from calendar import month_abbr
from collections import defaultdict
from datetime import date
from types import SimpleNamespace

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.deps import role_code_for
from app.models import (
    ApprovalRequest,
    Exam,
    LessonPlan,
    MarkEntry,
    Student,
    StudentAttendance,
    User,
)
from app.services import approvals
from app.services import exams as exam_svc
from app.services import lesson_plans as lesson_svc
from app.services.errors import fail
from app.services.placement import school_grade
from app.services.students import staff_student_filter

ALLOWED_ROLES = exam_svc.VIEW_ALL_ROLES
TREND_MONTHS = 7
PRESENT_STATUSES = {"Present", "Late"}
COUNTED_STATUSES = PRESENT_STATUSES | {"Absent", "Half Day"}
MAX_PENDING_LISTED = 5


def _pct(part: float, whole: float, digits: int = 1) -> float | None:
    return round(part / whole * 100, digits) if whole else None


def _month_window(today: date) -> list[tuple[int, int]]:
    """The last TREND_MONTHS calendar months, oldest first, ending with the current one."""
    year, month = today.year, today.month
    window: list[tuple[int, int]] = []
    for _ in range(TREND_MONTHS):
        window.append((year, month))
        year, month = (year - 1, 12) if month == 1 else (year, month - 1)
    return list(reversed(window))


def _in_scope(allowed, class_name: str | None, section: str | None) -> bool:
    return allowed is None or bool(
        allowed(SimpleNamespace(class_name=class_name or "", section=section or ""))
    )


def _students_block(db: Session, campus_id, allowed) -> tuple[dict, set]:
    rows = db.scalars(select(Student).where(Student.campus_id == campus_id)).all()
    scoped = [s for s in rows if allowed is None or allowed(s)]
    placed = [s for s in scoped if s.section_id is not None or (s.section or "").strip()]
    return (
        {
            "enrolled": len(scoped),
            "placed": len(placed),
            "unplaced": len(scoped) - len(placed),
            "placedPercent": _pct(len(placed), len(scoped), 0),
        },
        {s.id for s in scoped},
    )


def _attendance_day(db: Session, campus_id, allowed, scoped_ids: set, today: date) -> dict:
    latest = db.scalar(
        select(func.max(StudentAttendance.attendance_date)).where(
            StudentAttendance.campus_id == campus_id,
            StudentAttendance.attendance_date <= today,
            StudentAttendance.status != "Holiday",
        )
    )
    if latest is None:
        return {"date": None, "isToday": False, "marked": 0, "present": 0, "absent": 0, "other": 0, "percent": None}
    rows = db.execute(
        select(
            StudentAttendance.student_id,
            StudentAttendance.session,
            StudentAttendance.status,
            StudentAttendance.class_name,
            StudentAttendance.section,
        ).where(
            StudentAttendance.campus_id == campus_id,
            StudentAttendance.attendance_date == latest,
            StudentAttendance.status != "Holiday",
        )
    ).all()
    by_student: dict = {}
    for student_id, session, status, class_name, section in rows:
        if student_id not in scoped_ids and not _in_scope(allowed, class_name, section):
            continue
        by_student.setdefault(student_id, {})[session or "FN"] = status
    present = absent = other = 0
    for sessions in by_student.values():
        status = sessions.get("FN") or sessions.get("AN")
        if status in PRESENT_STATUSES:
            present += 1
        elif status == "Absent":
            absent += 1
        else:
            other += 1
    marked = present + absent + other
    return {
        "date": latest.isoformat(),
        "isToday": latest == today,
        "marked": marked,
        "present": present,
        "absent": absent,
        "other": other,
        "percent": _pct(present, marked),
    }


def _attendance_trend(db: Session, campus_id, allowed, today: date, window: list[tuple[int, int]]) -> dict:
    start = date(window[0][0], window[0][1], 1)
    rows = db.execute(
        select(
            StudentAttendance.attendance_date,
            StudentAttendance.class_name,
            StudentAttendance.section,
            StudentAttendance.status,
            func.count(),
        )
        .where(
            StudentAttendance.campus_id == campus_id,
            StudentAttendance.attendance_date >= start,
            StudentAttendance.attendance_date <= today,
        )
        .group_by(
            StudentAttendance.attendance_date,
            StudentAttendance.class_name,
            StudentAttendance.section,
            StudentAttendance.status,
        )
    ).all()
    present: dict[tuple[int, int], int] = defaultdict(int)
    counted: dict[tuple[int, int], int] = defaultdict(int)
    for day, class_name, section, status, count in rows:
        if status not in COUNTED_STATUSES or not _in_scope(allowed, class_name, section):
            continue
        key = (day.year, day.month)
        counted[key] += count
        if status in PRESENT_STATUSES:
            present[key] += count
    return {
        "categories": [month_abbr[m] for _, m in window],
        "values": [_pct(present[k], counted[k]) for k in window],
    }


def _lesson_plans_block(db: Session, actor: User, role: str) -> dict:
    rows = db.execute(
        select(LessonPlan, ApprovalRequest)
        .join(ApprovalRequest, LessonPlan.approval_id == ApprovalRequest.id)
        .where(LessonPlan.campus_id == actor.campus_id, ApprovalRequest.status == "pending")
    ).all()
    awaiting: dict[str, int] = defaultdict(int)
    pending = 0
    for plan, approval in rows:
        if not lesson_svc.plan_visible(db, actor, plan, role):
            continue
        pending += 1
        awaiting[approvals._out(approval)["awaitingRole"] or "unknown"] += 1
    return {"pending": pending, "awaitingByRole": dict(sorted(awaiting.items()))}


def _marks_block(db: Session, actor: User, role: str, today: date, window: list[tuple[int, int]]) -> dict:
    batches = exam_svc.list_batches(db, actor, exam_id=None, status=None, mine=False)
    visible_ids = {b["id"] for b in batches}
    counts = {"published": 0, "submitted": 0, "denied": 0, "draft": 0}
    for batch in batches:
        counts[batch["status"]] = counts.get(batch["status"], 0) + 1

    by_class: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    by_subject: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    by_student: dict = defaultdict(lambda: [0.0, 0.0])
    by_month: dict[tuple[int, int], list[float]] = defaultdict(lambda: [0.0, 0.0])
    total = [0.0, 0.0]

    exams = db.scalars(select(Exam).where(Exam.campus_id == actor.campus_id)).all()
    for exam in exams:
        for batch in exam_svc._published_batches(db, exam):
            if str(batch.id) not in visible_ids:
                continue
            entries = db.scalars(select(MarkEntry).where(MarkEntry.batch_id == batch.id)).all()
            for entry in entries:
                if entry.absent or entry.marks is None or not batch.max_marks:
                    continue
                for bucket in (
                    by_class[exam.class_name],
                    by_subject[batch.subject],
                    by_student[entry.student_id],
                    by_month[(exam.start_date.year, exam.start_date.month)],
                    total,
                ):
                    bucket[0] += entry.marks
                    bucket[1] += batch.max_marks

    distribution = {"above90": 0, "between80and90": 0, "below80": 0}
    for obtained, maximum in by_student.values():
        percent = obtained / maximum * 100 if maximum else None
        if percent is None:
            continue
        if percent >= 90:
            distribution["above90"] += 1
        elif percent >= 80:
            distribution["between80and90"] += 1
        else:
            distribution["below80"] += 1
    rated = sum(distribution.values())

    pending_rows = sorted(
        (b for b in batches if b["status"] == "submitted"),
        key=lambda b: b.get("submittedAt") or "",
        reverse=True,
    )
    return {
        "batches": {"total": len(batches), **counts},
        "averagePercent": _pct(total[0], total[1]),
        "assessmentByClass": sorted(
            (
                {"className": name, "percent": _pct(v[0], v[1]), "grade": school_grade(name)}
                for name, v in by_class.items()
            ),
            key=lambda row: (row["grade"] is None, row["grade"] or 0, row["className"]),
        ),
        "subjectAverages": sorted(
            ({"subject": name, "percent": _pct(v[0], v[1])} for name, v in by_subject.items()),
            key=lambda row: row["subject"],
        ),
        "distribution": {
            "ratedStudents": rated,
            "above90": {"count": distribution["above90"], "percent": _pct(distribution["above90"], rated)},
            "between80and90": {
                "count": distribution["between80and90"],
                "percent": _pct(distribution["between80and90"], rated),
            },
            "below80": {"count": distribution["below80"], "percent": _pct(distribution["below80"], rated)},
        },
        "assessmentTrend": {
            "categories": [month_abbr[m] for _, m in window],
            "values": [_pct(by_month[k][0], by_month[k][1]) if k in by_month else None for k in window],
        },
        "pendingEvaluations": [
            {
                "id": b["id"],
                "examName": b["examName"],
                "className": b["className"],
                "section": b["section"],
                "subject": b["subject"],
                "teacherName": b["teacherName"],
                "awaitingRole": b["awaitingRole"],
                "submittedAt": b["submittedAt"],
            }
            for b in pending_rows[:MAX_PENDING_LISTED]
        ],
    }


def snapshot(db: Session, actor: User, *, today: date | None = None) -> dict:
    role = role_code_for(db, actor)
    if role not in ALLOWED_ROLES:
        fail(403, "forbidden", "The academic dashboard is for school leadership and coordinators.")
    today = today or date.today()
    window = _month_window(today)
    allowed = staff_student_filter(db, actor, role)

    students, scoped_ids = _students_block(db, actor.campus_id, allowed)
    marks = _marks_block(db, actor, role, today, window)
    return {
        "asOf": today.isoformat(),
        "role": role,
        "scope": "grade-band" if allowed is not None else "campus",
        "students": students,
        "attendance": {
            "day": _attendance_day(db, actor.campus_id, allowed, scoped_ids, today),
            "trend": _attendance_trend(db, actor.campus_id, allowed, today, window),
        },
        "lessonPlans": _lesson_plans_block(db, actor, role),
        "marks": marks,
    }

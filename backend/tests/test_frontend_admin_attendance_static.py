"""Static guards for the Admin > Attendance (Students / Employees) frontend.

The read-only admin attendance API layer is not on this branch, so only the local demo data
modules are checked here. There is no JS test runner in the project, so these read the sources.
"""

from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src"
ATTENDANCE = "Pages/Admin/Attendance/"


def _read(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


def test_demo_data_modules_stay_intact_for_the_other_roles():
    students = _read(ATTENDANCE + "Students/studentAttendanceData.js")
    employees = _read(ATTENDANCE + "Employees/employeeAttendanceData.js")
    assert "export const STUDENT_ATTENDANCE" in students and "export const filterStudentAttendance" in students
    assert "export const EMPLOYEE_ATTENDANCE" in employees and "export const filterEmployeeAttendance" in employees
    for status in ("Present", "Absent"):
        assert status in students and status in employees

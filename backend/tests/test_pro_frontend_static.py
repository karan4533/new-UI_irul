"""Static checks that PRO portal wiring on the current frontend stays intact."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _read(*parts: str) -> str:
    return (ROOT.joinpath(*parts)).read_text(encoding="utf-8")


def test_pro_role_home_path_and_prm_is_unchanged():
    roles = _read("src", "constants", "roles.js")
    auth = _read("src", "context", "AuthContext.jsx")
    assert "PRO: 'pro'" in roles
    assert "[ROLES.PRO]: '/pro/dashboard'" in auth
    assert "[ROLES.PRM]: '/front-office/dashboard'" in auth


def test_pro_app_guard_is_segment_aware():
    """A bare startsWith('/pro') would also match /process-auditor; the guard must not."""
    app = _read("src", "App.jsx")
    assert "role === ROLES.PRO" in app
    assert 'pathname !== "/pro" && !pathname.startsWith("/pro/")' in app
    assert 'pathname.startsWith("/pro")' not in app


def test_pro_sidebar_titles():
    sidebar = _read("src", "Common", "CommonSidebar", "Components", "sidebarLinks.js")
    for title in (
        "Dashboard",
        "Statutory Compliance Calendar",
        "Government Correspondence",
        "Affiliations & Recognitions",
        "Permits, NOCs & Licenses",
        "Regulatory Inspection Logs",
        "File Room Custody Linkages",
        "Finance Challan Verification",
        "Attendance & Leave Management",
        "Reports & Analytics",
        "Report Issue / Escalation",
    ):
        assert f'title: "{title}"' in sidebar
    assert 'to: "/pro/dashboard"' in sidebar
    assert "PRO: proSidebarLinks" in sidebar


def test_pro_routes_cover_the_sidebar_destinations():
    routes = _read("src", "Routes", "ProRoutes.jsx")
    for path in (
        "/pro/dashboard",
        "/pro/statutory-calendar",
        "/pro/correspondence",
        "/pro/affiliations",
        "/pro/permits",
        "/pro/inspections",
        "/pro/file-room",
        "/pro/challans",
        "/pro/attendance-and-leave",
        "/pro/escalation-management",
    ):
        assert f'path="{path}"' in routes
    assert 'path="*" element={<Navigate to="/pro/dashboard" replace />}' in routes


def test_prm_file_room_and_cctv_portals_still_routed():
    app = _read("src", "App.jsx")
    assert 'import("./Layout/PRMLayout")' in app
    roles = _read("src", "constants", "roles.js")
    assert "FILE_ROOM: 'fileroom'" in roles
    assert "CCTV: 'cctv'" in roles

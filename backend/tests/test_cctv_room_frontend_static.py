"""Static checks that CCTV portal wiring on the current frontend stays intact."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _read(*parts: str) -> str:
    return (ROOT.joinpath(*parts)).read_text(encoding="utf-8")


def test_cctv_role_constant_and_home_path():
    roles = _read("src", "constants", "roles.js")
    auth = _read("src", "context", "AuthContext.jsx")
    assert "CCTV: 'cctv'" in roles
    assert "[ROLES.CCTV]: '/cctv/dashboard'" in auth


def test_cctv_app_guard_keeps_cctv_under_its_prefix():
    app = _read("src", "App.jsx")
    assert "role === ROLES.CCTV" in app
    assert 'pathname.startsWith("/cctv")' in app


def test_cctv_sidebar_titles():
    sidebar = _read("src", "Common", "CommonSidebar", "Components", "sidebarLinks.js")
    for title in (
        "Dashboard",
        "Camera Inventory & Physical Locations",
        "Daily Operational Status Monitoring",
        "Footage Requisitions & Approval Workflows",
        "Incident Marked Footage Vault",
        "Footage Delivery & Download Access Logs",
        "Retention Policies & Purge Logs",
        "Teachers Late Report",
    ):
        assert f'title: "{title}"' in sidebar
    assert 'to: "/cctv/dashboard"' in sidebar
    assert 'to: "/cctv/footage-requests"' in sidebar


def test_cctv_routes_cover_the_sidebar_destinations():
    routes = _read("src", "Routes", "CctvRoutes.jsx")
    for path in (
        "/cctv/dashboard",
        "/cctv/cameras",
        "/cctv/operational-status",
        "/cctv/footage-requests",
        "/cctv/incident-vault",
        "/cctv/delivery-logs",
        "/cctv/retention-logs",
        "/cctv/teachers-late-report",
    ):
        assert f'path="{path}"' in routes
    assert 'path="*" element={<Navigate to="/cctv/dashboard" replace />}' in routes

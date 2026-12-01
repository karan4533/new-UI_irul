"""Static checks that File Room portal wiring on the current frontend stays intact."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _read(*parts: str) -> str:
    return (ROOT.joinpath(*parts)).read_text(encoding="utf-8")


def test_file_room_role_constant_and_home_path():
    roles = _read("src", "constants", "roles.js")
    auth = _read("src", "context", "AuthContext.jsx")
    assert "FILE_ROOM: 'fileroom'" in roles
    assert "[ROLES.FILE_ROOM]: '/file-room/dashboard'" in auth


def test_file_room_app_guard_keeps_role_under_its_prefix():
    app = _read("src", "App.jsx")
    assert "role === ROLES.FILE_ROOM" in app
    assert 'pathname.startsWith("/file-room")' in app


def test_file_room_sidebar_titles():
    sidebar = _read("src", "Common", "CommonSidebar", "Components", "sidebarLinks.js")
    for title in (
        "Dashboard",
        "Document Repository & Register",
        "Physical Storage Mapping (Cupboard/Rack/Shelf)",
        "Issue & Return Checkout Registry",
        "Access Requisitions & Approvals",
        "Chain of Custody & Movement Logs",
        "Retention Rules & Archival Disposal",
    ):
        assert f'title: "{title}"' in sidebar
    assert 'to: "/file-room/dashboard"' in sidebar
    assert 'to: "/file-room/documents"' in sidebar
    assert "FileRoom: fileRoomSidebarLinks" in sidebar


def test_file_room_routes_cover_the_sidebar_destinations():
    routes = _read("src", "Routes", "FileRoomRoutes.jsx")
    for path in (
        "/file-room/dashboard",
        "/file-room/documents",
        "/file-room/storage-mapping",
        "/file-room/checkout-register",
        "/file-room/access-approvals",
        "/file-room/movement-logs",
        "/file-room/retention-audit",
    ):
        assert f'path="{path}"' in routes
    assert 'path="*" element={<Navigate to="/file-room/dashboard" replace />}' in routes

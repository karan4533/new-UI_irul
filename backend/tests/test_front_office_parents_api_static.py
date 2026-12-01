"""Front Office Parent Management: sidebar entry, routes and page titles."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src"
SIDEBAR = SRC / "Common" / "CommonSidebar" / "Components" / "sidebarLinks.js"
TITLES = SRC / "Common" / "CommonHeader" / "Components" / "TitleMappings.jsx"
ROUTES = SRC / "Routes" / "FrontOfficeRoutes.jsx"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_prm_sidebar_includes_parent_database_menu():
    sidebar = _read(SIDEBAR)
    assert 'title: "Parent Database"' in sidebar
    prm_block = sidebar.split("export const prmSidebarLinks")[1].split("export const")[0]
    assert 'to: "/front-office/parent-management"' in prm_block


def test_fo_parent_route_and_title_mappings_present():
    routes = _read(ROUTES)
    titles = _read(TITLES)
    assert 'path="/front-office/parent-management"' in routes
    assert 'path="/front-office/view-parent"' in routes
    assert '"/front-office/parent-management": "Parent Database"' in titles

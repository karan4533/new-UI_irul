"""Static guards for the Admin > RBAC > User Creation frontend.

There is no JS test runner in the project, so these read the React sources.
"""

import re
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src"


def _read(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


def test_temporary_password_pages_do_not_use_browser_storage():
    for page in ("Pages/Admin/RBAC/UserCreationPage.jsx", "Pages/Admin/RBAC/CreateUserPage.jsx"):
        source = _read(page)
        assert "localStorage" not in source and "sessionStorage" not in source, page


def test_password_field_does_not_autofill_existing_credentials():
    form = _read("Common/RBAC/Components/UserCreationForm.jsx")
    password_input = form[form.index("id='password'") : form.index("placeholder='Set login password'")]
    assert "type='password'" in password_input
    assert "autoComplete='new-password'" in password_input


def test_super_admin_user_list_imports_the_permission_helper_it_calls():
    """Regression: the list once called getPermissionCount without importing it and crashed the page."""
    listing = _read("Pages/SuperAdmin/UserCreation/AdminUsersList.jsx")
    assert re.search(r"import\s*\{[^}]*\bgetPermissionCount\b[^}]*\}\s*from\s*'\./adminUsersData'", listing)
    assert "getPermissionCount(" in listing

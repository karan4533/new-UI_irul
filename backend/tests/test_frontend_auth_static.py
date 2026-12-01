"""Static guards that the frontend authenticates as the actual signed-in user.

These read the React sources (there is no JS test runner in the project).

Known security gaps on this branch are recorded as strict xfails: they document real exposures
in client code (seed passwords and demo quick-login reachable outside development). Strict xfail
means the test fails as soon as the gap is closed, so the marker must then be removed.
"""

import re
from pathlib import Path

import pytest

from app.core.config import settings

SRC = Path(__file__).resolve().parents[2] / "src"

KNOWN_GAP_DEMO_PASSWORDS = pytest.mark.xfail(
    strict=True,
    reason="Seed passwords ship in the frontend bundle (authService.js, SignIn.jsx 'School@123'). Needs a client/security decision.",
)
KNOWN_GAP_DEMO_DEV_ONLY = pytest.mark.xfail(
    strict=True,
    reason="Demo login switch is not gated by import.meta.env.DEV on this branch.",
)


def _source_files():
    return [p for p in SRC.rglob("*") if p.suffix in {".js", ".jsx"} and "node_modules" not in p.parts]


def _read(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


def test_sources_exist():
    assert (SRC / "services" / "api" / "authService.js").exists()
    assert (SRC / "context" / "AuthContext.jsx").exists()
    assert len(_source_files()) > 100


@KNOWN_GAP_DEMO_PASSWORDS
def test_no_seeded_api_passwords_in_frontend_source():
    """Seed passwords may appear only on SignIn as click-to-fill helpers (DEV demo UX)."""
    seeded = {
        value
        for name, value in settings.model_dump().items()
        if name.endswith("_seed_password") and value
    }
    assert len(seeded) >= 6
    allowed = {(SRC / "Pages" / "Authentication" / "SignIn.jsx").resolve()}
    offenders = []
    for path in _source_files():
        if path.resolve() in allowed:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for password in seeded:
            if re.search(r"['\"`]" + re.escape(password) + r"['\"`]", text):
                offenders.append(f"{path.relative_to(SRC)} contains a seeded password")
    assert offenders == []


def test_shared_demo_password_literal_is_gone():
    offenders = [
        str(path.relative_to(SRC))
        for path in _source_files()
        if re.search(r"Qmis@20\d\d", path.read_text(encoding="utf-8", errors="ignore"))
    ]
    assert offenders == []
    assert not re.search(r"export const DEMO_PASSWORD|(?<![A-Z_])DEMO_PASSWORD\s*=", _read("context/AuthContext.jsx"))


def test_backend_login_is_only_called_from_the_auth_context():
    callers = [
        str(path.relative_to(SRC)).replace("\\", "/")
        for path in _source_files()
        if re.search(r"\bloginWithBackend\(", path.read_text(encoding="utf-8", errors="ignore"))
        and path.name != "authService.js"
    ]
    assert callers == ["context/AuthContext.jsx"]
    assert "loginWithBackend(identifier, password, rememberMe)" in _read("context/AuthContext.jsx")


@KNOWN_GAP_DEMO_DEV_ONLY
def test_demo_login_switch_is_development_only():
    text = _read("services/apiClient.js")
    assert re.search(r"import\.meta\.env\.DEV", text)


def test_api_login_failure_never_falls_back_to_local_accounts():
    text = _read("context/AuthContext.jsx")
    assert "Live FastAPI authentication (no demo bypass)" in text
    live_branch = text[text.index("if (isLiveApiEnabled()) {") : text.index("if (String(password).trim().length < 4)")]
    assert "return result" in live_branch
    assert "resolveAccount" not in live_branch
    assert "passwordMatches" not in live_branch


def test_the_fake_otp_login_is_removed():
    text = _read("context/AuthContext.jsx")
    assert "Enter a valid 6-digit OTP" not in text


def test_stored_session_role_is_verified_against_the_server():
    text = _read("context/AuthContext.jsx")
    assert "fetchCurrentUser()" in text
    assert "clearAccessToken()" in text
    assert "/auth/me" in _read("services/api/authService.js")


def test_sign_in_quick_login_fills_the_password_from_the_directory_only_in_local_mode():
    """Quick-login chips take their password from the demo directory; live mode uses the account's own."""
    text = _read("Pages/Authentication/SignIn.jsx")
    assert "const [password, setPassword] = useState('')" in text
    assert "const fillPassword = liveBackend ? (user.password || '') : 'School@123'" in text
    assert "setPassword(fillPassword)" in text


@pytest.mark.xfail(
    strict=True,
    reason="Demo quick-login chip submits the login itself (login(user.email, fillPassword, true)).",
)
def test_sign_in_quick_login_only_fills_the_form():
    text = _read("Pages/Authentication/SignIn.jsx")
    assert "login(user.email, fillPassword, true)" not in text

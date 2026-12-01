"""Static guards that the frontend authenticates as the actual signed-in user.

These read the React sources (there is no JS test runner in the project).
"""

import re
from pathlib import Path

import pytest

from app.core.config import settings

SRC = Path(__file__).resolve().parents[2] / "src"


def _source_files():
    return [p for p in SRC.rglob("*") if p.suffix in {".js", ".jsx"} and "node_modules" not in p.parts]


def _read(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


def test_sources_exist():
    assert (SRC / "services" / "api" / "authService.js").exists()
    assert (SRC / "context" / "AuthContext.jsx").exists()
    assert len(_source_files()) > 100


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


def test_sign_in_quick_login_only_fills_the_email_and_never_signs_in():
    """Quick-login chips fill the form; they never submit it. Live accounts get no pre-filled password."""
    text = _read("Pages/Authentication/SignIn.jsx")
    assert "const [password, setPassword] = useState('')" in text
    assert "setPassword(!liveBackend && demoLoginsOn ? DEMO_DEV_PASSWORD : '')" in text
    assert "login(user.email" not in text
    assert "handleDirectSignIn" not in text
    assert "1-Click" not in text


def test_seed_directory_carries_no_passwords():
    text = _read("services/api/authService.js")
    block = text[text.index("export const BACKEND_SEED_DIRECTORY") : text.index("])", text.index("export const BACKEND_SEED_DIRECTORY"))]
    assert "password" not in block

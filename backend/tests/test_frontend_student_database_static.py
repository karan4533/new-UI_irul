"""Static guards for the shared Student Database mapper (src/Common/StudentDatabase).

There is no JS test runner in the project, so these read the React sources.
"""

from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src"
MAPPER = SRC / "Common" / "StudentDatabase" / "studentDatabaseData.js"


def _source() -> str:
    return MAPPER.read_text(encoding="utf-8")


def test_mapper_has_no_direct_network_calls():
    code = "\n".join(
        line for line in _source().splitlines() if not line.lstrip().startswith(("*", "/*", "//"))
    )
    assert "apiRequest" not in code
    assert "fetch(" not in code
    assert "admissionsApi" not in code

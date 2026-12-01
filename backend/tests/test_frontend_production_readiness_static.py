"""Static guards for production-readiness rules in the transport tracking screens."""

from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "src"


def _read(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


def test_protrack_live_does_not_fall_back_to_first_device():
    """Wrong-bus risk: the live hook must track only the chosen IMEI, never devices[0]."""
    hook = _read("Common/Transport/useProtrackLive.js")
    assert "preferredImei" in hook
    assert "devices[0]" not in hook
    assert "Never falls back to an arbitrary device" in hook


def test_track_bus_map_does_not_label_waiting_as_live():
    page = _read("Pages/TransportManager/RouteData/TrackBus.jsx")
    assert "trackingMode={hasLiveGps ? 'live' : 'waiting'}" in page

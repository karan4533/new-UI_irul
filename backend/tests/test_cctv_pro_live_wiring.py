"""CCTV Room + PRO portals: record-by-record ops saves and the server-enforced footage approval chain."""

import os
import uuid

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["OTP_DEBUG"] = "true"
os.environ["JWT_SECRET"] = "test-secret-qmis-erp-cctv-pro-live"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


def _h(client, email, password):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _cctv(client):
    return _h(client, "cctv@qmis.edu", "cctv12345")


def _pro(client):
    return _h(client, "pro@qmis.edu", "pro12345")


def _rid(tag):
    return f"CCTV-{tag}-{uuid.uuid4().hex[:8]}"


def _footage(request_id, sensitive=False):
    return {
        "id": request_id,
        "incidentDate": "2026-11-20",
        "timeWindowStart": "08:15 AM",
        "timeWindowEnd": "08:45 AM",
        "cameraIds": ["CAM-1"],
        "requesterId": "EMP-1",
        "requesterName": "Test Requester",
        "justificationText": "Gate scuffle review",
        "isSensitive": sensitive,
        # A client trying to skip the chain must be ignored by the server.
        "currentApprovalTier": "Approved",
        "approvalChain": {"deptHead": {"status": "Approved"}},
    }


def test_cctv_records_save_one_row_at_a_time(client):
    cctv = _cctv(client)
    for camera_id, name in (("CAM-A", "Gate cam"), ("CAM-B", "Lobby cam")):
        saved = client.put(
            f"/api/v1/ops/cctv-cameras/items/{camera_id}",
            json={"name": name, "zone": "Gate 1", "ipAddress": "10.0.0.5", "nvrChannel": "CH1", "currentStatus": "Online / Active"},
            headers=cctv,
        )
        assert saved.status_code == 200, saved.text
    rows = client.get("/api/v1/ops/cctv-cameras", headers=cctv).json()
    assert {row["id"] for row in rows} == {"CAM-A", "CAM-B"}

    assert client.put(
        "/api/v1/ops/cctv-cameras/items/CAM-A",
        json={"name": "Gate cam", "zone": "Gate 1", "currentStatus": "Offline"},
        headers=cctv,
    ).status_code == 200
    by_id = {row["id"]: row for row in client.get("/api/v1/ops/cctv-cameras", headers=cctv).json()}
    assert by_id["CAM-A"]["currentStatus"] == "Offline"
    assert by_id["CAM-B"]["name"] == "Lobby cam"

    assert client.delete("/api/v1/ops/cctv-cameras/items/CAM-B", headers=cctv).status_code == 200
    assert {row["id"] for row in client.get("/api/v1/ops/cctv-cameras", headers=cctv).json()} == {"CAM-A"}


def test_pro_registers_save_per_record_and_whole_list_still_works(client):
    pro = _pro(client)
    for collection, record_id in (
        ("pro-correspondence", "PCO-1"),
        ("pro-affiliations", "PAF-1"),
        ("pro-permits", "PPM-1"),
        ("pro-inspections", "PIN-1"),
    ):
        saved = client.put(f"/api/v1/ops/{collection}/items/{record_id}", json={"subject": "x"}, headers=pro)
        assert saved.status_code == 200, (collection, saved.text)
        assert client.get(f"/api/v1/ops/{collection}", headers=pro).json()[0]["id"] == record_id
    # legacy whole-list client keeps working on an older collection
    assert client.put(
        "/api/v1/ops/pro-gov-cases", json=[{"id": "PGC-1", "authority": "Education Dept"}], headers=pro
    ).status_code == 200
    assert client.put("/api/v1/ops/pro-gov-cases/items/PGC-2", json={"authority": "Fire Dept"}, headers=pro).status_code == 200
    assert {row["id"] for row in client.get("/api/v1/ops/pro-gov-cases", headers=pro).json()} == {"PGC-1", "PGC-2"}


def test_roles_without_access_are_still_denied(client):
    teacher = _h(client, "teacher@qmis.edu", "teacher123")
    assert client.get("/api/v1/ops/cctv-cameras", headers=teacher).status_code == 403
    assert client.get("/api/v1/ops/pro-permits", headers=teacher).status_code == 403
    cctv = _cctv(client)
    assert client.put("/api/v1/ops/pro-permits/items/X-1", json={"a": 1}, headers=cctv).status_code == 403
    pro = _pro(client)
    assert client.put("/api/v1/ops/cctv-cameras/items/X-1", json={"a": 1}, headers=pro).status_code == 403


def test_footage_request_starts_pending_even_if_client_lies(client):
    cctv = _cctv(client)
    rid = _rid("PEND")
    created = client.put(f"/api/v1/ops/cctv-footage-requests/items/{rid}", json=_footage(rid), headers=cctv)
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["currentApprovalTier"] == "Dept Head"
    assert body["approvalChain"]["deptHead"]["status"] == "Pending"
    assert body["approvalChain"]["managingDirector"]["status"] == "Not Required"
    assert body["auditLog"][0]["action"] == "REQUEST_SUBMITTED"
    assert body["auditLog"][0]["actorEmail"] == "cctv@qmis.edu"

    # Editing the row through the item save cannot move the stage.
    edit = client.put(
        f"/api/v1/ops/cctv-footage-requests/items/{rid}",
        json={**_footage(rid), "justificationText": "updated", "currentApprovalTier": "Approved"},
        headers=cctv,
    )
    assert edit.status_code == 200
    assert edit.json()["currentApprovalTier"] == "Dept Head"
    assert edit.json()["justificationText"] == "updated"


def test_footage_standard_chain_hod_then_jd_then_delivery_and_audit(client):
    cctv = _cctv(client)
    principal = _h(client, "principal@qmis.edu", "principal123")
    jd = _h(client, "jointdirector@qmis.edu", "jd12345678")
    rid = _rid("CHAIN")
    client.put(f"/api/v1/ops/cctv-footage-requests/items/{rid}", json=_footage(rid), headers=cctv)
    base = f"/api/v1/ops/cctv-footage-requests/{rid}"

    # JD cannot go before the Dept Head.
    early = client.post(f"{base}/approve-tier", json={"role": "JD", "approved": True}, headers=jd)
    assert early.status_code == 409, early.text

    # A principal may only decide the Dept Head tier.
    wrong = client.post(f"{base}/approve-tier", json={"role": "JD", "approved": True}, headers=principal)
    assert wrong.status_code == 403, wrong.text

    hod = client.post(f"{base}/approve-tier", json={"role": "HOD", "approved": True, "remarks": "ok"}, headers=principal)
    assert hod.status_code == 200, hod.text
    assert hod.json()["currentApprovalTier"] == "Joint Director"
    assert hod.json()["approvalChain"]["deptHead"]["status"] == "Approved"

    again = client.post(f"{base}/approve-tier", json={"role": "HOD", "approved": True}, headers=principal)
    assert again.status_code == 409, again.text

    final = client.post(f"{base}/approve-tier", json={"role": "JD", "approved": True}, headers=jd)
    assert final.status_code == 200, final.text
    assert final.json()["currentApprovalTier"] == "Approved"

    # Approvers never erase a requisition; the Camera Room delivers the clip.
    assert client.delete(f"/api/v1/ops/cctv-footage-requests/items/{rid}", headers=jd).status_code == 403
    assert client.post(f"{base}/deliver", json={}, headers=jd).status_code == 403
    delivered = client.post(f"{base}/deliver", json={"clipDurationSeconds": 600, "fileSizeBytes": 1024}, headers=cctv)
    assert delivered.status_code == 200, delivered.text
    clip = delivered.json()["clipDelivery"]
    assert clip["clipDurationSeconds"] == 600
    assert clip["streamingUrl"] is None  # no invented NVR link
    assert rid in clip["watermarkText"]

    locked = client.post(f"{base}/extend-lock", json={"days": 30}, headers=cctv)
    assert locked.status_code == 200, locked.text
    assert locked.json()["clipDelivery"]["retentionLockUntil"] > clip["retentionLockUntil"]
    assert client.post(f"{base}/extend-lock", json={"days": 0}, headers=cctv).status_code == 422
    assert client.post(f"{base}/extend-lock", json={"days": 5}, headers=jd).status_code == 403

    viewed = client.post(f"{base}/access-log", json={"action": "download"}, headers=cctv)
    assert viewed.status_code == 200, viewed.text
    actions = [entry["action"] for entry in viewed.json()["auditLog"]]
    assert actions[-1] == "DOWNLOAD"
    assert "CLIP_DELIVERED" in actions and "HOD_APPROVED" in actions and "JD_APPROVED" in actions


def test_footage_rejection_blocks_until_reopened_and_sensitive_needs_md(client):
    cctv = _cctv(client)
    principal = _h(client, "principal@qmis.edu", "principal123")
    admin = _h(client, "admin@qmis.edu", "admin123")
    jd = _h(client, "jointdirector@qmis.edu", "jd12345678")
    rid = _rid("SENS")
    client.put(f"/api/v1/ops/cctv-footage-requests/items/{rid}", json=_footage(rid, sensitive=True), headers=cctv)
    base = f"/api/v1/ops/cctv-footage-requests/{rid}"

    assert client.post(f"{base}/approve-tier", json={"role": "HOD", "approved": True}, headers=principal).status_code == 200
    jd_ok = client.post(f"{base}/approve-tier", json={"role": "JD", "approved": True}, headers=jd)
    assert jd_ok.json()["currentApprovalTier"] == "Managing Director"
    assert client.post(f"{base}/deliver", json={}, headers=cctv).status_code == 409  # not fully approved

    # Admin records the MD sign-off on the director's behalf and must name the reviewer.
    unnamed = client.post(f"{base}/approve-tier", json={"role": "MD", "approved": False}, headers=admin)
    assert unnamed.status_code == 422, unnamed.text
    rejected = client.post(
        f"{base}/approve-tier",
        json={"role": "MD", "approved": False, "reviewerName": "Dr. MD", "remarks": "No"},
        headers=admin,
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["currentApprovalTier"] == "Rejected"
    last = rejected.json()["auditLog"][-1]
    assert last["action"] == "MD_REJECTED" and last["reviewerName"] == "Dr. MD" and last["recordedBy"]

    blocked = client.post(f"{base}/approve-tier", json={"role": "HOD", "approved": True}, headers=principal)
    assert blocked.status_code == 409

    reopened = client.post(f"{base}/approve-tier", json={"role": "HOD", "approved": True, "reopen": True}, headers=cctv)
    assert reopened.status_code == 422  # camera room must name a reviewer when recording on behalf
    reopened = client.post(
        f"{base}/approve-tier",
        json={"role": "HOD", "approved": True, "reopen": True, "reviewerName": "Principal"},
        headers=cctv,
    )
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["currentApprovalTier"] == "Joint Director"

    # A non-sensitive request has no MD tier.
    nid = _rid("NOMD")
    client.put(f"/api/v1/ops/cctv-footage-requests/items/{nid}", json=_footage(nid), headers=cctv)
    no_md = client.post(
        f"/api/v1/ops/cctv-footage-requests/{nid}/approve-tier",
        json={"role": "MD", "approved": True},
        headers=admin,
    )
    assert no_md.status_code in {409, 422}


def test_footage_invalid_tier_and_missing_request(client):
    cctv = _cctv(client)
    assert client.post(
        "/api/v1/ops/cctv-footage-requests/NOPE/approve-tier",
        json={"role": "HOD", "approved": True, "reviewerName": "X"},
        headers=cctv,
    ).status_code == 404
    rid = _rid("BAD")
    client.put(f"/api/v1/ops/cctv-footage-requests/items/{rid}", json=_footage(rid), headers=cctv)
    bad = client.post(
        f"/api/v1/ops/cctv-footage-requests/{rid}/approve-tier",
        json={"role": "CEO", "approved": True, "reviewerName": "X"},
        headers=cctv,
    )
    assert bad.status_code == 422
    # A clip that was never delivered has nothing to view.
    assert client.post(
        f"/api/v1/ops/cctv-footage-requests/{rid}/access-log", json={"action": "VIEW"}, headers=cctv
    ).status_code == 409


def test_pro_challan_cannot_self_verify_and_finance_verifies(client):
    pro = _pro(client)
    head = _h(client, "accounthead@qmis.edu", "accounts123")
    cid = f"CHAL-{uuid.uuid4().hex[:8]}"
    saved = client.put(
        f"/api/v1/ops/pro-challans/items/{cid}",
        json={
            "challanNumber": "TN-TREAS-1",
            "statutoryPurpose": "Fire NOC fee",
            "issuingDepartment": "Fire & Rescue",
            "amount": "25000",
            "paymentDate": "2026-11-10",
            "linkedFinanceVoucherId": "VCH-9",
            # A PRO trying to self-certify must be ignored.
            "verificationStatus": "Verified with Finance",
            "verifiedBy": "Me",
        },
        headers=pro,
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["verificationStatus"] == "Pending Finance Audit"
    assert "verifiedBy" not in saved.json()
    assert saved.json()["amount"] == 25000.0

    # PRO cannot call the Finance action; neither can an unauthenticated finance-less role.
    assert client.post(f"/api/v1/ops/pro-challans/{cid}/verify", json={}, headers=pro).status_code == 403
    # Finance cannot create/edit challans through the generic save.
    assert client.put(f"/api/v1/ops/pro-challans/items/{cid}", json={"challanNumber": "x"}, headers=head).status_code == 403

    register = client.get("/api/v1/ops/pro-challans/finance-register", headers=head)
    assert register.status_code == 200 and any(r["id"] == cid for r in register.json())
    assert client.get("/api/v1/ops/pro-challans/finance-register", headers=pro).status_code in (403,)

    verified = client.post(f"/api/v1/ops/pro-challans/{cid}/verify", json={}, headers=head)
    assert verified.status_code == 200, verified.text
    body = verified.json()
    assert body["verificationStatus"] == "Verified with Finance" and body["verifiedBy"]
    assert client.post(f"/api/v1/ops/pro-challans/{cid}/verify", json={}, headers=head).status_code == 409

    # Audited money fields are frozen against later PRO edits.
    edited = client.put(
        f"/api/v1/ops/pro-challans/items/{cid}",
        json={"challanNumber": "CHANGED", "statutoryPurpose": "Fire NOC fee", "issuingDepartment": "Fire", "amount": 1, "paymentDate": "2026-11-11"},
        headers=pro,
    )
    assert edited.status_code == 200
    assert edited.json()["challanNumber"] == "TN-TREAS-1" and edited.json()["amount"] == 25000.0
    assert edited.json()["verificationStatus"] == "Verified with Finance"

    bad = client.put(
        f"/api/v1/ops/pro-challans/items/CHAL-BAD-{uuid.uuid4().hex[:4]}",
        json={"challanNumber": "A", "statutoryPurpose": "p", "issuingDepartment": "d", "amount": -3, "paymentDate": "2026-11-01"},
        headers=pro,
    )
    assert bad.status_code == 422


def test_camera_room_reads_transport_registry_but_cannot_write_it(client):
    cctv = _cctv(client)
    for collection in ("transport-vehicles", "transport-routes", "transport-drivers"):
        assert client.get(f"/api/v1/ops/{collection}", headers=cctv).status_code == 200
    assert client.put("/api/v1/ops/transport-vehicles", json=[], headers=cctv).status_code == 403
    assert client.get("/api/v1/ops/transport-expenses", headers=cctv).status_code == 403
    # Delivering a clip with a non-http link is rejected before anything is stored.
    rid = _rid("URL")
    client.put(f"/api/v1/ops/cctv-footage-requests/items/{rid}", json=_footage(rid), headers=cctv)
    assert client.post(
        f"/api/v1/ops/cctv-footage-requests/{rid}/deliver", json={"streamingUrl": "rtsp://x"}, headers=cctv
    ).status_code in (409, 422)


def test_pro_can_open_department_helpdesk_and_raise_ticket(client):
    pro = _pro(client)
    assert client.get("/api/v1/ops/it-support-tickets", headers=pro).status_code == 200
    raised = client.post(
        "/api/v1/ops/it-support-tickets/raise",
        headers=pro,
        json={"subject": "Printer jam", "description": "Front desk printer", "department": "IT Support", "issueType": "Printer"},
    )
    assert raised.status_code == 201, raised.text
    rows = client.get("/api/v1/ops/it-support-tickets", headers=pro).json()
    items = rows.get("items", rows) if isinstance(rows, dict) else rows
    assert any(r.get("subject") == "Printer jam" for r in items)
    # Read-only on the shared inbox: PRO may not overwrite the whole list.
    assert client.put("/api/v1/ops/it-support-tickets", headers=pro, json=[]).status_code == 403


def test_cctv_can_open_its_sidebar_enterprise_pages(client):
    cctv = _cctv(client)
    for path in (
        "/api/v1/ops/it-support-tickets",
        "/api/v1/ops/fileroom-register",
        "/api/v1/ops/fileroom-issues",
        "/api/v1/ops/hk-lost-found",
        "/api/v1/ops/shared-inventory",
        "/api/v1/ops/shared-procurement",
        "/api/v1/front-office/goods-received-passes",
        "/api/v1/front-office/material-gate-passes",
        "/api/v1/audit-logs",
    ):
        assert client.get(path, headers=cctv).status_code == 200, path
    # Read-only where the page is a viewer: no whole-list overwrite of tickets or file-room registers,
    # and front-office collections that are not store registers stay closed.
    assert client.put("/api/v1/ops/it-support-tickets", headers=cctv, json=[]).status_code == 403
    assert client.put("/api/v1/ops/fileroom-register", headers=cctv, json=[]).status_code == 403
    assert client.get("/api/v1/front-office/student-gate-passes", headers=cctv).status_code == 403
    assert client.get("/api/v1/front-office/student-transfers", headers=cctv).status_code == 403
    # Lost & Found is writable from the Camera Room portal.
    saved = client.put(
        "/api/v1/ops/hk-lost-found",
        headers=cctv,
        json=[{"id": "HLF-9001", "itemName": "Umbrella", "status": "Active Search"}],
    )
    assert saved.status_code == 200, saved.text


def _auditor(client):
    return _h(client, "processauditor@qmis.edu", "process123")


def test_cctv_auditee_sees_and_answers_only_its_department_observations(client):
    auditor = _auditor(client)
    tag = uuid.uuid4().hex[:6]
    security_id = f"POB-SEC-{tag}"
    transport_id = f"POB-TRN-{tag}"
    seeded = client.put(
        "/api/v1/campus-audit/process-observations",
        headers=auditor,
        json=[
            {"id": security_id, "department": "Security", "title": "Camera gap", "status": "Open", "findingText": "Blind spot"},
            {"id": transport_id, "department": "Transport", "title": "Bus fuel log", "status": "Open"},
        ],
    )
    assert seeded.status_code == 200, seeded.text

    cctv = _cctv(client)
    visible = {row["id"] for row in client.get("/api/v1/campus-audit/process-observations", headers=cctv).json()}
    assert security_id in visible and transport_id not in visible

    # The auditee records its RCA on its own observation; the auditor's finding is untouched.
    own = next(r for r in client.get("/api/v1/campus-audit/process-observations", headers=cctv).json() if r["id"] == security_id)
    answered = {**own, "rcaSubmitted": True, "rcaRootCause": "Camera mounted too high", "status": "In Review", "title": "Changed by auditee"}
    saved = client.put("/api/v1/campus-audit/process-observations", headers=cctv, json=[answered])
    assert saved.status_code == 200, saved.text
    row = next(r for r in saved.json() if r["id"] == security_id)
    assert row["rcaRootCause"] == "Camera mounted too high"
    assert row["status"] == "In Review"
    assert row["title"] == "Camera gap"  # auditor's finding kept

    # Cannot touch another department's observation, add a new one, or close one.
    assert client.put("/api/v1/campus-audit/process-observations", headers=cctv, json=[
        {"id": transport_id, "department": "Transport", "rcaRootCause": "x"}
    ]).status_code == 403
    assert client.put("/api/v1/campus-audit/process-observations", headers=cctv, json=[
        {"id": f"POB-NEW-{tag}", "department": "Security"}
    ]).status_code == 403
    assert client.put("/api/v1/campus-audit/process-observations", headers=cctv, json=[
        {**own, "status": "Resolved"}
    ]).status_code == 403

    # Only the observation collections are open to the auditee; other audit collections stay closed.
    assert client.put("/api/v1/campus-audit/quality-rca", headers=cctv, json=[]).status_code == 403
    assert client.put("/api/v1/campus-audit/quality-observations", headers=cctv, json=[
        {"id": f"QOB-NEW-{tag}", "department": "Security"}
    ]).status_code == 403
    # The auditor still sees the untouched transport record (the auditee's save did not delete it).
    auditor_ids = {r["id"] for r in client.get("/api/v1/campus-audit/process-observations", headers=auditor).json()}
    assert transport_id in auditor_ids

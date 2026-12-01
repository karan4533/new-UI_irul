"""Campus ops collections: library, gate, transport, stores, JD chrome data, biometric."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.deps import role_code_for
from app.models import OpsRecord, User
from app.services.errors import fail

# prefix → short id code for generated public ids
COLLECTIONS: dict[str, str] = {
    # Library
    "library-books": "LBK",
    "library-issues": "LIS",
    "library-members": "LMB",
    "library-requests": "LRQ",
    # Gate
    "gate-visitors": "GVS",
    "gate-registers": "GRG",
    "gate-handover": "GHO",
    "gate-vendors": "GVD",
    "gate-incidents": "GIN",
    "gate-duties": "GDU",
    "gate-duty-assignments": "GDA",
    "gate-team-attendance": "GTA",
    # Transport + Driver
    "transport-drivers": "TDR",
    "transport-vehicles": "TVH",
    "transport-vehicle-health": "VHS",
    "transport-routes": "TRT",
    "transport-route-stops": "TRS",
    "transport-student-assignments": "TSA",
    "transport-duties": "TDU",
    "transport-maintenance": "TMN",
    "transport-expenses": "TEX",
    "transport-budget-requests": "TBR",
    "transport-approval-requests": "TAR",
    "transport-service-centers": "TSC",
    "transport-building-maintenance": "TBM",
    "transport-driver-fuel": "TDF",
    "transport-driver-maintenance": "TDM",
    "transport-student-attendance": "TST",
    "transport-driver-my-duties": "TDY",
    # Canteen
    "canteen-menu": "CMN",
    "canteen-inventory": "CIV",
    "canteen-orders": "COR",
    "canteen-requests": "CRQ",
    "canteen-reports": "CRP",
    # IT
    "it-assets": "ITA",
    "it-asset-service": "ITS",
    "it-asset-transfers": "ITT",
    "it-support-tickets": "ITK",
    "it-maintenance-inventory": "ITI",
    "it-requests": "IRQ",
    "it-procurement": "IPC",
    # Stationery
    "stationery-inventory": "SIV",
    "stationery-issue-returns": "SIR",
    "stationery-requests": "SRQ",
    "stationery-requirements": "SRQ2",
    "stationery-stock-issues": "SSI",
    "stationery-critical-alerts": "SCA",
    "stationery-procurement": "SPC",
    # Housekeeping
    "hk-inventory": "HIV",
    "hk-requests": "HRQ",
    "hk-duty-allotments": "HDA",
    "hk-schedules": "HSCH",
    "hk-tasks": "HTSK",
    "hk-checklists": "HCL",
    "hk-star-of-month": "HSOM",
    "hk-ro-testing": "HRO",
    "hk-lost-found": "HLF",
    "hk-inventory-requirements": "HIR",
    "hk-procurement": "HPC",
    # Maintenance (Facilities) — separate from Housekeeping hk-*
    "maint-requests": "MRQ",
    "maint-duty-allotments": "MDA",
    "maint-schedules": "MSCH",
    "maint-checklists": "MCL",
    "maint-inventory": "MINV",
    "maint-inventory-requirements": "MIR",
    "maint-procurement": "MPC",
    # Shared stores
    "shared-inventory": "INV",
    "shared-inventory-movements": "IMV",
    "shared-inventory-requirements": "IRQ2",
    "shared-procurement": "PRC",
    # JD / JDA
    "jd-meetings": "JDM",
    "jd-request-approvals": "JDA",
    "jd-escalations": "JDE",
    "jd-assets": "JDS",
    "jd-employee-views": "JDV",
    "jd-tasks": "JDT",
    # Biometric (Wave 8)
    "biometric-attendance": "BIO",
    # Hostel (student/parent assignment + payments)
    "hostel-assignments": "HAS",
    "hostel-payments": "HPY",
    # Star of the Month matrix: one record per month/year/grade/section; school-wide checklist + titles.
    "som-matrix": "SOM",
    "som-config": "SOMC",
    # Camera register (records only; no video is handled by the ERP).
    "security-cameras": "CAM",
    # Non-Academics — File Room / CCTV / PRO (JSON campus collections).
    "fileroom-register": "FRG",
    "fileroom-issues": "FIS",
    "fileroom-requisitions": "FRQ",
    "fileroom-disposals": "FDS",
    "fileroom-activities": "FAC",
    "cctv-footage-requests": "CFR",
    "cctv-camera-status": "CCS",
    "pro-gov-cases": "PGC",
    "pro-erp-handovers": "PEH",
    "pro-daily-updates": "PDU",
    # CCTV Room portal — camera inventory, daily checks, gate-lateness, issues, PA, GPS halts, bus audits.
    "cctv-cameras": "CCM",
    "cctv-teachers-late": "CTL",
    "cctv-issues": "CIS",
    "cctv-pa-announcements": "CPA",
    "cctv-gps-halts": "CGH",
    "cctv-bus-last-drops": "CBD",
    "cctv-bus-cameras": "CBC",
    "cctv-retention-logs": "CRL",
    # PRO portal — government correspondence, affiliations, permits, inspections, treasury challans.
    "pro-correspondence": "PCO",
    "pro-affiliations": "PAF",
    "pro-permits": "PPM",
    "pro-inspections": "PIN",
    "pro-challans": "PCH",
}

_ADMINS = {"admin", "superadmin", "managing_director"}
_LIBRARY = {"librarian"} | _ADMINS
_GATE = {"gatekeeper", "gatekeepermanager"} | _ADMINS
_TRANSPORT = {"transportmanager", "driver"} | _ADMINS
_FILE_ROOM = {"fileroom"} | _ADMINS
_CCTV_ROOM = {"cctv"} | _ADMINS
_PRO = {"pro"} | _ADMINS
# Dept Head / JD / MD approve footage and sensitive file access (Non-Academics §4.14–4.15).
_APPROVER_CHAIN = {"principal", "director", "jointdirector", "managing_director"} | _ADMINS
# Ops collections where status→Approved/Issued can spend stock or money — Finance limits apply.
_SPEND_APPROVAL_COLLECTIONS = frozenset(
    {
        "stationery-requests",
        "stationery-requirements",
        "stationery-stock-issues",
        "stationery-procurement",
        "hk-requests",
        "hk-inventory-requirements",
        "hk-procurement",
        "it-requests",
        "it-procurement",
        "canteen-requests",
        "shared-inventory-requirements",
        "shared-procurement",
        "jd-request-approvals",
        "transport-approval-requests",
        "transport-expenses",
    }
)
# Principal final-approves maintenance/fuel requests and posts the linked expense.
_TRANSPORT_PRINCIPAL_WRITE = {
    "transport-approval-requests",
    "transport-expenses",
    "transport-maintenance",
}
# Account Head sets per-route Transport Fee amounts from Fee Management.
_TRANSPORT_FINANCE_WRITE = {
    "transport-routes",
}
_CANTEEN = {"canteenmanager"} | _ADMINS
_IT = {"itsupportmanager"} | _ADMINS
_STATIONERY = {"stationerystoremanager"} | _ADMINS
_HK = {"housekeepingmanager"} | _ADMINS
_MAINT = {"maintenancemanager"} | _ADMINS
# Multi-department ticket inbox roles (shared it-support-tickets collection).
_TICKET_DEPT_ROLES = {
    "itsupportmanager",
    "housekeepingmanager",
    "maintenancemanager",
    "stationerystoremanager",
    "transportmanager",
    "canteenmanager",
    "prm",
    "hr",
    "accounthead",
    "financemanager",
}
_STORES = _CANTEEN | _IT | _STATIONERY | _HK | _MAINT
_JD = {"jointdirector", "jointdirectorassistant"} | _ADMINS
_BIOMETRIC = {"teacher", "coordinator", "principal", "director", "hr"} | _ADMINS
_STAR_OF_MONTH = {"teacher", "coordinator", "principal", "director"} | _ADMINS


def _writers_for(collection: str) -> set[str]:
    if collection == "library-requests":
        # Students/staff may submit requisitions; librarian/admin decide status.
        return _LIBRARY | {"teacher", "coordinator", "student", "parent", "prm", "pro"}
    if collection.startswith("library-"):
        return _LIBRARY
    if collection.startswith("gate-"):
        # Front Office / PRO register visitors and related gate movement from their portal.
        return _GATE | {"prm", "pro"}
    if collection.startswith("transport-"):
        writers = set(_TRANSPORT)
        if collection in _TRANSPORT_PRINCIPAL_WRITE:
            writers |= {"principal", "director"}
        if collection in _TRANSPORT_FINANCE_WRITE:
            writers |= {"accounthead", "financemanager", "finance_assistant", "accountassistant"}
        return writers
    if collection.startswith("canteen-"):
        return _CANTEEN
    if collection == "it-support-tickets":
        # Multi-department ticket inbox: each department head can manage tickets routed to them.
        return _IT | _TICKET_DEPT_ROLES
    if collection.startswith("it-"):
        return _IT
    if collection.startswith("stationery-"):
        return _STATIONERY
    if collection == "hk-lost-found":
        # Lost & Found is on the Front Office, PRO and Camera Room sidebars.
        return _HK | {"prm", "pro", "cctv"}
    if collection.startswith("hk-"):
        # Front Office may log / review Lost & Found from the PRM portal.
        return _HK | {"prm", "pro"}
    if collection.startswith("maint-"):
        return _MAINT
    if collection.startswith("shared-"):
        # Stores & Procurement is on the Front Office sidebar.
        return _STORES | {"prm", "pro", "cctv"}
    if collection.startswith("jd-"):
        return _JD
    if collection == "biometric-attendance":
        return _BIOMETRIC
    if collection.startswith("hostel-"):
        # Admin / Super Admin / MD manage hostel records; the Hostel Warden runs assignments + payments.
        return _ADMINS | {"hostelwarden"}
    if collection.startswith("som-"):
        return _STAR_OF_MONTH
    if collection == "security-cameras":
        # Camera Room may update daily working/not-working status; Admin/GKM retain full write.
        return _ADMINS | {"gatekeepermanager", "cctv"}
    if collection.startswith("fileroom-"):
        writers = set(_FILE_ROOM) | {"prm", "pro"}
        if collection in {"fileroom-issues", "fileroom-requisitions"}:
            # Department heads / JD / MD sign off checkouts and access requisitions.
            writers |= _APPROVER_CHAIN
        return writers
    if collection.startswith("cctv-"):
        writers = set(_CCTV_ROOM) | {"gatekeepermanager"}
        if collection == "cctv-footage-requests":
            writers |= _APPROVER_CHAIN
        return writers
    if collection.startswith("pro-"):
        return set(_PRO) | _APPROVER_CHAIN
    return _ADMINS


def _readers_for(collection: str) -> set[str]:
    writers = _writers_for(collection)
    if collection.startswith("gate-"):
        return writers | {"prm", "pro", "principal", "director"}
    if collection in {"transport-vehicles", "transport-routes", "transport-drivers"}:
        # Camera Room logs bus cameras / GPS halts / last drops against the transport registry.
        return writers | {"cctv", "principal", "director", "jointdirector", "accounthead", "financemanager", "accountassistant"}
    if collection.startswith("transport-"):
        # Finance roles need routes/drivers/vehicles for Transport Finance dropdowns.
        return writers | {"principal", "director", "jointdirector", "accounthead", "financemanager", "accountassistant"}
    if collection.startswith("jd-"):
        return writers | {"jointdirectoraudit", "principal", "director"}
    if collection == "it-support-tickets":
        # PRO has Department Helpdesk in its sidebar: it can view the queue (raising goes through /raise).
        return writers | {"pro", "cctv", "principal", "director", "jointdirector"}
    if collection == "biometric-attendance":
        return writers | {"parent", "student"}
    if collection.startswith("hostel-"):
        return writers | {"principal", "director", "accounthead", "financemanager"}
    # Teachers/coordinators need library issues/members to show Books Borrowed.
    if collection.startswith("library-"):
        return writers | {"principal", "director", "jointdirector", "teacher", "coordinator"}
    # CCTV Room portal: camera register + footage/status collections.
    if collection == "security-cameras" or collection.startswith("cctv-"):
        return writers | {"principal", "director", "jointdirector", "cctv", "gatekeepermanager"}
    if collection.startswith("fileroom-"):
        return writers | {"principal", "director", "jointdirector", "pro", "hr", "cctv"}
    if collection == PRO_CHALLANS:
        return writers | {"principal", "director", "jointdirector", "managing_director"} | _CHALLAN_VERIFIERS
    if collection.startswith("pro-"):
        return writers | {"principal", "director", "jointdirector", "managing_director"}
    return writers | {"principal", "director", "jointdirector"}


def _code(db: Session, actor: User) -> str:
    return role_code_for(db, actor)


def _ensure_collection(collection: str) -> None:
    if collection not in COLLECTIONS:
        fail(404, "not_found", "That ops collection does not exist.")


def _can_read(db: Session, actor: User, collection: str) -> bool:
    return _code(db, actor) in _readers_for(collection)


def _can_write(db: Session, actor: User, collection: str) -> bool:
    return _code(db, actor) in _writers_for(collection)


def _as_item(row: OpsRecord) -> dict:
    body = dict(row.body or {})
    body["id"] = row.public_id
    body.setdefault("id", row.public_id)
    body["_collection"] = row.collection
    body["_updatedAt"] = row.updated_at.isoformat() if row.updated_at else None
    body["_createdAt"] = row.created_at.isoformat() if row.created_at else None
    return body


def _public_id_for(collection: str, body: dict, fallback: str) -> str:
    for key in (
        "id",
        "itemId",
        "requestId",
        "dutyId",
        "menuId",
        "employeeId",
        "ticketId",
        "assetId",
        "bookId",
        "memberId",
    ):
        value = body.get(key)
        if value:
            return str(value).strip()
    return fallback


def _norm_token(value: str) -> str:
    return "".join(ch for ch in str(value or "").upper() if ch.isalnum())


def _driver_scope(db: Session, actor: User) -> dict | None:
    """None means no driver filter. A driver only sees rows tied to their driver profile."""
    if _code(db, actor) != "driver":
        return None
    email = (actor.email or "").lower()
    profiles = [
        row for row in _rows(db, actor, "transport-drivers")
        if str(row.get("email") or "").lower() == email
    ]
    return {
        "email": email,
        "vehicles": {_norm_token(row.get("vehicleNumber")) for row in profiles if row.get("vehicleNumber")},
        "routes": {
            str(row.get("routeAssigned") or row.get("routeName") or "").strip().lower()
            for row in profiles
            if row.get("routeAssigned") or row.get("routeName")
        },
        "ids": {str(row.get("id")) for row in profiles if row.get("id")},
    }


def _in_driver_scope(item: dict, scope: dict | None, collection: str) -> bool:
    if scope is None:
        return True
    email = str(item.get("email") or item.get("driverEmail") or "").lower()
    if email and email == scope["email"]:
        return True
    if collection == "transport-drivers" and str(item.get("id") or "") in scope["ids"]:
        return True
    vehicle = _norm_token(item.get("vehicleNumber") or item.get("vehicle") or "")
    if vehicle and vehicle in scope["vehicles"]:
        return True
    route = str(item.get("routeName") or item.get("route") or item.get("routeAssigned") or "").strip().lower()
    if route and route in scope["routes"]:
        return True
    return False


def _filter_gatekeeper_duties(db: Session, actor: User, items: list[dict]) -> list[dict]:
    """Gate Keepers only see their own duty assignments (match email / assignee user id)."""
    if _code(db, actor) != "gatekeeper":
        return items
    email = (actor.email or "").strip().lower()
    uid = str(actor.id)
    if not email:
        return []
    matched = []
    for item in items:
        row_email = str(
            item.get("assigneeEmail")
            or item.get("email")
            or item.get("employeeId")
            or ""
        ).strip().lower()
        row_uid = str(item.get("assigneeUserId") or item.get("userId") or "").strip()
        # Prefer stable identity fields; display-name-only matches are not enough for isolation.
        if (email and row_email == email) or (row_uid and row_uid == uid):
            matched.append(item)
    return matched


def list_records(db: Session, actor: User, collection: str) -> list[dict]:
    _ensure_collection(collection)
    if not _can_read(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to view ops records.")
    rows = db.scalars(
        select(OpsRecord)
        .where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == collection,
        )
        .order_by(OpsRecord.created_at.desc())
    ).all()
    items = [_as_item(row) for row in rows]
    if collection == "gate-duty-assignments":
        items = _filter_gatekeeper_duties(db, actor, items)
    scope = _driver_scope(db, actor) if collection.startswith("transport-") else None
    if scope is None:
        return items
    return [item for item in items if _in_driver_scope(item, scope, collection)]


def replace_records(db: Session, actor: User, collection: str, items: list) -> list[dict]:
    _ensure_collection(collection)
    if collection in _ITEM_UPSERT_COLLECTIONS:
        # A whole-list PUT would erase other people's records (e.g. other classes' matrices).
        fail(400, "not_supported", "Save this collection one record at a time.")
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to change ops records.")
    if not isinstance(items, list):
        fail(422, "invalid_body", "Body must be a JSON array.")

    previous = _rows(db, actor, collection)
    if collection in _SPEND_APPROVAL_COLLECTIONS:
        _enforce_material_approval_limits(db, actor, previous, items)
    scope = _driver_scope(db, actor) if collection.startswith("transport-") else None
    if scope is not None:
        for raw in items:
            if not isinstance(raw, dict) or not _in_driver_scope(raw, scope, collection):
                fail(403, "forbidden", "You can only change your assigned vehicle, route, or duty.")
        kept = [
            row for row in _rows(db, actor, collection)
            if not _in_driver_scope(row, scope, collection)
        ]
        items = [*kept, *items]
    if collection == IT_TICKETS:
        items = _keep_raised_tickets(previous, items)

    db.execute(
        delete(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == collection,
        )
    )

    now = datetime.now(timezone.utc)
    prefix = COLLECTIONS[collection]
    seen: set[str] = set()
    for index, raw in enumerate(items):
        if not isinstance(raw, dict):
            fail(422, "invalid_body", "Each item must be an object.")
        fallback = f"{prefix}-{index + 1:04d}"
        public_id = _public_id_for(collection, raw, fallback)
        if not public_id:
            fail(422, "invalid_body", "Each item needs an id.")
        if public_id in seen:
            fail(422, "duplicate", f"Duplicate id in payload: {public_id}")
        seen.add(public_id)
        payload = {**raw, "id": public_id}
        db.add(
            OpsRecord(
                id=uuid.uuid4(),
                campus_id=actor.campus_id,
                collection=collection,
                public_id=public_id,
                body=payload,
                created_by=actor.id,
                updated_at=now,
            )
        )

    db.commit()
    saved = list_records(db, actor, collection)
    from app.services.integrations.events import notify_saved_ops
    notify_saved_ops(db, actor, collection, previous, saved)
    if collection == "transport-student-assignments":
        try:
            from app.services.finance_transport_fees import sync_ops_transport_assignments

            sync_ops_transport_assignments(db, actor, saved)
        except Exception:
            # Ops assignment remains saved; finance sync is best-effort and audited inside assign.
            pass
    return saved


IT_TICKETS = "it-support-tickets"
TICKET_CATEGORIES = {
    "Hardware",
    "Software",
    "Network",
    "Printer",
    "Housekeeping",
    "Facilities / Maintenance",
    "Stationery / Stores",
    "Transport",
    "Canteen",
    "Other",
}
TICKET_PRIORITIES = {"Low", "Medium", "High", "Critical"}
_DEPARTMENT_QUEUES = {
    "IT Support": "IT Queue",
    "Housekeeping": "Housekeeping Queue",
    "Facilities": "Facilities Queue",
    "Stationery Store": "Stationery Queue",
    "Transport": "Transport Queue",
    "Canteen": "Canteen Queue",
    "Academics": "Academics Queue",
    "Front Office": "Front Office Queue",
    "HR": "HR Queue",
    "Finance": "Finance Queue",
    "General": "General Queue",
}
_REQUESTER_FIELDS = ("requesterUserId", "requesterEmail", "requesterName", "requesterRole", "raisedVia")


def _keep_raised_tickets(previous: list[dict], items: list) -> list:
    """A whole-list save by IT must not drop a ticket someone raised meanwhile, or change who raised it."""
    stored = {str(row.get("id")): row for row in previous if row.get("requesterUserId")}
    incoming: set[str] = set()
    merged = []
    for raw in items:
        if not isinstance(raw, dict):
            merged.append(raw)
            continue
        public_id = _public_id_for(IT_TICKETS, raw, "")
        incoming.add(public_id)
        origin = stored.get(public_id)
        if origin is not None:
            raw = {**raw, **{key: origin[key] for key in _REQUESTER_FIELDS if key in origin}}
        merged.append(raw)
    missing = [row for public_id, row in stored.items() if public_id not in incoming]
    return [*merged, *missing]


def _ticket_text(body: dict, key: str, *, limit: int, required: bool = False) -> str:
    value = str(body.get(key) or "").strip()
    if required and not value:
        fail(422, "invalid_body", f"{key} is required.")
    if len(value) > limit:
        fail(422, "invalid_body", f"{key} can be at most {limit} characters.")
    return value


def _requester_name(db: Session, actor: User) -> str:
    from app.models import HrEmployee

    employee = db.scalar(select(HrEmployee).where(HrEmployee.user_id == actor.id))
    if employee is not None:
        label = f"{employee.first_name or ''} {employee.last_name or ''}".strip()
        if label:
            return label
    return actor.email or "Staff"


def raise_ticket(db: Session, actor: User, body: dict) -> dict:
    """Any signed-in user raises ONE ticket; the server sets the number, requester and initial status."""
    from sqlalchemy.exc import IntegrityError

    from app.permissions.matrix import ALL_ROLES
    from app.services.approvals import _notify
    from app.services.audit import write_audit

    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    subject = _ticket_text(body, "subject", limit=200, required=True)
    description = _ticket_text(body, "description", limit=2000, required=True)
    department = _ticket_text(body, "department", limit=80) or "General"
    asset_id = _ticket_text(body, "assetId", limit=40)
    attachment = _ticket_text(body, "attachmentName", limit=120)
    category = str(body.get("issueType") or body.get("category") or "Hardware").strip()
    priority = str(body.get("priority") or "Medium").strip()
    if category not in TICKET_CATEGORIES:
        fail(422, "invalid_body", f"Category must be one of: {', '.join(sorted(TICKET_CATEGORIES))}.")
    if priority not in TICKET_PRIORITIES:
        fail(422, "invalid_body", f"Priority must be one of: {', '.join(sorted(TICKET_PRIORITIES))}.")

    role = _code(db, actor)
    now = datetime.now(timezone.utc)
    prefix = f"TKT-{now.year}-"
    payload = {
        "requesterUserId": str(actor.id),
        "requesterEmail": actor.email or "",
        "requesterName": _requester_name(db, actor),
        "requesterRole": dict(ALL_ROLES).get(role, role),
        "raisedVia": "self-service",
        "department": department,
        "location": department,
        "issueType": category,
        "priority": priority,
        "assignedTo": _DEPARTMENT_QUEUES.get(department, f"{department} Queue"),
        "status": "Open",
        "createdDate": now.date().isoformat(),
        "createdAt": now.isoformat(),
        "subject": subject,
        "description": description,
        "remarks": "",
        "assetId": asset_id,
        "attachmentName": attachment,
        "outsideService": False,
        "printerMaintenance": False,
        "history": [{"at": now.isoformat(), "event": "Created", "note": subject}],
    }
    row = None
    for _attempt in range(5):
        taken = [
            str(item.get("ticketId") or item.get("id") or "")
            for item in _rows(db, actor, IT_TICKETS)
        ]
        serial = max(
            (int(code[len(prefix):]) for code in taken if code.startswith(prefix) and code[len(prefix):].isdigit()),
            default=0,
        ) + 1
        ticket_id = f"{prefix}{serial:04d}"
        candidate = OpsRecord(
            id=uuid.uuid4(),
            campus_id=actor.campus_id,
            collection=IT_TICKETS,
            public_id=ticket_id,
            body={**payload, "id": ticket_id, "ticketId": ticket_id},
            created_by=actor.id,
            updated_at=now,
        )
        try:
            with db.begin_nested():
                db.add(candidate)
                db.flush()
            row = candidate
            break
        except IntegrityError:
            continue  # another requester took that number first: take the next one
    if row is None:
        fail(409, "code_conflict", "Could not number the ticket. Please try again.")
    _notify(
        db,
        campus_id=actor.campus_id,
        title=f"New IT ticket {row.public_id}: {subject[:80]}",
        body=f"{priority} priority - raised by {payload['requesterRole']}.",
        entity_type="it_ticket",
        entity_id=row.public_id,
        role_code="itsupportmanager",
    )
    write_audit(
        db,
        action="IT_TICKET_RAISED",
        entity_type="it_ticket",
        entity_id=row.public_id,
        actor_id=actor.id,
        campus_id=actor.campus_id,
        details=f"{category}/{priority}",
    )
    db.commit()
    db.refresh(row)
    return _as_item(row)


def my_tickets(db: Session, actor: User) -> list[dict]:
    """Tickets this person raised, newest first; nobody else's."""
    mine = str(actor.id)
    rows = db.scalars(
        select(OpsRecord)
        .where(OpsRecord.campus_id == actor.campus_id, OpsRecord.collection == IT_TICKETS)
        .order_by(OpsRecord.created_at.desc())
    ).all()
    return [_as_item(row) for row in rows if str((row.body or {}).get("requesterUserId") or "") == mine]


# Whole-list PUT races for concurrent gate edits; save these one record at a time.
_ITEM_UPSERT_COLLECTIONS = {
    "som-matrix",
    "som-config",
    "security-cameras",
    "gate-visitors",
    "gate-registers",
    "gate-handover",
    "gate-vendors",
    "gate-incidents",
    "gate-duty-assignments",
}
# CCTV Room + PRO registers: saved record by record (PUT .../items/{id}) so two officers editing
# different rows never overwrite each other. A whole-list PUT still works for these (legacy clients).
_RECORD_SAVE_COLLECTIONS = frozenset(
    {
        "cctv-footage-requests",
        "cctv-camera-status",
        "cctv-cameras",
        "cctv-teachers-late",
        "cctv-issues",
        "cctv-pa-announcements",
        "cctv-gps-halts",
        "cctv-bus-last-drops",
        "cctv-bus-cameras",
        "cctv-retention-logs",
        "pro-gov-cases",
        "pro-correspondence",
        "pro-affiliations",
        "pro-permits",
        "pro-inspections",
        "pro-challans",
        "pro-erp-handovers",
        "pro-daily-updates",
        # File Room register + checkouts + requisitions + disposals + movement trail (one record per save).
        "fileroom-register",
        "fileroom-issues",
        "fileroom-requisitions",
        "fileroom-disposals",
        "fileroom-activities",
        # Hostel Warden assignments and payments.
        "hostel-assignments",
        "hostel-payments",
    }
)

CAMERA_STATUSES = {"Active", "Offline", "Under Maintenance", "Removed"}
VISITOR_EXITED = "Exited"


def _validate_camera(body: dict) -> None:
    from urllib.parse import urlsplit

    if not str(body.get("name") or "").strip():
        fail(422, "invalid_body", "Camera name is required.")
    if not str(body.get("location") or "").strip():
        fail(422, "invalid_body", "Camera location is required.")
    if body.get("status") not in CAMERA_STATUSES:
        fail(422, "invalid_body", f"Status must be one of: {', '.join(sorted(CAMERA_STATUSES))}.")
    url = str(body.get("streamUrl") or "").strip()
    if url:
        parts = urlsplit(url)
        if parts.scheme not in {"rtsp", "http", "https"} or not parts.hostname:
            fail(422, "invalid_body", "Stream link must be an rtsp://, http:// or https:// address.")
        if parts.username or parts.password:
            # Never keep camera passwords in the ERP; they belong in the NVR/VMS.
            fail(422, "invalid_body", "Remove the username/password from the stream link; store credentials in the NVR.")


def _record_saved(collection: str) -> bool:
    return collection in _ITEM_UPSERT_COLLECTIONS or collection in _RECORD_SAVE_COLLECTIONS


def delete_item(db: Session, actor: User, collection: str, item_id: str) -> dict:
    _ensure_collection(collection)
    if not _record_saved(collection):
        fail(400, "not_supported", "This collection is saved as a whole list.")
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to change ops records.")
    if collection == CCTV_FOOTAGE and _code(db, actor) not in _CCTV_ROOM | {"gatekeepermanager"}:
        # Approvers decide through the tier endpoint; they never erase a requisition.
        fail(403, "forbidden", "Only the Camera Room can remove a footage requisition.")
    result = db.execute(
        delete(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == collection,
            OpsRecord.public_id == str(item_id),
        )
    )
    db.commit()
    if not result.rowcount:
        fail(404, "not_found", "Record not found.")
    return {"deleted": True, "id": str(item_id)}


def upsert_record(db: Session, actor: User, collection: str, item_id: str, body: dict) -> dict:
    """Create or replace ONE record, leaving the rest of the collection alone (no whole-list PUT race)."""
    _ensure_collection(collection)
    if not _record_saved(collection):
        fail(400, "not_supported", "This collection is saved as a whole list.")
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to change ops records.")
    public_id = str(item_id or "").strip()
    if not public_id or len(public_id) > 120:
        fail(422, "invalid_body", "A record id (1-120 characters) is required.")
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    payload = {key: value for key, value in body.items() if not str(key).startswith("_")}
    payload["id"] = public_id
    if collection == "security-cameras":
        _validate_camera(payload)
    if collection == "som-matrix":
        _validate_som_matrix(payload)
    row = db.scalar(
        select(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == collection,
            OpsRecord.public_id == public_id,
        )
    )
    now = datetime.now(timezone.utc)
    if collection == "gate-visitors":
        _validate_visitor_upsert(row.body if row else None, payload, actor, now)
    if collection == CCTV_FOOTAGE:
        _guard_footage_upsert(db, actor, row.body if row else None, payload, now)
    if collection == PRO_CHALLANS:
        _guard_challan_upsert(row.body if row else None, payload)
    if row is None:
        row = OpsRecord(
            id=uuid.uuid4(),
            campus_id=actor.campus_id,
            collection=collection,
            public_id=public_id,
            body=payload,
            created_by=actor.id,
            updated_at=now,
        )
        db.add(row)
    else:
        row.body = payload
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


# ---------------------------------------------------------------------------
# PRO treasury challans: PRO records them, Finance (not PRO) reconciles and verifies them
# ---------------------------------------------------------------------------
PRO_CHALLANS = "pro-challans"
CHALLAN_PENDING = "Pending Finance Audit"
CHALLAN_VERIFIED = "Verified with Finance"
_CHALLAN_VERIFIERS = {"accounthead", "financemanager"} | _ADMINS
_CHALLAN_SERVER_FIELDS = ("verificationStatus", "verifiedBy", "verifiedDate", "verifiedById")


def _guard_challan_upsert(previous: dict | None, payload: dict) -> None:
    """Finance verification fields are server-owned; the PRO cannot self-verify a challan."""
    for key in _CHALLAN_SERVER_FIELDS:
        payload.pop(key, None)
    if previous is not None:
        for key in _CHALLAN_SERVER_FIELDS:
            if key in previous:
                payload[key] = previous[key]
        if previous.get("verificationStatus") == CHALLAN_VERIFIED:
            # Money fields are frozen once Finance has audited them.
            for key in ("challanNumber", "amount", "paymentDate", "linkedFinanceVoucherId"):
                if key in previous:
                    payload[key] = previous[key]
    payload.setdefault("verificationStatus", CHALLAN_PENDING)
    try:
        amount = float(payload.get("amount"))
    except (TypeError, ValueError):
        fail(422, "invalid_body", "Challan amount must be a number.")
    if amount <= 0:
        fail(422, "invalid_body", "Challan amount must be greater than zero.")
    payload["amount"] = amount
    for key in ("challanNumber", "statutoryPurpose", "issuingDepartment", "paymentDate"):
        if not str(payload.get(key) or "").strip():
            fail(422, "invalid_body", f"{key} is required.")


def list_challans_for_finance(db: Session, actor: User) -> list[dict]:
    """Finance Heads read the PRO challan register to reconcile it (they have no general ops.read)."""
    if _code(db, actor) not in _CHALLAN_VERIFIERS:
        fail(403, "forbidden", "Only Finance Heads can open the PRO challan register.")
    rows = db.scalars(
        select(OpsRecord)
        .where(OpsRecord.campus_id == actor.campus_id, OpsRecord.collection == PRO_CHALLANS)
        .order_by(OpsRecord.created_at.desc())
    ).all()
    return [_as_item(row) for row in rows]


def verify_challan(db: Session, actor: User, challan_id: str, body: dict) -> dict:
    if _code(db, actor) not in _CHALLAN_VERIFIERS:
        fail(403, "forbidden", "Only Finance can reconcile and verify a treasury challan.")
    row = db.scalar(
        select(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == PRO_CHALLANS,
            OpsRecord.public_id == str(challan_id or "").strip(),
        )
    )
    if row is None:
        fail(404, "not_found", "Challan not found.")
    challan = dict(row.body or {})
    if challan.get("verificationStatus") == CHALLAN_VERIFIED:
        fail(409, "already_verified", "This challan is already verified.")
    voucher = str((body or {}).get("linkedFinanceVoucherId") or challan.get("linkedFinanceVoucherId") or "").strip()
    if not voucher:
        fail(422, "invalid_body", "Link the Finance voucher id before verifying.")
    now = datetime.now(timezone.utc)
    challan.update(
        {
            "linkedFinanceVoucherId": voucher,
            "verificationStatus": CHALLAN_VERIFIED,
            "verifiedBy": _actor_label(db, actor),
            "verifiedById": str(actor.id),
            "verifiedDate": now.date().isoformat(),
            "id": row.public_id,
        }
    )
    row.body = challan
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


# ---------------------------------------------------------------------------
# CCTV footage requisitions: server-enforced Dept Head -> Joint Director -> Managing Director chain
# ---------------------------------------------------------------------------
CCTV_FOOTAGE = "cctv-footage-requests"
_FOOTAGE_TIER_ALIASES = {
    "HOD": "deptHead",
    "deptHead": "deptHead",
    "JD": "jointDirector",
    "jointDirector": "jointDirector",
    "MD": "managingDirector",
    "managingDirector": "managingDirector",
}
_FOOTAGE_ROLE_TIER = {
    "principal": "deptHead",
    "director": "deptHead",
    "jointdirector": "jointDirector",
    "managing_director": "managingDirector",
}
_FOOTAGE_TIER_LABEL = {
    "deptHead": "Dept Head",
    "jointDirector": "Joint Director",
    "managingDirector": "Managing Director",
}
_FOOTAGE_TIER_CODE = {"deptHead": "HOD", "jointDirector": "JD", "managingDirector": "MD"}
_FOOTAGE_FRONT_DESK = _CCTV_ROOM | {"gatekeepermanager"}


def _actor_label(db: Session, actor: User) -> str:
    return _requester_name(db, actor)


def _footage_audit(db: Session, actor: User, action: str, now: datetime, **extra) -> dict:
    entry = {
        "timestamp": now.isoformat(),
        "action": action,
        "actorId": str(actor.id),
        "actorName": _actor_label(db, actor),
        "actorEmail": actor.email or "",
    }
    entry.update({key: value for key, value in extra.items() if value not in (None, "")})
    return entry


def _guard_footage_upsert(db: Session, actor: User, previous: dict | None, payload: dict, now: datetime) -> None:
    """The approval chain, stage, clip delivery and audit trail are server-owned; item saves cannot edit them."""
    if _code(db, actor) not in _FOOTAGE_FRONT_DESK:
        fail(403, "forbidden", "Footage approvals are recorded through the approval step, not by editing the request.")
    if previous is not None:
        for key in ("approvalChain", "currentApprovalTier", "clipDelivery", "auditLog", "isSensitive"):
            if key in previous:
                payload[key] = previous[key]
            else:
                payload.pop(key, None)
        return
    sensitive = bool(payload.get("isSensitive"))
    pending = {"approvedBy": None, "status": "Pending", "timestamp": None, "remarks": ""}
    payload["isSensitive"] = sensitive
    payload["approvalChain"] = {
        "deptHead": dict(pending),
        "jointDirector": dict(pending),
        "managingDirector": {**pending, "status": "Pending" if sensitive else "Not Required"},
    }
    payload["currentApprovalTier"] = "Dept Head"
    payload["clipDelivery"] = None
    payload["auditLog"] = [
        _footage_audit(db, actor, "REQUEST_SUBMITTED", now, notes=str(payload.get("justificationText") or ""))
    ]


def _footage_row(db: Session, actor: User, request_id: str) -> OpsRecord:
    row = db.scalar(
        select(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == CCTV_FOOTAGE,
            OpsRecord.public_id == str(request_id),
        )
    )
    if row is None:
        fail(404, "not_found", f"CCTV request {request_id} not found.")
    return row


def decide_footage_tier(db: Session, actor: User, request_id: str, body: dict) -> dict:
    """Record one tier's decision. Tiers are sequential; approvers may only decide their own tier."""
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    role = _code(db, actor)
    if not _can_write(db, actor, CCTV_FOOTAGE):
        fail(403, "forbidden", "You are not allowed to change ops records.")
    tier = _FOOTAGE_TIER_ALIASES.get(str(body.get("role") or ""))
    if tier is None:
        fail(422, "invalid_tier", f"Invalid approval tier role: {body.get('role')}. Valid roles are HOD, JD, or MD.")
    own_tier = _FOOTAGE_ROLE_TIER.get(role)
    if own_tier is not None and own_tier != tier:
        fail(403, "forbidden", f"You can only decide the {_FOOTAGE_TIER_LABEL[own_tier]} tier.")
    on_behalf = own_tier is None
    reviewer = str(body.get("reviewerName") or "").strip()
    if on_behalf and not reviewer:
        fail(422, "invalid_body", "Name the reviewer whose decision you are recording.")

    row = _footage_row(db, actor, request_id)
    req = dict(row.body or {})
    chain = {key: dict(value or {}) for key, value in (req.get("approvalChain") or {}).items()}
    sensitive = bool(req.get("isSensitive"))
    reopen = bool(body.get("reopen"))
    approved = bool(body.get("approved"))
    now = datetime.now(timezone.utc)
    current = str(req.get("currentApprovalTier") or "")

    if reopen:
        if on_behalf is False and role not in _ADMINS:
            fail(403, "forbidden", "Only the Camera Room or an administrator can reopen a requisition.")
        for key in ("deptHead", "jointDirector"):
            chain[key] = {"approvedBy": None, "status": "Pending", "timestamp": None, "remarks": ""}
        chain["managingDirector"] = {
            "approvedBy": None,
            "status": "Pending" if sensitive else "Not Required",
            "timestamp": None,
            "remarks": "",
        }
        current = "Dept Head"
        req["clipDelivery"] = None
    elif current == "Rejected":
        fail(409, "request_rejected", "Request has been rejected and cannot receive further tier approvals unless explicitly reopened.")
    elif current == "Approved":
        fail(409, "request_closed", "Request is already fully approved.")

    if tier == "deptHead":
        if current != "Dept Head":
            fail(409, "wrong_stage", f"This request is at the {current or 'unknown'} stage, not Dept Head.")
    elif tier == "jointDirector":
        if chain.get("deptHead", {}).get("status") != "Approved":
            fail(409, "wrong_stage", "Department Head (HOD) approval must be completed before Joint Director (JD) review.")
        if current != "Joint Director":
            fail(409, "wrong_stage", f"This request is at the {current or 'unknown'} stage, not Joint Director.")
    else:
        if not sensitive:
            fail(409, "wrong_stage", "This request is not marked sensitive, so no Managing Director review is required.")
        if chain.get("deptHead", {}).get("status") != "Approved":
            fail(409, "wrong_stage", "Department Head (HOD) approval must be completed before Managing Director (MD) review.")
        if chain.get("jointDirector", {}).get("status") != "Approved":
            fail(409, "wrong_stage", "Joint Director (JD) approval must be completed before Managing Director (MD) review.")
        if current != "Managing Director":
            fail(409, "wrong_stage", f"This request is at the {current or 'unknown'} stage, not Managing Director.")

    status_text = "Approved" if approved else "Rejected"
    chain[tier] = {
        "approvedBy": reviewer or _actor_label(db, actor),
        "status": status_text,
        "timestamp": now.isoformat(),
        "remarks": str(body.get("remarks") or "").strip()[:500],
    }
    if not approved:
        current = "Rejected"
    elif tier == "deptHead":
        current = "Joint Director"
    elif tier == "jointDirector":
        current = "Managing Director" if sensitive else "Approved"
    else:
        current = "Approved"

    req["approvalChain"] = chain
    req["currentApprovalTier"] = current
    audit = list(req.get("auditLog") or [])
    if reopen:
        audit.append(_footage_audit(db, actor, "REQUEST_REOPENED", now))
    audit.append(
        _footage_audit(
            db,
            actor,
            f"{_FOOTAGE_TIER_CODE[tier]}_{status_text.upper()}",
            now,
            reviewerName=reviewer if on_behalf else None,
            recordedBy=_actor_label(db, actor) if on_behalf else None,
            notes=chain[tier]["remarks"],
        )
    )
    req["auditLog"] = audit
    req["id"] = row.public_id
    row.body = req
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


def deliver_footage_clip(db: Session, actor: User, request_id: str, body: dict) -> dict:
    """Camera Room prepares the watermarked clip once every required tier has approved."""
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    if _code(db, actor) not in _FOOTAGE_FRONT_DESK:
        fail(403, "forbidden", "Only the Camera Room can deliver a footage clip.")
    row = _footage_row(db, actor, request_id)
    req = dict(row.body or {})
    if req.get("currentApprovalTier") != "Approved":
        fail(409, "not_approved", "Cannot deliver clip until all required approval tiers have approved.")
    now = datetime.now(timezone.utc)

    def _number(key: str):
        value = body.get(key)
        if value in (None, ""):
            return None
        try:
            return float(value) if "." in str(value) else int(value)
        except (TypeError, ValueError):
            fail(422, "invalid_body", f"{key} must be a number.")

    stream_url = str(body.get("streamingUrl") or "").strip()
    if stream_url:
        from urllib.parse import urlsplit

        parts = urlsplit(stream_url)
        if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username or parts.password:
            fail(422, "invalid_body", "Clip location must be an http(s) link without embedded credentials.")
    delivery = {
        "clipPreparedBy": str(body.get("clipPreparedBy") or "").strip() or _actor_label(db, actor),
        "clipPreparedTimestamp": now.isoformat(),
        "clipDurationSeconds": _number("clipDurationSeconds"),
        "fileSizeBytes": _number("fileSizeBytes"),
        "watermarkText": f"{req.get('requesterId') or req.get('requesterName') or ''} / {row.public_id} / CONFIDENTIAL",
        "streamingUrl": str(body.get("streamingUrl") or "").strip() or None,
        "downloadExpiryDate": (now + timedelta(hours=48)).isoformat(),
        "retentionLockUntil": str(body.get("retentionLockUntil") or "").strip()
        or (now + timedelta(days=90)).date().isoformat(),
    }
    req["clipDelivery"] = delivery
    audit = list(req.get("auditLog") or [])
    audit.append(_footage_audit(db, actor, "CLIP_DELIVERED", now))
    req["auditLog"] = audit
    req["id"] = row.public_id
    row.body = req
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


def log_footage_access(db: Session, actor: User, request_id: str, body: dict) -> dict:
    """Append who viewed / downloaded a delivered clip (identity comes from the session, not the client)."""
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    if not _can_write(db, actor, CCTV_FOOTAGE):
        fail(403, "forbidden", "You are not allowed to change ops records.")
    action = str(body.get("action") or "VIEW").strip().upper()
    if action not in {"VIEW", "DOWNLOAD"}:
        fail(422, "invalid_body", "action must be VIEW or DOWNLOAD.")
    row = _footage_row(db, actor, request_id)
    req = dict(row.body or {})
    if not req.get("clipDelivery"):
        fail(409, "not_delivered", "No clip has been delivered for this requisition yet.")
    now = datetime.now(timezone.utc)
    audit = list(req.get("auditLog") or [])
    audit.append(_footage_audit(db, actor, action, now))
    req["auditLog"] = audit
    req["id"] = row.public_id
    row.body = req
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


def extend_footage_lock(db: Session, actor: User, request_id: str, body: dict) -> dict:
    """Extend the evidentiary retention lock of a delivered clip (Incident Vault)."""
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be a JSON object.")
    if _code(db, actor) not in _FOOTAGE_FRONT_DESK:
        fail(403, "forbidden", "Only the Camera Room can extend a retention lock.")
    try:
        days = int(body.get("days") if body.get("days") is not None else 60)
    except (TypeError, ValueError):
        fail(422, "invalid_body", "days must be a whole number.")
    if days < 1 or days > 3650:
        fail(422, "invalid_body", "days must be between 1 and 3650.")
    row = _footage_row(db, actor, request_id)
    req = dict(row.body or {})
    delivery = dict(req.get("clipDelivery") or {})
    if not delivery:
        fail(409, "not_delivered", "No clip has been delivered for this requisition yet.")
    now = datetime.now(timezone.utc)
    current_raw = str(delivery.get("retentionLockUntil") or "").strip()
    try:
        base = datetime.fromisoformat(current_raw).date() if current_raw else now.date()
    except ValueError:
        base = now.date()
    base = max(base, now.date())
    delivery["retentionLockUntil"] = (base + timedelta(days=days)).isoformat()
    req["clipDelivery"] = delivery
    audit = list(req.get("auditLog") or [])
    audit.append(_footage_audit(db, actor, "RETENTION_LOCK_EXTENDED", now, notes=f"+{days} days"))
    req["auditLog"] = audit
    req["id"] = row.public_id
    row.body = req
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return _as_item(row)


# Star of the Month matrix cells: whole numbers 1–3 or NA only (no half-stars like 2.5).
SOM_ALLOWED_RATINGS = frozenset({"1", "2", "3", "NA"})


def _validate_som_matrix(payload: dict) -> None:
    """Enforce rating scale + in-payload uniqueness for som-matrix item upserts."""
    ratings = payload.get("ratings")
    if ratings is None:
        payload["ratings"] = []
        ratings = payload["ratings"]
    if not isinstance(ratings, list):
        fail(422, "invalid_body", "ratings must be an array.")
    seen: set[tuple[str, str]] = set()
    cleaned: list[dict] = []
    for index, row in enumerate(ratings):
        if not isinstance(row, dict):
            fail(422, "invalid_body", f"ratings[{index}] must be an object.")
        student_id = str(row.get("studentId") or "").strip()
        sub_id = str(row.get("subId") or "").strip()
        rating = str(row.get("rating") or "").strip()
        if not student_id or not sub_id:
            fail(422, "invalid_body", f"ratings[{index}] needs studentId and subId.")
        if rating not in SOM_ALLOWED_RATINGS:
            fail(
                422,
                "invalid_rating",
                f"Rating must be one of 1, 2, 3, or NA (got {rating!r}).",
            )
        key = (student_id, sub_id)
        if key in seen:
            fail(422, "duplicate", f"Duplicate rating for student {student_id} / {sub_id}.")
        seen.add(key)
        cleaned.append({"studentId": student_id, "subId": sub_id, "rating": rating})
    payload["ratings"] = cleaned

    meta = payload.get("meta")
    if meta is None:
        return
    if not isinstance(meta, dict):
        fail(422, "invalid_body", "meta must be an object.")
    documents = meta.get("documents")
    if documents is None:
        return
    if not isinstance(documents, list):
        fail(422, "invalid_body", "meta.documents must be an array.")
    cleaned_docs: list[dict] = []
    seen_files: set[str] = set()
    for index, doc in enumerate(documents):
        if not isinstance(doc, dict):
            fail(422, "invalid_body", f"meta.documents[{index}] must be an object.")
        file_id = str(doc.get("fileId") or "").strip()
        if not file_id:
            fail(422, "invalid_body", f"meta.documents[{index}] needs fileId.")
        if file_id in seen_files:
            fail(422, "duplicate", f"Duplicate document fileId {file_id}.")
        seen_files.add(file_id)
        cleaned_docs.append(
            {
                "fileId": file_id,
                "name": str(doc.get("name") or "").strip()[:240],
                "uploadedAt": str(doc.get("uploadedAt") or "").strip()[:64] or None,
                "uploadedBy": str(doc.get("uploadedBy") or "").strip()[:120] or None,
            }
        )
    meta["documents"] = cleaned_docs
    payload["meta"] = meta


def _validate_visitor_upsert(previous: dict | None, payload: dict, actor: User, now: datetime) -> None:
    """Prevent duplicate exits; stamp who exited and when on first Exited transition."""
    status_key = "status" if "status" in payload else ("visitorStatus" if "visitorStatus" in payload else None)
    if not status_key:
        return
    new_status = str(payload.get(status_key) or "").strip()
    old_status = str((previous or {}).get(status_key) or "").strip()
    if new_status == VISITOR_EXITED:
        if old_status == VISITOR_EXITED:
            # Idempotent re-save of an already-exited visitor: keep original exit stamps.
            for key in ("outTime", "exitedAt", "exitedByUserId", "exitedByEmail", "exitedByName"):
                if previous and previous.get(key) and not payload.get(key):
                    payload[key] = previous[key]
            return
        payload.setdefault("exitedAt", now.isoformat())
        payload.setdefault("exitedByUserId", str(actor.id))
        payload.setdefault("exitedByEmail", actor.email or "")
        payload.setdefault("exitedByName", actor.email or "")
        if not str(payload.get("outTime") or "").strip():
            payload["outTime"] = now.astimezone(timezone.utc).strftime("%H:%M")


def _rows(db: Session, actor: User, collection: str) -> list[dict]:
    rows = db.scalars(
        select(OpsRecord).where(
            OpsRecord.campus_id == actor.campus_id,
            OpsRecord.collection == collection,
        )
    ).all()
    return [_as_item(row) for row in rows]


def _enforce_material_approval_limits(db: Session, actor: User, previous: list[dict], items: list) -> None:
    """When a stationery/material request becomes Approved, enforce Finance spend caps."""
    from app.services import finance_approval_limits as approval_limits

    prev_by_id = {str(row.get("id")): row for row in previous}
    for raw in items:
        if not isinstance(raw, dict):
            continue
        public_id = str(raw.get("id") or "")
        new_status = str(raw.get("status") or "").strip().lower()
        if new_status not in {"approved", "issued", "fulfilled"}:
            continue
        old = prev_by_id.get(public_id) or {}
        old_status = str(old.get("status") or "").strip().lower()
        if old_status in {"approved", "issued", "fulfilled"}:
            continue
        amount = (
            raw.get("estimatedAmount")
            or raw.get("amount")
            or raw.get("totalAmount")
            or raw.get("grandTotal")
            or 0
        )
        try:
            amount_f = float(
                "".join(ch for ch in str(amount) if ch.isdigit() or ch in ".-") or "0"
            )
        except ValueError:
            amount_f = 0.0
        if amount_f <= 0:
            continue
        actor_role = _code(db, actor)
        evaluation = approval_limits.evaluate_authority(
            db, actor, amount=amount_f, role=actor_role, category="material_request"
        )
        # Only Finance Head (and MD/superadmin break-glass) may clear over-limit store spend.
        # Generic finance.approve via admin dump must not silently bypass campus caps.
        if evaluation.get("requiresFinance") and actor_role not in {
            "accounthead",
            "managing_director",
            "superadmin",
        }:
            fail(
                403,
                "approval_limit_exceeded",
                evaluation.get("message")
                or "Amount exceeds role approval limit — escalate to Finance.",
            )


def _plate_key(value: object) -> str:
    return "".join(ch for ch in str(value or "").upper() if ch.isalnum())


def _gps_imei(row: dict | None) -> str:
    if not isinstance(row, dict):
        return ""
    return str(row.get("gpsImei") or row.get("imei") or "").strip()


def _with_gps_imei(row: dict, vehicles_by_id: dict[str, dict], vehicles_by_plate: dict[str, dict]) -> dict:
    """Attach gpsImei/imei from the row, linked vehicle id, or plate match."""
    imei = _gps_imei(row)
    vehicle = None
    vehicle_id = str(row.get("vehicleId") or "").strip()
    if vehicle_id:
        vehicle = vehicles_by_id.get(vehicle_id)
    if vehicle is None:
        vehicle = vehicles_by_plate.get(_plate_key(row.get("vehicleNumber") or row.get("vehicle")))
    if not imei and vehicle:
        imei = _gps_imei(vehicle)
    if not imei:
        return row
    enriched = dict(row)
    enriched["imei"] = imei
    enriched["gpsImei"] = imei
    if vehicle and not enriched.get("vehicleNumber") and vehicle.get("vehicleNumber"):
        enriched["vehicleNumber"] = vehicle.get("vehicleNumber")
    return enriched


def my_transport(db: Session, actor: User) -> dict:
    """Assignments for the signed-in parent or student only."""
    from app.models import Student
    from app.services.finance import _child_student_ids_for_actor

    code = role_code_for(db, actor)
    if code not in {"parent", "student"}:
        fail(403, "forbidden", "Parent or student role required.")

    allowed_ids = _child_student_ids_for_actor(db, actor)
    students = []
    if allowed_ids:
        students = db.scalars(select(Student).where(Student.campus_id == actor.campus_id)).all()
        students = [row for row in students if str(row.id) in allowed_ids]
    keys = set(allowed_ids)
    for row in students:
        if row.admission_number:
            keys.add(str(row.admission_number))

    assignments = [
        row for row in _rows(db, actor, "transport-student-assignments")
        if str(row.get("studentId") or row.get("student_id") or "") in keys
    ]
    route_ids = {str(row.get("routeId") or row.get("route") or "") for row in assignments}
    routes = [
        row for row in _rows(db, actor, "transport-routes")
        if str(row.get("id") or "") in route_ids or str(row.get("routeName") or row.get("name") or "") in route_ids
    ]
    vehicles = _rows(db, actor, "transport-vehicles")
    vehicles_by_id = {str(row.get("id") or ""): row for row in vehicles if row.get("id")}
    vehicles_by_plate = {
        _plate_key(row.get("vehicleNumber")): row
        for row in vehicles
        if _plate_key(row.get("vehicleNumber"))
    }
    routes = [_with_gps_imei(row, vehicles_by_id, vehicles_by_plate) for row in routes]
    assignments = [_with_gps_imei(row, vehicles_by_id, vehicles_by_plate) for row in assignments]
    # Prefer route IMEI onto the assignment when the enrollment row has none.
    routes_by_id = {str(row.get("id") or ""): row for row in routes}
    routes_by_name = {
        str(row.get("routeName") or row.get("name") or "").strip().lower(): row
        for row in routes
        if (row.get("routeName") or row.get("name"))
    }
    enriched_assignments = []
    for row in assignments:
        imei = _gps_imei(row)
        if not imei:
            route = routes_by_id.get(str(row.get("routeId") or row.get("route") or ""))
            if route is None:
                route = routes_by_name.get(str(row.get("routeName") or "").strip().lower())
            if route:
                row = _with_gps_imei({**row, **{k: route.get(k) for k in ("gpsImei", "imei", "vehicleId", "vehicleNumber") if route.get(k)}}, vehicles_by_id, vehicles_by_plate)
        enriched_assignments.append(row)

    # Active duties for today — Parent/Student Track Bus only while not completed.
    from datetime import datetime

    today = datetime.now().astimezone().strftime("%d-%m-%Y")
    today_alt = datetime.now().astimezone().strftime("%d/%m/%Y")
    route_names = {
        str(row.get("routeName") or row.get("name") or "").strip().lower()
        for row in routes
        if row.get("routeName") or row.get("name")
    }
    route_ids_set = {str(row.get("id") or "") for row in routes if row.get("id")}
    for row in enriched_assignments:
        if row.get("routeName"):
            route_names.add(str(row.get("routeName")).strip().lower())
        if row.get("routeId"):
            route_ids_set.add(str(row.get("routeId")))

    def _duty_date_ok(value: object) -> bool:
        text = str(value or "").strip()
        return text in {today, today_alt} or text.replace("/", "-") == today

    def _duty_active(row: dict) -> bool:
        """Open duties for today (Assigned waiting to start, or In Progress live)."""
        if row.get("trackingActive") is False:
            return False
        status = str(row.get("dutyStatus") or row.get("status") or "").strip()
        if status in {"Completed", "Cancelled", "Done"}:
            return False
        # Include Assigned so parents can see "waiting for driver Start".
        return status in {"", "Assigned", "In Progress", "Started"} or row.get("trackingActive") is True

    active_duties = []
    for row in _rows(db, actor, "transport-duties"):
        if not _duty_date_ok(row.get("dutyDate") or row.get("date")):
            continue
        if not _duty_active(row):
            continue
        rid = str(row.get("routeId") or "")
        rname = str(row.get("routeName") or "").strip().lower()
        if rid and rid in route_ids_set:
            active_duties.append(row)
            continue
        if rname and rname in route_names:
            active_duties.append(row)

    return {
        "assignments": enriched_assignments,
        "routes": routes,
        "vehicles": vehicles,
        "activeDuties": active_duties,
        "studentCount": len(students),
        "trackingDate": today,
    }


def _hostel_row_keys(row: dict) -> set[str]:
    return {
        str(value).strip()
        for value in (
            row.get("studentId"),
            row.get("student_id"),
            row.get("admissionNumber"),
            row.get("admissionNo"),
            row.get("admission_number"),
        )
        if value
    }


def my_hostel(db: Session, actor: User) -> dict:
    """Hostel assignment + payments for the signed-in parent or student only."""
    from app.services.finance import _child_student_ids_for_actor

    code = role_code_for(db, actor)
    if code not in {"parent", "student"}:
        fail(403, "forbidden", "Parent or student role required.")

    allowed_ids = set(_child_student_ids_for_actor(db, actor) or [])
    from app.models import Student

    if allowed_ids:
        students = db.scalars(select(Student).where(Student.campus_id == actor.campus_id)).all()
        for row in students:
            if str(row.id) in allowed_ids and row.admission_number:
                allowed_ids.add(str(row.admission_number))

    assignments = [
        row
        for row in _rows(db, actor, "hostel-assignments")
        if _hostel_row_keys(row) & allowed_ids
    ]
    payments = [
        row
        for row in _rows(db, actor, "hostel-payments")
        if _hostel_row_keys(row) & allowed_ids
    ]
    return {"assignments": assignments, "payments": payments}

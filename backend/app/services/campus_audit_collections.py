"""Campus audit collections: JD Audit configuration + Process/Quality execution."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.deps import role_code_for
from app.models import CampusAuditRecord, User
from app.services.errors import fail

COLLECTIONS: dict[str, str] = {
    # JD Audit configuration / planning
    "audit-templates": "ATM",
    "audit-checklist-sections": "ACS",
    "audit-question-bank": "AQB",
    "audit-response-types": "ART",
    "audit-scoring-rules": "ASR",
    "audit-workflow-rules": "AWR",
    "audit-visibility-rules": "AVR",
    "audit-template-versions": "ATV",
    "audit-published-templates": "APT",
    "audit-plans": "APL",
    "audit-monitoring": "AMN",
    "audit-findings": "AFD",
    "audit-assignments": "AAS",
    "audit-assignment-history": "AAH",
    "audit-workload": "AWL",
    "audit-reports-analytics": "ARA",
    "audit-components": "ACP",
    "audit-shared-deviations": "ASD",
    # Process auditor execution
    "process-my-audits": "PMA",
    "process-audit-schedule": "PAS",
    "process-execute-draft": "PED",
    "process-audit-templates": "PAT",
    "process-audit-history": "PAH",
    "process-observations": "POB",
    "process-rca": "PRCA",
    "process-atr": "PATR",
    "process-escalations": "PES",
    "process-audit-reports": "PAR",
    "process-actions-reports": "PAC",
    "process-compliance-reports": "PCR",
    "process-observation-reports": "POR",
    # Quality auditor execution
    "quality-my-audits": "QMA",
    "quality-audit-schedule": "QAS",
    "quality-execute-draft": "QED",
    "quality-audit-templates": "QAT",
    "quality-audit-history": "QAH",
    "quality-observations": "QOB",
    "quality-rca": "QRCA",
    "quality-atr": "QATR",
    "quality-escalations": "QES",
    "quality-audit-reports": "QAR",
    "quality-actions-reports": "QAC",
    "quality-compliance-reports": "QCR",
    "quality-observation-reports": "QOR",
}

_ADMINS = {"admin", "superadmin", "managing_director"}
_JD_AUDIT = {"jointdirectoraudit"} | _ADMINS
_PROCESS = {"processauditor"} | _ADMINS
_QUALITY = {"qualityauditor"} | _ADMINS
# Leadership may oversee both streams; Process and Quality must not cross-read each other.
_OVERSIGHT = _JD_AUDIT | {"jointdirector", "principal", "director"}
_READ_ALL_AUDIT = _OVERSIGHT | _PROCESS | _QUALITY
# Auditee departments (Camera Room) see and answer only the observations raised against their own department.
_AUDITEE_ROLES = {"cctv"}
_AUDITEE_OBSERVATIONS = {"process-observations", "quality-observations"}
_AUDITEE_DEPARTMENT = "security"
_AUDITEE_OWNED_PREFIXES = ("rca", "atr")
_AUDITEE_STATUS = "In Review"


def _writers_for(collection: str) -> set[str]:
    if collection in _AUDITEE_OBSERVATIONS:
        # Auditee departments write RCA/ATR responses only (see _replace_as_auditee).
        stream = _PROCESS if collection.startswith("process-") else _QUALITY
        return stream | _JD_AUDIT | _AUDITEE_ROLES
    if collection.startswith("process-"):
        return _PROCESS | _JD_AUDIT
    if collection.startswith("quality-"):
        return _QUALITY | _JD_AUDIT
    if collection.startswith("audit-"):
        return _JD_AUDIT
    return _ADMINS


def _readers_for(collection: str) -> set[str]:
    writers = _writers_for(collection)
    if collection.startswith("process-"):
        # Process stream: Process Auditor + JD Audit + campus oversight. Not Quality Auditor.
        return writers | _OVERSIGHT
    if collection.startswith("quality-"):
        # Quality stream: Quality Auditor + JD Audit + campus oversight. Not Process Auditor.
        return writers | _OVERSIGHT
    if collection.startswith("audit-"):
        # Shared JD configuration remains readable by both auditor personas.
        return _READ_ALL_AUDIT
    return writers


def _code(db: Session, actor: User) -> str:
    return role_code_for(db, actor)


def _ensure_collection(collection: str) -> None:
    if collection not in COLLECTIONS:
        fail(404, "not_found", "That audit collection does not exist.")


def _can_read(db: Session, actor: User, collection: str) -> bool:
    return _code(db, actor) in _readers_for(collection)


def _can_write(db: Session, actor: User, collection: str) -> bool:
    return _code(db, actor) in _writers_for(collection)


def _as_item(row: CampusAuditRecord) -> dict:
    body = dict(row.body or {})
    body["id"] = row.public_id
    body["_collection"] = row.collection
    body["_updatedAt"] = row.updated_at.isoformat() if row.updated_at else None
    body["_createdAt"] = row.created_at.isoformat() if row.created_at else None
    return body


def _public_id_for(body: dict, fallback: str) -> str:
    for key in ("id", "templateId", "planId", "assignmentId", "observationId"):
        value = body.get(key)
        if value:
            return str(value).strip()
    return fallback


def _stream_for_collection(collection: str) -> str | None:
    if collection.startswith("process-"):
        return "PROCESS"
    if collection.startswith("quality-"):
        return "QUALITY"
    return None


def _item_allowed_in_stream(collection: str, item: dict) -> bool:
    """Reject cross-stream IDs / stamps that land in the wrong auditor collection."""
    stream = _stream_for_collection(collection)
    if stream is None:
        return True
    stamped = str(item.get("auditStream") or item.get("stream") or "").strip().upper()
    if stamped and stamped != stream:
        return False
    foreign = "QA" if stream == "PROCESS" else "PA"
    blob = " ".join(
        str(item.get(key) or "")
        for key in (
            "id",
            "observationId",
            "auditId",
            "auditNumber",
            "auditReference",
            "atrNumber",
            "scheduleId",
            "rcaId",
            "referenceNumber",
        )
    )
    markers = (
        f"OBS-{foreign}",
        f"AUD-{foreign}",
        f"ATR-{foreign}",
        f"SCH-{foreign}",
        f"RCA-{foreign}",
    )
    return not any(marker in blob for marker in markers)


def _in_auditee_scope(item: dict) -> bool:
    department = str(item.get("department") or item.get("responsibleDepartment") or "").strip().lower()
    return department == _AUDITEE_DEPARTMENT


def _is_auditee(db: Session, actor: User, collection: str) -> bool:
    return collection in _AUDITEE_OBSERVATIONS and _code(db, actor) in _AUDITEE_ROLES


def list_records(db: Session, actor: User, collection: str) -> list[dict]:
    _ensure_collection(collection)
    if not _can_read(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to view audit records.")
    rows = db.scalars(
        select(CampusAuditRecord)
        .where(
            CampusAuditRecord.campus_id == actor.campus_id,
            CampusAuditRecord.collection == collection,
        )
        .order_by(CampusAuditRecord.created_at.desc())
    ).all()
    auditee = _is_auditee(db, actor, collection)
    return [
        item
        for item in (_as_item(row) for row in rows)
        if _item_allowed_in_stream(collection, item) and (not auditee or _in_auditee_scope(item))
    ]


def _replace_as_auditee(db: Session, actor: User, collection: str, items: list) -> list[dict]:
    """Auditee departments can only record their RCA / ATR response on their own observations.

    They cannot add, delete, or edit the auditor's findings. Records outside their department are untouched.
    """
    stored = {
        row.public_id: row
        for row in db.scalars(
            select(CampusAuditRecord).where(
                CampusAuditRecord.campus_id == actor.campus_id,
                CampusAuditRecord.collection == collection,
            )
        ).all()
    }
    seen: set[str] = set()
    for raw in items:
        if not isinstance(raw, dict):
            fail(422, "invalid_body", "Each item must be an object.")
        public_id = _public_id_for(raw, "")
        row = stored.get(public_id)
        if row is None or not _in_auditee_scope(row.body or {}):
            fail(403, "forbidden", "You can only respond to observations assigned to your department.")
        if public_id in seen:
            fail(422, "duplicate", f"Duplicate id in payload: {public_id}")
        seen.add(public_id)
        base = dict(row.body or {})
        changes = {
            key: value
            for key, value in raw.items()
            if str(key).startswith(_AUDITEE_OWNED_PREFIXES) or key == "timeline"
        }
        if "status" in raw and raw.get("status") != base.get("status"):
            if raw.get("status") != _AUDITEE_STATUS:
                fail(403, "forbidden", "Auditee departments can only move an observation to In Review.")
            changes["status"] = _AUDITEE_STATUS
        if changes:
            row.body = {**base, **changes, "id": public_id}
            row.updated_at = datetime.now(timezone.utc)
    db.commit()
    return list_records(db, actor, collection)


def replace_records(db: Session, actor: User, collection: str, items: list) -> list[dict]:
    _ensure_collection(collection)
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to change audit records.")
    if not isinstance(items, list):
        fail(422, "invalid_body", "Body must be a JSON array.")
    if _is_auditee(db, actor, collection):
        return _replace_as_auditee(db, actor, collection, items)

    previous = list_records(db, actor, collection)
    stream = _stream_for_collection(collection)
    db.execute(
        delete(CampusAuditRecord).where(
            CampusAuditRecord.campus_id == actor.campus_id,
            CampusAuditRecord.collection == collection,
        )
    )

    now = datetime.now(timezone.utc)
    prefix = COLLECTIONS[collection]
    seen: set[str] = set()
    for index, raw in enumerate(items):
        if not isinstance(raw, dict):
            fail(422, "invalid_body", "Each item must be an object.")
        fallback = f"{prefix}-{index + 1:04d}"
        public_id = _public_id_for(raw, fallback)
        if not public_id:
            fail(422, "invalid_body", "Each item needs an id.")
        if public_id in seen:
            fail(422, "duplicate", f"Duplicate id in payload: {public_id}")
        seen.add(public_id)
        payload = {**raw, "id": public_id}
        if stream:
            payload["auditStream"] = stream
            if not _item_allowed_in_stream(collection, payload):
                fail(
                    422,
                    "invalid_body",
                    f"Record {public_id} does not belong to the {stream} audit stream.",
                )
        db.add(
            CampusAuditRecord(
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
    from app.services.integrations.events import notify_saved_audit
    notify_saved_audit(db, actor, collection, previous, saved)
    return saved

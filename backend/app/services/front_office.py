"""Front Office (PRM) campus records: gate passes, student transfer, re-enrollment."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.deps import role_code_for
from app.models import FrontOfficeRecord, User
from app.services.errors import fail

COLLECTIONS: dict[str, str] = {
    "student-gate-passes": "SGP",
    "hostel-gate-passes": "HGP",
    "material-gate-passes": "MGP",
    "goods-received-passes": "GRP",
    "student-transfers": "STR",
    "student-re-enrollments": "SRE",
}

_WRITERS = {"prm", "pro", "admin", "superadmin", "managing_director"}
_READERS = _WRITERS | {"principal", "director"}
_GATE_PASS_READERS = {"gatekeeper", "gatekeepermanager"}
# Store Officer may own material out/in passes (Non-Academics clarifications 12–13).
_MATERIAL_GATE_WRITERS = _WRITERS | {"stationerystoremanager"}
# Gate staff may verify an existing pass without creating/editing the whole FO record.
_GATE_VERIFY_FIELDS = frozenset(
    {
        "gateKeeperStatus",
        "gateKeeperRemark",
        "gateKeeperVerifiedAt",
        "verifiedBy",
        "verifiedAt",
        "outTime",
        "gateVerified",
    }
)


def _code(db: Session, actor: User) -> str:
    return role_code_for(db, actor)


def _ensure_collection(collection: str) -> None:
    if collection not in COLLECTIONS:
        fail(404, "not_found", "That front-office collection does not exist.")


def _can_read(db: Session, actor: User, collection: str | None = None) -> bool:
    code = _code(db, actor)
    if code in _READERS:
        return True
    if collection == "material-gate-passes" and code == "stationerystoremanager":
        return True
    # Camera Room sees the store registers on its Stores & Procurement page (read-only).
    if collection in {"goods-received-passes", "material-gate-passes"} and code == "cctv":
        return True
    return bool(collection and collection.endswith("gate-passes") and code in _GATE_PASS_READERS)


def _can_write(db: Session, actor: User, collection: str | None = None) -> bool:
    code = _code(db, actor)
    if code in _WRITERS:
        return True
    return bool(collection == "material-gate-passes" and code in _MATERIAL_GATE_WRITERS)


def _can_verify_gate_pass(db: Session, actor: User, collection: str) -> bool:
    return bool(collection.endswith("gate-passes") and _code(db, actor) in _GATE_PASS_READERS)


def _as_item(row: FrontOfficeRecord) -> dict:
    body = dict(row.body or {})
    body.setdefault("id", row.public_id)
    body["id"] = row.public_id
    body["_collection"] = row.collection
    body["_updatedAt"] = row.updated_at.isoformat() if row.updated_at else None
    body["_createdAt"] = row.created_at.isoformat() if row.created_at else None
    return body


def _next_public_id(db: Session, actor: User, collection: str) -> str:
    prefix = COLLECTIONS[collection]
    rows = db.scalars(
        select(FrontOfficeRecord.public_id).where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
        )
    ).all()
    numbers = []
    for public_id in rows:
        tail = str(public_id).split("-")[-1]
        if tail.isdigit():
            numbers.append(int(tail))
    return f"{prefix}-{max(numbers, default=0) + 1:04d}"


def list_records(db: Session, actor: User, collection: str) -> list[dict]:
    _ensure_collection(collection)
    if not _can_read(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to view front-office records.")
    rows = db.scalars(
        select(FrontOfficeRecord)
        .where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
        )
        .order_by(FrontOfficeRecord.created_at.desc())
    ).all()
    return [_as_item(row) for row in rows]


def get_record(db: Session, actor: User, collection: str, public_id: str) -> dict:
    _ensure_collection(collection)
    if not _can_read(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to view front-office records.")
    row = db.scalar(
        select(FrontOfficeRecord).where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
            FrontOfficeRecord.public_id == public_id,
        )
    )
    if row is None:
        fail(404, "not_found", "That record was not found.")
    return _as_item(row)


def create_record(db: Session, actor: User, collection: str, body: dict) -> dict:
    _ensure_collection(collection)
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to create front-office records.")
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be an object.")
    public_id = str(body.get("id") or body.get("gatePassId") or "").strip() or _next_public_id(
        db, actor, collection
    )
    existing = db.scalar(
        select(FrontOfficeRecord).where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
            FrontOfficeRecord.public_id == public_id,
        )
    )
    if existing is not None:
        fail(409, "duplicate", "A record with that id already exists.")
    payload = {**body, "id": public_id}
    if collection.endswith("gate-passes") or collection.endswith("passes"):
        payload.setdefault("gatePassId", public_id)
    row = FrontOfficeRecord(
        id=uuid.uuid4(),
        campus_id=actor.campus_id,
        collection=collection,
        public_id=public_id,
        body=payload,
        created_by=actor.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _as_item(row)


def update_record(db: Session, actor: User, collection: str, public_id: str, body: dict) -> dict:
    _ensure_collection(collection)
    if not isinstance(body, dict):
        fail(422, "invalid_body", "Body must be an object.")
    row = db.scalar(
        select(FrontOfficeRecord).where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
            FrontOfficeRecord.public_id == public_id,
        )
    )
    if row is None:
        fail(404, "not_found", "That record was not found.")

    if _can_write(db, actor, collection):
        patch = body
    elif _can_verify_gate_pass(db, actor, collection):
        patch = {key: value for key, value in body.items() if key in _GATE_VERIFY_FIELDS}
        if not patch:
            fail(403, "forbidden", "Gate staff may only update verification fields on a gate pass.")
    else:
        fail(403, "forbidden", "You are not allowed to change front-office records.")

    merged = {**(row.body or {}), **patch, "id": public_id}
    if collection.endswith("gate-passes") or collection.endswith("passes"):
        merged.setdefault("gatePassId", public_id)
    row.body = merged
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _as_item(row)


def delete_record(db: Session, actor: User, collection: str, public_id: str) -> None:
    _ensure_collection(collection)
    if not _can_write(db, actor, collection):
        fail(403, "forbidden", "You are not allowed to delete front-office records.")
    row = db.scalar(
        select(FrontOfficeRecord).where(
            FrontOfficeRecord.campus_id == actor.campus_id,
            FrontOfficeRecord.collection == collection,
            FrontOfficeRecord.public_id == public_id,
        )
    )
    if row is None:
        fail(404, "not_found", "That record was not found.")
    db.delete(row)
    db.commit()

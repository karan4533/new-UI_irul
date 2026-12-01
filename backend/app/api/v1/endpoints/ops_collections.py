from typing import Any

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user, require_any, require_permission
from app.models import User
from app.services import ops_collections as svc
from app.services import stationery_workflow as stationery_svc

router = APIRouter(prefix="/api/v1/ops", tags=["ops"])


@router.get("/my-transport")
def my_transport_route(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Parent/student view of their own route assignment. Not the campus fleet."""
    return svc.my_transport(db, user)


@router.get("/my-hostel")
def my_hostel_route(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Parent/student view of their own hostel assignment and payments."""
    return svc.my_hostel(db, user)


@router.post("/it-support-tickets/raise", status_code=201)
def raise_ticket_route(
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Any signed-in user raises one IT ticket; it is added without touching the IT team's list."""
    return svc.raise_ticket(db, user, body)


@router.get("/it-support-tickets/mine")
def my_tickets_route(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    """The tickets the signed-in user raised, with their status and history."""
    return svc.my_tickets(db, user)


@router.post("/stationery/issue-return")
def stationery_issue_return_route(
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Atomic issue/return with inventory update (idempotent via clientRequestId)."""
    return stationery_svc.record_issue_return(db, user, body)


@router.post("/stationery/requests/{request_id}/decide")
def stationery_request_decide_route(
    request_id: str,
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_any("ops.write", "approvals.decide")),
) -> dict:
    """Approve or reject a stationery store request (no self-approval)."""
    return stationery_svc.decide_request(db, user, request_id, body)


@router.post("/stationery/procurement/{procurement_id}/decide")
def stationery_procurement_decide_route(
    procurement_id: str,
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_any("ops.write", "finance.approve", "approvals.decide")),
) -> dict:
    """Role-gated purchase workflow transitions (Store / JD / Finance)."""
    return stationery_svc.decide_procurement(db, user, procurement_id, body)


@router.post("/stationery/procurement/{procurement_id}/receive-goods")
def stationery_receive_goods_route(
    procurement_id: str,
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Idempotent GRN — updates inventory once per grnId."""
    return stationery_svc.receive_goods(db, user, procurement_id, body)


@router.post("/cctv-footage-requests/{request_id}/approve-tier")
def cctv_footage_approve_tier_route(
    request_id: str,
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Record a Dept Head / Joint Director / Managing Director decision (sequential, server-enforced)."""
    return svc.decide_footage_tier(db, user, request_id, body)


@router.post("/cctv-footage-requests/{request_id}/deliver")
def cctv_footage_deliver_route(
    request_id: str,
    body: dict[str, Any] | None = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Camera Room prepares the watermarked clip once the requisition is fully approved."""
    return svc.deliver_footage_clip(db, user, request_id, body or {})


@router.post("/cctv-footage-requests/{request_id}/access-log")
def cctv_footage_access_log_route(
    request_id: str,
    body: dict[str, Any] | None = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Audit entry for a clip VIEW / DOWNLOAD, stamped with the signed-in user."""
    return svc.log_footage_access(db, user, request_id, body or {})


@router.post("/cctv-footage-requests/{request_id}/extend-lock")
def cctv_footage_extend_lock_route(
    request_id: str,
    body: dict[str, Any] | None = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Extend the retention lock on a delivered incident clip."""
    return svc.extend_footage_lock(db, user, request_id, body or {})


@router.get("/pro-challans/finance-register")
def pro_challan_finance_register_route(
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("finance.read")),
) -> list[dict]:
    return svc.list_challans_for_finance(db, user)


@router.post("/pro-challans/{challan_id}/verify")
def pro_challan_verify_route(
    challan_id: str,
    body: dict[str, Any] | None = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("finance.approve")),
) -> dict:
    """Finance reconciles a PRO treasury challan against its accounts-payable voucher."""
    return svc.verify_challan(db, user, challan_id, body or {})


@router.get("/{collection}")
def list_route(
    collection: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.read")),
) -> list[dict]:
    return svc.list_records(db, user, collection)


@router.put("/{collection}/items/{item_id}")
def upsert_item_route(
    collection: str,
    item_id: str,
    body: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    """Save one record of an item-saved collection (Star of the Month) without touching the others."""
    return svc.upsert_record(db, user, collection, item_id, body)


@router.delete("/{collection}/items/{item_id}")
def delete_item_route(
    collection: str,
    item_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> dict:
    return svc.delete_item(db, user, collection, item_id)


@router.put("/{collection}")
def replace_route(
    collection: str,
    items: list[Any] = Body(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("ops.write")),
) -> list[dict]:
    return svc.replace_records(db, user, collection, items)

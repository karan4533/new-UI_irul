from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import require_permission
from app.models import User
from app.services import academic_dashboard as academic_svc
from app.services import dashboard as svc

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
academic_router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])


@router.get("/dashboard")
def dashboard_route(
    db: Session = Depends(get_db), user: User = Depends(require_permission("dashboard.read"))
) -> dict:
    return svc.snapshot(db, user)


@academic_router.get("/academic")
def academic_dashboard_route(
    db: Session = Depends(get_db), user: User = Depends(require_permission("results.read"))
) -> dict:
    """Principal / Director / Coordinator academic overview from live records (coordinators: own scope)."""
    return academic_svc.snapshot(db, user)

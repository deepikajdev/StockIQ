"""Read-only dashboard summary endpoints."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from ..db import get_db
from ..deps import current_user
from ..models import User
from ..schemas import DashboardSummaryOut
from ..services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

_RANGE_ERROR_CODE = "invalid_dashboard_range"


@router.get("/summary", response_model=DashboardSummaryOut)
def dashboard_summary(
    date_from: date | None = None,
    date_to: date | None = None,
    db=Depends(get_db),
    user: User = Depends(current_user),
):
    """KPIs, trends, distributions and alerts from existing tenant-scoped data."""
    try:
        start, end = dashboard_service.resolve_range(date_from, date_to)
    except ValueError as exc:
        raise HTTPException(
            422,
            detail={"code": _RANGE_ERROR_CODE, "message": str(exc)},
        ) from exc
    return DashboardSummaryOut(
        **dashboard_service.build_summary(db, user.business_id, start, end)
    )

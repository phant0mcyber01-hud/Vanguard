from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.database import get_db
from app.core.responses import ok
from app.services.auth_service import AuthContext, require_scope
from app.services.dashboard_service import get_dashboard_summary
from app.services.report_service import list_reports

router = APIRouter(tags=["dashboard-reports"])


@router.get("/dashboard/summary")
def dashboard_summary_endpoint(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:read")
    return ok(get_dashboard_summary(db, auth.user))


@router.get("/reports")
def list_reports_endpoint(
    limit: int = Query(default=50, ge=1, le=200),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "reports:read")
    return ok(list_reports(db, auth.user, limit=limit))


@router.get("/health")
def health_endpoint():
    return ok({"status": "healthy", "service": "vanguard-api", "version": "1.0.0"})

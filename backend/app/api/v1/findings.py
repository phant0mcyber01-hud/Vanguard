import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.database import get_db
from app.core.responses import ok
from app.models.enums import FindingStatus, Severity
from app.schemas.scan import FindingStatusUpdateRequest
from app.services.auth_service import AuthContext, require_scope
from app.services.finding_service import get_finding_detail, list_findings, update_finding_status

router = APIRouter(prefix="/findings", tags=["findings"])


@router.get("")
def list_all_findings_endpoint(
    project_id: uuid.UUID | None = Query(default=None),
    scan_id: uuid.UUID | None = Query(default=None),
    severity: Severity | None = Query(default=None),
    tool: str | None = Query(default=None, max_length=64),
    finding_status: FindingStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=255),
    latest_only: bool = Query(default=True),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:read")
    items, total = list_findings(
        db,
        auth.user,
        project_id=project_id,
        scan_id=scan_id,
        severity=severity,
        tool=tool,
        status=finding_status,
        search=search,
        latest_only=latest_only,
        page=page,
        page_size=page_size,
    )
    return ok(
        [item.model_dump(mode="json") for item in items],
        meta={"page": page, "page_size": page_size, "total": total},
    )


@router.get("/{finding_id}")
def get_finding_endpoint(
    finding_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:read")
    item = get_finding_detail(db, auth.user, finding_id)
    return ok(item.model_dump(mode="json"))


@router.patch("/{finding_id}")
def update_finding_status_endpoint(
    finding_id: uuid.UUID,
    payload: FindingStatusUpdateRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:write")
    item = update_finding_status(db, auth.user, finding_id, payload)
    return ok(item.model_dump(mode="json"))

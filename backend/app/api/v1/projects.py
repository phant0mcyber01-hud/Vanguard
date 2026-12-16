import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.database import get_db
from app.core.responses import ok
from app.models.enums import FindingStatus, ScanStatus, Severity
from app.schemas.project import ProjectCreateRequest, ProjectUpdateRequest
from app.schemas.scan import ScanCreateRequest
from app.services.auth_service import AuthContext, require_scope
from app.services.finding_service import list_findings
from app.services.project_service import (
    create_project,
    delete_project,
    get_project_detail,
    list_projects,
    update_project,
)
from app.services.scan_service import create_scan, list_scans

router = APIRouter(prefix="/projects", tags=["projects"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project_endpoint(
    payload: ProjectCreateRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:write")
    project = create_project(db, auth.user, payload)
    return ok(project.model_dump(mode="json"))


@router.get("")
def list_projects_endpoint(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None, max_length=200),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:read")
    items, total = list_projects(db, auth.user, page=page, page_size=page_size, search=search)
    return ok(
        [item.model_dump(mode="json") for item in items],
        meta={"page": page, "page_size": page_size, "total": total},
    )


@router.get("/{project_id}")
def get_project_endpoint(
    project_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:read")
    project = get_project_detail(db, auth.user, project_id)
    return ok(project.model_dump(mode="json"))


@router.patch("/{project_id}")
def update_project_endpoint(
    project_id: uuid.UUID,
    payload: ProjectUpdateRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:write")
    project = update_project(db, auth.user, project_id, payload)
    return ok(project.model_dump(mode="json"))


@router.delete("/{project_id}")
def delete_project_endpoint(
    project_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "projects:write")
    delete_project(db, auth.user, project_id)
    return ok({"deleted": True, "id": str(project_id)})


@router.post("/{project_id}/scans", status_code=status.HTTP_201_CREATED)
def create_project_scan_endpoint(
    project_id: uuid.UUID,
    payload: ScanCreateRequest | None = None,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:write")
    scan = create_scan(db, auth.user, project_id, payload or ScanCreateRequest())
    return ok(scan.model_dump(mode="json"))


@router.get("/{project_id}/scans")
def list_project_scans_endpoint(
    project_id: uuid.UUID,
    scan_status: ScanStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:read")
    items, total = list_scans(
        db,
        auth.user,
        project_id=project_id,
        status=scan_status,
        page=page,
        page_size=page_size,
    )
    return ok(
        [item.model_dump(mode="json") for item in items],
        meta={"page": page, "page_size": page_size, "total": total},
    )


@router.get("/{project_id}/findings")
def list_project_findings_endpoint(
    project_id: uuid.UUID,
    scan_id: uuid.UUID | None = Query(default=None),
    severity: Severity | None = Query(default=None),
    tool: str | None = Query(default=None, max_length=64),
    finding_status: FindingStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=255),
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
        page=page,
        page_size=page_size,
    )
    return ok(
        [item.model_dump(mode="json") for item in items],
        meta={"page": page, "page_size": page_size, "total": total},
    )

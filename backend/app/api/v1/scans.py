import logging
import uuid

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.database import get_db
from app.core.responses import ok
from app.models.enums import ScanStatus
from app.schemas.scan import ScanResultsSubmitRequest
from app.services.auth_service import AuthContext, require_scope
from app.services.comparison_service import compare_scans
from app.services.report_service import generate_scan_report
from app.services.scan_service import (
    build_scan_response,
    delete_scan,
    get_owned_scan,
    list_scans,
    submit_scan_results,
)

logger = logging.getLogger("vanguard.api.scans")
router = APIRouter(prefix="/scans", tags=["scans"])


@router.get("")
def list_all_scans_endpoint(
    project_id: uuid.UUID | None = Query(default=None),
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


@router.get("/{scan_id}")
def get_scan_endpoint(
    scan_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:read")
    scan = get_owned_scan(db, auth.user, scan_id)
    return ok(build_scan_response(db, scan).model_dump(mode="json"))


@router.delete("/{scan_id}")
def delete_scan_endpoint(
    scan_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:write")
    delete_scan(db, auth.user, scan_id)
    logger.info("Deleted scan %s for user %s", scan_id, auth.user.id)
    return ok({"deleted": True, "id": str(scan_id)})


@router.post("/{scan_id}/results")
def submit_scan_results_endpoint(
    scan_id: uuid.UUID,
    payload: ScanResultsSubmitRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:write")
    result = submit_scan_results(
        db,
        auth.user,
        scan_id,
        payload,
        header_idempotency_key=idempotency_key,
    )
    logger.info("Ingested results for scan %s (status=%s, findings=%d)", scan_id, result.status.value, result.total_findings)
    return ok(result.model_dump(mode="json"))


@router.get("/{scan_id}/compare")
def compare_scans_endpoint(
    scan_id: uuid.UUID,
    with_scan_id: uuid.UUID = Query(..., alias="with"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "scans:read")
    comparison = compare_scans(db, auth.user, base_scan_id=scan_id, target_scan_id=with_scan_id)
    return ok(comparison.model_dump(mode="json"))


@router.get("/{scan_id}/report")
def export_scan_report_endpoint(
    scan_id: uuid.UUID,
    report_format: str = Query(default="json", alias="format"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    require_scope(auth, "reports:read")
    report_content, record = generate_scan_report(db, auth.user, scan_id, report_format=report_format)
    return ok(
        {
            "report_id": str(record.id),
            "scan_id": str(scan_id),
            "format": record.format,
            "created_at": record.created_at.isoformat(),
            "content": report_content,
        }
    )

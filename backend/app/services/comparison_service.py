import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import BadRequestError
from app.models.enums import Severity
from app.models.finding import Finding
from app.models.user import User
from app.schemas.scan import ScanComparisonResponse
from app.services.finding_service import to_finding_response
from app.services.scan_service import get_owned_scan


def compare_scans(
    db: Session,
    user: User,
    base_scan_id: uuid.UUID,
    target_scan_id: uuid.UUID,
) -> ScanComparisonResponse:
    base_scan = get_owned_scan(db, user, base_scan_id)
    target_scan = get_owned_scan(db, user, target_scan_id)

    if base_scan.project_id != target_scan.project_id:
        raise BadRequestError(
            "Cannot compare scans from different projects",
            code="CROSS_PROJECT_COMPARISON",
        )

    base_findings = list(
        db.scalars(
            select(Finding)
            .options(selectinload(Finding.status_history))
            .where(Finding.scan_id == base_scan.id)
        ).all()
    )
    target_findings = list(
        db.scalars(
            select(Finding)
            .options(selectinload(Finding.status_history))
            .where(Finding.scan_id == target_scan.id)
        ).all()
    )

    project_name = base_scan.project.name if base_scan.project else None
    base_map = {f.fingerprint: f for f in base_findings}
    target_map = {f.fingerprint: f for f in target_findings}

    new_fps = set(target_map.keys()) - set(base_map.keys())
    persisting_fps = set(target_map.keys()) & set(base_map.keys())
    resolved_fps = set(base_map.keys()) - set(target_map.keys())

    new_list = [to_finding_response(target_map[fp], project_name) for fp in sorted(new_fps)]
    persisting_list = [to_finding_response(target_map[fp], project_name) for fp in sorted(persisting_fps)]
    resolved_list = [to_finding_response(base_map[fp], project_name) for fp in sorted(resolved_fps)]

    severity_delta: dict[str, int] = {}
    for sev in Severity:
        base_cnt = sum(1 for f in base_findings if f.severity == sev)
        target_cnt = sum(1 for f in target_findings if f.severity == sev)
        severity_delta[sev.value] = target_cnt - base_cnt

    return ScanComparisonResponse(
        base_scan_id=base_scan.id,
        target_scan_id=target_scan.id,
        new_findings=new_list,
        persisting_findings=persisting_list,
        resolved_findings=resolved_list,
        summary={
            "base_total": len(base_findings),
            "target_total": len(target_findings),
            "net_change": len(target_findings) - len(base_findings),
            "new_count": len(new_list),
            "persisting_count": len(persisting_list),
            "resolved_count": len(resolved_list),
        },
        severity_delta=severity_delta,
    )

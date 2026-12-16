import uuid
from datetime import datetime, timezone

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import NotFoundError
from app.models.enums import FindingStatus, Severity
from app.models.finding import Finding, FindingStatusHistory
from app.models.project import Project
from app.models.scan import Scan
from app.models.user import User
from app.schemas.scan import (
    FindingResponse,
    FindingStatusHistoryResponse,
    FindingStatusUpdateRequest,
)
from app.services.project_service import get_owned_project

SEVERITY_RANK = case(
    (Finding.severity == Severity.CRITICAL, 1),
    (Finding.severity == Severity.HIGH, 2),
    (Finding.severity == Severity.MEDIUM, 3),
    (Finding.severity == Severity.LOW, 4),
    (Finding.severity == Severity.INFO, 5),
    else_=6,
)


def to_finding_response(finding: Finding, project_name: str | None = None) -> FindingResponse:
    return FindingResponse(
        id=finding.id,
        scan_id=finding.scan_id,
        project_id=finding.project_id,
        project_name=project_name,
        fingerprint=finding.fingerprint,
        tool=finding.tool,
        rule_id=finding.rule_id,
        title=finding.title,
        description=finding.description,
        severity=finding.severity,
        raw_severity=finding.raw_severity,
        file_path=finding.file_path,
        line_start=finding.line_start,
        line_end=finding.line_end,
        recommendation=finding.recommendation,
        status=finding.status,
        detected_at=finding.detected_at,
        status_history=[
            FindingStatusHistoryResponse.model_validate(h) for h in finding.status_history
        ],
    )


def get_owned_finding(db: Session, user: User, finding_id: uuid.UUID) -> tuple[Finding, str]:
    row = db.execute(
        select(Finding, Project.name)
        .options(selectinload(Finding.status_history))
        .join(Project, Finding.project_id == Project.id)
        .where(Finding.id == finding_id, Project.user_id == user.id)
    ).first()
    if not row:
        raise NotFoundError("Finding not found", code="FINDING_NOT_FOUND")
    return row[0], row[1]


def list_findings(
    db: Session,
    user: User,
    project_id: uuid.UUID | None = None,
    scan_id: uuid.UUID | None = None,
    severity: Severity | None = None,
    tool: str | None = None,
    status: FindingStatus | None = None,
    search: str | None = None,
    latest_only: bool = False,
    page: int = 1,
    page_size: int = 25,
) -> tuple[list[FindingResponse], int]:
    if project_id is not None:
        get_owned_project(db, user, project_id)

    base = (
        select(Finding, Project.name)
        .options(selectinload(Finding.status_history))
        .join(Project, Finding.project_id == Project.id)
        .where(Project.user_id == user.id)
    )
    count_base = (
        select(func.count(Finding.id))
        .join(Project, Finding.project_id == Project.id)
        .where(Project.user_id == user.id)
    )

    filters = []
    if latest_only and scan_id is None:
        user_proj_ids = list(
            db.scalars(select(Project.id).where(Project.user_id == user.id)).all()
        )
        latest_scan_ids = []
        for pid in user_proj_ids:
            if project_id is not None and pid != project_id:
                continue
            sid = db.scalar(
                select(Scan.id)
                .where(Scan.project_id == pid)
                .order_by(Scan.started_at.desc())
                .limit(1)
            )
            if sid:
                latest_scan_ids.append(sid)
        if latest_scan_ids:
            filters.append(Finding.scan_id.in_(latest_scan_ids))
        else:
            return [], 0
    if project_id is not None:
        filters.append(Finding.project_id == project_id)
    if scan_id is not None:
        filters.append(Finding.scan_id == scan_id)
    if severity is not None:
        filters.append(Finding.severity == severity)
    if tool:
        filters.append(Finding.tool == tool.strip().lower())
    if status is not None:
        filters.append(Finding.status == status)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            Finding.title.ilike(pattern)
            | Finding.file_path.ilike(pattern)
            | Finding.rule_id.ilike(pattern)
        )

    for flt in filters:
        base = base.where(flt)
        count_base = count_base.where(flt)

    total = db.scalar(count_base) or 0
    rows = db.execute(
        base.order_by(SEVERITY_RANK.asc(), Finding.detected_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return [to_finding_response(finding, proj_name) for finding, proj_name in rows], total


def get_finding_detail(db: Session, user: User, finding_id: uuid.UUID) -> FindingResponse:
    finding, project_name = get_owned_finding(db, user, finding_id)
    return to_finding_response(finding, project_name)


def update_finding_status(
    db: Session,
    user: User,
    finding_id: uuid.UUID,
    payload: FindingStatusUpdateRequest,
) -> FindingResponse:
    finding, project_name = get_owned_finding(db, user, finding_id)
    old_status = finding.status
    new_status = payload.status

    if old_status != new_status or payload.comment:
        finding.status = new_status
        history = FindingStatusHistory(
            finding_id=finding.id,
            changed_by_user_id=user.id,
            old_status=old_status,
            new_status=new_status,
            comment=payload.comment.strip() if payload.comment else None,
            changed_at=datetime.now(timezone.utc),
        )
        db.add(history)
        db.commit()
        db.expire(finding, ["status_history"])

    refreshed, proj_name = get_owned_finding(db, user, finding_id)
    return to_finding_response(refreshed, proj_name or project_name)

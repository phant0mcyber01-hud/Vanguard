import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import ConflictError, NotFoundError
from app.models.enums import FindingStatus, ScanStatus, Severity, ToolStatus
from app.models.finding import Finding
from app.models.project import Project
from app.models.scan import Scan, ScanTool
from app.models.user import User
from app.schemas.scan import (
    ScanCreateRequest,
    ScanResponse,
    ScanResultsSubmitRequest,
    ScanToolResponse,
    SeverityCounts,
)
from app.services.normalization_service import (
    compute_fingerprint,
    mask_secrets,
    normalize_file_path,
    normalize_severity,
)
from app.services.project_service import get_owned_project

FINAL_SCAN_STATUSES = {ScanStatus.COMPLETED, ScanStatus.PARTIAL, ScanStatus.FAILED}


def _compute_scan_status(tools: list[ScanTool], requested: ScanStatus | None) -> ScanStatus:
    if not tools:
        return requested or ScanStatus.COMPLETED

    completed_count = sum(1 for t in tools if t.status == ToolStatus.COMPLETED)
    failed_count = sum(1 for t in tools if t.status == ToolStatus.FAILED)

    if completed_count > 0 and failed_count > 0:
        return ScanStatus.PARTIAL
    if completed_count > 0 and failed_count == 0:
        return ScanStatus.COMPLETED
    if failed_count > 0 and completed_count == 0:
        return ScanStatus.FAILED
    return requested or ScanStatus.COMPLETED


def build_scan_response(db: Session, scan: Scan, project_name: str | None = None) -> ScanResponse:
    rows = db.execute(
        select(Finding.severity, func.count(Finding.id))
        .where(Finding.scan_id == scan.id)
        .group_by(Finding.severity)
    ).all()

    counts_dict = {sev.value: 0 for sev in Severity}
    total = 0
    for sev, cnt in rows:
        sev_key = sev.value if isinstance(sev, Severity) else str(sev)
        counts_dict[sev_key] = int(cnt)
        total += int(cnt)

    tools = sorted(scan.tools, key=lambda t: t.tool_name)
    return ScanResponse(
        id=scan.id,
        project_id=scan.project_id,
        project_name=project_name or (scan.project.name if scan.project else None),
        status=scan.status,
        commit_hash=scan.commit_hash,
        branch=scan.branch,
        started_at=scan.started_at,
        finished_at=scan.finished_at,
        created_at=scan.created_at,
        total_findings=total,
        severity_counts=SeverityCounts(**counts_dict),
        tools=[ScanToolResponse.model_validate(t) for t in tools],
    )


def get_owned_scan(db: Session, user: User, scan_id: uuid.UUID) -> Scan:
    scan = db.scalar(
        select(Scan)
        .options(selectinload(Scan.tools), selectinload(Scan.project))
        .join(Project, Scan.project_id == Project.id)
        .where(Scan.id == scan_id, Project.user_id == user.id)
    )
    if not scan:
        raise NotFoundError("Scan not found", code="SCAN_NOT_FOUND")
    return scan


def delete_scan(db: Session, user: User, scan_id: uuid.UUID) -> None:
    scan = get_owned_scan(db, user, scan_id)
    db.delete(scan)
    db.commit()


def create_scan(
    db: Session,
    user: User,
    project_id: uuid.UUID,
    payload: ScanCreateRequest,
) -> ScanResponse:
    project = get_owned_project(db, user, project_id)
    now = datetime.now(timezone.utc)

    scan = Scan(
        project_id=project.id,
        status=ScanStatus.RUNNING,
        commit_hash=payload.commit_hash or project.commit_hash,
        branch=payload.branch or project.branch,
        started_at=now,
    )
    db.add(scan)
    db.flush()

    for tool_name in payload.tools:
        db.add(
            ScanTool(
                scan_id=scan.id,
                tool_name=tool_name.strip().lower(),
                status=ToolStatus.PENDING,
            )
        )

    db.commit()
    db.refresh(scan)
    scan = get_owned_scan(db, user, scan.id)
    return build_scan_response(db, scan, project_name=project.name)


def submit_scan_results(
    db: Session,
    user: User,
    scan_id: uuid.UUID,
    payload: ScanResultsSubmitRequest,
    header_idempotency_key: str | None = None,
) -> ScanResponse:
    scan = get_owned_scan(db, user, scan_id)
    effective_key = (header_idempotency_key or payload.idempotency_key or "").strip() or None

    # Idempotency & duplicate submission protection (TZ Section 4)
    if scan.status in FINAL_SCAN_STATUSES:
        if effective_key and scan.idempotency_key and effective_key == scan.idempotency_key:
            return build_scan_response(db, scan)
        raise ConflictError(
            "Scan results have already been finalized and cannot be overwritten",
            code="SCAN_ALREADY_FINALIZED",
            details={"scan_id": str(scan.id), "status": scan.status.value},
        )

    now = datetime.now(timezone.utc)
    if payload.commit_hash:
        scan.commit_hash = payload.commit_hash.strip()
        scan.project.commit_hash = scan.commit_hash
    if payload.branch:
        scan.branch = payload.branch.strip()
        scan.project.branch = scan.branch
    if payload.started_at:
        scan.started_at = payload.started_at
    scan.finished_at = payload.finished_at or now
    scan.idempotency_key = effective_key

    # Map existing findings from previous scans in this project to inherit IGNORED/CONFIRMED triage state
    prev_findings = db.execute(
        select(Finding.fingerprint, Finding.status)
        .where(
            Finding.project_id == scan.project_id,
            Finding.scan_id != scan.id,
            Finding.status.in_([FindingStatus.CONFIRMED, FindingStatus.IGNORED]),
        )
        .order_by(Finding.detected_at.desc())
    ).all()
    known_triage: dict[str, FindingStatus] = {}
    for fp, st in prev_findings:
        if fp not in known_triage:
            known_triage[fp] = st

    # Replace tool records with final execution results
    for existing_tool in list(scan.tools):
        db.delete(existing_tool)
    db.flush()

    tool_counts: dict[str, int] = {}
    seen_fingerprints: set[str] = set()

    for raw in payload.findings:
        tool_name = raw.tool.strip().lower()
        norm_path = normalize_file_path(raw.file_path)
        safe_title = mask_secrets(raw.title).strip() or f"{tool_name} finding"
        safe_desc = mask_secrets(raw.description)
        safe_rec = mask_secrets(raw.recommendation) if raw.recommendation else None
        norm_sev = raw.severity or normalize_severity(raw.raw_severity, tool=tool_name)
        fp = raw.fingerprint.strip() if raw.fingerprint else compute_fingerprint(
            tool=tool_name,
            rule_id=raw.rule_id,
            file_path=norm_path,
            line_start=raw.line_start,
            title=safe_title,
        )

        # Deduplicate identical fingerprints within a single scan submission
        if fp in seen_fingerprints:
            continue
        seen_fingerprints.add(fp)

        tool_counts[tool_name] = tool_counts.get(tool_name, 0) + 1
        initial_status = known_triage.get(fp, FindingStatus.OPEN)

        db.add(
            Finding(
                scan_id=scan.id,
                project_id=scan.project_id,
                fingerprint=fp,
                tool=tool_name,
                rule_id=raw.rule_id.strip(),
                title=safe_title[:500],
                description=safe_desc,
                severity=norm_sev,
                raw_severity=(raw.raw_severity or norm_sev.value).strip()[:64],
                file_path=norm_path,
                line_start=raw.line_start,
                line_end=raw.line_end if raw.line_end is not None else raw.line_start,
                recommendation=safe_rec,
                status=initial_status,
                detected_at=raw.detected_at or now,
            )
        )

    new_tools: list[ScanTool] = []
    for t_in in payload.tools:
        t_name = t_in.tool_name.strip().lower()
        tool_row = ScanTool(
            scan_id=scan.id,
            tool_name=t_name,
            tool_version=t_in.tool_version,
            status=t_in.status,
            duration_ms=t_in.duration_ms,
            findings_count=t_in.findings_count or tool_counts.get(t_name, 0),
            error_message=mask_secrets(t_in.error_message) if t_in.error_message else None,
        )
        db.add(tool_row)
        new_tools.append(tool_row)

    scan.status = _compute_scan_status(new_tools, payload.status)
    db.commit()
    db.expire(scan, ["tools"])

    refreshed = get_owned_scan(db, user, scan.id)
    return build_scan_response(db, refreshed)


def list_scans(
    db: Session,
    user: User,
    project_id: uuid.UUID | None = None,
    status: ScanStatus | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[ScanResponse], int]:
    base_query = (
        select(Scan)
        .options(selectinload(Scan.tools), selectinload(Scan.project))
        .join(Project, Scan.project_id == Project.id)
        .where(Project.user_id == user.id)
    )
    if project_id is not None:
        get_owned_project(db, user, project_id)
        base_query = base_query.where(Scan.project_id == project_id)
    if status is not None:
        base_query = base_query.where(Scan.status == status)

    total = db.scalar(select(func.count()).select_from(base_query.subquery())) or 0
    scans = db.scalars(
        base_query.order_by(Scan.started_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [build_scan_response(db, s) for s in scans], total

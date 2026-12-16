import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.enums import FindingStatus, Severity
from app.models.finding import Finding
from app.models.project import Project
from app.models.scan import Scan
from app.models.user import User
from app.schemas.project import ProjectCreateRequest, ProjectResponse, ProjectUpdateRequest


def _enrich_project(db: Session, project: Project) -> ProjectResponse:
    scans_count = db.scalar(select(func.count(Scan.id)).where(Scan.project_id == project.id)) or 0
    latest_scan = db.scalar(
        select(Scan).where(Scan.project_id == project.id).order_by(Scan.started_at.desc()).limit(1)
    )

    open_statuses = [FindingStatus.OPEN, FindingStatus.CONFIRMED]
    if latest_scan:
        open_findings_count = (
            db.scalar(
                select(func.count(Finding.id)).where(
                    Finding.scan_id == latest_scan.id,
                    Finding.status.in_(open_statuses),
                )
            )
            or 0
        )
        critical_count = (
            db.scalar(
                select(func.count(Finding.id)).where(
                    Finding.scan_id == latest_scan.id,
                    Finding.severity == Severity.CRITICAL,
                    Finding.status.in_(open_statuses),
                )
            )
            or 0
        )
        high_count = (
            db.scalar(
                select(func.count(Finding.id)).where(
                    Finding.scan_id == latest_scan.id,
                    Finding.severity == Severity.HIGH,
                    Finding.status.in_(open_statuses),
                )
            )
            or 0
        )
    else:
        open_findings_count = 0
        critical_count = 0
        high_count = 0

    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        repository_name=project.repository_name,
        branch=project.branch,
        commit_hash=project.commit_hash,
        created_at=project.created_at,
        updated_at=project.updated_at,
        scans_count=scans_count,
        open_findings_count=open_findings_count,
        critical_count=critical_count,
        high_count=high_count,
        last_scan_status=latest_scan.status.value if latest_scan else None,
        last_scan_at=latest_scan.started_at if latest_scan else None,
    )


def get_owned_project(db: Session, user: User, project_id: uuid.UUID) -> Project:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.user_id == user.id)
    )
    if not project:
        raise NotFoundError("Project not found", code="PROJECT_NOT_FOUND")
    return project


def create_project(db: Session, user: User, payload: ProjectCreateRequest) -> ProjectResponse:
    project = Project(
        user_id=user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        repository_name=payload.repository_name.strip(),
        branch=payload.branch.strip() if payload.branch else None,
        commit_hash=payload.commit_hash.strip() if payload.commit_hash else None,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return _enrich_project(db, project)


def list_projects(
    db: Session,
    user: User,
    page: int = 1,
    page_size: int = 20,
    search: str | None = None,
) -> tuple[list[ProjectResponse], int]:
    base_query = select(Project).where(Project.user_id == user.id)
    if search:
        pattern = f"%{search.strip()}%"
        base_query = base_query.where(
            Project.name.ilike(pattern) | Project.repository_name.ilike(pattern)
        )

    total = db.scalar(select(func.count()).select_from(base_query.subquery())) or 0
    rows = db.scalars(
        base_query.order_by(Project.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [_enrich_project(db, p) for p in rows], total


def get_project_detail(db: Session, user: User, project_id: uuid.UUID) -> ProjectResponse:
    project = get_owned_project(db, user, project_id)
    return _enrich_project(db, project)


def update_project(
    db: Session,
    user: User,
    project_id: uuid.UUID,
    payload: ProjectUpdateRequest,
) -> ProjectResponse:
    project = get_owned_project(db, user, project_id)
    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description.strip()
    if payload.repository_name is not None:
        project.repository_name = payload.repository_name.strip()
    if payload.branch is not None:
        project.branch = payload.branch.strip() or None
    if payload.commit_hash is not None:
        project.commit_hash = payload.commit_hash.strip() or None
    db.commit()
    db.refresh(project)
    return _enrich_project(db, project)


def delete_project(db: Session, user: User, project_id: uuid.UUID) -> None:
    project = get_owned_project(db, user, project_id)
    db.delete(project)
    db.commit()

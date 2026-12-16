from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.enums import FindingStatus, Severity
from app.models.finding import Finding
from app.models.project import Project
from app.models.scan import Scan
from app.models.user import User
from app.services.scan_service import build_scan_response


def get_dashboard_summary(db: Session, user: User) -> dict[str, Any]:
    projects = list(
        db.scalars(select(Project).where(Project.user_id == user.id)).all()
    )
    project_ids = [p.id for p in projects]

    if not project_ids:
        return {
            "total_projects": 0,
            "total_scans": 0,
            "total_findings": 0,
            "open_findings": 0,
            "by_severity": {s.value: 0 for s in Severity},
            "by_tool": {"semgrep": 0, "trivy": 0, "gitleaks": 0},
            "by_status": {st.value: 0 for st in FindingStatus},
            "deltas": {"total": 0, "critical": 0, "high": 0, "med_low": 0},
            "recent_scans": [],
        }

    total_scans = db.scalar(
        select(func.count(Scan.id)).where(Scan.project_id.in_(project_ids))
    ) or 0

    # Latest and previous scan per project for active posture KPIs and trend deltas
    latest_scan_ids = []
    previous_scan_ids = []
    for pid in project_ids:
        two_scans = list(
            db.scalars(
                select(Scan.id)
                .where(Scan.project_id == pid)
                .order_by(Scan.started_at.desc())
                .limit(2)
            ).all()
        )
        if two_scans:
            latest_scan_ids.append(two_scans[0])
            previous_scan_ids.append(two_scans[1] if len(two_scans) > 1 else two_scans[0])

    by_severity = {s.value: 0 for s in Severity}
    by_tool: dict[str, int] = {"semgrep": 0, "trivy": 0, "gitleaks": 0}
    by_status = {st.value: 0 for st in FindingStatus}
    total_findings = 0
    open_findings = 0

    if latest_scan_ids:
        sev_rows = db.execute(
            select(Finding.severity, func.count(Finding.id))
            .where(Finding.scan_id.in_(latest_scan_ids))
            .group_by(Finding.severity)
        ).all()
        for sev, cnt in sev_rows:
            key = sev.value if isinstance(sev, Severity) else str(sev)
            by_severity[key] = int(cnt)
            total_findings += int(cnt)

        tool_rows = db.execute(
            select(Finding.tool, func.count(Finding.id))
            .where(Finding.scan_id.in_(latest_scan_ids))
            .group_by(Finding.tool)
        ).all()
        for tool_name, cnt in tool_rows:
            by_tool[str(tool_name)] = int(cnt)

        status_rows = db.execute(
            select(Finding.status, func.count(Finding.id))
            .where(Finding.scan_id.in_(latest_scan_ids))
            .group_by(Finding.status)
        ).all()
        for st, cnt in status_rows:
            key = st.value if isinstance(st, FindingStatus) else str(st)
            by_status[key] = int(cnt)
            if key in (FindingStatus.OPEN.value, FindingStatus.CONFIRMED.value):
                open_findings += int(cnt)

    prev_severity = {s.value: 0 for s in Severity}
    prev_total = 0
    if previous_scan_ids:
        prev_rows = db.execute(
            select(Finding.severity, func.count(Finding.id))
            .where(Finding.scan_id.in_(previous_scan_ids))
            .group_by(Finding.severity)
        ).all()
        for sev, cnt in prev_rows:
            key = sev.value if isinstance(sev, Severity) else str(sev)
            prev_severity[key] = int(cnt)
            prev_total += int(cnt)

    curr_med_low = by_severity["MEDIUM"] + by_severity["LOW"] + by_severity["INFO"]
    prev_med_low = prev_severity["MEDIUM"] + prev_severity["LOW"] + prev_severity["INFO"]

    recent_scans_models = db.scalars(
        select(Scan)
        .options(selectinload(Scan.tools), selectinload(Scan.project))
        .where(Scan.project_id.in_(project_ids))
        .order_by(Scan.started_at.desc())
        .limit(8)
    ).all()

    return {
        "total_projects": len(project_ids),
        "total_scans": total_scans,
        "total_findings": total_findings,
        "open_findings": open_findings,
        "by_severity": by_severity,
        "by_tool": by_tool,
        "by_status": by_status,
        "deltas": {
            "total": total_findings - prev_total,
            "critical": by_severity["CRITICAL"] - prev_severity["CRITICAL"],
            "high": by_severity["HIGH"] - prev_severity["HIGH"],
            "med_low": curr_med_low - prev_med_low,
        },
        "recent_scans": [build_scan_response(db, s).model_dump(mode="json") for s in recent_scans_models],
    }

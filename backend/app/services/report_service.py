"""JSON and SARIF 2.1.0 Report Generation Service."""
import html
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError
from app.models.enums import ReportFormat, Severity
from app.models.finding import Finding
from app.models.project import Project
from app.models.report import Report
from app.models.scan import Scan
from app.models.user import User
from app.services.scan_service import get_owned_scan


SARIF_LEVEL_MAP: dict[Severity, str] = {
    Severity.CRITICAL: "error",
    Severity.HIGH: "error",
    Severity.MEDIUM: "warning",
    Severity.LOW: "note",
    Severity.INFO: "note",
    Severity.UNKNOWN: "note",
}

SARIF_SECURITY_SCORE: dict[Severity, str] = {
    Severity.CRITICAL: "9.5",
    Severity.HIGH: "8.0",
    Severity.MEDIUM: "5.5",
    Severity.LOW: "3.0",
    Severity.INFO: "1.0",
    Severity.UNKNOWN: "0.0",
}


def build_json_report(scan: Scan, findings: list[Finding]) -> dict[str, Any]:
    severity_counts = {sev.value: 0 for sev in Severity}
    for f in findings:
        severity_counts[f.severity.value] += 1

    return {
        "schema_version": "1.0.0",
        "platform": "Vanguard",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "project": {
            "id": str(scan.project.id),
            "name": scan.project.name,
            "description": scan.project.description,
            "repository_name": scan.project.repository_name,
            "branch": scan.branch or scan.project.branch,
            "commit_hash": scan.commit_hash or scan.project.commit_hash,
        },
        "scan": {
            "id": str(scan.id),
            "status": scan.status.value,
            "commit_hash": scan.commit_hash,
            "branch": scan.branch,
            "started_at": scan.started_at.isoformat(),
            "finished_at": scan.finished_at.isoformat() if scan.finished_at else None,
        },
        "analyzers": [
            {
                "tool_name": t.tool_name,
                "tool_version": t.tool_version,
                "status": t.status.value,
                "duration_ms": t.duration_ms,
                "findings_count": t.findings_count,
                "error_message": t.error_message,
            }
            for t in scan.tools
        ],
        "summary": {
            "total_findings": len(findings),
            "by_severity": severity_counts,
        },
        "findings": [
            {
                "finding_id": str(f.id),
                "fingerprint": f.fingerprint,
                "tool": f.tool,
                "rule_id": f.rule_id,
                "title": f.title,
                "description": f.description,
                "severity": f.severity.value,
                "raw_severity": f.raw_severity,
                "file_path": f.file_path,
                "line_start": f.line_start,
                "line_end": f.line_end,
                "status": f.status.value,
                "detected_at": f.detected_at.isoformat(),
                "recommendation": f.recommendation,
            }
            for f in findings
        ],
    }


def build_sarif_report(scan: Scan, findings: list[Finding]) -> dict[str, Any]:
    rules_by_id: dict[str, dict[str, Any]] = {}
    results: list[dict[str, Any]] = []

    for f in findings:
        composite_rule_id = f"{f.tool}/{f.rule_id}"
        if composite_rule_id not in rules_by_id:
            rules_by_id[composite_rule_id] = {
                "id": composite_rule_id,
                "name": f.rule_id,
                "shortDescription": {"text": f.title},
                "fullDescription": {"text": f.description or f.title},
                "help": {
                    "text": f.recommendation or "Review the finding and apply secure remediation."
                },
                "properties": {
                    "tool": f.tool,
                    "security-severity": SARIF_SECURITY_SCORE.get(f.severity, "0.0"),
                    "tags": ["security", f.tool, f.severity.value.lower()],
                },
            }

        region: dict[str, Any] = {}
        if f.line_start is not None and f.line_start >= 1:
            region["startLine"] = f.line_start
            if f.line_end is not None and f.line_end >= f.line_start:
                region["endLine"] = f.line_end

        physical_location: dict[str, Any] = {
            "artifactLocation": {"uri": f.file_path},
        }
        if region:
            physical_location["region"] = region

        results.append(
            {
                "ruleId": composite_rule_id,
                "level": SARIF_LEVEL_MAP.get(f.severity, "note"),
                "message": {"text": f"{f.title}: {f.description}" if f.description else f.title},
                "locations": [{"physicalLocation": physical_location}],
                "partialFingerprints": {
                    "vanguard/v1": f.fingerprint,
                },
                "properties": {
                    "findingId": str(f.id),
                    "tool": f.tool,
                    "severity": f.severity.value,
                    "rawSeverity": f.raw_severity,
                    "status": f.status.value,
                    "recommendation": f.recommendation,
                    "detectedAt": f.detected_at.isoformat(),
                },
            }
        )

    return {
        "$schema": "https://json.schemastore.org/sarif-2.1.0.json",
        "version": "2.1.0",
        "runs": [
            {
                "tool": {
                    "driver": {
                        "name": "Vanguard",
                        "version": "1.0.0",
                        "informationUri": "https://vanguard.security",
                        "rules": list(rules_by_id.values()),
                    }
                },
                "invocations": [
                    {
                        "executionSuccessful": scan.status.value in ("COMPLETED", "PARTIAL"),
                        "startTimeUtc": scan.started_at.isoformat(),
                        "endTimeUtc": scan.finished_at.isoformat() if scan.finished_at else None,
                    }
                ],
                "properties": {
                    "projectId": str(scan.project.id),
                    "projectName": scan.project.name,
                    "repository": scan.project.repository_name,
                    "scanId": str(scan.id),
                    "scanStatus": scan.status.value,
                    "commitHash": scan.commit_hash,
                    "branch": scan.branch,
                    "analyzers": [
                        {"name": t.tool_name, "version": t.tool_version, "status": t.status.value}
                        for t in scan.tools
                    ],
                },
                "results": results,
            }
        ],
    }


def build_html_report(scan: Scan, findings: list[Finding]) -> dict[str, Any]:
    severity_counts = {sev.value: 0 for sev in Severity}
    for f in findings:
        severity_counts[f.severity.value] += 1

    rows_html = []
    for f in findings:
        loc = f"{html.escape(f.file_path)}:{f.line_start or 1}"
        rows_html.append(
            f"<tr>"
            f"<td><span class='sev sev-{f.severity.value.lower()}'>{html.escape(f.severity.value)}</span></td>"
            f"<td><strong>{html.escape(f.title)}</strong><div class='muted'>{html.escape(f.rule_id)}</div></td>"
            f"<td class='mono'>{loc}</td>"
            f"<td class='mono'>{html.escape(f.tool)}</td>"
            f"<td>{html.escape(f.recommendation or '—')}</td>"
            f"</tr>"
        )

    doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Vanguard Security Audit Report — {html.escape(scan.project.name)}</title>
<style>
  body {{ background:#090A0D; color:#F4F4F5; font-family:Inter,system-ui,sans-serif; margin:0; padding:40px; }}
  .wrap {{ max-width:1120px; margin:0 auto; }}
  .head {{ display:flex; justify-content:space-between; border-bottom:1px solid #222630; padding-bottom:20px; }}
  .brand {{ color:#F05032; font-weight:800; letter-spacing:0.08em; font-size:20px; }}
  .kpis {{ display:grid; grid-template-columns:repeat(5,1fr); gap:12px; margin:24px 0; }}
  .kpi {{ background:#111318; border:1px solid #222630; border-radius:10px; padding:16px; }}
  .kpi .num {{ font-size:26px; font-weight:700; margin-top:6px; }}
  table {{ width:100%; border-collapse:collapse; background:#111318; border:1px solid #222630; border-radius:10px; overflow:hidden; font-size:13px; }}
  th, td {{ padding:12px 14px; border-bottom:1px solid #1E222C; text-align:left; vertical-align:top; }}
  th {{ background:#0D0F14; color:#9CA3AF; font-size:11px; text-transform:uppercase; }}
  .mono {{ font-family:'JetBrains Mono',monospace; font-size:12px; color:#D4D4D8; }}
  .muted {{ color:#71717A; font-family:monospace; font-size:11px; margin-top:3px; }}
  .sev {{ padding:2px 8px; border-radius:99px; font-size:11px; font-weight:600; }}
  .sev-critical {{ background:rgba(239,68,68,.16); color:#F87171; }}
  .sev-high {{ background:rgba(249,115,22,.16); color:#FB923C; }}
  .sev-medium {{ background:rgba(234,179,8,.16); color:#FDE047; }}
  .sev-low {{ background:rgba(59,130,246,.16); color:#60A5FA; }}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <div class="brand">VANGUARD SECURITY AUDIT</div>
      <h1 style="margin:6px 0 4px;font-size:22px">{html.escape(scan.project.name)} ({html.escape(scan.project.repository_name)})</h1>
      <div class="mono">Scan {scan.id} · Status {scan.status.value} · Commit {html.escape(scan.commit_hash or 'local')}</div>
    </div>
    <div class="mono">{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="muted">TOTAL</div><div class="num">{len(findings)}</div></div>
    <div class="kpi"><div class="muted">CRITICAL</div><div class="num" style="color:#F87171">{severity_counts['CRITICAL']}</div></div>
    <div class="kpi"><div class="muted">HIGH</div><div class="num" style="color:#FB923C">{severity_counts['HIGH']}</div></div>
    <div class="kpi"><div class="muted">MEDIUM</div><div class="num" style="color:#FDE047">{severity_counts['MEDIUM']}</div></div>
    <div class="kpi"><div class="muted">LOW / INFO</div><div class="num" style="color:#60A5FA">{severity_counts['LOW'] + severity_counts['INFO']}</div></div>
  </div>
  <table>
    <thead><tr><th>Severity</th><th>Finding</th><th>Location</th><th>Engine</th><th>Remediation</th></tr></thead>
    <tbody>{''.join(rows_html) or '<tr><td colspan="5">No security findings detected.</td></tr>'}</tbody>
  </table>
</div>
</body>
</html>"""
    return {"html": doc, "total_findings": len(findings)}


def generate_scan_report(
    db: Session,
    user: User,
    scan_id: uuid.UUID,
    report_format: str = "json",
) -> tuple[dict[str, Any], Report]:
    fmt = report_format.strip().lower()
    if fmt not in (ReportFormat.JSON.value, ReportFormat.SARIF.value, ReportFormat.HTML.value):
        raise BadRequestError(
            "Unsupported report format. Allowed formats: json, sarif, html",
            code="INVALID_REPORT_FORMAT",
        )

    scan = get_owned_scan(db, user, scan_id)
    findings = list(
        db.scalars(
            select(Finding)
            .where(Finding.scan_id == scan.id)
            .order_by(Finding.detected_at.asc())
        ).all()
    )

    report_record = Report(scan_id=scan.id, format=fmt)
    db.add(report_record)
    db.commit()
    db.refresh(report_record)

    if fmt == ReportFormat.SARIF.value:
        content = build_sarif_report(scan, findings)
    elif fmt == ReportFormat.HTML.value:
        content = build_html_report(scan, findings)
    else:
        content = build_json_report(scan, findings)

    return content, report_record


def list_reports(db: Session, user: User, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.execute(
        select(Report, Scan, Project)
        .join(Scan, Report.scan_id == Scan.id)
        .join(Project, Scan.project_id == Project.id)
        .where(Project.user_id == user.id)
        .order_by(Report.created_at.desc())
        .limit(limit)
    ).all()

    return [
        {
            "id": str(rep.id),
            "scan_id": str(scan.id),
            "project_id": str(proj.id),
            "project_name": proj.name,
            "format": rep.format,
            "scan_status": scan.status.value,
            "commit_hash": scan.commit_hash,
            "created_at": rep.created_at.isoformat(),
        }
        for rep, scan, proj in rows
    ]

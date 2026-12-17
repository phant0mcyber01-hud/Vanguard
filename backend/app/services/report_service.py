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
    by_file: dict[str, int] = {}
    for f in findings:
        severity_counts[f.severity.value] += 1
        by_file[f.file_path] = by_file.get(f.file_path, 0) + 1

    crit = severity_counts["CRITICAL"]
    high = severity_counts["HIGH"]
    med = severity_counts["MEDIUM"]
    low = severity_counts["LOW"] + severity_counts["INFO"]
    total = len(findings)

    score = max(5, 100 - crit * 18 - high * 8 - med * 3 - low * 1) if total > 0 else 100
    grade = "A" if score >= 90 else "B" if score >= 75 else "C" if score >= 55 else "D" if score >= 35 else "F"

    if crit > 0:
        verdict = (
            f"Выявлен критический риск ({crit} крит., {high} выс.). "
            "Необходимо устранить критические уязвимости и отозвать скомпрометированные ключи до релиза."
        )
    elif high > 0:
        verdict = (
            f"Выявлены проблемы высокого приоритета ({high} выс., {med} сред.). "
            "Рекомендуется исправить их в текущем спринте."
        )
    elif total > 0:
        verdict = "Критических и высоких угроз не обнаружено. Рекомендуется плановое устранение замечаний."
    else:
        verdict = "Уязвимостей в проверенных файлах не обнаружено."

    denom = max(total, 1)
    c_pct = round(crit / denom * 100, 1)
    h_pct = round(high / denom * 100, 1)
    m_pct = round(med / denom * 100, 1)
    l_pct = round(low / denom * 100, 1)

    top_files_html = "".join(
        f"<div class='file-pill'><span class='mono'>{html.escape(fp)}</span><strong>{cnt}</strong></div>"
        for fp, cnt in sorted(by_file.items(), key=lambda x: -x[1])[:8]
    )

    sev_order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "INFO": 4, "UNKNOWN": 5}
    sorted_findings = sorted(findings, key=lambda item: (sev_order.get(item.severity.value, 9), item.file_path))

    sev_ru = {
        "CRITICAL": "Критический",
        "HIGH": "Высокий",
        "MEDIUM": "Средний",
        "LOW": "Низкий",
        "INFO": "Инфо",
        "UNKNOWN": "Неизвестно",
    }

    rows_html = []
    for f in sorted_findings:
        loc = f"{html.escape(f.file_path)}:{f.line_start or 1}"
        desc_clean = html.escape(f.description or "—").replace("\n", "<br/>")
        rec_clean = html.escape(f.recommendation or "Проверьте участок кода и примените безопасную обработку.").replace(
            "\n", "<br/>"
        )
        sev_label = sev_ru.get(f.severity.value, f.severity.value)
        rows_html.append(
            f"<tr>"
            f"<td><span class='sev sev-{f.severity.value.lower()}'>{html.escape(sev_label)}</span></td>"
            f"<td><strong>{html.escape(f.title)}</strong>"
            f"<div class='desc'>{desc_clean}</div>"
            f"<div class='muted'>{html.escape(f.rule_id)}</div></td>"
            f"<td class='mono'>{loc}</td>"
            f"<td class='fix'>{rec_clean}</td>"
            f"</tr>"
        )

    doc = f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<title>VANGUARD SECURITY AUDIT — {html.escape(scan.project.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&subset=cyrillic,latin&display=swap" rel="stylesheet" />
<style>
  :root {{
    --font-sans: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    --font-mono: 'JetBrains Mono', Consolas, monospace;
  }}
  body {{ background:#090A0E; color:#F4F4F5; font-family:var(--font-sans); margin:0; padding:36px 24px; line-height:1.5; }}
  .wrap {{ max-width:1140px; margin:0 auto; }}
  .head {{ display:flex; flex-wrap:wrap; justify-content:space-between; gap:16px; border-bottom:1px solid #1E222D; padding-bottom:20px; }}
  .brand {{ color:#F05032; font-weight:700; letter-spacing:0.08em; font-size:13px; text-transform:uppercase; }}
  h1 {{ margin:6px 0 4px; font-size:24px; font-weight:600; }}
  h2 {{ font-size:14px; text-transform:uppercase; letter-spacing:0.05em; color:#D4D4D8; margin:26px 0 12px; }}
  .verdict {{ background:#101218; border:1px solid #1E222D; border-left:3px solid #F05032; border-radius:10px; padding:16px 18px; margin-top:20px; display:flex; justify-content:space-between; align-items:center; gap:16px; }}
  .grade {{ font-family:var(--font-mono); font-size:24px; font-weight:700; padding:8px 16px; border-radius:10px; background:#161922; border:1px solid #282D3B; white-space:nowrap; }}
  .kpis {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; margin:18px 0; }}
  .kpi {{ background:#101218; border:1px solid #1E222D; border-radius:10px; padding:14px 16px; }}
  .kpi .num {{ font-family:var(--font-mono); font-size:26px; font-weight:600; margin-top:4px; }}
  .bar {{ display:flex; height:10px; border-radius:99px; overflow:hidden; background:#171A24; margin:12px 0 6px; }}
  .files-grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:8px; }}
  .file-pill {{ display:flex; justify-content:space-between; align-items:center; background:#101218; border:1px solid #1E222D; border-radius:8px; padding:8px 12px; font-size:12px; }}
  table {{ width:100%; border-collapse:collapse; background:#101218; border:1px solid #1E222D; border-radius:10px; overflow:hidden; font-size:13px; }}
  th, td {{ padding:12px 14px; border-bottom:1px solid #191D27; text-align:left; vertical-align:top; }}
  th {{ background:#0C0E13; color:#A1A1AA; font-size:11px; text-transform:uppercase; letter-spacing:0.04em; }}
  .mono {{ font-family:var(--font-mono); font-size:12px; color:#D4D4D8; }}
  .desc {{ color:#A1A1AA; font-size:12px; margin-top:4px; }}
  .fix {{ color:#A7F3D0; font-size:12px; }}
  .muted {{ color:#71717A; font-family:var(--font-mono); font-size:11px; margin-top:4px; }}
  .sev {{ display:inline-block; padding:3px 9px; border-radius:6px; font-size:11px; font-weight:600; white-space:nowrap; }}
  .sev-critical {{ background:rgba(239,68,68,.16); color:#F87171; }}
  .sev-high {{ background:rgba(249,115,22,.16); color:#FB923C; }}
  .sev-medium {{ background:rgba(234,179,8,.16); color:#FDE047; }}
  .sev-low, .sev-info {{ background:rgba(59,130,246,.16); color:#60A5FA; }}
  @media print {{
    body {{ background:#FFFFFF; color:#18181B; padding:12px; }}
    .verdict, .kpi, .file-pill, table, th {{ background:#FAFAFA; color:#18181B; border-color:#E4E4E7; }}
    .desc, .mono {{ color:#3F3F46; }}
    .fix {{ color:#065F46; }}
  }}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <div class="brand">VANGUARD SECURITY AUDIT · ОТЧЁТ ПО БЕЗОПАСНОСТИ</div>
      <h1>{html.escape(scan.project.name)}</h1>
      <div class="mono">Репозиторий: {html.escape(scan.project.repository_name)} · Ветка/коммит: {html.escape(scan.commit_hash or scan.branch or 'local')}</div>
    </div>
    <div class="mono">Дата отчёта: {datetime.now(timezone.utc).strftime('%d.%m.%Y %H:%M UTC')}<br/>ID проверки: {str(scan.id)[:8]}</div>
  </div>

  <div class="verdict">
    <div>
      <strong style="font-size:15px">Итоговое заключение</strong>
      <div style="color:#D4D4D8;font-size:13px;margin-top:4px">{html.escape(verdict)}</div>
    </div>
    <div class="grade">Оценка {grade} · {score}/100</div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="muted">ВСЕГО ПРОБЛЕМ</div><div class="num">{total}</div></div>
    <div class="kpi"><div class="muted">КРИТИЧЕСКИЕ</div><div class="num" style="color:#F87171">{crit}</div></div>
    <div class="kpi"><div class="muted">ВЫСОКИЕ</div><div class="num" style="color:#FB923C">{high}</div></div>
    <div class="kpi"><div class="muted">СРЕДНИЕ</div><div class="num" style="color:#FDE047">{med}</div></div>
    <div class="kpi"><div class="muted">НИЗКИЕ</div><div class="num" style="color:#60A5FA">{low}</div></div>
  </div>

  <div class="bar">
    <div style="width:{c_pct}%;background:#EF4444"></div>
    <div style="width:{h_pct}%;background:#F97316"></div>
    <div style="width:{m_pct}%;background:#EAB308"></div>
    <div style="width:{l_pct}%;background:#3B82F6"></div>
  </div>

  {f"<h2>Наиболее уязвимые файлы</h2><div class='files-grid'>{top_files_html}</div>" if top_files_html else ""}

  <h2>Подробный список обнаруженных проблем и рекомендации</h2>
  <table>
    <thead><tr><th>Уровень риска</th><th>Описание проблемы</th><th>Файл и строка</th><th>Как исправить</th></tr></thead>
    <tbody>{''.join(rows_html) or '<tr><td colspan="4">Уязвимостей не обнаружено.</td></tr>'}</tbody>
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

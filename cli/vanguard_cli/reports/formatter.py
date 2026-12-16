"""Local JSON and SARIF 2.1.0 report formatting for offline CLI exports."""
from datetime import datetime, timezone
from typing import Any

from vanguard_cli.engine.coordinator import ScanRunResult

SARIF_LEVEL = {
    "CRITICAL": "error",
    "HIGH": "error",
    "MEDIUM": "warning",
    "LOW": "note",
    "INFO": "note",
    "UNKNOWN": "note",
}


def format_local_json_report(result: ScanRunResult) -> dict[str, Any]:
    return {
        "schema_version": "1.0.0",
        "platform": "Vanguard",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "project": {
            "repository_name": result.repository_name,
            "branch": result.branch,
            "commit_hash": result.commit_hash,
        },
        "scan": {
            "id": result.scan_id,
            "status": result.status,
            "started_at": result.started_at,
            "finished_at": result.finished_at,
        },
        "analyzers": [t.to_api_dict() for t in result.tools],
        "summary": {
            "total_findings": len(result.findings),
            "by_severity": result.severity_summary(),
        },
        "findings": [f.to_dict() for f in result.findings],
    }


def format_local_sarif_report(result: ScanRunResult) -> dict[str, Any]:
    rules: dict[str, dict[str, Any]] = {}
    sarif_results: list[dict[str, Any]] = []

    for f in result.findings:
        comp_id = f"{f.tool}/{f.rule_id}"
        if comp_id not in rules:
            rules[comp_id] = {
                "id": comp_id,
                "name": f.rule_id,
                "shortDescription": {"text": f.title},
                "fullDescription": {"text": f.description or f.title},
                "help": {"text": f.recommendation or "Remediate the detected security issue."},
            }
        region: dict[str, Any] = {}
        if f.line_start is not None and f.line_start >= 1:
            region["startLine"] = f.line_start
            if f.line_end is not None and f.line_end >= f.line_start:
                region["endLine"] = f.line_end

        phys: dict[str, Any] = {"artifactLocation": {"uri": f.file_path}}
        if region:
            phys["region"] = region

        sarif_results.append(
            {
                "ruleId": comp_id,
                "level": SARIF_LEVEL.get(f.severity, "note"),
                "message": {"text": f"{f.title}: {f.description}" if f.description else f.title},
                "locations": [{"physicalLocation": phys}],
                "partialFingerprints": {"vanguard/v1": f.fingerprint},
                "properties": {
                    "findingId": f.finding_id,
                    "tool": f.tool,
                    "severity": f.severity,
                    "rawSeverity": f.raw_severity,
                    "recommendation": f.recommendation,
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
                        "rules": list(rules.values()),
                    }
                },
                "results": sarif_results,
            }
        ],
    }

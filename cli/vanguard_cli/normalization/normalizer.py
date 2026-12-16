"""Normalization Engine converting heterogeneous analyzer outputs into Vanguard's unified schema."""
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from vanguard_cli.normalization.fingerprint import compute_fingerprint, normalize_path
from vanguard_cli.normalization.masker import mask_text
from vanguard_cli.normalization.severity import normalize_severity


@dataclass
class RawFinding:
    tool: str
    rule_id: str
    title: str
    description: str
    raw_severity: str
    file_path: str
    line_start: int | None = None
    line_end: int | None = None
    recommendation: str | None = None
    impact: str | None = None
    secrets_to_mask: list[str] | None = None


@dataclass
class NormalizedFinding:
    finding_id: str
    fingerprint: str
    tool: str
    rule_id: str
    title: str
    description: str
    severity: str
    raw_severity: str
    file_path: str
    line_start: int | None
    line_end: int | None
    detected_at: str
    recommendation: str | None = None

    def to_api_dict(self) -> dict[str, Any]:
        return {
            "fingerprint": self.fingerprint,
            "tool": self.tool,
            "rule_id": self.rule_id,
            "title": self.title,
            "description": self.description,
            "severity": self.severity,
            "raw_severity": self.raw_severity,
            "file_path": self.file_path,
            "line_start": self.line_start,
            "line_end": self.line_end,
            "recommendation": self.recommendation,
            "detected_at": self.detected_at,
        }

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def normalize_finding(raw: RawFinding, base_dir: Path | None = None) -> NormalizedFinding:
    secrets = raw.secrets_to_mask or []
    tool = raw.tool.strip().lower()
    rule_id = raw.rule_id.strip() or "unknown-rule"
    file_path = normalize_path(raw.file_path or "unknown", base_dir=base_dir)

    safe_title = mask_text(raw.title, known_secrets=secrets).strip() or f"{tool} finding ({rule_id})"
    safe_description = mask_text(raw.description, known_secrets=secrets).strip()
    safe_recommendation = (
        mask_text(raw.recommendation, known_secrets=secrets).strip()
        if raw.recommendation
        else None
    )

    raw_sev = (raw.raw_severity or "UNKNOWN").strip().upper()
    norm_sev = normalize_severity(raw_sev, tool=tool, impact=raw.impact)

    line_start = raw.line_start if (raw.line_start is not None and raw.line_start >= 0) else None
    line_end = raw.line_end if (raw.line_end is not None and raw.line_end >= 0) else line_start
    if line_start is not None and line_end is not None and line_end < line_start:
        line_end = line_start

    fp = compute_fingerprint(
        tool=tool,
        rule_id=rule_id,
        file_path=file_path,
        line_start=line_start,
        title=safe_title,
    )

    return NormalizedFinding(
        finding_id=str(uuid.uuid4()),
        fingerprint=fp,
        tool=tool,
        rule_id=rule_id,
        title=safe_title[:500],
        description=safe_description,
        severity=norm_sev,
        raw_severity=raw_sev[:64],
        file_path=file_path,
        line_start=line_start,
        line_end=line_end,
        detected_at=datetime.now(timezone.utc).isoformat(),
        recommendation=safe_recommendation,
    )


def normalize_findings(
    raw_findings: list[RawFinding],
    base_dir: Path | None = None,
) -> list[NormalizedFinding]:
    deduped: list[NormalizedFinding] = []
    seen_fps: set[str] = set()
    for raw in raw_findings:
        nf = normalize_finding(raw, base_dir=base_dir)
        if nf.fingerprint not in seen_fps:
            seen_fps.add(nf.fingerprint)
            deduped.append(nf)
    return deduped

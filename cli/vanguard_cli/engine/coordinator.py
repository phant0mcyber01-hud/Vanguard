"""Scanner Engine Coordinator — orchestrates adapters independently with fault isolation."""
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from vanguard_cli.engine.adapters import GitleaksAdapter, SemgrepAdapter, TrivyAdapter
from vanguard_cli.engine.base import ScannerAdapter, ScannerRegistry, ToolExecutionResult
from vanguard_cli.engine.process import (
    MalformedOutputError,
    ToolExecutionError,
    ToolNotFoundError,
    ToolTimeoutError,
)
from vanguard_cli.normalization.masker import mask_text
from vanguard_cli.normalization.normalizer import NormalizedFinding, normalize_findings


def create_default_registry() -> ScannerRegistry:
    registry = ScannerRegistry()
    registry.register(SemgrepAdapter())
    registry.register(TrivyAdapter())
    registry.register(GitleaksAdapter())
    return registry


@dataclass
class ScanRunResult:
    scan_id: str
    status: str  # COMPLETED, PARTIAL, FAILED
    target_path: str
    started_at: str
    finished_at: str
    tools: list[ToolExecutionResult] = field(default_factory=list)
    findings: list[NormalizedFinding] = field(default_factory=list)
    commit_hash: str | None = None
    branch: str | None = None
    repository_name: str | None = None

    def severity_summary(self) -> dict[str, int]:
        counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0, "INFO": 0, "UNKNOWN": 0}
        for f in self.findings:
            counts[f.severity] = counts.get(f.severity, 0) + 1
        return counts

    def to_api_payload(self, idempotency_key: str | None = None) -> dict[str, Any]:
        counts_by_tool: dict[str, int] = {}
        for f in self.findings:
            counts_by_tool[f.tool] = counts_by_tool.get(f.tool, 0) + 1

        return {
            "status": self.status,
            "commit_hash": self.commit_hash,
            "branch": self.branch,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "idempotency_key": idempotency_key or self.scan_id,
            "tools": [
                t.to_api_dict(normalized_count=counts_by_tool.get(t.tool_name, 0))
                for t in self.tools
            ],
            "findings": [f.to_api_dict() for f in self.findings],
        }


class ScannerEngine:
    """Core Scanner Engine with fault isolation per analyzer."""

    def __init__(self, registry: ScannerRegistry | None = None) -> None:
        self.registry = registry or create_default_registry()

    def register_adapter(self, adapter: ScannerAdapter) -> None:
        self.registry.register(adapter)

    def check_tools(self) -> list[dict[str, Any]]:
        status_list = []
        for adapter in self.registry.all_adapters():
            available = adapter.check_available()
            status_list.append(
                {
                    "name": adapter.name,
                    "binary": adapter.binary,
                    "available": available,
                    "version": adapter.get_version() if available else None,
                }
            )
        return status_list

    def run_scan(
        self,
        target_path: Path,
        selected_tools: list[str] | None = None,
        timeout_sec: int = 180,
        commit_hash: str | None = None,
        branch: str | None = None,
        repository_name: str | None = None,
    ) -> ScanRunResult:
        resolved_target = target_path.resolve()
        if not resolved_target.exists() or not resolved_target.is_dir():
            raise ValueError(f"Scan target does not exist or is not a directory: {resolved_target}")

        tool_names = [t.strip().lower() for t in selected_tools] if selected_tools else self.registry.names()
        scan_id = str(uuid.uuid4())
        started_at = datetime.now(timezone.utc).isoformat()

        tool_results: list[ToolExecutionResult] = []
        all_raw_findings = []

        for name in tool_names:
            adapter = self.registry.get(name)
            if adapter is None:
                tool_results.append(
                    ToolExecutionResult(
                        tool_name=name,
                        status="FAILED",
                        error_message=f"Unknown analyzer '{name}'",
                    )
                )
                continue

            t0 = time.monotonic()
            version = adapter.get_version()
            try:
                raw_findings = adapter.run(resolved_target, timeout_sec=timeout_sec)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                tool_results.append(
                    ToolExecutionResult(
                        tool_name=adapter.name,
                        tool_version=version,
                        status="COMPLETED",
                        duration_ms=elapsed_ms,
                        findings=raw_findings,
                    )
                )
                all_raw_findings.extend(raw_findings)
            except (ToolNotFoundError, ToolTimeoutError, ToolExecutionError, MalformedOutputError) as exc:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                tool_results.append(
                    ToolExecutionResult(
                        tool_name=adapter.name,
                        tool_version=version,
                        status="FAILED",
                        duration_ms=elapsed_ms,
                        error_message=mask_text(str(exc)),
                    )
                )
            except Exception as exc:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                tool_results.append(
                    ToolExecutionResult(
                        tool_name=adapter.name,
                        tool_version=version,
                        status="FAILED",
                        duration_ms=elapsed_ms,
                        error_message=mask_text(f"Unexpected analyzer error: {exc}"),
                    )
                )

        normalized = normalize_findings(all_raw_findings, base_dir=resolved_target)
        finished_at = datetime.now(timezone.utc).isoformat()

        succeeded = sum(1 for t in tool_results if t.status == "COMPLETED")
        failed = sum(1 for t in tool_results if t.status == "FAILED")

        if succeeded > 0 and failed == 0:
            overall_status = "COMPLETED"
        elif succeeded > 0 and failed > 0:
            overall_status = "PARTIAL"
        else:
            overall_status = "FAILED"

        return ScanRunResult(
            scan_id=scan_id,
            status=overall_status,
            target_path=str(resolved_target),
            started_at=started_at,
            finished_at=finished_at,
            tools=tool_results,
            findings=normalized,
            commit_hash=commit_hash,
            branch=branch,
            repository_name=repository_name or resolved_target.name,
        )

"""Abstract ScannerAdapter interface and extensible ScannerRegistry."""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from vanguard_cli.engine.process import find_binary, run_safe_process
from vanguard_cli.normalization.normalizer import RawFinding


@dataclass
class ToolExecutionResult:
    tool_name: str
    status: str  # COMPLETED, FAILED, SKIPPED
    tool_version: str | None = None
    duration_ms: int = 0
    findings: list[RawFinding] = field(default_factory=list)
    error_message: str | None = None

    def to_api_dict(self, normalized_count: int | None = None) -> dict[str, Any]:
        return {
            "tool_name": self.tool_name,
            "tool_version": self.tool_version,
            "status": self.status,
            "duration_ms": self.duration_ms,
            "findings_count": normalized_count if normalized_count is not None else len(self.findings),
            "error_message": self.error_message,
        }


class ScannerAdapter(ABC):
    """Base contract for every security analyzer integrated into Vanguard."""

    name: str
    binary: str
    version_args: list[str] = ["--version"]

    def check_available(self) -> bool:
        return find_binary(self.binary) is not None

    def get_version(self) -> str | None:
        if not self.check_available():
            return None
        try:
            out = run_safe_process([self.binary, *self.version_args], timeout_sec=10)
            text = (out.stdout or out.stderr or "").strip()
            return text.splitlines()[0][:60] if text else None
        except Exception:
            return None

    @abstractmethod
    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        """Execute the analyzer on target_path and return unnormalized RawFindings."""

    @abstractmethod
    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        """Parse raw JSON output from the analyzer into RawFindings."""


class ScannerRegistry:
    """Extensible registry enabling new analyzers to be plugged in without core edits."""

    def __init__(self) -> None:
        self._adapters: dict[str, ScannerAdapter] = {}

    def register(self, adapter: ScannerAdapter) -> None:
        self._adapters[adapter.name.strip().lower()] = adapter

    def get(self, name: str) -> ScannerAdapter | None:
        return self._adapters.get(name.strip().lower())

    def names(self) -> list[str]:
        return list(self._adapters.keys())

    def all_adapters(self) -> list[ScannerAdapter]:
        return list(self._adapters.values())

"""Adapter for the native Rust `vanguard-core` high-speed parallel scanner binary."""
import json
from pathlib import Path

from vanguard_cli.engine.base import ScannerAdapter
from vanguard_cli.engine.process import MalformedOutputError, ToolExecutionError, run_safe_process
from vanguard_cli.normalization.normalizer import RawFinding


class RustCoreAdapter(ScannerAdapter):
    name = "vanguard-core"
    binary = "vanguard-core"
    version_args = ["--version"]

    def run(self, target_path: Path, timeout_sec: int = 120) -> list[RawFinding]:
        output = run_safe_process([self.binary, "scan", str(target_path)], cwd=target_path, timeout_sec=timeout_sec)
        if output.returncode != 0:
            err = (output.stderr or output.stdout or "vanguard-core exited with error").strip()
            raise ToolExecutionError(f"vanguard-core failed (exit {output.returncode}): {err[:400]}")
        return self.parse_output(output.stdout, target_path)

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        if not raw_json.strip():
            return []
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise MalformedOutputError(f"vanguard-core produced invalid JSON: {exc}") from exc

        if not isinstance(data, dict) or not isinstance(data.get("findings", []), list):
            raise MalformedOutputError("vanguard-core output missing 'findings' list")

        findings: list[RawFinding] = []
        for item in data["findings"]:
            if not isinstance(item, dict):
                continue
            findings.append(
                RawFinding(
                    tool=self.name,
                    rule_id=str(item.get("rule_id") or "vanguard.rust-core.rule"),
                    title=str(item.get("title") or "Rust Core Security Finding"),
                    description=str(item.get("description") or ""),
                    raw_severity=str(item.get("raw_severity") or item.get("severity") or "MEDIUM"),
                    file_path=str(item.get("file_path") or "unknown"),
                    line_start=item.get("line_start") if isinstance(item.get("line_start"), int) else None,
                    line_end=item.get("line_end") if isinstance(item.get("line_end"), int) else None,
                    recommendation=str(item.get("recommendation")) if item.get("recommendation") else None,
                )
            )
        return findings

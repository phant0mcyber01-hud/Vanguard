"""Semgrep SAST Adapter."""
import json
from pathlib import Path

from vanguard_cli.engine.base import ScannerAdapter
from vanguard_cli.engine.process import MalformedOutputError, ToolExecutionError, run_safe_process
from vanguard_cli.normalization.normalizer import RawFinding


class SemgrepAdapter(ScannerAdapter):
    name = "semgrep"
    binary = "semgrep"
    version_args = ["--version"]

    def __init__(self, config: str = "auto") -> None:
        self.config = config

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        argv = [
            self.binary,
            "scan",
            "--json",
            "--quiet",
            "--config",
            self.config,
            str(target_path),
        ]
        output = run_safe_process(argv, cwd=target_path, timeout_sec=timeout_sec)
        if output.returncode not in (0, 1):
            err = (output.stderr or output.stdout or "Semgrep exited with error").strip()
            raise ToolExecutionError(f"Semgrep failed (exit {output.returncode}): {err[:400]}")
        return self.parse_output(output.stdout, target_path)

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        if not raw_json.strip():
            return []
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise MalformedOutputError(f"Semgrep produced invalid JSON: {exc}") from exc

        if not isinstance(data, dict) or not isinstance(data.get("results", []), list):
            raise MalformedOutputError("Semgrep JSON missing 'results' list")

        findings: list[RawFinding] = []
        for item in data.get("results", []):
            if not isinstance(item, dict):
                continue
            extra = item.get("extra") or {}
            metadata = extra.get("metadata") or {}
            start = item.get("start") or {}
            end = item.get("end") or {}

            rule_id = str(item.get("check_id") or "semgrep-rule")
            message = str(extra.get("message") or rule_id)
            raw_sev = str(extra.get("severity") or "WARNING")
            impact = str(metadata.get("impact")) if metadata.get("impact") else None

            fix_text = extra.get("fix")
            refs = metadata.get("references") or []
            rec_parts: list[str] = []
            if fix_text:
                rec_parts.append(f"Suggested fix: {fix_text}")
            if isinstance(metadata.get("owasp"), list) and metadata["owasp"]:
                rec_parts.append(f"OWASP: {', '.join(str(x) for x in metadata['owasp'])}")
            if isinstance(refs, list) and refs:
                rec_parts.append(f"Reference: {refs[0]}")

            title_short = rule_id.split(".")[-1].replace("-", " ").replace("_", " ").strip().title()
            findings.append(
                RawFinding(
                    tool=self.name,
                    rule_id=rule_id,
                    title=title_short or message[:120],
                    description=message,
                    raw_severity=raw_sev,
                    file_path=str(item.get("path") or "unknown"),
                    line_start=start.get("line") if isinstance(start.get("line"), int) else None,
                    line_end=end.get("line") if isinstance(end.get("line"), int) else None,
                    recommendation=" | ".join(rec_parts) if rec_parts else None,
                    impact=impact,
                )
            )
        return findings

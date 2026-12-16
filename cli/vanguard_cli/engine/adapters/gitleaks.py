"""Gitleaks Secret Detection Adapter — strictly masks and strips all raw secret values."""
import json
import tempfile
from pathlib import Path

from vanguard_cli.engine.base import ScannerAdapter
from vanguard_cli.engine.process import MalformedOutputError, ToolExecutionError, run_safe_process
from vanguard_cli.normalization.normalizer import RawFinding


class GitleaksAdapter(ScannerAdapter):
    name = "gitleaks"
    binary = "gitleaks"
    version_args = ["version"]

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        tmp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                prefix="vanguard_gitleaks_", suffix=".json", delete=False
            ) as tmp:
                tmp_path = Path(tmp.name)

            argv = [
                self.binary,
                "detect",
                "--source",
                str(target_path),
                "--report-format",
                "json",
                "--report-path",
                str(tmp_path),
                "--redact",
            ]
            if not (target_path / ".git").exists():
                argv.append("--no-git")

            output = run_safe_process(argv, cwd=target_path, timeout_sec=timeout_sec)
            # Gitleaks returns exit code 0 (no leaks) or 1 (leaks detected); anything else is an error
            if output.returncode not in (0, 1):
                err = (output.stderr or output.stdout or "Gitleaks execution failed").strip()
                raise ToolExecutionError(f"Gitleaks failed (exit {output.returncode}): {err[:400]}")

            raw_json = tmp_path.read_text(encoding="utf-8") if tmp_path.exists() else "[]"
            return self.parse_output(raw_json, target_path)
        finally:
            if tmp_path is not None:
                try:
                    tmp_path.unlink(missing_ok=True)
                except OSError:
                    pass

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        if not raw_json.strip():
            return []
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise MalformedOutputError(f"Gitleaks produced invalid JSON: {exc}") from exc

        if data is None:
            return []
        if not isinstance(data, list):
            raise MalformedOutputError("Gitleaks output must be a JSON array")

        findings: list[RawFinding] = []
        for item in data:
            if not isinstance(item, dict):
                continue
            rule_id = str(item.get("RuleID") or "generic-secret")
            desc_raw = str(item.get("Description") or f"Potential hardcoded secret detected ({rule_id})")
            file_path = str(item.get("File") or "unknown")
            start_line = item.get("StartLine") if isinstance(item.get("StartLine"), int) else None
            end_line = item.get("EndLine") if isinstance(item.get("EndLine"), int) else start_line

            # Extract any secret/match values solely to ensure they are scrubbed from every output field
            secrets_to_mask: list[str] = []
            for key in ("Secret", "Match"):
                val = item.get(key)
                if isinstance(val, str) and val.strip():
                    secrets_to_mask.append(val)

            commit_ref = str(item.get("Commit") or "")[:12]
            safe_desc = (
                f"{desc_raw}. Secret material has been redacted locally before transmission."
                + (f" Detected in commit {commit_ref}." if commit_ref else "")
            )

            raw_sev = "CRITICAL" if any(
                kw in rule_id.lower() for kw in ("private-key", "aws", "stripe", "github", "jwt")
            ) else "HIGH"

            findings.append(
                RawFinding(
                    tool=self.name,
                    rule_id=rule_id,
                    title=f"Hardcoded Secret Detected ({rule_id})",
                    description=safe_desc,
                    raw_severity=raw_sev,
                    file_path=file_path,
                    line_start=start_line,
                    line_end=end_line,
                    recommendation="Revoke and rotate the exposed credential immediately, remove it from repository history, and store it in a secrets manager or environment variable.",
                    secrets_to_mask=secrets_to_mask,
                )
            )
        return findings

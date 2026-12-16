"""Trivy Dependency & Misconfiguration Adapter."""
import json
from pathlib import Path

from vanguard_cli.engine.base import ScannerAdapter
from vanguard_cli.engine.process import MalformedOutputError, ToolExecutionError, run_safe_process
from vanguard_cli.normalization.normalizer import RawFinding


class TrivyAdapter(ScannerAdapter):
    name = "trivy"
    binary = "trivy"
    version_args = ["--version"]

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        argv = [
            self.binary,
            "fs",
            "--format",
            "json",
            "--scanners",
            "vuln,misconfig",
            "--quiet",
            str(target_path),
        ]
        output = run_safe_process(argv, cwd=target_path, timeout_sec=timeout_sec)
        if output.returncode != 0:
            err = (output.stderr or output.stdout or "Trivy exited with error").strip()
            raise ToolExecutionError(f"Trivy failed (exit {output.returncode}): {err[:400]}")
        return self.parse_output(output.stdout, target_path)

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        if not raw_json.strip():
            return []
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise MalformedOutputError(f"Trivy produced invalid JSON: {exc}") from exc

        if not isinstance(data, dict):
            raise MalformedOutputError("Trivy output is not a JSON object")

        results = data.get("Results") or []
        if not isinstance(results, list):
            raise MalformedOutputError("Trivy JSON 'Results' is not a list")

        findings: list[RawFinding] = []
        for target_result in results:
            if not isinstance(target_result, dict):
                continue
            target_file = str(target_result.get("Target") or "unknown")

            for vuln in target_result.get("Vulnerabilities") or []:
                if not isinstance(vuln, dict):
                    continue
                vuln_id = str(vuln.get("VulnerabilityID") or "TRIVY-VULN")
                pkg = str(vuln.get("PkgName") or "package")
                installed = str(vuln.get("InstalledVersion") or "")
                fixed = str(vuln.get("FixedVersion") or "")
                title = str(vuln.get("Title") or f"{vuln_id} in {pkg}")
                desc = str(vuln.get("Description") or f"Vulnerable dependency {pkg} ({installed}).")
                recommendation = (
                    f"Upgrade {pkg} from {installed} to {fixed}."
                    if fixed
                    else f"Review dependency {pkg} ({installed}) and apply vendor mitigation."
                )
                findings.append(
                    RawFinding(
                        tool=self.name,
                        rule_id=vuln_id,
                        title=f"{pkg}: {title}",
                        description=desc,
                        raw_severity=str(vuln.get("Severity") or "UNKNOWN"),
                        file_path=target_file,
                        line_start=1,
                        line_end=1,
                        recommendation=recommendation,
                    )
                )

            for misconf in target_result.get("Misconfigurations") or []:
                if not isinstance(misconf, dict):
                    continue
                if str(misconf.get("Status") or "FAIL").upper() == "PASS":
                    continue
                rule_id = str(misconf.get("ID") or "TRIVY-MISCONFIG")
                cause = misconf.get("CauseMetadata") or {}
                start_line = cause.get("StartLine") if isinstance(cause.get("StartLine"), int) else 1
                end_line = cause.get("EndLine") if isinstance(cause.get("EndLine"), int) else start_line
                findings.append(
                    RawFinding(
                        tool=self.name,
                        rule_id=rule_id,
                        title=str(misconf.get("Title") or rule_id),
                        description=str(misconf.get("Description") or misconf.get("Message") or ""),
                        raw_severity=str(misconf.get("Severity") or "MEDIUM"),
                        file_path=target_file,
                        line_start=start_line,
                        line_end=end_line,
                        recommendation=str(misconf.get("Resolution")) if misconf.get("Resolution") else None,
                    )
                )
        return findings

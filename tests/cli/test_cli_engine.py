from pathlib import Path
from unittest.mock import patch

from vanguard_cli.engine.base import ScannerAdapter, ScannerRegistry
from vanguard_cli.engine.coordinator import ScannerEngine
from vanguard_cli.engine.process import (
    MalformedOutputError,
    ProcessOutput,
    ToolNotFoundError,
    run_safe_process,
)
from vanguard_cli.normalization.normalizer import RawFinding


class _SuccessAdapter(ScannerAdapter):
    def __init__(self, name: str, findings: list[RawFinding]):
        self.name = name
        self.binary = name
        self._findings = findings

    def check_available(self) -> bool:
        return True

    def get_version(self) -> str:
        return "1.0.0"

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        return self._findings

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        return self._findings


class _MissingAdapter(ScannerAdapter):
    def __init__(self, name: str):
        self.name = name
        self.binary = name

    def check_available(self) -> bool:
        return False

    def get_version(self) -> str | None:
        return None

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        raise ToolNotFoundError(f"Binary '{self.binary}' not installed")

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        return []


class _CrashingAdapter(ScannerAdapter):
    def __init__(self, name: str):
        self.name = name
        self.binary = name

    def check_available(self) -> bool:
        return True

    def get_version(self) -> str:
        return "0.1"

    def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
        raise MalformedOutputError("Corrupt scanner JSON output")

    def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
        return []


def test_engine_completed_when_all_analyzers_succeed(tmp_path: Path):
    reg = ScannerRegistry()
    reg.register(
        _SuccessAdapter(
            "semgrep",
            [
                RawFinding(
                    tool="semgrep",
                    rule_id="r1",
                    title="SQLi",
                    description="SQL injection",
                    raw_severity="ERROR",
                    file_path=str(tmp_path / "app.py"),
                    line_start=10,
                )
            ],
        )
    )
    reg.register(_SuccessAdapter("trivy", []))
    engine = ScannerEngine(registry=reg)
    result = engine.run_scan(tmp_path)

    assert result.status == "COMPLETED"
    assert len(result.findings) == 1
    assert result.findings[0].file_path == "app.py"
    assert result.findings[0].severity == "HIGH"


def test_engine_partial_when_one_analyzer_fails_or_is_missing(tmp_path: Path):
    reg = ScannerRegistry()
    reg.register(
        _SuccessAdapter(
            "semgrep",
            [
                RawFinding(
                    tool="semgrep",
                    rule_id="r2",
                    title="Hardcoded password",
                    description="Password assigned in code",
                    raw_severity="WARNING",
                    file_path="auth.py",
                    line_start=5,
                )
            ],
        )
    )
    reg.register(_MissingAdapter("trivy"))
    reg.register(_CrashingAdapter("gitleaks"))

    engine = ScannerEngine(registry=reg)
    result = engine.run_scan(tmp_path)

    assert result.status == "PARTIAL"
    assert len(result.findings) == 1
    statuses = {t.tool_name: t.status for t in result.tools}
    assert statuses == {"semgrep": "COMPLETED", "trivy": "FAILED", "gitleaks": "FAILED"}


def test_engine_failed_when_all_analyzers_fail(tmp_path: Path):
    reg = ScannerRegistry()
    reg.register(_MissingAdapter("semgrep"))
    reg.register(_MissingAdapter("trivy"))
    engine = ScannerEngine(registry=reg)
    result = engine.run_scan(tmp_path)
    assert result.status == "FAILED"
    assert result.findings == []


def test_safe_process_enforces_shell_false():
    with patch("vanguard_cli.engine.process.find_binary", return_value="/usr/bin/echo"), patch(
        "vanguard_cli.engine.process.subprocess.run"
    ) as mock_run:
        mock_run.return_value = ProcessOutput(returncode=0, stdout="ok", stderr="")
        out = run_safe_process(["echo", "hello; rm -rf /"])
        assert out.returncode == 0
        _, kwargs = mock_run.call_args
        assert kwargs["shell"] is False

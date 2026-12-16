import json
from pathlib import Path

import pytest

from vanguard_cli.engine.adapters import GitleaksAdapter, SemgrepAdapter, TrivyAdapter
from vanguard_cli.engine.base import ScannerAdapter, ScannerRegistry
from vanguard_cli.engine.process import MalformedOutputError
from vanguard_cli.normalization.normalizer import RawFinding, normalize_findings


def test_semgrep_adapter_parses_results():
    sample = json.dumps(
        {
            "version": "1.95.0",
            "results": [
                {
                    "check_id": "python.lang.security.audit.eval-detected",
                    "path": "app/service.py",
                    "start": {"line": 24},
                    "end": {"line": 24},
                    "extra": {
                        "severity": "ERROR",
                        "message": "Detected use of eval() with dynamic input.",
                        "fix": "Use ast.literal_eval() instead.",
                        "metadata": {
                            "impact": "HIGH",
                            "owasp": ["A03:2021 - Injection"],
                            "references": ["https://owasp.org/Top10/A03_2021-Injection/"],
                        },
                    },
                }
            ],
        }
    )
    adapter = SemgrepAdapter()
    raw = adapter.parse_output(sample, Path("."))
    assert len(raw) == 1
    assert raw[0].tool == "semgrep"
    assert raw[0].rule_id == "python.lang.security.audit.eval-detected"
    assert raw[0].raw_severity == "ERROR"
    assert raw[0].line_start == 24
    assert "ast.literal_eval" in (raw[0].recommendation or "")


def test_trivy_adapter_parses_vuln_and_misconfig():
    sample = json.dumps(
        {
            "Results": [
                {
                    "Target": "requirements.txt",
                    "Vulnerabilities": [
                        {
                            "VulnerabilityID": "CVE-2024-12345",
                            "PkgName": "urllib3",
                            "InstalledVersion": "1.26.4",
                            "FixedVersion": "2.2.2",
                            "Severity": "HIGH",
                            "Title": "Proxy credential leak",
                            "Description": "urllib3 leaks Proxy-Authorization header on redirect.",
                        }
                    ],
                },
                {
                    "Target": "Dockerfile",
                    "Misconfigurations": [
                        {
                            "ID": "DS002",
                            "Title": "Image user should not be root",
                            "Description": "Running containers as root increases blast radius.",
                            "Resolution": "Add USER nonroot to Dockerfile.",
                            "Severity": "MEDIUM",
                            "Status": "FAIL",
                            "CauseMetadata": {"StartLine": 1, "EndLine": 12},
                        },
                        {
                            "ID": "DS099",
                            "Title": "Passed check",
                            "Status": "PASS",
                            "Severity": "LOW",
                        },
                    ],
                },
            ]
        }
    )
    adapter = TrivyAdapter()
    raw = adapter.parse_output(sample, Path("."))
    assert len(raw) == 2
    assert raw[0].rule_id == "CVE-2024-12345"
    assert "Upgrade urllib3" in (raw[0].recommendation or "")
    assert raw[1].rule_id == "DS002"
    assert raw[1].file_path == "Dockerfile"


def test_gitleaks_adapter_never_exposes_raw_secret():
    raw_secret = "AKIA" + "IOSFODNN7EXAMPLE"
    sample = json.dumps(
        [
            {
                "RuleID": "aws-access-token",
                "Description": "Identified an AWS Access Key ID",
                "File": "config/prod.env",
                "StartLine": 4,
                "EndLine": 4,
                "Secret": raw_secret,
                "Match": f"AWS_ACCESS_KEY_ID={raw_secret}",
                "Commit": "abcdef1234567890",
            }
        ]
    )
    adapter = GitleaksAdapter()
    raw_findings = adapter.parse_output(sample, Path("."))
    normalized = normalize_findings(raw_findings, base_dir=Path("."))
    assert len(normalized) == 1
    serialized = json.dumps(normalized[0].to_api_dict())
    assert raw_secret not in serialized
    assert normalized[0].severity == "CRITICAL"
    assert normalized[0].tool == "gitleaks"


def test_adapters_reject_malformed_json():
    with pytest.raises(MalformedOutputError):
        SemgrepAdapter().parse_output("{broken json", Path("."))
    with pytest.raises(MalformedOutputError):
        TrivyAdapter().parse_output("not-json", Path("."))
    with pytest.raises(MalformedOutputError):
        GitleaksAdapter().parse_output('{"not": "an array"}', Path("."))


def test_scanner_registry_supports_custom_adapter():
    class BanditAdapter(ScannerAdapter):
        name = "bandit"
        binary = "bandit"

        def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
            return []

        def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
            return []

    reg = ScannerRegistry()
    reg.register(BanditAdapter())
    assert "bandit" in reg.names()
    assert isinstance(reg.get("bandit"), BanditAdapter)

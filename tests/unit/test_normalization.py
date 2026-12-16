from pathlib import Path

import pytest

from vanguard_cli.normalization.fingerprint import compute_fingerprint, normalize_path
from vanguard_cli.normalization.masker import mask_text, mask_value
from vanguard_cli.normalization.normalizer import RawFinding, normalize_finding, normalize_findings
from vanguard_cli.normalization.severity import normalize_severity


def test_severity_normalization_preserves_raw():
    assert normalize_severity("ERROR", tool="semgrep") == "HIGH"
    assert normalize_severity("WARNING", tool="semgrep") == "MEDIUM"
    assert normalize_severity("CRITICAL", tool="trivy") == "CRITICAL"
    assert normalize_severity("MODERATE", tool="trivy") == "MEDIUM"
    assert normalize_severity("INFO", tool="semgrep") == "INFO"
    assert normalize_severity("weird-level", tool="semgrep") == "UNKNOWN"
    assert normalize_severity(None, tool="gitleaks") == "HIGH"


def test_masker_redacts_common_secret_formats():
    aws_key = "AKIA" + "IOSFODNN7EXAMPLE"
    gh_tok = "ghp_" + "A1B2C3D4E5F6G7H8I9J0K1L2M3"
    db_url = "postgresql://admin:SuperSecretPass99@db.internal:5432/prod"
    pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA12345\n-----END RSA PRIVATE KEY-----"

    text = f"Found {aws_key}, {gh_tok}, {db_url}, and {pem}"
    masked = mask_text(text)

    assert aws_key not in masked
    assert gh_tok not in masked
    assert "SuperSecretPass99" not in masked
    assert "MIIEowIBAAKCAQEA12345" not in masked
    assert "[REDACTED_AWS_KEY]" in masked
    assert "[REDACTED_GITHUB_TOKEN]" in masked
    assert "[REDACTED_PASSWORD]" in masked
    assert "[REDACTED_PRIVATE_KEY]" in masked


def test_mask_value_short_and_long():
    assert mask_value("short") == "[REDACTED_SECRET]"
    redacted = mask_value("my_super_long_secret_value_123")
    assert "super_long_secret" not in redacted
    assert "[REDACTED]" in redacted


def test_fingerprint_is_deterministic_and_secret_free():
    fp1 = compute_fingerprint("semgrep", "python.sql.injection", "./src\\db\\query.py", 42, "SQL Injection")
    fp2 = compute_fingerprint("SEMGREP", "PYTHON.SQL.INJECTION", "src/db/query.py", 42, "SQL Injection")
    fp3 = compute_fingerprint("semgrep", "python.sql.injection", "src/db/query.py", 43, "SQL Injection")

    assert fp1 == fp2
    assert len(fp1) == 64
    assert fp1 != fp3

    # Secrets in title are masked before hashing, so rotating secret value keeps fingerprint stable
    fp_secret_a = compute_fingerprint("gitleaks", "aws-key", "config.py", 10, "Key AKIAIOSFODNN7EXAMPLE")
    fp_secret_b = compute_fingerprint("gitleaks", "aws-key", "config.py", 10, "Key AKIA1111222233334444")
    assert fp_secret_a == fp_secret_b


def test_normalize_findings_deduplicates_and_masks():
    secret = "sk-live-9876543210abcdef1234567890"
    raw = RawFinding(
        tool="gitleaks",
        rule_id="openai-key",
        title=f"Leaked token {secret}",
        description=f"Hardcoded token {secret} in settings",
        raw_severity="CRITICAL",
        file_path="./backend\\settings.py",
        line_start=15,
        line_end=15,
        secrets_to_mask=[secret],
    )
    results = normalize_findings([raw, raw], base_dir=Path("."))
    assert len(results) == 1
    nf = results[0]
    assert secret not in nf.title
    assert secret not in nf.description
    assert nf.file_path == "backend/settings.py"
    assert nf.severity == "CRITICAL"
    assert nf.raw_severity == "CRITICAL"
    assert normalize_path("./a\\b\\c.py") == "a/b/c.py"

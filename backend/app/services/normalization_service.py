"""Defense-in-depth Normalization, Severity Mapping, Fingerprinting, and Secret Masking."""
import hashlib
import re

from app.models.enums import Severity

SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"), "[REDACTED_PRIVATE_KEY]"),
    (re.compile(r"\b(AKIA|ASIA)[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bglpat-[A-Za-z0-9\-_]{20,}\b"), "[REDACTED_GITLAB_TOKEN]"),
    (re.compile(r"\bsk-(?:live|test|proj)?[A-Za-z0-9\-_]{20,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{10,}\b"), "[REDACTED_SLACK_TOKEN]"),
    (re.compile(r"\beyJ[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}\b"), "[REDACTED_JWT]"),
    (re.compile(r"\bvg_cli_[A-Za-z0-9\-_]{16,}\b"), "[REDACTED_VANGUARD_TOKEN]"),
    (
        re.compile(r"((?:postgres|postgresql|mysql|mongodb|redis)://[^:\s/]+:)([^@\s/]+)(@)", re.IGNORECASE),
        r"\1[REDACTED_PASSWORD]\3",
    ),
    (
        re.compile(
            r"((?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|password|passwd|pwd)\s*[:=]\s*[\"']?)([A-Za-z0-9\-_/.+=]{8,})([\"']?)",
            re.IGNORECASE,
        ),
        r"\1[REDACTED_SECRET]\3",
    ),
]

SEVERITY_MAP: dict[str, Severity] = {
    "CRITICAL": Severity.CRITICAL,
    "CRIT": Severity.CRITICAL,
    "BLOC": Severity.CRITICAL,
    "HIGH": Severity.HIGH,
    "ERROR": Severity.HIGH,
    "ERR": Severity.HIGH,
    "MEDIUM": Severity.MEDIUM,
    "MODERATE": Severity.MEDIUM,
    "WARNING": Severity.MEDIUM,
    "WARN": Severity.MEDIUM,
    "LOW": Severity.LOW,
    "MINOR": Severity.LOW,
    "INFO": Severity.INFO,
    "INFORMATIONAL": Severity.INFO,
    "NOTE": Severity.INFO,
    "UNKNOWN": Severity.UNKNOWN,
}


def mask_secrets(text: str | None) -> str:
    if not text:
        return ""
    masked = text
    for pattern, replacement in SECRET_PATTERNS:
        masked = pattern.sub(replacement, masked)
    return masked


def normalize_severity(raw_severity: str | None, tool: str = "") -> Severity:
    if not raw_severity:
        return Severity.HIGH if tool.lower() == "gitleaks" else Severity.UNKNOWN
    key = raw_severity.strip().upper()
    if key in SEVERITY_MAP:
        return SEVERITY_MAP[key]
    return Severity.UNKNOWN


def normalize_file_path(file_path: str) -> str:
    cleaned = file_path.strip().replace("\\", "/")
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    return cleaned.lstrip("/") or cleaned


def compute_fingerprint(
    tool: str,
    rule_id: str,
    file_path: str,
    line_start: int | None,
    title: str = "",
) -> str:
    """Compute a stable SHA-256 fingerprint using normalized identifying fields (never secrets)."""
    norm_tool = tool.strip().lower()
    norm_rule = rule_id.strip().lower()
    norm_path = normalize_file_path(file_path)
    line_part = str(line_start if line_start is not None else 0)
    safe_title = mask_secrets(title).strip().lower()[:120]
    canonical = f"v1|{norm_tool}|{norm_rule}|{norm_path}|{line_part}|{safe_title}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

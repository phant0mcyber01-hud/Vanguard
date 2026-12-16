"""Local Secret Masking Engine — prevents raw secrets from ever leaving the developer machine."""
import re

SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
        "[REDACTED_PRIVATE_KEY]",
    ),
    (re.compile(r"\b(AKIA|ASIA)[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bglpat-[A-Za-z0-9\-_]{20,}\b"), "[REDACTED_GITLAB_TOKEN]"),
    (re.compile(r"\bsk-(?:live|test|proj)?[A-Za-z0-9\-_]{20,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{10,}\b"), "[REDACTED_SLACK_TOKEN]"),
    (re.compile(r"\beyJ[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]{10,}\b"), "[REDACTED_JWT]"),
    (re.compile(r"\bvg_cli_[A-Za-z0-9\-_]{16,}\b"), "[REDACTED_VANGUARD_TOKEN]"),
    (
        re.compile(
            r"((?:postgres|postgresql|mysql|mongodb|redis)://[^:\s/]+:)([^@\s/]+)(@)",
            re.IGNORECASE,
        ),
        r"\1[REDACTED_PASSWORD]\3",
    ),
    (
        re.compile(
            r"((?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|pwd)\s*[:=]\s*[\"']?)([A-Za-z0-9\-_/.+=]{8,})([\"']?)",
            re.IGNORECASE,
        ),
        r"\1[REDACTED_SECRET]\3",
    ),
]


def mask_value(secret: str) -> str:
    """Return a non-recoverable redacted placeholder for an explicit secret string."""
    if not secret:
        return "[REDACTED_SECRET]"
    if len(secret) <= 8:
        return "[REDACTED_SECRET]"
    return f"{secret[:3]}***[REDACTED]***{secret[-2:]}"


def mask_text(text: str | None, known_secrets: list[str] | None = None) -> str:
    """Mask both known explicit secrets and regex-detected sensitive patterns."""
    if not text:
        return ""
    masked = text
    if known_secrets:
        for secret in known_secrets:
            if secret and len(secret) >= 4:
                masked = masked.replace(secret, "[REDACTED_SECRET]")
    for pattern, replacement in SECRET_PATTERNS:
        masked = pattern.sub(replacement, masked)
    return masked

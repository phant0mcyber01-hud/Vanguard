"""Severity normalization mapping preserving original raw severities."""

VALID_SEVERITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO", "UNKNOWN")

_SEVERITY_TABLE: dict[str, str] = {
    "CRITICAL": "CRITICAL",
    "CRIT": "CRITICAL",
    "BLOCKER": "CRITICAL",
    "HIGH": "HIGH",
    "ERROR": "HIGH",
    "ERR": "HIGH",
    "MEDIUM": "MEDIUM",
    "MODERATE": "MEDIUM",
    "WARNING": "MEDIUM",
    "WARN": "MEDIUM",
    "LOW": "LOW",
    "MINOR": "LOW",
    "INFO": "INFO",
    "INFORMATIONAL": "INFO",
    "NOTE": "INFO",
    "UNKNOWN": "UNKNOWN",
}


def normalize_severity(raw_severity: str | None, tool: str = "", impact: str | None = None) -> str:
    tool_l = tool.strip().lower()
    if tool_l == "gitleaks":
        if raw_severity and raw_severity.strip().upper() in _SEVERITY_TABLE:
            return _SEVERITY_TABLE[raw_severity.strip().upper()]
        return "HIGH"

    if impact and impact.strip().upper() == "CRITICAL":
        return "CRITICAL"

    if not raw_severity:
        return "UNKNOWN"

    key = raw_severity.strip().upper()
    if tool_l == "semgrep" and key == "ERROR" and impact and impact.strip().upper() == "HIGH":
        return "HIGH"

    return _SEVERITY_TABLE.get(key, "UNKNOWN")

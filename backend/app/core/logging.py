import json
import logging
import re
from datetime import datetime, timezone

SENSITIVE_PATTERNS = [
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
    re.compile(r"(vg_cli_)[A-Za-z0-9\-_]{10,}"),
    re.compile(r"(password[\"']?\s*[:=]\s*[\"']?)([^\"'\s,}]+)", re.IGNORECASE),
    re.compile(r"(AKIA[0-9A-Z]{4})[0-9A-Z]{12}"),
    re.compile(r"(gh[pousr]_[A-Za-z0-9]{4})[A-Za-z0-9]{20,}"),
    re.compile(r"(sk-[A-Za-z0-9]{4})[A-Za-z0-9]{16,}"),
]


def redact_log_message(message: str) -> str:
    redacted = message
    for idx, pattern in enumerate(SENSITIVE_PATTERNS):
        if idx == 2:
            redacted = pattern.sub(r"\1[REDACTED]", redacted)
        else:
            redacted = pattern.sub(r"\1[REDACTED]", redacted)
    return redacted


class RedactingJsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        raw_message = record.getMessage()
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_log_message(raw_message),
        }
        if record.exc_info:
            entry["exception"] = redact_log_message(self.formatException(record.exc_info))
        return json.dumps(entry, ensure_ascii=False)


def configure_logging(debug: bool = False) -> None:
    root = logging.getLogger()
    root.setLevel(logging.DEBUG if debug else logging.INFO)
    handler = logging.StreamHandler()
    handler.setFormatter(RedactingJsonFormatter())
    root.handlers = [handler]

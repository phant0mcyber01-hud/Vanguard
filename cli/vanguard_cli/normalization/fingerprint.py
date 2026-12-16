"""Deterministic fingerprint generation without secret material."""
import hashlib
from pathlib import Path

from vanguard_cli.normalization.masker import mask_text


def normalize_path(file_path: str, base_dir: Path | None = None) -> str:
    raw = file_path.strip()
    if base_dir is not None:
        try:
            rel = Path(raw).resolve().relative_to(base_dir.resolve())
            raw = rel.as_posix()
        except Exception:
            pass
    cleaned = raw.replace("\\", "/")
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
    norm_tool = tool.strip().lower()
    norm_rule = rule_id.strip().lower()
    norm_path = normalize_path(file_path)
    line_part = str(line_start if line_start is not None else 0)
    safe_title = mask_text(title).strip().lower()[:120]
    canonical = f"v1|{norm_tool}|{norm_rule}|{norm_path}|{line_part}|{safe_title}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

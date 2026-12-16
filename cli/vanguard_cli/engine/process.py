"""Safe subprocess runner without shell interpretation."""
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

SENSITIVE_ENV_PREFIXES = ("VANGUARD_", "REPOGUARD_", "AWS_SECRET", "GITHUB_TOKEN", "OPENAI_API_KEY")


@dataclass
class ProcessOutput:
    returncode: int
    stdout: str
    stderr: str


class ToolNotFoundError(RuntimeError):
    pass


class ToolTimeoutError(RuntimeError):
    pass


class ToolExecutionError(RuntimeError):
    pass


class MalformedOutputError(RuntimeError):
    pass


def _sanitized_env() -> dict[str, str]:
    clean: dict[str, str] = {}
    for k, v in os.environ.items():
        upper_k = k.upper()
        if any(upper_k.startswith(prefix) for prefix in SENSITIVE_ENV_PREFIXES):
            continue
        clean[k] = v
    return clean


def find_binary(binary_name: str) -> str | None:
    return shutil.which(binary_name)


def run_safe_process(
    argv: list[str],
    cwd: Path | None = None,
    timeout_sec: int = 180,
) -> ProcessOutput:
    """Execute an external tool safely with explicit argv list and shell=False."""
    if not argv or not argv[0]:
        raise ToolExecutionError("Empty command vector")

    binary_path = find_binary(argv[0])
    if not binary_path:
        raise ToolNotFoundError(f"Tool binary '{argv[0]}' not found in PATH")

    resolved_argv = [binary_path, *argv[1:]]
    try:
        completed = subprocess.run(
            resolved_argv,
            cwd=str(cwd) if cwd else None,
            env=_sanitized_env(),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            shell=False,
            timeout=timeout_sec,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ToolTimeoutError(f"Tool '{argv[0]}' timed out after {timeout_sec}s") from exc
    except OSError as exc:
        raise ToolExecutionError(f"Failed to start '{argv[0]}': {exc}") from exc

    return ProcessOutput(
        returncode=completed.returncode,
        stdout=completed.stdout,
        stderr=completed.stderr,
    )

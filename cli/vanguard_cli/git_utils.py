"""Safe Git metadata extraction without shell execution."""
from dataclasses import dataclass
from pathlib import Path

from vanguard_cli.engine.process import run_safe_process


@dataclass
class GitMetadata:
    repository_name: str
    branch: str | None = None
    commit_hash: str | None = None


def detect_git_metadata(target_path: Path) -> GitMetadata:
    repo_name = target_path.resolve().name
    branch: str | None = None
    commit_hash: str | None = None

    if not (target_path / ".git").exists():
        return GitMetadata(repository_name=repo_name)

    try:
        br = run_safe_process(["git", "-C", str(target_path), "rev-parse", "--abbrev-ref", "HEAD"], timeout_sec=5)
        if br.returncode == 0 and br.stdout.strip():
            branch = br.stdout.strip()[:120]
    except Exception:
        pass

    try:
        cm = run_safe_process(["git", "-C", str(target_path), "rev-parse", "HEAD"], timeout_sec=5)
        if cm.returncode == 0 and cm.stdout.strip():
            commit_hash = cm.stdout.strip()[:64]
    except Exception:
        pass

    try:
        rm = run_safe_process(["git", "-C", str(target_path), "remote", "get-url", "origin"], timeout_sec=5)
        if rm.returncode == 0 and rm.stdout.strip():
            url = rm.stdout.strip().rstrip("/")
            tail = url.split("/")[-1]
            if tail.endswith(".git"):
                tail = tail[:-4]
            if tail:
                repo_name = tail
    except Exception:
        pass

    return GitMetadata(repository_name=repo_name, branch=branch, commit_hash=commit_hash)

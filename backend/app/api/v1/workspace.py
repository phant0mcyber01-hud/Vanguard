"""Desktop Local Workspace Explorer, GitHub/Git Repository Auditor, and Live Code Sandbox API."""
import base64
import ipaddress
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.core.responses import ok
from app.models.enums import ToolStatus
from app.models.project import Project
from app.schemas.project import ProjectCreateRequest
from app.schemas.scan import (
    NormalizedFindingInput,
    ScanCreateRequest,
    ScanResultsSubmitRequest,
    ScanToolResultInput,
)
from app.services.auth_service import AuthContext, require_scope
from app.services.deep_analyzer import (
    IGNORED_DIRS,
    TEXT_EXTENSIONS,
    analyze_content_buffer,
    compute_security_posture,
    scan_local_directory,
)
from app.services.normalization_service import mask_secrets
from app.services.project_service import create_project
from app.services.scan_service import create_scan, submit_scan_results

router = APIRouter(prefix="/workspace", tags=["desktop-workspace"])

def _resolve_repo_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path.home()
    resolved = Path(__file__).resolve()
    return resolved.parents[4] if len(resolved.parents) > 4 else resolved.parent


REPO_ROOT = _resolve_repo_root()
VANGUARD_HOME = Path.home() / ".vanguard"
CLONED_REPOS_DIR = VANGUARD_HOME / "repos"
EMPTY_HOOKS_DIR = VANGUARD_HOME / "empty-hooks"
_SAFE_SLUG_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_SHORTHAND_RE = re.compile(r"^([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)$")


def _remove_readonly(func, path, _excinfo):
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except OSError:
        pass


def _normalize_git_target(raw_url: str, explicit_branch: str | None) -> tuple[str, str, str, str, str | None]:
    """Validate and normalize a GitHub/GitLab/Bitbucket/HTTPS Git URL safely (SSRF & option-injection safe)."""
    cleaned = raw_url.strip()
    if not cleaned or cleaned.startswith("-"):
        raise BadRequestError("Invalid repository URL")

    shorthand = _SHORTHAND_RE.match(cleaned)
    if shorthand:
        cleaned = f"https://github.com/{shorthand.group(1)}/{shorthand.group(2)}.git"

    parsed = urlparse(cleaned)
    if parsed.scheme != "https":
        raise BadRequestError("Only HTTPS Git repository URLs are supported (e.g. https://github.com/owner/repo)")
    if parsed.username or parsed.password:
        raise BadRequestError("Do not embed credentials in the URL; use the access token field instead")

    host = (parsed.hostname or "").lower().strip()
    if not host or host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"} or host.endswith(".local"):
        raise BadRequestError("Local or internal hosts are not allowed for remote Git cloning")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise BadRequestError("Private IP addresses are not allowed for remote Git cloning")
    except ValueError:
        pass

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2:
        raise BadRequestError("Repository URL must include owner and repository name (e.g. https://github.com/owner/repo)")

    owner = parts[0]
    repo = parts[1][:-4] if parts[1].endswith(".git") else parts[1]
    inferred_branch = explicit_branch.strip() if explicit_branch and explicit_branch.strip() else None

    # Support pasting browser URLs like https://github.com/owner/repo/tree/develop
    if len(parts) >= 4 and parts[2] == "tree" and not inferred_branch:
        inferred_branch = parts[3]

    if not (_SAFE_SLUG_RE.match(owner) and _SAFE_SLUG_RE.match(repo)):
        raise BadRequestError("Repository owner or name contains unsupported characters")
    if inferred_branch and (inferred_branch.startswith("-") or not re.match(r"^[A-Za-z0-9._/-]+$", inferred_branch)):
        raise BadRequestError("Invalid branch or tag name")

    port_suffix = f":{parsed.port}" if parsed.port and parsed.port != 443 else ""
    clone_url = f"https://{host}{port_suffix}/{owner}/{repo}.git"
    display_repo = f"{host}/{owner}/{repo}"
    safe_folder_name = f"{host}__{owner}__{repo}".replace(":", "_")
    return clone_url, display_repo, repo, safe_folder_name, inferred_branch


def _require_local_workspace_enabled() -> None:
    if not get_settings().ALLOW_LOCAL_WORKSPACE:
        raise ForbiddenError("Local desktop workspace access is disabled on this server", code="WORKSPACE_DISABLED")


def _detect_git_info(folder: Path) -> tuple[str | None, str | None]:
    if not (folder / ".git").exists():
        return None, None
    branch = None
    commit = None
    try:
        b = subprocess.run(
            ["git", "-C", str(folder), "rev-parse", "--abbrev-ref", "HEAD"],
            capture_output=True,
            text=True,
            shell=False,
            timeout=3,
            check=False,
        )
        if b.returncode == 0 and b.stdout.strip():
            branch = b.stdout.strip()[:120]
        c = subprocess.run(
            ["git", "-C", str(folder), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            shell=False,
            timeout=3,
            check=False,
        )
        if c.returncode == 0 and c.stdout.strip():
            commit = c.stdout.strip()[:64]
    except Exception:
        pass
    return branch, commit


class LocalScanRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=1024)
    project_name: str | None = Field(default=None, max_length=160)


class GitScanRequest(BaseModel):
    repo_url: str = Field(..., min_length=3, max_length=512)
    branch: str | None = Field(default=None, max_length=120)
    access_token: str | None = Field(default=None, max_length=512)
    project_name: str | None = Field(default=None, max_length=160)


class InstantAuditRequest(BaseModel):
    filename: str = Field(default="app.py", min_length=1, max_length=255)
    content: str = Field(..., max_length=250_000)


class ApplyPatchRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    file_path: str = Field(..., min_length=1, max_length=1024)
    line_number: int = Field(..., ge=1)
    replacement: str = Field(..., min_length=1, max_length=2000)


class SaveFileRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    file_path: str = Field(..., min_length=1, max_length=1024)
    content: str = Field(..., max_length=2_000_000)


class CreateEntryRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    relative_path: str = Field(..., min_length=1, max_length=512)
    is_dir: bool = False
    content: str = Field(default="", max_length=250_000)


class RenameEntryRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    old_path: str = Field(..., min_length=1, max_length=512)
    new_path: str = Field(..., min_length=1, max_length=512)


class SearchWorkspaceRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    query: str = Field(..., min_length=1, max_length=200)
    case_sensitive: bool = False
    max_results: int = Field(default=120, ge=1, le=300)


def _resolve_inside_root(root_path: str, target_path: str) -> tuple[Path, Path]:
    root = Path(root_path).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise NotFoundError(f"Workspace directory not found: {root}")
    candidate = (
        (root / target_path).resolve()
        if not Path(target_path).is_absolute()
        else Path(target_path).resolve()
    )
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ForbiddenError("File path escapes workspace root", code="PATH_TRAVERSAL_BLOCKED") from exc
    return root, candidate


@router.get("/presets")
def get_workspace_presets(auth: AuthContext = Depends(get_auth_context)):
    """Return real local repositories and previously cloned Git repositories for quick selection."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    presets: list[dict[str, str]] = []

    try:
        if CLONED_REPOS_DIR.is_dir():
            for cloned in sorted(CLONED_REPOS_DIR.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
                if cloned.is_dir():
                    parts = cloned.name.split("__")
                    label = f"{parts[1]}/{parts[2]}" if len(parts) >= 3 else cloned.name
                    presets.append(
                        {
                            "label": label,
                            "path": str(cloned),
                            "kind": "git-repo",
                        }
                    )
                if len(presets) >= 5:
                    break
    except OSError:
        pass

    if not getattr(sys, "frozen", False):
        try:
            parent = REPO_ROOT.parent
            if parent.is_dir():
                for child in sorted(parent.iterdir()):
                    if (
                        child.is_dir()
                        and not child.name.startswith(".")
                        and "demo" not in child.name.lower()
                    ):
                        presets.append(
                            {
                                "label": child.name,
                                "path": str(child),
                                "kind": "local-repo",
                            }
                        )
                    if len(presets) >= 9:
                        break
        except OSError:
            pass

    default_root = presets[0]["path"] if presets else str(Path.home())
    return ok({"default_root": default_root, "presets": presets})


@router.get("/browse")
def browse_local_filesystem(
    path: str | None = Query(default=None, max_length=1024),
    auth: AuthContext = Depends(get_auth_context),
):
    """Browse directories and scannable source files for the Desktop Workbench file explorer."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    target = Path(path).expanduser().resolve() if path else REPO_ROOT
    if not target.exists() or not target.is_dir():
        raise NotFoundError(f"Directory not found: {target}")

    entries = []
    try:
        for item in sorted(target.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
            if item.name in IGNORED_DIRS:
                continue
            is_dir = item.is_dir()
            is_docker = item.name.lower() == "dockerfile"
            if not is_dir and not is_docker and item.suffix.lower() not in TEXT_EXTENSIONS:
                continue
            size = 0
            if not is_dir:
                try:
                    size = item.stat().st_size
                except OSError:
                    size = 0
            entries.append(
                {
                    "name": item.name,
                    "path": str(item),
                    "is_dir": is_dir,
                    "size": size,
                    "is_git_repo": is_dir and (item / ".git").exists(),
                }
            )
            if len(entries) >= 200:
                break
    except PermissionError as exc:
        raise ForbiddenError(f"Permission denied accessing {target}") from exc

    parent_path = str(target.parent) if target.parent != target else None
    return ok(
        {
            "current_path": str(target),
            "parent_path": parent_path,
            "entries": entries,
        }
    )


@router.get("/file")
def read_masked_workspace_file(
    root_path: str = Query(..., max_length=1024),
    file_path: str = Query(..., max_length=1024),
    raw: bool = Query(default=False),
    auth: AuthContext = Depends(get_auth_context),
):
    """Read a source file for the Desktop IDE Code Inspector (masked by default; raw=true enables local editing)."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    root, candidate = _resolve_inside_root(root_path, file_path)

    if not candidate.exists() or not candidate.is_file():
        raise NotFoundError(f"File not found: {file_path}")
    if candidate.stat().st_size > 2_000_000:
        raise BadRequestError("File exceeds 2 MB editor limit")

    raw_text = candidate.read_text(encoding="utf-8", errors="replace")
    masked_lines = [mask_secrets(line) for line in raw_text.splitlines()]
    rel = candidate.relative_to(root).as_posix()

    # Also run instant live analysis on this file so inline IDE squiggles are always exact
    live_findings, _, ast_nodes = analyze_content_buffer(rel, raw_text)
    score, grade = compute_security_posture(live_findings)

    payload: dict = {
        "file_path": rel,
        "total_lines": len(masked_lines),
        "ast_nodes": ast_nodes,
        "lines": masked_lines,
        "findings": [f.to_dict() for f in live_findings],
        "security_score": score,
        "grade": grade,
    }
    if raw:
        payload["content"] = raw_text
    return ok(payload)


@router.put("/file")
def save_workspace_file(
    payload: SaveFileRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Save edited file content directly inside the local workspace and run instant live security re-audit."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    root, candidate = _resolve_inside_root(payload.root_path, payload.file_path)
    if candidate == root:
        raise BadRequestError("Cannot overwrite workspace root directory")
    if candidate.exists() and candidate.is_dir():
        raise BadRequestError("Target path is a directory")

    candidate.parent.mkdir(parents=True, exist_ok=True)
    # Normalize line endings cleanly only if writing UTF-8
    candidate.write_text(payload.content, encoding="utf-8", newline="")

    rel = candidate.relative_to(root).as_posix()
    masked_lines = [mask_secrets(line) for line in payload.content.splitlines()]
    live_findings, _, ast_nodes = analyze_content_buffer(rel, payload.content)
    score, grade = compute_security_posture(live_findings)

    return ok(
        {
            "file_path": rel,
            "total_lines": len(masked_lines),
            "ast_nodes": ast_nodes,
            "lines": masked_lines,
            "content": payload.content,
            "findings": [f.to_dict() for f in live_findings],
            "security_score": score,
            "grade": grade,
            "saved": True,
        }
    )


@router.post("/entry")
def create_workspace_entry(
    payload: CreateEntryRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Create a new file or folder safely inside the local workspace."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    rel_clean = payload.relative_path.strip().lstrip("/\\")
    if not rel_clean:
        raise BadRequestError("Path cannot be empty")
    root, candidate = _resolve_inside_root(payload.root_path, rel_clean)
    if candidate == root:
        raise BadRequestError("Invalid target path")
    if candidate.exists():
        raise BadRequestError(f"Already exists: {rel_clean}")

    if payload.is_dir:
        candidate.mkdir(parents=True, exist_ok=False)
    else:
        candidate.parent.mkdir(parents=True, exist_ok=True)
        candidate.write_text(payload.content, encoding="utf-8")

    return ok(
        {
            "name": candidate.name,
            "path": str(candidate),
            "relative_path": candidate.relative_to(root).as_posix(),
            "is_dir": payload.is_dir,
        }
    )


@router.post("/entry/rename")
def rename_workspace_entry(
    payload: RenameEntryRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Rename or move a file or folder safely inside the local workspace."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    root, old_target = _resolve_inside_root(payload.root_path, payload.old_path.strip())
    _, new_target = _resolve_inside_root(payload.root_path, payload.new_path.strip().lstrip("/\\"))
    if old_target == root or new_target == root:
        raise BadRequestError("Cannot rename workspace root directory")
    if not old_target.exists():
        raise NotFoundError(f"Path not found: {payload.old_path}")
    if new_target.exists():
        raise BadRequestError(f"Target already exists: {payload.new_path}")

    new_target.parent.mkdir(parents=True, exist_ok=True)
    old_target.rename(new_target)

    return ok(
        {
            "old_path": old_target.relative_to(root).as_posix(),
            "new_path": new_target.relative_to(root).as_posix(),
            "name": new_target.name,
        }
    )


@router.delete("/entry")
def delete_workspace_entry(
    root_path: str = Query(..., max_length=1024),
    relative_path: str = Query(..., max_length=512),
    auth: AuthContext = Depends(get_auth_context),
):
    """Delete a file or directory safely inside the local workspace."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    root, target = _resolve_inside_root(root_path, relative_path.strip())
    if target == root:
        raise BadRequestError("Refusing to delete workspace root directory")
    if not target.exists():
        raise NotFoundError(f"Path not found: {relative_path}")

    rel = target.relative_to(root).as_posix()
    if target.is_dir():
        shutil.rmtree(target, onerror=_remove_readonly)
    else:
        target.unlink()

    return ok({"deleted": True, "relative_path": rel})


@router.post("/search")
def search_workspace_files(
    payload: SearchWorkspaceRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Fast project-wide text search across workspace source files (skips ignored dirs & binaries)."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    root = Path(payload.root_path).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise NotFoundError(f"Directory not found: {root}")

    needle = payload.query if payload.case_sensitive else payload.query.lower()
    matches: list[dict] = []
    files_searched = 0

    for current_dir, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if d not in IGNORED_DIRS]
        for fname in sorted(filenames):
            fpath = Path(current_dir) / fname
            is_docker = fname.lower() == "dockerfile"
            if not is_docker and fpath.suffix.lower() not in TEXT_EXTENSIONS:
                continue
            try:
                if fpath.stat().st_size > 1_000_000:
                    continue
                text = fpath.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue

            files_searched += 1
            rel = fpath.relative_to(root).as_posix()
            for lineno, line in enumerate(text.splitlines(), start=1):
                hay = line if payload.case_sensitive else line.lower()
                col = hay.find(needle)
                if col != -1:
                    matches.append(
                        {
                            "file_path": rel,
                            "line": lineno,
                            "column": col + 1,
                            "preview": mask_secrets(line.strip())[:180],
                        }
                    )
                    if len(matches) >= payload.max_results:
                        return ok(
                            {
                                "query": payload.query,
                                "matches": matches,
                                "files_searched": files_searched,
                                "truncated": True,
                            }
                        )

    return ok(
        {
            "query": payload.query,
            "matches": matches,
            "files_searched": files_searched,
            "truncated": False,
        }
    )


def _execute_and_persist_folder_scan(
    db: Session,
    auth: AuthContext,
    folder: Path,
    desired_name: str,
    repository_label: str,
    description_label: str,
    repo_url: str | None = None,
) -> dict:
    deep_report = scan_local_directory(folder)
    branch, commit_hash = _detect_git_info(folder)

    existing_proj = db.scalar(
        select(Project).where(
            Project.user_id == auth.user.id,
            Project.name == desired_name,
        )
    )
    if existing_proj:
        project_id = existing_proj.id
        existing_proj.description = description_label
        existing_proj.repository_name = repository_label
        if branch:
            existing_proj.branch = branch
        if commit_hash:
            existing_proj.commit_hash = commit_hash
        db.commit()
    else:
        created_proj = create_project(
            db,
            auth.user,
            ProjectCreateRequest(
                name=desired_name,
                description=description_label,
                repository_name=repository_label,
                branch=branch or "local",
                commit_hash=commit_hash,
            ),
        )
        project_id = created_proj.id

    scan_created = create_scan(
        db,
        auth.user,
        project_id,
        ScanCreateRequest(commit_hash=commit_hash, branch=branch or "local"),
    )

    tools_input = [
        ScanToolResultInput(
            tool_name=t_name,
            tool_version=meta["version"],
            status=ToolStatus.COMPLETED,
            duration_ms=meta["duration_ms"],
            findings_count=meta["findings_count"],
        )
        for t_name, meta in deep_report.tool_metrics.items()
    ]

    findings_input = [
        NormalizedFindingInput(
            fingerprint=rf.fingerprint,
            tool=rf.tool,
            rule_id=rf.rule_id,
            title=rf.title,
            description=f"[{rf.cwe}{f' · {rf.owasp}' if rf.owasp else ''} · {rf.category}] {rf.description}"
            + (f"\nСценарий атаки: {rf.attack_scenario}" if rf.attack_scenario else "")
            + (f"\nКод: `{rf.code_snippet}`" if rf.code_snippet else ""),
            severity=rf.severity,
            raw_severity=rf.raw_severity,
            file_path=rf.file_path,
            line_start=rf.line_start,
            line_end=rf.line_end,
            recommendation=rf.recommendation
            + (f"\nПредлагаемый патч:\n{rf.suggested_fix}" if rf.suggested_fix else ""),
        )
        for rf in deep_report.findings
    ]

    final_scan = submit_scan_results(
        db,
        auth.user,
        scan_created.id,
        ScanResultsSubmitRequest(
            commit_hash=commit_hash,
            branch=branch or "local",
            idempotency_key=f"ws-{scan_created.id}",
            tools=tools_input,
            findings=findings_input,
        ),
    )

    return {
        "workspace_path": str(folder),
        "repo_url": repo_url,
        "project_id": str(project_id),
        "scan": final_scan.model_dump(mode="json"),
        "telemetry": {
            "files_scanned": deep_report.files_scanned,
            "lines_scanned": deep_report.lines_scanned,
            "ast_nodes_analyzed": deep_report.ast_nodes_analyzed,
            "duration_ms": deep_report.duration_ms,
            "security_score": deep_report.security_score,
            "grade": deep_report.grade,
            "file_risk_map": deep_report.file_risk_map,
        },
        "findings_preview": [rf.to_dict() for rf in deep_report.findings[:100]],
    }


@router.post("/scan-local")
def run_local_directory_deep_scan(
    payload: LocalScanRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Execute the Deep Security Scanner on a local directory and persist normalized results."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    folder = Path(payload.path).expanduser().resolve()
    if not folder.exists() or not folder.is_dir():
        raise BadRequestError(f"Target folder does not exist: {folder}")

    desired_name = (payload.project_name or folder.name).strip()
    return ok(
        _execute_and_persist_folder_scan(
            db=db,
            auth=auth,
            folder=folder,
            desired_name=desired_name,
            repository_label=folder.name,
            description_label=f"Local workspace: {folder}",
        )
    )


@router.post("/scan-git")
def run_remote_git_repository_scan(
    payload: GitScanRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Safely clone a GitHub, GitLab, Bitbucket, or HTTPS Git repository (shell=False, hooks disabled) and audit it."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    clone_url, display_repo, repo_short, safe_folder_name, target_branch = _normalize_git_target(
        payload.repo_url, payload.branch
    )

    CLONED_REPOS_DIR.mkdir(parents=True, exist_ok=True)
    EMPTY_HOOKS_DIR.mkdir(parents=True, exist_ok=True)
    dest_dir = CLONED_REPOS_DIR / safe_folder_name

    if dest_dir.exists():
        shutil.rmtree(dest_dir, onerror=_remove_readonly)

    cmd = [
        "git",
        "-c",
        f"core.hooksPath={EMPTY_HOOKS_DIR}",
        "-c",
        "protocol.file.allow=never",
        "-c",
        "core.symlinks=false",
    ]
    if payload.access_token and payload.access_token.strip():
        raw_basic = f"x-access-token:{payload.access_token.strip()}".encode("utf-8")
        b64_token = base64.b64encode(raw_basic).decode("ascii")
        cmd.extend(["-c", f"http.extraHeader=Authorization: Basic {b64_token}"])

    cmd.extend(["clone", "--depth", "1", "--single-branch", "--no-tags"])
    if target_branch:
        cmd.extend(["--branch", target_branch])
    cmd.extend([clone_url, str(dest_dir)])

    git_env = {
        **os.environ,
        "GIT_TERMINAL_PROMPT": "0",
        "GCM_INTERACTIVE": "never",
    }

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            shell=False,
            timeout=90,
            check=False,
            env=git_env,
        )
    except FileNotFoundError as exc:
        raise BadRequestError("Git client is not installed on this machine") from exc
    except subprocess.TimeoutExpired as exc:
        if dest_dir.exists():
            shutil.rmtree(dest_dir, onerror=_remove_readonly)
        raise BadRequestError("Cloning repository timed out after 90 seconds") from exc

    if proc.returncode != 0:
        if dest_dir.exists():
            shutil.rmtree(dest_dir, onerror=_remove_readonly)
        safe_err = mask_secrets((proc.stderr or proc.stdout or "Git clone failed").strip())
        if payload.access_token and payload.access_token.strip():
            safe_err = safe_err.replace(payload.access_token.strip(), "[REDACTED_TOKEN]")
        raise BadRequestError(f"Unable to clone repository ({display_repo}): {safe_err[:280]}")

    desired_name = (payload.project_name or display_repo.split("/", 1)[-1]).strip()
    return ok(
        _execute_and_persist_folder_scan(
            db=db,
            auth=auth,
            folder=dest_dir,
            desired_name=desired_name,
            repository_label=display_repo,
            description_label=f"Git repository: https://{display_repo}",
            repo_url=f"https://{display_repo}",
        )
    )


@router.post("/instant-audit")
def run_instant_code_sandbox_audit(
    payload: InstantAuditRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Sub-50ms in-memory AST, SCA, IaC & Entropy Secret audit for the Live Code Sandbox."""
    require_scope(auth, "projects:read")
    findings, line_count, ast_nodes = analyze_content_buffer(payload.filename, payload.content)
    score, grade = compute_security_posture(findings)
    masked_lines = [mask_secrets(line) for line in payload.content.splitlines()]

    return ok(
        {
            "filename": payload.filename,
            "lines_scanned": line_count,
            "ast_nodes": ast_nodes,
            "security_score": score,
            "grade": grade,
            "masked_preview": "\n".join(masked_lines),
            "findings": [f.to_dict() for f in findings],
        }
    )


@router.post("/apply-patch")
def apply_security_patch_to_file(
    payload: ApplyPatchRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Apply a recommended security fix line directly to a local workspace file and re-run live AST audit."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    if "[REDACTED" in payload.replacement:
        raise BadRequestError("Refusing to write redacted placeholder text into source file")

    root = Path(payload.root_path).expanduser().resolve()
    candidate = (
        (root / payload.file_path).resolve()
        if not Path(payload.file_path).is_absolute()
        else Path(payload.file_path).resolve()
    )
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ForbiddenError("File path escapes workspace root", code="PATH_TRAVERSAL_BLOCKED") from exc

    if not candidate.exists() or not candidate.is_file():
        raise NotFoundError(f"File not found: {payload.file_path}")
    if candidate.stat().st_size > 1_000_000:
        raise BadRequestError("File exceeds 1 MB edit limit")

    raw_text = candidate.read_text(encoding="utf-8", errors="replace")
    lines = raw_text.splitlines()
    idx = payload.line_number - 1
    if idx < 0 or idx >= len(lines):
        raise BadRequestError(f"Line {payload.line_number} is out of range (1..{len(lines)})")

    existing_line = lines[idx]
    leading_ws = existing_line[: len(existing_line) - len(existing_line.lstrip(" \t"))]
    patch_body = payload.replacement.rstrip("\r\n")
    if "\n" not in patch_body and not patch_body.startswith((" ", "\t")):
        patch_body = f"{leading_ws}{patch_body.lstrip(' \t')}"
    lines[idx] = patch_body

    trailing_nl = "\n" if raw_text.endswith("\n") else ""
    updated_text = "\n".join(lines) + trailing_nl
    candidate.write_text(updated_text, encoding="utf-8")

    rel = candidate.relative_to(root).as_posix()
    masked_lines = [mask_secrets(line) for line in updated_text.splitlines()]
    live_findings, _, ast_nodes = analyze_content_buffer(rel, updated_text)

    return ok(
        {
            "file_path": rel,
            "applied_line": payload.line_number,
            "total_lines": len(masked_lines),
            "ast_nodes": ast_nodes,
            "lines": masked_lines,
            "findings": [f.to_dict() for f in live_findings],
        }
    )

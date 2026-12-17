"""Desktop Local Workspace Explorer, Live Code Audit Sandbox, and Direct Folder Scanner API."""
from pathlib import Path
import subprocess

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

REPO_ROOT = Path(__file__).resolve().parents[4]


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


class InstantAuditRequest(BaseModel):
    filename: str = Field(default="app.py", min_length=1, max_length=255)
    content: str = Field(..., max_length=250_000)


class ApplyPatchRequest(BaseModel):
    root_path: str = Field(..., min_length=1, max_length=1024)
    file_path: str = Field(..., min_length=1, max_length=1024)
    line_number: int = Field(..., ge=1)
    replacement: str = Field(..., min_length=1, max_length=2000)


@router.get("/presets")
def get_workspace_presets(auth: AuthContext = Depends(get_auth_context)):
    """Return convenient local folders (demo-project, current workspace, sibling projects) for Desktop quick-open."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    presets: list[dict[str, str]] = []
    demo_dir = REPO_ROOT / "demo-project"
    if demo_dir.is_dir():
        presets.append(
            {
                "label": "demo-project (Vulnerable Benchmark)",
                "path": str(demo_dir),
                "kind": "benchmark",
            }
        )
    presets.append(
        {
            "label": "Vanguard Platform (Self-Audit)",
            "path": str(REPO_ROOT),
            "kind": "self",
        }
    )

    parent = REPO_ROOT.parent
    if parent.is_dir():
        for child in sorted(parent.iterdir()):
            if child.is_dir() and child != REPO_ROOT and not child.name.startswith("."):
                presets.append(
                    {
                        "label": child.name,
                        "path": str(child),
                        "kind": "local-repo",
                    }
                )
            if len(presets) >= 10:
                break

    return ok({"default_root": str(REPO_ROOT), "presets": presets})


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
    auth: AuthContext = Depends(get_auth_context),
):
    """Read a source file for the Desktop IDE Code Inspector with automatic line-level secret redaction."""
    _require_local_workspace_enabled()
    require_scope(auth, "projects:read")

    root = Path(root_path).expanduser().resolve()
    candidate = (root / file_path).resolve() if not Path(file_path).is_absolute() else Path(file_path).resolve()

    # Path traversal guard: candidate must reside within root
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise ForbiddenError("File path escapes workspace root", code="PATH_TRAVERSAL_BLOCKED") from exc

    if not candidate.exists() or not candidate.is_file():
        raise NotFoundError(f"File not found: {file_path}")
    if candidate.stat().st_size > 1_000_000:
        raise BadRequestError("File exceeds 1 MB preview limit")

    raw_text = candidate.read_text(encoding="utf-8", errors="replace")
    masked_lines = [mask_secrets(line) for line in raw_text.splitlines()]
    rel = candidate.relative_to(root).as_posix()

    # Also run instant live analysis on this file so inline IDE squiggles are always exact
    live_findings, _, ast_nodes = analyze_content_buffer(rel, raw_text)

    return ok(
        {
            "file_path": rel,
            "total_lines": len(masked_lines),
            "ast_nodes": ast_nodes,
            "lines": masked_lines,
            "findings": [f.to_dict() for f in live_findings],
        }
    )


@router.post("/scan-local")
def run_local_directory_deep_scan(
    payload: LocalScanRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Execute the Polyglot Deep Scanner on a local directory and persist normalized results."""
    _require_local_workspace_enabled()
    require_scope(auth, "scans:write")

    folder = Path(payload.path).expanduser().resolve()
    if not folder.exists() or not folder.is_dir():
        raise BadRequestError(f"Target folder does not exist: {folder}")

    deep_report = scan_local_directory(folder)
    branch, commit_hash = _detect_git_info(folder)
    desired_name = (payload.project_name or folder.name).strip()

    existing_proj = db.scalar(
        select(Project).where(
            Project.user_id == auth.user.id,
            Project.name == desired_name,
        )
    )
    if existing_proj:
        project_id = existing_proj.id
        existing_proj.description = f"Local workspace: {folder}"
        db.commit()
    else:
        created_proj = create_project(
            db,
            auth.user,
            ProjectCreateRequest(
                name=desired_name,
                description=f"Local workspace: {folder}",
                repository_name=folder.name,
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
            description=f"[{rf.cwe} · {rf.category}] {rf.description}"
            + (f"\nSnippet: `{rf.code_snippet}`" if rf.code_snippet else ""),
            severity=rf.severity,
            raw_severity=rf.raw_severity,
            file_path=rf.file_path,
            line_start=rf.line_start,
            line_end=rf.line_end,
            recommendation=rf.recommendation
            + (f"\nSuggested patch:\n{rf.suggested_fix}" if rf.suggested_fix else ""),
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
            idempotency_key=f"local-ws-{scan_created.id}",
            tools=tools_input,
            findings=findings_input,
        ),
    )

    return ok(
        {
            "workspace_path": str(folder),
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

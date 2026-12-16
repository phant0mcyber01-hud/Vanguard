"""Seed a realistic demo workspace in Vanguard (demo user, projects, two scans, and findings)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import Base, SessionLocal, engine
from app.models.enums import FindingStatus, ToolStatus
from app.schemas.project import ProjectCreateRequest
from app.schemas.scan import (
    FindingStatusUpdateRequest,
    NormalizedFindingInput,
    ScanCreateRequest,
    ScanResultsSubmitRequest,
    ScanToolResultInput,
)
from app.services.auth_service import register_user
from app.services.finding_service import list_findings, update_finding_status
from app.services.project_service import create_project
from app.services.scan_service import create_scan, submit_scan_results


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        try:
            user = register_user(db, "demo@vanguard.security", "VanguardDemo123!", "Alex Mercer")
        except Exception:
            print("Demo user demo@vanguard.security already exists — skipping seed.")
            return

        p1 = create_project(
            db,
            user,
            ProjectCreateRequest(
                name="payments-core",
                description="Checkout orchestration and billing API",
                repository_name="vanguard-org/payments-core",
                branch="main",
                commit_hash="8f4a21c9d0e1",
            ),
        )
        p2 = create_project(
            db,
            user,
            ProjectCreateRequest(
                name="auth-gateway",
                description="OAuth2 identity broker and token issuer",
                repository_name="vanguard-org/auth-gateway",
                branch="release/2.4",
                commit_hash="3c91b7e04f12",
            ),
        )

        # Scan 1 (baseline)
        s1 = create_scan(db, user, p1.id, ScanCreateRequest(commit_hash="7b10d4a21e09", branch="main"))
        submit_scan_results(
            db,
            user,
            s1.id,
            ScanResultsSubmitRequest(
                commit_hash="7b10d4a21e09",
                branch="main",
                idempotency_key="demo-seed-scan-1",
                tools=[
                    ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=1120),
                    ScanToolResultInput(tool_name="trivy", tool_version="0.57.1", status=ToolStatus.COMPLETED, duration_ms=1450),
                    ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=340),
                ],
                findings=[
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="python.lang.security.audit.formatted-sql-query",
                        title="SQL Injection in user lookup query",
                        description="Untrusted input interpolated directly into SQL string execution.",
                        raw_severity="ERROR",
                        severity="CRITICAL",
                        file_path="demo-project/app.py",
                        line_start=12,
                        line_end=13,
                        recommendation="Use parameterized SQL queries with bound placeholders.",
                    ),
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="python.lang.security.audit.subprocess-shell-true",
                        title="Command injection via subprocess shell=True",
                        description="Host parameter passed to subprocess with shell=True enables arbitrary command execution.",
                        raw_severity="ERROR",
                        severity="HIGH",
                        file_path="demo-project/app.py",
                        line_start=18,
                        line_end=18,
                        recommendation="Pass arguments as an explicit list with shell=False.",
                    ),
                    NormalizedFindingInput(
                        tool="trivy",
                        rule_id="CVE-2023-45803",
                        title="urllib3: Request body not stripped after redirect",
                        description="urllib3 1.26.4 fails to strip sensitive request body/headers on cross-origin redirect.",
                        raw_severity="HIGH",
                        severity="HIGH",
                        file_path="demo-project/requirements.txt",
                        line_start=3,
                        line_end=3,
                        recommendation="Upgrade urllib3 from 1.26.4 to 2.2.2.",
                    ),
                    NormalizedFindingInput(
                        tool="trivy",
                        rule_id="DS002",
                        title="Container image user should not be root",
                        description="Dockerfile runs container process as root user without USER directive.",
                        raw_severity="MEDIUM",
                        severity="MEDIUM",
                        file_path="demo-project/Dockerfile",
                        line_start=1,
                        line_end=6,
                        recommendation="Add a dedicated non-root USER instruction before CMD.",
                    ),
                    NormalizedFindingInput(
                        tool="gitleaks",
                        rule_id="aws-access-token",
                        title="Hardcoded Secret Detected (aws-access-token)",
                        description="AWS access key detected in configuration example. Secret material redacted locally.",
                        raw_severity="CRITICAL",
                        severity="CRITICAL",
                        file_path="demo-project/config.env.example",
                        line_start=3,
                        line_end=3,
                        recommendation="Revoke credential immediately and inject secrets via environment variables.",
                    ),
                ],
            ),
        )

        # Scan 2 (follow-up commit: AWS secret resolved, new eval() finding added, gitleaks partial demo)
        s2 = create_scan(db, user, p1.id, ScanCreateRequest(commit_hash="8f4a21c9d0e1", branch="main"))
        submit_scan_results(
            db,
            user,
            s2.id,
            ScanResultsSubmitRequest(
                commit_hash="8f4a21c9d0e1",
                branch="main",
                idempotency_key="demo-seed-scan-2",
                tools=[
                    ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=1085),
                    ScanToolResultInput(tool_name="trivy", tool_version="0.57.1", status=ToolStatus.COMPLETED, duration_ms=1390),
                    ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=290),
                ],
                findings=[
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="python.lang.security.audit.formatted-sql-query",
                        title="SQL Injection in user lookup query",
                        description="Untrusted input interpolated directly into SQL string execution.",
                        raw_severity="ERROR",
                        severity="CRITICAL",
                        file_path="demo-project/app.py",
                        line_start=12,
                        line_end=13,
                        recommendation="Use parameterized SQL queries with bound placeholders.",
                    ),
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="python.lang.security.audit.subprocess-shell-true",
                        title="Command injection via subprocess shell=True",
                        description="Host parameter passed to subprocess with shell=True enables arbitrary command execution.",
                        raw_severity="ERROR",
                        severity="HIGH",
                        file_path="demo-project/app.py",
                        line_start=18,
                        line_end=18,
                        recommendation="Pass arguments as an explicit list with shell=False.",
                    ),
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="python.lang.security.audit.eval-detected",
                        title="Unsafe dynamic eval() execution",
                        description="Detected eval() call accepting dynamic expression string.",
                        raw_severity="ERROR",
                        severity="HIGH",
                        file_path="demo-project/app.py",
                        line_start=23,
                        line_end=23,
                        recommendation="Replace eval() with ast.literal_eval() or an explicit expression parser.",
                    ),
                    NormalizedFindingInput(
                        tool="trivy",
                        rule_id="CVE-2023-45803",
                        title="urllib3: Request body not stripped after redirect",
                        description="urllib3 1.26.4 fails to strip sensitive request body/headers on cross-origin redirect.",
                        raw_severity="HIGH",
                        severity="HIGH",
                        file_path="demo-project/requirements.txt",
                        line_start=3,
                        line_end=3,
                        recommendation="Upgrade urllib3 from 1.26.4 to 2.2.2.",
                    ),
                    NormalizedFindingInput(
                        tool="trivy",
                        rule_id="DS002",
                        title="Container image user should not be root",
                        description="Dockerfile runs container process as root user without USER directive.",
                        raw_severity="MEDIUM",
                        severity="MEDIUM",
                        file_path="demo-project/Dockerfile",
                        line_start=1,
                        line_end=6,
                        recommendation="Add a dedicated non-root USER instruction before CMD.",
                    ),
                ],
            ),
        )

        # Partial scan on second project (showing fault isolation)
        s3 = create_scan(db, user, p2.id, ScanCreateRequest(commit_hash="3c91b7e04f12", branch="release/2.4"))
        submit_scan_results(
            db,
            user,
            s3.id,
            ScanResultsSubmitRequest(
                commit_hash="3c91b7e04f12",
                branch="release/2.4",
                idempotency_key="demo-seed-scan-3",
                tools=[
                    ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=940),
                    ScanToolResultInput(tool_name="trivy", status=ToolStatus.FAILED, duration_ms=45, error_message="Tool binary 'trivy' not found in PATH"),
                    ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=210),
                ],
                findings=[
                    NormalizedFindingInput(
                        tool="semgrep",
                        rule_id="jwt.security.none-algorithm",
                        title="JWT signature verification allows unsecured algorithm",
                        description="Token decoder does not restrict accepted signing algorithms.",
                        raw_severity="WARNING",
                        severity="MEDIUM",
                        file_path="src/auth/jwt_verify.py",
                        line_start=47,
                        line_end=51,
                        recommendation="Explicitly specify algorithms=['HS256'] or ['RS256'] in jwt.decode().",
                    ),
                ],
            ),
        )

        # Triage one finding so status history is visible
        items, _ = list_findings(db, user, scan_id=s2.id)
        if items:
            update_finding_status(
                db,
                user,
                items[0].id,
                FindingStatusUpdateRequest(
                    status=FindingStatus.CONFIRMED,
                    comment="Triaged by AppSec team — fix scheduled for sprint 14.",
                ),
            )

        print("Seeded demo account: demo@vanguard.security / VanguardDemo123!")
    finally:
        db.close()


if __name__ == "__main__":
    seed()

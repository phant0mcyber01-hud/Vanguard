"""Idempotent Demo Workspace Provisioner for instant interactive Vanguard evaluation."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.enums import FindingStatus, Severity, ToolStatus
from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreateRequest
from app.schemas.scan import (
    FindingStatusUpdateRequest,
    NormalizedFindingInput,
    ScanCreateRequest,
    ScanResultsSubmitRequest,
    ScanToolResultInput,
)
from app.services.finding_service import list_findings, update_finding_status
from app.services.project_service import create_project
from app.services.scan_service import create_scan, submit_scan_results

DEMO_EMAIL = "demo@vanguard.security"


def ensure_demo_workspace(db: Session) -> User:
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if not user:
        user = User(
            email=DEMO_EMAIL,
            password_hash=hash_password("VanguardDemo123!"),
            full_name="Alex Mercer (AppSec Lead)",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    existing_projects = db.scalar(select(func.count(Project.id)).where(Project.user_id == user.id)) or 0
    if existing_projects > 0:
        return user

    now = datetime.now(timezone.utc)

    # Project 1: payments-core (2 scans for rich diff comparison)
    p1 = create_project(
        db,
        user,
        ProjectCreateRequest(
            name="payments-core",
            description="High-throughput checkout orchestration, card tokenization, and ledger settlement API",
            repository_name="vanguard-sec/payments-core",
            branch="main",
            commit_hash="8f4a21c9d0e1",
        ),
    )

    # Project 2: auth-gateway (PARTIAL scan showing fault isolation)
    p2 = create_project(
        db,
        user,
        ProjectCreateRequest(
            name="auth-gateway",
            description="Zero-trust OAuth2 / OIDC identity broker, JWT issuer, and session policy engine",
            repository_name="vanguard-sec/auth-gateway",
            branch="release/2.4",
            commit_hash="3c91b7e04f12",
        ),
    )

    # Project 3: cloud-infra-iac (IaC & container security)
    p3 = create_project(
        db,
        user,
        ProjectCreateRequest(
            name="cloud-infra-iac",
            description="Production Dockerfiles, Helm charts, and Kubernetes network policies",
            repository_name="vanguard-sec/cloud-infra-iac",
            branch="main",
            commit_hash="c409e2a17b88",
        ),
    )

    # Scan 1 on payments-core (baseline — 48 hours ago)
    t_s1 = now - timedelta(hours=48)
    s1 = create_scan(db, user, p1.id, ScanCreateRequest(commit_hash="7b10d4a21e09", branch="main"))
    submit_scan_results(
        db,
        user,
        s1.id,
        ScanResultsSubmitRequest(
            commit_hash="7b10d4a21e09",
            branch="main",
            started_at=t_s1,
            finished_at=t_s1 + timedelta(seconds=4),
            idempotency_key="demo-ws-scan-1",
            tools=[
                ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=1120),
                ScanToolResultInput(tool_name="trivy", tool_version="0.57.1", status=ToolStatus.COMPLETED, duration_ms=1450),
                ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=340),
            ],
            findings=[
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.lang.security.audit.formatted-sql-query",
                    title="SQL Injection in settlement ledger lookup",
                    description="Untrusted merchant_id interpolated directly into raw SQL statement execution.",
                    raw_severity="ERROR",
                    severity=Severity.CRITICAL,
                    file_path="src/ledger/repository.py",
                    line_start=84,
                    line_end=87,
                    recommendation="Use parameterized SQLAlchemy bound parameters instead of f-string interpolation.",
                    detected_at=t_s1,
                ),
                NormalizedFindingInput(
                    tool="gitleaks",
                    rule_id="aws-access-token",
                    title="Hardcoded Secret Detected (aws-access-token)",
                    description="Identified an AWS Access Key ID in deployment fixture. Secret material has been redacted locally before transmission.",
                    raw_severity="CRITICAL",
                    severity=Severity.CRITICAL,
                    file_path="deploy/env.staging.example",
                    line_start=14,
                    line_end=14,
                    recommendation="Revoke IAM key immediately, purge from git history, and mount via Vault or AWS Secrets Manager.",
                    detected_at=t_s1,
                ),
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.lang.security.audit.subprocess-shell-true",
                    title="OS Command Injection via subprocess(shell=True)",
                    description="Webhook diagnostic utility passes external hostname to subprocess with shell=True.",
                    raw_severity="ERROR",
                    severity=Severity.HIGH,
                    file_path="src/webhooks/diagnostics.py",
                    line_start=31,
                    line_end=33,
                    recommendation="Pass arguments as an explicit argv list with shell=False.",
                    detected_at=t_s1,
                ),
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="CVE-2023-45803",
                    title="urllib3: Request body not stripped on cross-origin redirect",
                    description="urllib3 1.26.4 does not remove request body after HTTP 301/302/303 redirect when method changes to GET.",
                    raw_severity="HIGH",
                    severity=Severity.HIGH,
                    file_path="requirements.txt",
                    line_start=7,
                    line_end=7,
                    recommendation="Upgrade urllib3 from 1.26.4 to >= 2.2.2.",
                    detected_at=t_s1,
                ),
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="DS002",
                    title="Container image user should not be root",
                    description="Running application container without non-root USER increases container escape blast radius.",
                    raw_severity="MEDIUM",
                    severity=Severity.MEDIUM,
                    file_path="Dockerfile",
                    line_start=1,
                    line_end=18,
                    recommendation="Create a dedicated system user and add USER appuser before ENTRYPOINT.",
                    detected_at=t_s1,
                ),
            ],
        ),
    )

    # Scan 2 on payments-core (latest — AWS key resolved, 1 new SSRF medium added!)
    t_s2 = now - timedelta(hours=6)
    s2 = create_scan(db, user, p1.id, ScanCreateRequest(commit_hash="8f4a21c9d0e1", branch="main"))
    submit_scan_results(
        db,
        user,
        s2.id,
        ScanResultsSubmitRequest(
            commit_hash="8f4a21c9d0e1",
            branch="main",
            started_at=t_s2,
            finished_at=t_s2 + timedelta(seconds=3),
            idempotency_key="demo-ws-scan-2",
            tools=[
                ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=1040),
                ScanToolResultInput(tool_name="trivy", tool_version="0.57.1", status=ToolStatus.COMPLETED, duration_ms=1380),
                ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=275),
            ],
            findings=[
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.lang.security.audit.formatted-sql-query",
                    title="SQL Injection in settlement ledger lookup",
                    description="Untrusted merchant_id interpolated directly into raw SQL statement execution.",
                    raw_severity="ERROR",
                    severity=Severity.CRITICAL,
                    file_path="src/ledger/repository.py",
                    line_start=84,
                    line_end=87,
                    recommendation="Use parameterized SQLAlchemy bound parameters instead of f-string interpolation.",
                    detected_at=t_s2,
                ),
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.lang.security.audit.subprocess-shell-true",
                    title="OS Command Injection via subprocess(shell=True)",
                    description="Webhook diagnostic utility passes external hostname to subprocess with shell=True.",
                    raw_severity="ERROR",
                    severity=Severity.HIGH,
                    file_path="src/webhooks/diagnostics.py",
                    line_start=31,
                    line_end=33,
                    recommendation="Pass arguments as an explicit argv list with shell=False.",
                    detected_at=t_s2,
                ),
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="CVE-2023-45803",
                    title="urllib3: Request body not stripped on cross-origin redirect",
                    description="urllib3 1.26.4 does not remove request body after HTTP 301/302/303 redirect when method changes to GET.",
                    raw_severity="HIGH",
                    severity=Severity.HIGH,
                    file_path="requirements.txt",
                    line_start=7,
                    line_end=7,
                    recommendation="Upgrade urllib3 from 1.26.4 to >= 2.2.2.",
                    detected_at=t_s2,
                ),
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="DS002",
                    title="Container image user should not be root",
                    description="Running application container without non-root USER increases container escape blast radius.",
                    raw_severity="MEDIUM",
                    severity=Severity.MEDIUM,
                    file_path="Dockerfile",
                    line_start=1,
                    line_end=18,
                    recommendation="Create a dedicated system user and add USER appuser before ENTRYPOINT.",
                    detected_at=t_s2,
                ),
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.requests.security.disabled-cert-validation",
                    title="TLS certificate verification disabled in partner webhook client",
                    description="Outbound HTTPS request explicitly sets verify=False, allowing MITM interception.",
                    raw_severity="WARNING",
                    severity=Severity.MEDIUM,
                    file_path="src/webhooks/dispatcher.py",
                    line_start=119,
                    line_end=121,
                    recommendation="Remove verify=False and configure trusted CA bundle via REQUESTS_CA_BUNDLE.",
                    detected_at=t_s2,
                ),
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.fastapi.security.wildcard-cors",
                    title="Permissive CORS debug header on internal metrics route",
                    description="Wildcard Access-Control-Allow-Origin configured on internal status endpoint.",
                    raw_severity="INFO",
                    severity=Severity.LOW,
                    file_path="src/api/internal.py",
                    line_start=22,
                    line_end=25,
                    recommendation="Restrict allow_origins to explicit internal control-plane origins.",
                    detected_at=t_s2,
                ),
            ],
        ),
    )

    # Scan 3 on auth-gateway (PARTIAL — fault-tolerant execution)
    t_s3 = now - timedelta(hours=3)
    s3 = create_scan(db, user, p2.id, ScanCreateRequest(commit_hash="3c91b7e04f12", branch="release/2.4"))
    submit_scan_results(
        db,
        user,
        s3.id,
        ScanResultsSubmitRequest(
            commit_hash="3c91b7e04f12",
            branch="release/2.4",
            started_at=t_s3,
            finished_at=t_s3 + timedelta(seconds=2),
            idempotency_key="demo-ws-scan-3",
            tools=[
                ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=910),
                ScanToolResultInput(tool_name="trivy", status=ToolStatus.FAILED, duration_ms=42, error_message="Vulnerability DB cache lock timeout; retry with --scanners vuln"),
                ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=215),
            ],
            findings=[
                NormalizedFindingInput(
                    tool="semgrep",
                    rule_id="python.jwt.security.unverified-jwt-decode",
                    title="JWT signature verification bypass option in legacy token migration",
                    description="Legacy refresh handler decodes claims before signature check when header x-legacy-mig is set.",
                    raw_severity="ERROR",
                    severity=Severity.HIGH,
                    file_path="src/tokens/legacy_bridge.py",
                    line_start=58,
                    line_end=64,
                    recommendation="Enforce cryptographic signature validation on all JWT decode paths.",
                    detected_at=t_s3,
                ),
                NormalizedFindingInput(
                    tool="gitleaks",
                    rule_id="generic-api-key",
                    title="Hardcoded Secret Detected (generic-api-key)",
                    description="Detected high-entropy OAuth client secret in test fixture. Secret material has been redacted locally before transmission.",
                    raw_severity="HIGH",
                    severity=Severity.HIGH,
                    file_path="tests/fixtures/oidc_clients.json",
                    line_start=19,
                    line_end=19,
                    recommendation="Replace static test credentials with dynamically generated ephemeral secrets.",
                    detected_at=t_s3,
                ),
            ],
        ),
    )

    # Scan 4 on cloud-infra-iac (COMPLETED — Trivy IaC findings)
    t_s4 = now - timedelta(hours=1)
    s4 = create_scan(db, user, p3.id, ScanCreateRequest(commit_hash="c409e2a17b88", branch="main"))
    submit_scan_results(
        db,
        user,
        s4.id,
        ScanResultsSubmitRequest(
            commit_hash="c409e2a17b88",
            branch="main",
            started_at=t_s4,
            finished_at=t_s4 + timedelta(seconds=3),
            idempotency_key="demo-ws-scan-4",
            tools=[
                ScanToolResultInput(tool_name="semgrep", tool_version="1.95.0", status=ToolStatus.COMPLETED, duration_ms=640),
                ScanToolResultInput(tool_name="trivy", tool_version="0.57.1", status=ToolStatus.COMPLETED, duration_ms=1520),
                ScanToolResultInput(tool_name="gitleaks", tool_version="8.21.2", status=ToolStatus.COMPLETED, duration_ms=190),
            ],
            findings=[
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="KSV014",
                    title="Root filesystem is not read-only in production pod spec",
                    description="Writable root filesystem permits attacker persistence inside compromised container.",
                    raw_severity="MEDIUM",
                    severity=Severity.MEDIUM,
                    file_path="k8s/deployments/gateway.yaml",
                    line_start=42,
                    line_end=55,
                    recommendation="Set securityContext.readOnlyRootFilesystem: true and mount emptyDir for /tmp.",
                    detected_at=t_s4,
                ),
                NormalizedFindingInput(
                    tool="trivy",
                    rule_id="KSV003",
                    title="Default Linux capabilities not dropped in worker container",
                    description="Container retains default capabilities instead of dropping ALL.",
                    raw_severity="LOW",
                    severity=Severity.LOW,
                    file_path="k8s/deployments/worker.yaml",
                    line_start=37,
                    line_end=44,
                    recommendation="Add securityContext.capabilities.drop: ['ALL'].",
                    detected_at=t_s4,
                ),
            ],
        ),
    )

    # Record triage audit history on two findings
    s2_findings, _ = list_findings(db, user, scan_id=s2.id)
    if len(s2_findings) >= 2:
        update_finding_status(
            db,
            user,
            s2_findings[0].id,
            FindingStatusUpdateRequest(
                status=FindingStatus.CONFIRMED,
                comment="Confirmed exploitable in staging ledger route — hotfix PR #418 opened.",
            ),
        )
        update_finding_status(
            db,
            user,
            s2_findings[-1].id,
            FindingStatusUpdateRequest(
                status=FindingStatus.IGNORED,
                comment="Internal metrics port is isolated behind mTLS service mesh.",
            ),
        )

    return user

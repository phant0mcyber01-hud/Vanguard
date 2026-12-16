import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import FindingStatus, ScanStatus, Severity, ToolStatus


class ScanCreateRequest(BaseModel):
    commit_hash: str | None = Field(default=None, max_length=64)
    branch: str | None = Field(default=None, max_length=120)
    tools: list[str] = Field(default_factory=lambda: ["semgrep", "trivy", "gitleaks"])


class ScanToolResultInput(BaseModel):
    tool_name: str = Field(..., min_length=1, max_length=64)
    tool_version: str | None = Field(default=None, max_length=64)
    status: ToolStatus
    duration_ms: int | None = Field(default=None, ge=0)
    findings_count: int = Field(default=0, ge=0)
    error_message: str | None = Field(default=None, max_length=4000)


class NormalizedFindingInput(BaseModel):
    fingerprint: str | None = Field(default=None, max_length=64)
    tool: str = Field(..., min_length=1, max_length=64)
    rule_id: str = Field(..., min_length=1, max_length=255)
    title: str = Field(..., min_length=1, max_length=500)
    description: str = Field(default="", max_length=10000)
    severity: Severity | None = None
    raw_severity: str = Field(default="UNKNOWN", max_length=64)
    file_path: str = Field(..., min_length=1, max_length=2000)
    line_start: int | None = Field(default=None, ge=0)
    line_end: int | None = Field(default=None, ge=0)
    recommendation: str | None = Field(default=None, max_length=5000)
    detected_at: datetime | None = None


class ScanResultsSubmitRequest(BaseModel):
    status: ScanStatus | None = None
    commit_hash: str | None = Field(default=None, max_length=64)
    branch: str | None = Field(default=None, max_length=120)
    started_at: datetime | None = None
    finished_at: datetime | None = None
    idempotency_key: str | None = Field(default=None, max_length=128)
    tools: list[ScanToolResultInput] = Field(default_factory=list)
    findings: list[NormalizedFindingInput] = Field(default_factory=list)


class ScanToolResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tool_name: str
    tool_version: str | None = None
    status: ToolStatus
    duration_ms: int | None = None
    findings_count: int = 0
    error_message: str | None = None


class SeverityCounts(BaseModel):
    CRITICAL: int = 0
    HIGH: int = 0
    MEDIUM: int = 0
    LOW: int = 0
    INFO: int = 0
    UNKNOWN: int = 0


class ScanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    project_id: uuid.UUID
    project_name: str | None = None
    status: ScanStatus
    commit_hash: str | None = None
    branch: str | None = None
    started_at: datetime
    finished_at: datetime | None = None
    created_at: datetime
    total_findings: int = 0
    severity_counts: SeverityCounts = Field(default_factory=SeverityCounts)
    tools: list[ScanToolResponse] = Field(default_factory=list)


class FindingStatusHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    old_status: FindingStatus
    new_status: FindingStatus
    comment: str | None = None
    changed_at: datetime


class FindingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    scan_id: uuid.UUID
    project_id: uuid.UUID
    project_name: str | None = None
    fingerprint: str
    tool: str
    rule_id: str
    title: str
    description: str
    severity: Severity
    raw_severity: str
    file_path: str
    line_start: int | None = None
    line_end: int | None = None
    recommendation: str | None = None
    status: FindingStatus
    detected_at: datetime
    status_history: list[FindingStatusHistoryResponse] = Field(default_factory=list)


class FindingStatusUpdateRequest(BaseModel):
    status: FindingStatus
    comment: str | None = Field(default=None, max_length=1000)


class ScanComparisonResponse(BaseModel):
    base_scan_id: uuid.UUID
    target_scan_id: uuid.UUID
    new_findings: list[FindingResponse]
    persisting_findings: list[FindingResponse]
    resolved_findings: list[FindingResponse]
    summary: dict[str, int]
    severity_delta: dict[str, int]

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProjectCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    description: str = Field(default="", max_length=4000)
    repository_name: str = Field(..., min_length=1, max_length=255)
    branch: str | None = Field(default=None, max_length=120)
    commit_hash: str | None = Field(default=None, max_length=64)


class ProjectUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    repository_name: str | None = Field(default=None, min_length=1, max_length=255)
    branch: str | None = Field(default=None, max_length=120)
    commit_hash: str | None = Field(default=None, max_length=64)


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str
    repository_name: str
    branch: str | None = None
    commit_hash: str | None = None
    created_at: datetime
    updated_at: datetime
    scans_count: int = 0
    open_findings_count: int = 0
    critical_count: int = 0
    high_count: int = 0
    last_scan_status: str | None = None
    last_scan_at: datetime | None = None

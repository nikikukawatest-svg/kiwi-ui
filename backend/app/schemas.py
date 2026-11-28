from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str = ""
    version: str = "1.0.0"
    classification_id: int | None = None


class VersionCreate(BaseModel):
    value: str = Field(..., min_length=1, max_length=192)


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str = ""


class PlanCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    product_id: int
    version_id: int | None = None
    type_id: int | None = None
    text: str = ""
    is_active: bool = True


class PlanUpdate(BaseModel):
    name: str | None = None
    text: str | None = None
    is_active: bool | None = None
    type_id: int | None = None


class CaseCreate(BaseModel):
    plan_id: int | None = None
    product_id: int | None = None
    summary: str = Field(..., min_length=1, max_length=255)
    text: str = ""
    case_status_id: int | None = None
    case_status_name: str | None = None
    priority_id: int | None = None
    category_id: int | None = None
    is_automated: bool = False
    tags: list[str] = Field(default_factory=list)


class CaseUpdate(BaseModel):
    summary: str | None = None
    text: str | None = None
    case_status_id: int | None = None
    priority_id: int | None = None
    category_id: int | None = None
    is_automated: bool | None = None
    tags: list[str] | None = None


class CaseBulkUpdate(BaseModel):
    case_ids: list[int] = Field(..., min_length=1)
    plan_id: int | None = None
    case_status_id: int | None = None
    priority_id: int | None = None
    is_automated: bool | None = None
    add_tags: list[str] = Field(default_factory=list)
    remove_tags: list[str] = Field(default_factory=list)
    remove_from_plan: bool = False


class RunCreate(BaseModel):
    plan_id: int
    summary: str = Field(..., min_length=1, max_length=255)
    build_name: str = "local-dev"
    notes: str = ""
    case_ids: list[int] | None = None
    include_unconfirmed: bool = False


class RunUpdate(BaseModel):
    summary: str | None = None
    notes: str | None = None
    stop_date: str | None = None


class ExecutionUpdate(BaseModel):
    status_id: int | None = None
    status_name: str | None = None
    comment: str | None = None


class ExecutionCommentCreate(BaseModel):
    comment: str = Field(..., min_length=1)


class ImportCasesRequest(BaseModel):
    plan_id: int
    format: str = Field("csv", pattern="^(csv|markdown)$")
    content: str = Field(..., min_length=1)
    default_status: str = "PROPOSED"
    default_priority: str = "P2"
    default_category: str = "Functional"
    dry_run: bool = True


class ProjectBookmark(BaseModel):
    name: str = Field(..., min_length=1)
    path: str = Field(..., min_length=1)
    product: str = ""
    specs_dir: str = "docs/00_要件仕様書"


class SyncSpecsRequest(BaseModel):
    project_path: str = Field(..., min_length=1)
    product: str | None = None
    specs_dir: str | None = None
    spec: str | None = None
    dry_run: bool = True
    docs_only: bool = False
    update_existing: bool = False
    prune: bool = False


class GenericResult(BaseModel):
    ok: bool = True
    data: Any = None

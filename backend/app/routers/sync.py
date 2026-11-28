from __future__ import annotations

import csv
import io
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse

from ..config import settings
from ..kiwi_client import kiwi_client
from ..schemas import ImportCasesRequest, ProjectBookmark, SyncSpecsRequest
from .cases import list_cases
from .runs import get_run_detail

router = APIRouter()

PROJECTS_FILE = settings.data_dir / "projects.json"


def _load_projects() -> list[dict[str, Any]]:
    if not PROJECTS_FILE.is_file():
        return []
    try:
        data = json.loads(PROJECTS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (ValueError, OSError):
        return []


def _save_projects(items: list[dict[str, Any]]) -> None:
    PROJECTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    PROJECTS_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


@router.get("/tools/export/plan/{plan_id}")
def export_plan_cases(plan_id: int, format: str = "markdown") -> PlainTextResponse:
    plans = kiwi_client.call("TestPlan.filter", [{"id": plan_id}]) or []
    if not plans:
        raise HTTPException(status_code=404, detail=f"TestPlan ID={plan_id} が見つかりません")
    plan = plans[0]
    cases = list_cases(plan_id=plan_id)

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["id", "summary", "status", "priority", "category", "tags", "text"])
        for c in cases:
            writer.writerow(
                [
                    c["id"],
                    c.get("summary", ""),
                    c.get("case_status_name", ""),
                    c.get("priority_value", ""),
                    c.get("category_name", ""),
                    ",".join(c.get("tags", [])),
                    c.get("text", ""),
                ]
            )
        return PlainTextResponse(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="plan-{plan_id}-cases.csv"'
            },
        )

    lines = [f"# TestPlan #{plan_id}: {plan.get('name', '')}", ""]
    for c in cases:
        tags_str = ", ".join(c.get("tags", []))
        lines.append(f"## TC-{c['id']} {c.get('summary', '')}")
        lines.append(
            f"- ステータス: `{c.get('case_status_name', '')}` | 優先度: `{c.get('priority_value', '')}` | タグ: `{tags_str}`"
        )
        lines.append("")
        lines.append(c.get("text", "").strip())
        lines.append("")
        lines.append("---")
        lines.append("")

    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="plan-{plan_id}-cases.md"'
        },
    )


@router.get("/tools/export/run/{run_id}")
def export_run_results(run_id: int, format: str = "markdown") -> PlainTextResponse:
    detail = get_run_detail(run_id)
    run = detail["run"]
    stats = detail["stats"]
    executions = detail["executions"]

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            ["execution_id", "case_id", "summary", "status", "priority", "tested_by"]
        )
        for ex in executions:
            writer.writerow(
                [
                    ex["id"],
                    ex.get("case", ""),
                    ex.get("case_summary", ""),
                    ex.get("status_name", ""),
                    ex.get("priority_value", ""),
                    ex.get("tested_by_username", ""),
                ]
            )
        return PlainTextResponse(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="run-{run_id}-results.csv"'
            },
        )

    lines = [
        f"# TestRun #{run_id}: {run.get('summary', '')}",
        "",
        f"- Product: {run.get('product_name', '')}",
        f"- Plan: #{run.get('plan')} {run.get('plan_name', '')}",
        f"- Build: {run.get('build_name', '')}",
        f"- 集計: Total={stats['total']} / PASSED={stats['PASSED']} / FAILED={stats['FAILED']} / BLOCKED={stats['BLOCKED']} / IDLE={stats['IDLE']}",
        "",
        "| Exec ID | Case ID | Summary | Status | Priority |",
        "| --- | --- | --- | --- | --- |",
    ]
    for ex in executions:
        summary = str(ex.get("case_summary", "")).replace("|", "\\|")
        lines.append(
            f"| {ex['id']} | {ex.get('case', '')} | {summary} | **{ex.get('status_name', '')}** | {ex.get('priority_value', '')} |"
        )
    return PlainTextResponse(
        content="\n".join(lines) + "\n",
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="run-{run_id}-results.md"'
        },
    )


def _parse_csv_cases(content: str) -> list[dict[str, Any]]:
    reader = csv.DictReader(io.StringIO(content.strip()))
    items: list[dict[str, Any]] = []
    for row in reader:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        summary = norm.get("summary") or norm.get("title") or norm.get("件名") or ""
        if not summary:
            continue
        text = norm.get("text") or norm.get("body") or norm.get("手順") or ""
        status = norm.get("status") or norm.get("case_status") or ""
        priority = norm.get("priority") or ""
        tags_raw = norm.get("tags") or ""
        tags = [t.strip() for t in re.split(r"[,;]", tags_raw) if t.strip()]
        items.append(
            {
                "summary": summary[:255],
                "text": text,
                "status": status,
                "priority": priority,
                "tags": tags,
            }
        )
    return items


def _parse_markdown_cases(content: str) -> list[dict[str, Any]]:
    # `## 見出し` ごとに1ケースとして分割
    blocks = re.split(r"(?m)^##\s+", content.strip())
    items: list[dict[str, Any]] = []
    for block in blocks:
        block = block.strip()
        if not block or block.startswith("#"):
            continue
        first_line, _, rest = block.partition("\n")
        summary = re.sub(r"^TC-\d+\s*", "", first_line.strip()).strip()
        if not summary:
            continue
        body = rest.strip()
        items.append(
            {
                "summary": summary[:255],
                "text": body,
                "status": "",
                "priority": "",
                "tags": [],
            }
        )
    return items


@router.post("/tools/import/cases")
def import_cases(payload: ImportCasesRequest) -> dict[str, Any]:
    parsed = (
        _parse_csv_cases(payload.content)
        if payload.format == "csv"
        else _parse_markdown_cases(payload.content)
    )
    if payload.dry_run:
        return {"dry_run": True, "count": len(parsed), "preview": parsed}

    plans = kiwi_client.call("TestPlan.filter", [{"id": payload.plan_id}]) or []
    if not plans:
        raise HTTPException(
            status_code=404, detail=f"TestPlan ID={payload.plan_id} が見つかりません"
        )
    product_id = plans[0]["product"]
    meta = kiwi_client.get_meta()

    cat = next(
        (
            c
            for c in meta["categories"]
            if c.get("product") == product_id
            and str(c.get("name", "")).lower() == payload.default_category.lower()
        ),
        None,
    ) or next((c for c in meta["categories"] if c.get("product") == product_id), None)
    if cat:
        category_id = cat["id"]
    else:
        created_cat = kiwi_client.call(
            "Category.create", [{"product": product_id, "name": payload.default_category}]
        )
        category_id = created_cat["id"]
        kiwi_client.invalidate_meta_cache()

    status_by_name = {str(s["name"]).upper(): s["id"] for s in meta["case_statuses"]}
    priority_by_val = {str(p["value"]).upper(): p["id"] for p in meta["priorities"]}
    default_status_id = status_by_name.get(
        payload.default_status.upper(), meta["case_statuses"][0]["id"]
    )
    default_priority_id = priority_by_val.get(
        payload.default_priority.upper(), meta["priorities"][0]["id"]
    )

    created_ids: list[int] = []
    errors: list[dict[str, Any]] = []
    for idx, item in enumerate(parsed):
        try:
            st_id = status_by_name.get(item["status"].upper(), default_status_id)
            pr_id = priority_by_val.get(item["priority"].upper(), default_priority_id)
            case = kiwi_client.call(
                "TestCase.create",
                [
                    {
                        "summary": item["summary"],
                        "text": item["text"],
                        "category": category_id,
                        "priority": pr_id,
                        "case_status": st_id,
                        "is_automated": False,
                    }
                ],
            )
            kiwi_client.call("TestPlan.add_case", [payload.plan_id, case["id"]])
            for t in item.get("tags", []):
                kiwi_client.call("TestCase.add_tag", [case["id"], t])
            created_ids.append(case["id"])
        except Exception as exc:  # noqa: BLE001
            errors.append({"index": idx, "summary": item["summary"], "error": str(exc)})

    return {
        "dry_run": False,
        "created_count": len(created_ids),
        "created_ids": created_ids,
        "errors": errors,
    }


@router.get("/tools/projects")
def list_projects() -> list[dict[str, Any]]:
    return _load_projects()


@router.post("/tools/projects")
def save_project(payload: ProjectBookmark) -> list[dict[str, Any]]:
    items = _load_projects()
    items = [p for p in items if p.get("path") != payload.path]
    items.insert(0, payload.model_dump())
    _save_projects(items)
    return items


@router.delete("/tools/projects")
def delete_project(path: str) -> list[dict[str, Any]]:
    items = [p for p in _load_projects() if p.get("path") != path]
    _save_projects(items)
    return items


@router.post("/tools/sync-specs")
def run_sync_specs(payload: SyncSpecsRequest) -> dict[str, Any]:
    script = settings.sync_script_path
    if not script.is_file():
        raise HTTPException(
            status_code=404,
            detail=f"同期スクリプトが見つかりません: {script}",
        )

    project_dir = Path(payload.project_path).expanduser().resolve()
    if not project_dir.is_dir():
        raise HTTPException(
            status_code=400,
            detail=f"プロジェクトディレクトリが存在しません: {project_dir}",
        )

    cmd = [sys.executable, str(script)]
    if payload.dry_run:
        cmd.append("--dry-run")
    if payload.docs_only:
        cmd.append("--docs-only")
    if payload.update_existing:
        cmd.append("--update-existing")
    if payload.prune:
        cmd.append("--prune")
    if payload.spec and payload.spec.strip():
        cmd.extend(["--spec", payload.spec.strip()])
    if payload.product and payload.product.strip():
        cmd.extend(["--product", payload.product.strip()])
    if payload.specs_dir and payload.specs_dir.strip():
        cmd.extend(["--specs-dir", payload.specs_dir.strip()])

    try:
        proc = subprocess.run(
            cmd,
            cwd=str(project_dir),
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail=f"同期処理がタイムアウトしました: {exc}") from exc

    return {
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "command": " ".join(cmd),
        "cwd": str(project_dir),
        "stdout": proc.stdout,
        "stderr": proc.stderr,
    }

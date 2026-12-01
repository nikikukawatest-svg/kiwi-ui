from __future__ import annotations

from collections import defaultdict
from typing import Any
from fastapi import APIRouter, HTTPException

from ..config import settings
from ..kiwi_client import kiwi_client
from ..schemas import PlanCreate, PlanUpdate
from .dashboard import _summarize_executions

router = APIRouter()


@router.get("/plans")
def list_plans(
    product_id: int | None = None,
    is_active: bool | None = None,
    q: str | None = None,
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if product_id is not None:
        query["product"] = product_id
    if is_active is not None:
        query["is_active"] = is_active

    plans = kiwi_client.call("TestPlan.filter", [query]) or []
    meta = kiwi_client.get_meta()
    plan_types = {t["id"]: t["name"] for t in meta["plan_types"]}
    case_status_map = {s["id"]: s for s in meta["case_statuses"]}
    exec_status_map = {s["id"]: s for s in meta["execution_statuses"]}
    products = {p["id"]: p["name"] for p in (kiwi_client.call("Product.filter", [{}]) or [])}

    q_lower = q.strip().lower() if q else ""
    filtered_plans = []
    for pl in plans:
        if q_lower:
            haystack = f"{pl.get('id', '')} {pl.get('name', '')} {pl.get('text', '')}".lower()
            if q_lower not in haystack:
                continue
        filtered_plans.append(pl)

    # 各 Plan の最新 TestRun と Execution を一括取得
    plan_ids = [pl["id"] for pl in filtered_plans]
    latest_run_by_plan: dict[int, dict[str, Any]] = {}
    execs_by_run: dict[int, list[dict[str, Any]]] = defaultdict(list)
    if plan_ids:
        runs = kiwi_client.call("TestRun.filter", [{"plan__in": plan_ids}]) or []
        for r in sorted(runs, key=lambda x: x.get("id", 0), reverse=True):
            pid = r.get("plan")
            if pid is not None and pid not in latest_run_by_plan:
                latest_run_by_plan[pid] = r
        latest_run_ids = [r["id"] for r in latest_run_by_plan.values()]
        if latest_run_ids:
            all_execs = (
                kiwi_client.call("TestExecution.filter", [{"run__in": latest_run_ids}]) or []
            )
            for ex in all_execs:
                execs_by_run[ex.get("run")].append(ex)

    result = []
    for pl in filtered_plans:
        pid = pl["id"]
        cases = kiwi_client.call("TestCase.filter", [{"plan": pid}]) or []
        case_statuses: dict[str, int] = {
            str(s.get("name", "")).upper(): 0 for s in meta["case_statuses"] if s.get("name")
        }
        for c in cases:
            st_name = str(
                case_status_map.get(c.get("case_status"), {}).get("name", "UNKNOWN")
            ).upper()
            case_statuses[st_name] = case_statuses.get(st_name, 0) + 1

        lr = latest_run_by_plan.get(pid)
        latest_run_summary = None
        if lr:
            latest_run_summary = {
                "id": lr["id"],
                "summary": lr.get("summary", ""),
                "stats": _summarize_executions(execs_by_run.get(lr["id"], []), exec_status_map),
            }

        result.append(
            {
                **pl,
                "product_name": products.get(pl.get("product"), ""),
                "type_name": plan_types.get(pl.get("type"), ""),
                "case_count": len(cases),
                "case_statuses": case_statuses,
                "latest_run": latest_run_summary,
            }
        )
    result.sort(key=lambda x: x.get("id", 0), reverse=True)
    return result


@router.get("/plans/{plan_id}")
def get_plan(plan_id: int) -> dict[str, Any]:
    plans = kiwi_client.call("TestPlan.filter", [{"id": plan_id}]) or []
    if not plans:
        raise HTTPException(status_code=404, detail=f"TestPlan ID={plan_id} が見つかりません")
    pl = plans[0]
    meta = kiwi_client.get_meta()
    plan_types = {t["id"]: t["name"] for t in meta["plan_types"]}
    products = kiwi_client.call("Product.filter", [{"id": pl.get("product")}]) or []
    return {
        **pl,
        "product_name": products[0]["name"] if products else "",
        "type_name": plan_types.get(pl.get("type"), ""),
    }


@router.post("/plans")
def create_plan(payload: PlanCreate) -> dict[str, Any]:
    version_id = payload.version_id
    if version_id is None:
        versions = kiwi_client.call("Version.filter", [{"product": payload.product_id}]) or []
        if versions:
            version_id = versions[0]["id"]
        else:
            v = kiwi_client.call(
                "Version.create",
                [{"product": payload.product_id, "value": settings.default_version}],
            )
            version_id = v["id"]

    type_id = payload.type_id
    if type_id is None:
        plan_types = (
            kiwi_client.call("PlanType.filter", [{"name": settings.default_plan_type}]) or []
        )
        if not plan_types:
            plan_types = kiwi_client.call("PlanType.filter", [{}]) or []
        if plan_types:
            type_id = plan_types[0]["id"]
        else:
            t = kiwi_client.call("PlanType.create", [{"name": settings.default_plan_type}])
            type_id = t["id"]

    return kiwi_client.call(
        "TestPlan.create",
        [
            {
                "name": payload.name,
                "text": payload.text,
                "product": payload.product_id,
                "product_version": version_id,
                "type": type_id,
                "is_active": payload.is_active,
            }
        ],
    )


@router.patch("/plans/{plan_id}")
def update_plan(plan_id: int, payload: PlanUpdate) -> dict[str, Any]:
    values: dict[str, Any] = {}
    if payload.name is not None:
        values["name"] = payload.name
    if payload.text is not None:
        values["text"] = payload.text
    if payload.is_active is not None:
        values["is_active"] = payload.is_active
    if payload.type_id is not None:
        values["type"] = payload.type_id
    if not values:
        return get_plan(plan_id)
    return kiwi_client.call("TestPlan.update", [plan_id, values])

from __future__ import annotations

from collections import defaultdict
from typing import Any
from fastapi import APIRouter

from ..kiwi_client import kiwi_client

router = APIRouter()


def _summarize_executions(
    executions: list[dict[str, Any]],
    exec_status_map: dict[int, dict[str, Any]],
) -> dict[str, int]:
    counts: dict[str, int] = {
        "total": len(executions),
        "PASSED": 0,
        "FAILED": 0,
        "BLOCKED": 0,
        "WAIVED": 0,
        "IDLE": 0,
        "OTHER": 0,
    }
    for ex in executions:
        st = exec_status_map.get(ex.get("status"), {})
        name = str(st.get("name", "")).upper()
        if name in counts:
            counts[name] += 1
        else:
            counts["OTHER"] += 1
    return counts


@router.get("/dashboard")
def get_dashboard() -> dict[str, Any]:
    meta = kiwi_client.get_meta()
    case_status_map = {s["id"]: s for s in meta["case_statuses"]}
    exec_status_map = {s["id"]: s for s in meta["execution_statuses"]}

    products = kiwi_client.call("Product.filter", [{}]) or []
    plans = kiwi_client.call("TestPlan.filter", [{}]) or []
    cases = kiwi_client.call("TestCase.filter", [{}]) or []
    runs = kiwi_client.call("TestRun.filter", [{}]) or []

    plans_by_product: dict[int, list[dict[str, Any]]] = defaultdict(list)
    plan_to_product: dict[int, int] = {}
    plan_map: dict[int, dict[str, Any]] = {}
    for p in plans:
        pid = p.get("product")
        if pid is not None:
            plans_by_product[pid].append(p)
            plan_to_product[p["id"]] = pid
        plan_map[p["id"]] = p

    # Category -> Product のマップで Case を Product に紐付け
    cat_to_product = {c["id"]: c.get("product") for c in meta["categories"]}
    cases_by_product: dict[int, list[dict[str, Any]]] = defaultdict(list)
    proposed_total = 0
    confirmed_total = 0
    for c in cases:
        prod_id = cat_to_product.get(c.get("category"))
        if prod_id is not None:
            cases_by_product[prod_id].append(c)
        st_name = str(case_status_map.get(c.get("case_status"), {}).get("name", "")).upper()
        if st_name == "PROPOSED":
            proposed_total += 1
        elif st_name == "CONFIRMED":
            confirmed_total += 1

    # 最新 Run を ID 降順でソート
    runs_sorted = sorted(runs, key=lambda r: r.get("id", 0), reverse=True)
    recent_runs = runs_sorted[:15]

    runs_by_product: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in runs_sorted:
        pid = plan_to_product.get(r.get("plan"))
        if pid is not None:
            runs_by_product[pid].append(r)

    # 集計対象の Run IDs（最新15件 + 各 Product の最新 Run）を一括で Execution 取得
    target_run_ids: set[int] = {r["id"] for r in recent_runs}
    for prod_runs in runs_by_product.values():
        if prod_runs:
            target_run_ids.add(prod_runs[0]["id"])

    execs_by_run: dict[int, list[dict[str, Any]]] = defaultdict(list)
    if target_run_ids:
        all_execs = (
            kiwi_client.call("TestExecution.filter", [{"run__in": list(target_run_ids)}]) or []
        )
        for ex in all_execs:
            execs_by_run[ex.get("run")].append(ex)

    product_map = {p["id"]: p for p in products}

    product_cards: list[dict[str, Any]] = []
    for prod in products:
        pid = prod["id"]
        p_plans = plans_by_product.get(pid, [])
        p_cases = cases_by_product.get(pid, [])
        p_proposed = sum(
            1
            for c in p_cases
            if str(case_status_map.get(c.get("case_status"), {}).get("name", "")).upper()
            == "PROPOSED"
        )
        p_confirmed = sum(
            1
            for c in p_cases
            if str(case_status_map.get(c.get("case_status"), {}).get("name", "")).upper()
            == "CONFIRMED"
        )
        p_runs = runs_by_product.get(pid, [])
        latest_run_summary = None
        if p_runs:
            lr = p_runs[0]
            stats = _summarize_executions(execs_by_run.get(lr["id"], []), exec_status_map)
            latest_run_summary = {
                "id": lr["id"],
                "summary": lr.get("summary", ""),
                "plan_id": lr.get("plan"),
                "plan_name": plan_map.get(lr.get("plan"), {}).get("name", ""),
                "start_date": lr.get("start_date"),
                "stop_date": lr.get("stop_date"),
                "stats": stats,
            }

        product_cards.append(
            {
                "id": pid,
                "name": prod.get("name", ""),
                "description": prod.get("description", ""),
                "plan_count": len(p_plans),
                "active_plan_count": sum(1 for pl in p_plans if pl.get("is_active", True)),
                "case_count": len(p_cases),
                "proposed_count": p_proposed,
                "confirmed_count": p_confirmed,
                "run_count": len(p_runs),
                "latest_run": latest_run_summary,
            }
        )

    recent_run_items = []
    for r in recent_runs[:10]:
        plan_obj = plan_map.get(r.get("plan"), {})
        prod_id = plan_obj.get("product")
        recent_run_items.append(
            {
                "id": r["id"],
                "summary": r.get("summary", ""),
                "plan_id": r.get("plan"),
                "plan_name": plan_obj.get("name", ""),
                "product_id": prod_id,
                "product_name": product_map.get(prod_id, {}).get("name", ""),
                "start_date": r.get("start_date"),
                "stop_date": r.get("stop_date"),
                "stats": _summarize_executions(execs_by_run.get(r["id"], []), exec_status_map),
            }
        )

    return {
        "totals": {
            "products": len(products),
            "plans": len(plans),
            "cases": len(cases),
            "proposed_cases": proposed_total,
            "confirmed_cases": confirmed_total,
            "runs": len(runs),
        },
        "products": product_cards,
        "recent_runs": recent_run_items,
    }

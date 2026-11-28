from __future__ import annotations

import base64
from collections import defaultdict
from typing import Any
from fastapi import APIRouter, File, HTTPException, UploadFile

from ..config import settings
from ..kiwi_client import kiwi_client
from ..schemas import ExecutionCommentCreate, ExecutionUpdate, RunCreate, RunUpdate
from .cases import _fetch_tags_map
from .dashboard import _summarize_executions

router = APIRouter()


@router.get("/runs")
def list_runs(
    product_id: int | None = None,
    plan_id: int | None = None,
    q: str | None = None,
) -> list[dict[str, Any]]:
    meta = kiwi_client.get_meta()
    exec_status_map = {s["id"]: s for s in meta["execution_statuses"]}
    user_map = {u["id"]: u.get("username", "") for u in meta["users"]}

    plan_query: dict[str, Any] = {}
    if product_id is not None:
        plan_query["product"] = product_id
    plans = kiwi_client.call("TestPlan.filter", [plan_query]) or []
    plan_map = {p["id"]: p for p in plans}
    products = {p["id"]: p["name"] for p in (kiwi_client.call("Product.filter", [{}]) or [])}

    run_query: dict[str, Any] = {}
    if plan_id is not None:
        run_query["plan"] = plan_id
    elif product_id is not None:
        if not plans:
            return []
        run_query["plan__in"] = list(plan_map.keys())

    runs = kiwi_client.call("TestRun.filter", [run_query]) or []
    runs.sort(key=lambda r: r.get("id", 0), reverse=True)

    if q and q.strip():
        q_lower = q.strip().lower()
        runs = [
            r
            for r in runs
            if q_lower in str(r.get("id", "")).lower()
            or q_lower in str(r.get("summary", "")).lower()
            or q_lower in str(plan_map.get(r.get("plan"), {}).get("name", "")).lower()
        ]

    # 上位 50 件の Execution をまとめて集計
    run_ids = [r["id"] for r in runs[:50]]
    execs_by_run: dict[int, list[dict[str, Any]]] = defaultdict(list)
    if run_ids:
        all_execs = kiwi_client.call("TestExecution.filter", [{"run__in": run_ids}]) or []
        for ex in all_execs:
            execs_by_run[ex.get("run")].append(ex)

    builds = {b["id"]: b.get("name", "") for b in (kiwi_client.call("Build.filter", [{}]) or [])}

    result = []
    for r in runs[:50]:
        pl = plan_map.get(r.get("plan"), {})
        prod_id = pl.get("product")
        result.append(
            {
                **r,
                "plan_name": pl.get("name", ""),
                "product_id": prod_id,
                "product_name": products.get(prod_id, ""),
                "build_name": builds.get(r.get("build"), ""),
                "manager_username": user_map.get(r.get("manager"), ""),
                "stats": _summarize_executions(execs_by_run.get(r["id"], []), exec_status_map),
            }
        )
    return result


@router.post("/runs")
def create_run(payload: RunCreate) -> dict[str, Any]:
    plans = kiwi_client.call("TestPlan.filter", [{"id": payload.plan_id}]) or []
    if not plans:
        raise HTTPException(
            status_code=404, detail=f"TestPlan ID={payload.plan_id} が見つかりません"
        )
    plan = plans[0]

    meta = kiwi_client.get_meta()
    case_status_map = {s["id"]: s for s in meta["case_statuses"]}

    if payload.case_ids is not None:
        unique_ids = list(dict.fromkeys(payload.case_ids))
        if unique_ids:
            fetched = kiwi_client.call("TestCase.filter", [{"id__in": unique_ids}]) or []
            case_by_id = {c["id"]: c for c in fetched}
            target_cases = [case_by_id[cid] for cid in unique_ids if cid in case_by_id]
        else:
            target_cases = []
    else:
        case_query: dict[str, Any] = {"plan": payload.plan_id}
        if not payload.include_unconfirmed:
            confirmed_ids = [
                s["id"] for s in meta["case_statuses"] if s.get("is_confirmed")
            ]
            if not confirmed_ids:
                confirmed = next(
                    (
                        s
                        for s in meta["case_statuses"]
                        if str(s.get("name", "")).upper() == "CONFIRMED"
                    ),
                    None,
                )
                if confirmed:
                    confirmed_ids = [confirmed["id"]]
            if len(confirmed_ids) == 1:
                case_query["case_status"] = confirmed_ids[0]
            elif len(confirmed_ids) > 1:
                case_query["case_status__in"] = confirmed_ids
        target_cases = kiwi_client.call("TestCase.filter", [case_query]) or []

    exec_statuses = meta["execution_statuses"]
    idle_status = (
        next((s for s in exec_statuses if str(s.get("name", "")).upper() == "IDLE"), None)
        or next((s for s in exec_statuses if s.get("weight") == 0), None)
        or (exec_statuses[0] if exec_statuses else None)
    )
    idle_status_id = idle_status["id"] if idle_status else None

    build_name = payload.build_name.strip() or settings.default_build
    builds = (
        kiwi_client.call(
            "Build.filter", [{"version": plan["product_version"], "name": build_name}]
        )
        or []
    )
    if builds:
        build_id = builds[0]["id"]
    else:
        created_build = kiwi_client.call(
            "Build.create", [{"version": plan["product_version"], "name": build_name}]
        )
        build_id = created_build["id"]

    user = kiwi_client.get_current_user()
    if not user:
        raise HTTPException(status_code=500, detail="現在のユーザー情報を取得できません")

    run = kiwi_client.call(
        "TestRun.create",
        [
            {
                "plan": payload.plan_id,
                "build": build_id,
                "manager": user["id"],
                "summary": payload.summary,
                "notes": payload.notes,
            }
        ],
    )

    executions: list[Any] = []
    try:
        for idx, case_obj in enumerate(target_cases):
            cid = case_obj["id"]
            is_confirmed = bool(
                case_status_map.get(case_obj.get("case_status"), {}).get(
                    "is_confirmed", False
                )
            )
            if is_confirmed:
                res = kiwi_client.call("TestRun.add_case", [run["id"], cid])
            else:
                if idle_status_id is None:
                    raise HTTPException(
                        status_code=500, detail="IDLE 実行ステータスが見つかりません"
                    )
                res = kiwi_client.call(
                    "TestExecution.create",
                    [
                        {
                            "run": run["id"],
                            "case": cid,
                            "build": build_id,
                            "status": idle_status_id,
                            "case_text_version": 1,
                            "sortkey": (idx + 1) * 10,
                        }
                    ],
                )
            if isinstance(res, list):
                executions.extend(res)
            elif res is not None:
                executions.append(res)
    except Exception:
        try:
            kiwi_client.call("TestRun.remove", [{"id": run["id"]}])
        except Exception:
            pass
        raise

    return {"run": run, "execution_count": len(executions)}


@router.get("/runs/{run_id}")
def get_run_detail(run_id: int) -> dict[str, Any]:
    runs = kiwi_client.call("TestRun.filter", [{"id": run_id}]) or []
    if not runs:
        raise HTTPException(status_code=404, detail=f"TestRun ID={run_id} が見つかりません")
    run = runs[0]

    meta = kiwi_client.get_meta()
    exec_status_map = {s["id"]: s for s in meta["execution_statuses"]}
    priority_map = {p["id"]: p.get("value", "") for p in meta["priorities"]}
    category_map = {c["id"]: c.get("name", "") for c in meta["categories"]}
    user_map = {u["id"]: u.get("username", "") for u in meta["users"]}

    plans = kiwi_client.call("TestPlan.filter", [{"id": run.get("plan")}]) or []
    plan = plans[0] if plans else {}
    products = (
        kiwi_client.call("Product.filter", [{"id": plan.get("product")}])
        if plan.get("product")
        else []
    )
    builds = kiwi_client.call("Build.filter", [{"id": run.get("build")}]) or []

    executions = kiwi_client.call("TestExecution.filter", [{"run": run_id}]) or []
    case_ids = list({ex["case"] for ex in executions if ex.get("case") is not None})
    cases = (
        kiwi_client.call("TestCase.filter", [{"id__in": case_ids}]) if case_ids else []
    ) or []
    case_map = {c["id"]: c for c in cases}
    tags_map = _fetch_tags_map(case_ids)

    enriched_executions = []
    for ex in executions:
        c = case_map.get(ex.get("case"), {})
        st = exec_status_map.get(ex.get("status"), {})
        enriched_executions.append(
            {
                **ex,
                "status_name": st.get("name", ""),
                "status_color": st.get("color", "#64748b"),
                "status_weight": st.get("weight", 0),
                "case_summary": c.get("summary", f"Case #{ex.get('case')}"),
                "case_text": c.get("text", ""),
                "priority_value": priority_map.get(c.get("priority"), ""),
                "category_name": category_map.get(c.get("category"), ""),
                "is_automated": c.get("is_automated", False),
                "tags": sorted(tags_map.get(ex.get("case"), [])),
                "tested_by_username": user_map.get(ex.get("tested_by"), ""),
            }
        )
    enriched_executions.sort(key=lambda x: (x.get("sortkey") or 0, x.get("id", 0)))

    return {
        "run": {
            **run,
            "plan_name": plan.get("name", ""),
            "product_id": plan.get("product"),
            "product_name": products[0]["name"] if products else "",
            "build_name": builds[0]["name"] if builds else "",
            "manager_username": user_map.get(run.get("manager"), ""),
        },
        "stats": _summarize_executions(executions, exec_status_map),
        "executions": enriched_executions,
    }


@router.patch("/runs/{run_id}")
def update_run(run_id: int, payload: RunUpdate) -> dict[str, Any]:
    values: dict[str, Any] = {}
    if payload.summary is not None:
        values["summary"] = payload.summary
    if payload.notes is not None:
        values["notes"] = payload.notes
    if payload.stop_date is not None:
        values["stop_date"] = payload.stop_date
    if not values:
        return get_run_detail(run_id)["run"]
    return kiwi_client.call("TestRun.update", [run_id, values])


@router.delete("/runs/{run_id}")
def delete_run(run_id: int) -> dict[str, Any]:
    runs = kiwi_client.call("TestRun.filter", [{"id": run_id}]) or []
    if not runs:
        raise HTTPException(status_code=404, detail=f"TestRun ID={run_id} が見つかりません")
    deleted = kiwi_client.call("TestRun.remove", [{"id": run_id}])
    return {"ok": True, "run_id": run_id, "deleted": deleted}


@router.patch("/executions/{execution_id}")
def update_execution(execution_id: int, payload: ExecutionUpdate) -> dict[str, Any]:
    meta = kiwi_client.get_meta()
    status_id = payload.status_id
    if status_id is None and payload.status_name:
        target = payload.status_name.strip().upper()
        matched = next(
            (s for s in meta["execution_statuses"] if str(s.get("name", "")).upper() == target),
            None,
        )
        if not matched:
            raise HTTPException(
                status_code=400, detail=f"TestExecutionStatus '{target}' が見つかりません"
            )
        status_id = matched["id"]

    if status_id is None:
        raise HTTPException(status_code=400, detail="status_id または status_name を指定してください")

    updated = kiwi_client.call("TestExecution.update", [execution_id, {"status": status_id}])
    if payload.comment and payload.comment.strip():
        kiwi_client.call("TestExecution.add_comment", [execution_id, payload.comment.strip()])

    st = next((s for s in meta["execution_statuses"] if s["id"] == status_id), {})
    return {
        "execution": updated,
        "status_id": status_id,
        "status_name": st.get("name", ""),
        "status_color": st.get("color", "#64748b"),
    }


@router.get("/executions/{execution_id}/comments")
def get_execution_comments(execution_id: int) -> list[dict[str, Any]]:
    comments = kiwi_client.call("TestExecution.get_comments", [execution_id]) or []
    return comments


@router.post("/executions/{execution_id}/comments")
def add_execution_comment(
    execution_id: int, payload: ExecutionCommentCreate
) -> dict[str, Any]:
    res = kiwi_client.call("TestExecution.add_comment", [execution_id, payload.comment.strip()])
    return {"ok": True, "comment": res}


@router.post("/executions/{execution_id}/attachments")
async def upload_execution_attachment(
    execution_id: int,
    run_id: int,
    file: UploadFile = File(...),
) -> dict[str, Any]:
    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="添付ファイルは 10MB 以下にしてください")
    filename = file.filename or "evidence.png"
    b64 = base64.b64encode(raw).decode("ascii")
    kiwi_client.call("TestRun.add_attachment", [run_id, filename, b64])
    kiwi_client.call(
        "TestExecution.add_comment",
        [execution_id, f"📎 証跡ファイルを TestRun #{run_id} に添付しました: `{filename}`"],
    )
    return {"ok": True, "filename": filename, "size": len(raw)}

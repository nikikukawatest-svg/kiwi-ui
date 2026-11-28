from __future__ import annotations

from collections import defaultdict
from typing import Any
from fastapi import APIRouter, HTTPException

from ..kiwi_client import kiwi_client
from ..schemas import CaseBulkUpdate, CaseCreate, CaseUpdate

router = APIRouter()


def _fetch_tags_map(case_ids: list[int]) -> dict[int, list[str]]:
    tags_by_case: dict[int, list[str]] = defaultdict(list)
    if not case_ids:
        return tags_by_case
    tags = kiwi_client.call("Tag.filter", [{"case__in": case_ids}]) or []
    for t in tags:
        cid = t.get("case")
        name = t.get("name")
        if cid is not None and name:
            if name not in tags_by_case[cid]:
                tags_by_case[cid].append(name)
    return tags_by_case


def _enrich_cases(cases: list[dict[str, Any]]) -> list[dict[str, Any]]:
    meta = kiwi_client.get_meta()
    status_map = {s["id"]: s for s in meta["case_statuses"]}
    priority_map = {p["id"]: p for p in meta["priorities"]}
    category_map = {c["id"]: c for c in meta["categories"]}
    user_map = {u["id"]: u.get("username", "") for u in meta["users"]}

    case_ids = [c["id"] for c in cases]
    tags_map = _fetch_tags_map(case_ids)

    enriched = []
    for c in cases:
        st = status_map.get(c.get("case_status"), {})
        pr = priority_map.get(c.get("priority"), {})
        cat = category_map.get(c.get("category"), {})
        enriched.append(
            {
                **c,
                "case_status_name": st.get("name", ""),
                "case_status_is_confirmed": st.get("is_confirmed", False),
                "priority_value": pr.get("value", ""),
                "category_name": cat.get("name", ""),
                "author_username": user_map.get(c.get("author"), ""),
                "tags": sorted(tags_map.get(c["id"], [])),
            }
        )
    return enriched


@router.get("/cases")
def list_cases(
    plan_id: int | None = None,
    product_id: int | None = None,
    status_id: int | None = None,
    priority_id: int | None = None,
    tag: str | None = None,
    q: str | None = None,
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if plan_id is not None:
        query["plan"] = plan_id
    if product_id is not None:
        query["category__product"] = product_id
    if status_id is not None:
        query["case_status"] = status_id
    if priority_id is not None:
        query["priority"] = priority_id
    if tag:
        query["tag__name"] = tag

    cases = kiwi_client.call("TestCase.filter", [query]) or []
    enriched = _enrich_cases(cases)

    if q and q.strip():
        q_lower = q.strip().lower()
        enriched = [
            c
            for c in enriched
            if q_lower in str(c.get("id", "")).lower()
            or q_lower in str(c.get("summary", "")).lower()
            or q_lower in str(c.get("text", "")).lower()
            or any(q_lower in t.lower() for t in c.get("tags", []))
        ]

    enriched.sort(key=lambda x: x.get("id", 0))
    return enriched


@router.get("/cases/{case_id}")
def get_case(case_id: int) -> dict[str, Any]:
    cases = kiwi_client.call("TestCase.filter", [{"id": case_id}]) or []
    if not cases:
        raise HTTPException(status_code=404, detail=f"TestCase ID={case_id} が見つかりません")
    return _enrich_cases(cases)[0]


@router.post("/cases")
def create_case(payload: CaseCreate) -> dict[str, Any]:
    meta = kiwi_client.get_meta()
    product_id = payload.product_id
    if product_id is None and payload.plan_id is not None:
        plans = kiwi_client.call("TestPlan.filter", [{"id": payload.plan_id}]) or []
        if not plans:
            raise HTTPException(
                status_code=404, detail=f"TestPlan ID={payload.plan_id} が見つかりません"
            )
        product_id = plans[0]["product"]

    category_id = payload.category_id
    if category_id is None:
        cats = [c for c in meta["categories"] if product_id is None or c.get("product") == product_id]
        if cats:
            category_id = cats[0]["id"]
        elif product_id is not None:
            created_cat = kiwi_client.call(
                "Category.create", [{"product": product_id, "name": "Functional"}]
            )
            category_id = created_cat["id"]
            kiwi_client.invalidate_meta_cache()
        else:
            raise HTTPException(status_code=400, detail="category_id または plan_id を指定してください")

    priority_id = payload.priority_id
    if priority_id is None:
        p2 = next((p for p in meta["priorities"] if p.get("value") == "P2"), None)
        priority_id = p2["id"] if p2 else meta["priorities"][0]["id"]

    status_id = payload.case_status_id
    if status_id is None:
        target_name = (payload.case_status_name or "PROPOSED").upper()
        matched = next(
            (s for s in meta["case_statuses"] if str(s.get("name", "")).upper() == target_name),
            None,
        )
        status_id = matched["id"] if matched else meta["case_statuses"][0]["id"]

    case = kiwi_client.call(
        "TestCase.create",
        [
            {
                "summary": payload.summary,
                "text": payload.text,
                "category": category_id,
                "priority": priority_id,
                "case_status": status_id,
                "is_automated": payload.is_automated,
            }
        ],
    )

    if payload.plan_id is not None:
        kiwi_client.call("TestPlan.add_case", [payload.plan_id, case["id"]])

    for tag_name in payload.tags:
        cleaned = tag_name.strip()
        if cleaned:
            kiwi_client.call("TestCase.add_tag", [case["id"], cleaned])

    return get_case(case["id"])


@router.patch("/cases/{case_id}")
def update_case(case_id: int, payload: CaseUpdate) -> dict[str, Any]:
    values: dict[str, Any] = {}
    if payload.summary is not None:
        values["summary"] = payload.summary
    if payload.text is not None:
        values["text"] = payload.text
    if payload.case_status_id is not None:
        values["case_status"] = payload.case_status_id
    if payload.priority_id is not None:
        values["priority"] = payload.priority_id
    if payload.category_id is not None:
        values["category"] = payload.category_id
    if payload.is_automated is not None:
        values["is_automated"] = payload.is_automated

    if values:
        kiwi_client.call("TestCase.update", [case_id, values])

    if payload.tags is not None:
        existing_tags = set(_fetch_tags_map([case_id]).get(case_id, []))
        desired_tags = {t.strip() for t in payload.tags if t.strip()}
        for t in sorted(desired_tags - existing_tags):
            kiwi_client.call("TestCase.add_tag", [case_id, t])
        for t in sorted(existing_tags - desired_tags):
            kiwi_client.call("TestCase.remove_tag", [case_id, t])

    return get_case(case_id)


@router.post("/cases/bulk-update")
def bulk_update_cases(payload: CaseBulkUpdate) -> dict[str, Any]:
    values: dict[str, Any] = {}
    if payload.case_status_id is not None:
        values["case_status"] = payload.case_status_id
    if payload.priority_id is not None:
        values["priority"] = payload.priority_id
    if payload.is_automated is not None:
        values["is_automated"] = payload.is_automated

    updated_count = 0
    errors: list[dict[str, Any]] = []
    for cid in payload.case_ids:
        try:
            if values:
                kiwi_client.call("TestCase.update", [cid, values])
            for t in payload.add_tags:
                cleaned = t.strip()
                if cleaned:
                    kiwi_client.call("TestCase.add_tag", [cid, cleaned])
            for t in payload.remove_tags:
                cleaned = t.strip()
                if cleaned:
                    kiwi_client.call("TestCase.remove_tag", [cid, cleaned])
            if payload.remove_from_plan and payload.plan_id is not None:
                kiwi_client.call("TestPlan.remove_case", [payload.plan_id, cid])
            updated_count += 1
        except Exception as exc:  # noqa: BLE001
            errors.append({"case_id": cid, "error": str(exc)})

    return {"updated_count": updated_count, "errors": errors}


@router.delete("/plans/{plan_id}/cases/{case_id}")
def remove_case_from_plan(plan_id: int, case_id: int) -> dict[str, Any]:
    kiwi_client.call("TestPlan.remove_case", [plan_id, case_id])
    return {"ok": True, "plan_id": plan_id, "case_id": case_id}

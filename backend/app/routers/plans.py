from __future__ import annotations

from typing import Any
from fastapi import APIRouter, HTTPException

from ..config import settings
from ..kiwi_client import kiwi_client
from ..schemas import PlanCreate, PlanUpdate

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
    products = {p["id"]: p["name"] for p in (kiwi_client.call("Product.filter", [{}]) or [])}

    q_lower = q.strip().lower() if q else ""
    result = []
    for pl in plans:
        if q_lower:
            haystack = f"{pl.get('id', '')} {pl.get('name', '')} {pl.get('text', '')}".lower()
            if q_lower not in haystack:
                continue
        result.append(
            {
                **pl,
                "product_name": products.get(pl.get("product"), ""),
                "type_name": plan_types.get(pl.get("type"), ""),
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

from __future__ import annotations

from typing import Any
from fastapi import APIRouter

from ..kiwi_client import kiwi_client
from ..schemas import CategoryCreate, ProductCreate, VersionCreate
from .dashboard import _summarize_executions

router = APIRouter()


@router.get("/products")
def list_products() -> list[dict[str, Any]]:
    products = kiwi_client.call("Product.filter", [{}]) or []
    versions = kiwi_client.call("Version.filter", [{}]) or []
    categories = kiwi_client.call("Category.filter", [{}]) or []

    versions_by_prod: dict[int, list[dict[str, Any]]] = {}
    for v in versions:
        versions_by_prod.setdefault(v.get("product"), []).append(v)

    cats_by_prod: dict[int, list[dict[str, Any]]] = {}
    for c in categories:
        cats_by_prod.setdefault(c.get("product"), []).append(c)

    result = []
    for p in products:
        pid = p["id"]
        result.append(
            {
                **p,
                "versions": versions_by_prod.get(pid, []),
                "categories": cats_by_prod.get(pid, []),
            }
        )
    return result


@router.get("/products/case-summary")
def get_product_case_summary(product_id: int | None = None) -> dict[str, Any]:
    """Product（または全 Product）のテストケース状態と最新 TestRun 実行結果を返す。"""
    meta = kiwi_client.get_meta()
    case_status_map = {s["id"]: s for s in meta["case_statuses"]}
    exec_status_map = {s["id"]: s for s in meta["execution_statuses"]}

    case_query: dict[str, Any] = {}
    if product_id is not None:
        case_query["category__product"] = product_id
    cases = kiwi_client.call("TestCase.filter", [case_query]) or []

    case_statuses: dict[str, int] = {
        str(s.get("name", "")).upper(): 0 for s in meta["case_statuses"] if s.get("name")
    }
    for c in cases:
        st_name = str(
            case_status_map.get(c.get("case_status"), {}).get("name", "UNKNOWN")
        ).upper()
        case_statuses[st_name] = case_statuses.get(st_name, 0) + 1

    plan_query: dict[str, Any] = {}
    if product_id is not None:
        plan_query["product"] = product_id
    plans = kiwi_client.call("TestPlan.filter", [plan_query]) or []
    plan_map = {p["id"]: p for p in plans}

    runs: list[dict[str, Any]] = []
    if product_id is None:
        runs = kiwi_client.call("TestRun.filter", [{}]) or []
    elif plans:
        runs = kiwi_client.call("TestRun.filter", [{"plan__in": list(plan_map.keys())}]) or []

    runs.sort(key=lambda r: r.get("id", 0), reverse=True)

    latest_run = None
    if runs:
        lr = runs[0]
        execs = kiwi_client.call("TestExecution.filter", [{"run": lr["id"]}]) or []
        latest_run = {
            "id": lr["id"],
            "summary": lr.get("summary", ""),
            "plan_id": lr.get("plan"),
            "plan_name": plan_map.get(lr.get("plan"), {}).get("name", ""),
            "start_date": lr.get("start_date"),
            "stop_date": lr.get("stop_date"),
            "stats": _summarize_executions(execs, exec_status_map),
        }

    return {
        "product_id": product_id,
        "total_cases": len(cases),
        "case_statuses": case_statuses,
        "plan_count": len(plans),
        "run_count": len(runs),
        "latest_run": latest_run,
    }


@router.post("/products")
def create_product(payload: ProductCreate) -> dict[str, Any]:
    cls_id = payload.classification_id
    if cls_id is None:
        classifications = kiwi_client.call("Classification.filter", [{}]) or []
        if classifications:
            cls_id = classifications[0]["id"]
        else:
            created_cls = kiwi_client.call("Classification.create", [{"name": "Internal System"}])
            cls_id = created_cls["id"]

    product = kiwi_client.call(
        "Product.create",
        [
            {
                "name": payload.name,
                "classification": cls_id,
                "description": payload.description or payload.name,
            }
        ],
    )
    version = kiwi_client.call(
        "Version.create",
        [{"product": product["id"], "value": payload.version or "1.0.0"}],
    )
    # 既定カテゴリが無ければ Functional を作成
    existing_cats = kiwi_client.call("Category.filter", [{"product": product["id"]}]) or []
    if not existing_cats:
        kiwi_client.call(
            "Category.create", [{"product": product["id"], "name": "Functional"}]
        )
    kiwi_client.invalidate_meta_cache()
    return {"product": product, "version": version}


@router.get("/products/{product_id}/versions")
def list_versions(product_id: int) -> list[dict[str, Any]]:
    return kiwi_client.call("Version.filter", [{"product": product_id}]) or []


@router.post("/products/{product_id}/versions")
def create_version(product_id: int, payload: VersionCreate) -> dict[str, Any]:
    return kiwi_client.call("Version.create", [{"product": product_id, "value": payload.value}])


@router.get("/products/{product_id}/categories")
def list_categories(product_id: int) -> list[dict[str, Any]]:
    return kiwi_client.call("Category.filter", [{"product": product_id}]) or []


@router.post("/products/{product_id}/categories")
def create_category(product_id: int, payload: CategoryCreate) -> dict[str, Any]:
    cat = kiwi_client.call(
        "Category.create",
        [{"product": product_id, "name": payload.name, "description": payload.description}],
    )
    kiwi_client.invalidate_meta_cache()
    return cat

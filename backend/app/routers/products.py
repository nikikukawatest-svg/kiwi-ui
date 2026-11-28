from __future__ import annotations

from typing import Any
from fastapi import APIRouter

from ..kiwi_client import kiwi_client
from ..schemas import CategoryCreate, ProductCreate, VersionCreate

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

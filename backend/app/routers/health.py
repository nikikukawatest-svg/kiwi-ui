from __future__ import annotations

from typing import Any
from fastapi import APIRouter

from ..config import settings
from ..kiwi_client import kiwi_client

router = APIRouter()


@router.get("/health")
def get_health() -> dict[str, Any]:
    user = kiwi_client.get_current_user()
    return {
        "status": "ok",
        "kiwi_url": settings.kiwi_url,
        "username": settings.kiwi_username,
        "user": user,
        "loaded_env_files": settings.loaded_env_files,
        "sync_script_exists": settings.sync_script_path.is_file(),
        "sync_script_path": str(settings.sync_script_path),
    }


@router.get("/meta")
def get_meta(refresh: bool = False) -> dict[str, Any]:
    return kiwi_client.get_meta(force_refresh=refresh)


@router.post("/meta/refresh")
def refresh_meta() -> dict[str, Any]:
    kiwi_client.invalidate_meta_cache()
    return kiwi_client.get_meta(force_refresh=True)

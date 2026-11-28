from __future__ import annotations

import threading
import time
from typing import Any

import httpx

from .config import Settings, settings


class KiwiRPCError(RuntimeError):
    """Kiwi TCMS JSON-RPC 2.0 呼び出し時のエラー。"""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class KiwiRPCClient:
    """セッション維持・自動再ログイン・マスタキャッシュ付き Kiwi JSON-RPC 2.0 クライアント。"""

    META_TTL_SECONDS = 60.0

    def __init__(self, cfg: Settings) -> None:
        self.cfg = cfg
        self._lock = threading.RLock()
        self._req_id = 0
        self._logged_in = False
        self._http = httpx.Client(
            verify=cfg.kiwi_ssl_verify,
            timeout=httpx.Timeout(30.0, connect=10.0),
            follow_redirects=True,
        )
        self._meta_cache: dict[str, Any] | None = None
        self._meta_cached_at: float = 0.0

    def _validate_config(self) -> None:
        missing = [
            name
            for name, val in [
                ("KIWI_TCMS_URL", self.cfg.kiwi_url),
                ("KIWI_TCMS_USERNAME", self.cfg.kiwi_username),
                ("KIWI_TCMS_PASSWORD", self.cfg.kiwi_password),
            ]
            if not val
        ]
        if missing:
            raise KiwiRPCError(
                f"Kiwi TCMS 接続設定が未設定です: {', '.join(missing)} (.env.kiwi を確認してください)",
                status_code=503,
            )

    def _raw_call(self, method: str, params: Any = None) -> Any:
        self._validate_config()
        with self._lock:
            self._req_id += 1
            req_id = self._req_id

        payload: dict[str, Any] = {
            "jsonrpc": "2.0",
            "method": method,
            "id": req_id,
        }
        if params is not None:
            payload["params"] = params

        try:
            resp = self._http.post(
                self.cfg.kiwi_url,
                json=payload,
                headers={"Content-Type": "application/json"},
            )
        except httpx.HTTPError as exc:
            raise KiwiRPCError(
                f"Kiwi TCMS サーバーへ接続できません ({self.cfg.kiwi_url}): {exc}",
                status_code=503,
            ) from exc

        if resp.status_code in (401, 403):
            raise KiwiRPCError(f"AUTH_REQUIRED: HTTP {resp.status_code}", status_code=401)
        if resp.status_code >= 400:
            raise KiwiRPCError(
                f"HTTP {resp.status_code} エラー ({method}): {resp.text[:400]}",
                status_code=502,
            )

        try:
            parsed = resp.json()
        except ValueError as exc:
            raise KiwiRPCError(
                f"Kiwi からの応答が JSON ではありません ({method}): {resp.text[:200]}",
                status_code=502,
            ) from exc

        if parsed.get("error") is not None:
            err = parsed["error"]
            err_msg = err.get("message", str(err)) if isinstance(err, dict) else str(err)
            lowered = err_msg.lower()
            if "login" in lowered or "permission" in lowered or "auth" in lowered:
                raise KiwiRPCError(f"AUTH_REQUIRED: {err_msg}", status_code=401)
            raise KiwiRPCError(f"Kiwi RPC エラー ({method}): {err_msg}", status_code=400)

        return parsed.get("result")

    def ensure_login(self, force: bool = False) -> None:
        with self._lock:
            if self._logged_in and not force:
                return
            self._http.cookies.clear()
            self._raw_call("Auth.login", [self.cfg.kiwi_username, self.cfg.kiwi_password])
            self._logged_in = True

    def call(self, method: str, params: Any = None) -> Any:
        self.ensure_login()
        try:
            return self._raw_call(method, params)
        except KiwiRPCError as exc:
            if exc.status_code == 401 or "AUTH_REQUIRED" in str(exc):
                self.ensure_login(force=True)
                return self._raw_call(method, params)
            raise

    def invalidate_meta_cache(self) -> None:
        with self._lock:
            self._meta_cache = None
            self._meta_cached_at = 0.0

    def get_meta(self, force_refresh: bool = False) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            if (
                not force_refresh
                and self._meta_cache is not None
                and (now - self._meta_cached_at) < self.META_TTL_SECONDS
            ):
                return self._meta_cache

        meta = {
            "case_statuses": self.call("TestCaseStatus.filter", [{}]) or [],
            "execution_statuses": self.call("TestExecutionStatus.filter", [{}]) or [],
            "priorities": self.call("Priority.filter", [{}]) or [],
            "plan_types": self.call("PlanType.filter", [{}]) or [],
            "categories": self.call("Category.filter", [{}]) or [],
            "classifications": self.call("Classification.filter", [{}]) or [],
            "users": self.call("User.filter", [{}]) or [],
        }
        with self._lock:
            self._meta_cache = meta
            self._meta_cached_at = time.monotonic()
        return meta

    def get_current_user(self) -> dict[str, Any] | None:
        users = self.call("User.filter", [{"username": self.cfg.kiwi_username}]) or []
        return users[0] if users else None


kiwi_client = KiwiRPCClient(settings)

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class Settings:
    kiwi_url: str = ""
    kiwi_username: str = ""
    kiwi_password: str = ""
    kiwi_ssl_verify: bool = True
    default_version: str = "1.0.0"
    default_plan_type: str = "Integration"
    default_build: str = "local-dev"
    sync_script_path: Path = field(
        default_factory=lambda: Path.home()
        / ".gemini"
        / "config"
        / "skills"
        / "kiwi-browser-test"
        / "scripts"
        / "sync_kiwi_specs.py"
    )
    data_dir: Path = field(
        default_factory=lambda: Path(__file__).resolve().parent.parent.parent / ".data"
    )
    loaded_env_files: list[str] = field(default_factory=list)


def _load_env_file(env_path: Path) -> bool:
    if not env_path.is_file():
        return False
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)
    return True


def load_settings() -> Settings:
    project_root = Path(__file__).resolve().parent.parent.parent
    candidates = [
        project_root / ".env.kiwi",
        project_root / ".env",
        Path.home() / ".config" / "kiwi-tcms" / ".env.kiwi",
        Path.home()
        / ".gemini"
        / "config"
        / "skills"
        / "kiwi-browser-test"
        / ".env.kiwi",
    ]
    loaded: list[str] = []
    seen: set[Path] = set()
    for path in candidates:
        resolved = path.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        if _load_env_file(resolved):
            loaded.append(str(resolved))

    ssl_raw = os.environ.get("KIWI_TCMS_SSL_VERIFY", "true").strip().lower()
    ssl_verify = ssl_raw not in {"0", "false", "no"}

    sync_script_env = os.environ.get("KIWI_SYNC_SCRIPT", "").strip()
    sync_script_path = (
        Path(sync_script_env).expanduser()
        if sync_script_env
        else Path.home()
        / ".gemini"
        / "config"
        / "skills"
        / "kiwi-browser-test"
        / "scripts"
        / "sync_kiwi_specs.py"
    )

    data_dir = Path(
        os.environ.get("KIWI_UI_DATA_DIR", str(project_root / ".data"))
    ).expanduser()
    data_dir.mkdir(parents=True, exist_ok=True)

    return Settings(
        kiwi_url=os.environ.get("KIWI_TCMS_URL", "").strip(),
        kiwi_username=os.environ.get("KIWI_TCMS_USERNAME", "").strip(),
        kiwi_password=os.environ.get("KIWI_TCMS_PASSWORD", "").strip(),
        kiwi_ssl_verify=ssl_verify,
        default_version=os.environ.get("KIWI_VERSION", "1.0.0").strip() or "1.0.0",
        default_plan_type=os.environ.get("KIWI_PLAN_TYPE", "Integration").strip()
        or "Integration",
        default_build=os.environ.get("KIWI_BUILD", "local-dev").strip() or "local-dev",
        sync_script_path=sync_script_path,
        data_dir=data_dir,
        loaded_env_files=loaded,
    )


settings = load_settings()

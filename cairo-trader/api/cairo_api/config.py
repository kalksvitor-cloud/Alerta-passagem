"""Configuração via variáveis de ambiente."""
import os
from dataclasses import dataclass


def _bool(name: str, default: bool) -> bool:
    v = os.environ.get(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "sim", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    database_url: str = os.environ.get("DATABASE_URL", "postgresql://cairo:cairo@localhost:5432/cairo")
    timezone: str = os.environ.get("CAIRO_TZ", "America/Sao_Paulo")
    cookie_secure: bool = _bool("COOKIE_SECURE", True)
    session_hours: int = int(os.environ.get("SESSION_HOURS", "12"))
    heartbeat_timeout_s: int = int(os.environ.get("HEARTBEAT_TIMEOUT_S", "30"))
    command_ttl_min: int = int(os.environ.get("COMMAND_TTL_MIN", "10"))
    realtime: bool = _bool("REALTIME", True)
    max_batch: int = int(os.environ.get("INGEST_MAX_BATCH", "500"))


settings = Settings()

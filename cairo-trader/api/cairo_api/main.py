"""Aplicação FastAPI do CAIRO AI TRADER Web Dashboard.

Executar:  uvicorn cairo_api.main:app --host 0.0.0.0 --port 8000
"""
from __future__ import annotations

import asyncio
import contextlib
import datetime as dt
import decimal
import json
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from . import auth, realtime, routes
from .config import settings
from .db import close_pool, migrate, pool


class _Enc(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, (dt.datetime, dt.date)):
            return o.isoformat()
        if isinstance(o, decimal.Decimal):
            return float(o)
        return super().default(o)


class FastJSON(JSONResponse):
    def render(self, content) -> bytes:
        return json.dumps(content, cls=_Enc, ensure_ascii=False, allow_nan=False).encode()


@asynccontextmanager
async def lifespan(app: FastAPI):
    migrate()
    pool()
    task = asyncio.create_task(realtime.listen_forever()) if settings.realtime else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
    close_pool()


app = FastAPI(title="CAIRO AI TRADER — Dashboard API", default_response_class=FastJSON, lifespan=lifespan,
              docs_url=None, redoc_url=None)
app.include_router(auth.router)
app.include_router(routes.api)
app.include_router(routes.executor)
app.include_router(realtime.router)


@app.middleware("http")
async def security_headers(request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    resp.headers.setdefault("Cache-Control", "no-store")
    return resp

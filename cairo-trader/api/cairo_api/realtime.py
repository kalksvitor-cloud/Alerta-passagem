"""WebSocket: repassa avisos de mudança (pg_notify 'cairo') aos navegadores da conta."""
from __future__ import annotations

import asyncio
import json
import logging

import psycopg
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .auth import ws_user
from .config import settings

log = logging.getLogger("cairo.realtime")
router = APIRouter()


class Hub:
    def __init__(self) -> None:
        self.clients: dict[int, set[WebSocket]] = {}

    def add(self, account_id: int, ws: WebSocket) -> None:
        self.clients.setdefault(account_id, set()).add(ws)

    def remove(self, account_id: int, ws: WebSocket) -> None:
        self.clients.get(account_id, set()).discard(ws)

    async def publish(self, msg: dict) -> None:
        targets = list(self.clients.get(int(msg.get("account_id", 0)), ()))
        for ws in targets:
            try:
                await ws.send_text(json.dumps(msg))
            except Exception:  # noqa: BLE001
                self.remove(int(msg["account_id"]), ws)


hub = Hub()


async def listen_forever() -> None:
    """Escuta NOTIFY no PostgreSQL com reconexão automática."""
    delay = 1.0
    while True:
        try:
            async with await psycopg.AsyncConnection.connect(settings.database_url, autocommit=True) as conn:
                await conn.execute("LISTEN cairo")
                delay = 1.0
                async for n in conn.notifies():
                    try:
                        await hub.publish(json.loads(n.payload))
                    except (ValueError, KeyError):
                        continue
        except asyncio.CancelledError:
            raise
        except Exception as e:  # noqa: BLE001
            log.warning("listener caiu (%s); reconectando em %.0fs", e, delay)
            await asyncio.sleep(delay)
            delay = min(delay * 2, 30)


@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket, account_id: int):
    user = await asyncio.to_thread(ws_user, ws)
    if not user:
        await ws.close(code=4401)
        return
    await ws.accept()
    hub.add(account_id, ws)
    try:
        await ws.send_text(json.dumps({"account_id": account_id, "kinds": ["hello"]}))
        while True:
            # Mantém a conexão; o cliente envia "ping" periodicamente.
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_text('{"kinds":["pong"]}')
    except WebSocketDisconnect:
        pass
    finally:
        hub.remove(account_id, ws)

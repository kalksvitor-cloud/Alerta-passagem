from __future__ import annotations

import json
import logging
import sqlite3
import ssl
import threading
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Optional

log = logging.getLogger("cairo_bridge")


@dataclass
class Command:
    id: int
    command: str  # 'pausar_entradas' | 'retomar_entradas'
    reason: Optional[str]


# O callback do motor devolve (aplicado: bool, mensagem: str).
CommandHandler = Callable[[Command], "tuple[bool, str]"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _iso(v: Any) -> Any:
    if isinstance(v, datetime):
        if v.tzinfo is None:
            v = v.replace(tzinfo=timezone.utc)
        return v.astimezone(timezone.utc).isoformat()
    return v


class _Outbox:
    """Fila persistente em SQLite (WAL). Segura para uso entre threads."""

    def __init__(self, path: str):
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA synchronous=NORMAL")
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT UNIQUE, "
            "type TEXT, ts TEXT, payload TEXT, attempts INTEGER DEFAULT 0)"
        )
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS dead (seq INTEGER, uid TEXT, type TEXT, payload TEXT, error TEXT, at TEXT)"
        )
        self._db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)")
        self._db.execute("CREATE TABLE IF NOT EXISTS seen_commands (id INTEGER PRIMARY KEY, status TEXT)")

    def put(self, type_: str, payload: dict, ts: str) -> str:
        uid = str(uuid.uuid4())
        with self._lock:
            self._db.execute("INSERT INTO outbox (uid, type, ts, payload) VALUES (?,?,?,?)",
                             (uid, type_, ts, json.dumps(payload, default=_iso)))
        return uid

    def take(self, n: int) -> list:
        with self._lock:
            return self._db.execute(
                "SELECT seq, uid, type, ts, payload FROM outbox ORDER BY seq LIMIT ?", (n,)
            ).fetchall()

    def done(self, uids: list) -> None:
        if not uids:
            return
        with self._lock:
            self._db.executemany("DELETE FROM outbox WHERE uid=?", [(u,) for u in uids])

    def dead(self, row, error: str) -> None:
        with self._lock:
            self._db.execute("INSERT INTO dead VALUES (?,?,?,?,?,?)", (*row[:3], row[4], error, _now_iso()))
            self._db.execute("DELETE FROM outbox WHERE uid=?", (row[1],))

    def size(self) -> int:
        with self._lock:
            return self._db.execute("SELECT count(*) FROM outbox").fetchone()[0]

    def get(self, k: str, default=None):
        with self._lock:
            r = self._db.execute("SELECT v FROM kv WHERE k=?", (k,)).fetchone()
        return json.loads(r[0]) if r else default

    def set(self, k: str, v) -> None:
        with self._lock:
            self._db.execute("INSERT OR REPLACE INTO kv VALUES (?,?)", (k, json.dumps(v)))

    def command_seen(self, cid: int):
        with self._lock:
            r = self._db.execute("SELECT status FROM seen_commands WHERE id=?", (cid,)).fetchone()
        return r[0] if r else None

    def mark_command(self, cid: int, status: str) -> None:
        with self._lock:
            self._db.execute("INSERT OR REPLACE INTO seen_commands VALUES (?,?)", (cid, status))


class CairoBridge:
    def __init__(
        self,
        api_url: str,
        token: str,
        instance_id: str,
        outbox_path: str = "cairo_outbox.db",
        on_command: Optional[CommandHandler] = None,
        batch_size: int = 200,
        flush_interval_s: float = 1.0,
        command_poll_s: float = 5.0,
        timeout_s: float = 5.0,
        ssl_context: Optional[ssl.SSLContext] = None,
        transport: Optional[Callable[[str, str, Optional[bytes]], "tuple[int, bytes]"]] = None,
    ):
        self.api_url = api_url.rstrip("/")
        self._token = token
        self.instance_id = instance_id
        self.outbox = _Outbox(outbox_path)
        self.on_command = on_command
        self.batch_size = batch_size
        self.flush_interval_s = flush_interval_s
        self.command_poll_s = command_poll_s
        self.timeout_s = timeout_s
        self._ssl = ssl_context
        self._transport = transport or self._http
        self._stop = threading.Event()
        self._threads: list = []
        self.last_ok_at: Optional[float] = None
        self.last_error: Optional[str] = None

    # ------------------------------------------------------------ ciclo de vida
    def start(self) -> "CairoBridge":
        for target, name in ((self._sender_loop, "cairo-sender"), (self._command_loop, "cairo-commands")):
            t = threading.Thread(target=target, name=name, daemon=True)
            t.start()
            self._threads.append(t)
        return self

    def stop(self, flush_timeout_s: float = 3.0) -> None:
        deadline = time.monotonic() + flush_timeout_s
        while self.outbox.size() and time.monotonic() < deadline:
            if not self.flush_once():
                break
        self._stop.set()
        for t in self._threads:
            t.join(timeout=2)

    @property
    def entries_paused_by_dashboard(self) -> bool:
        """Último estado de pausa aplicado pelo motor via painel (persistido localmente)."""
        return bool(self.outbox.get("entries_paused", False))

    # ------------------------------------------------------------ publicação (não bloqueante)
    def publish(self, type_: str, payload: dict, ts: Optional[datetime] = None) -> Optional[str]:
        try:
            return self.outbox.put(type_, payload, _iso(ts) if ts else _now_iso())
        except Exception as e:  # nunca propagar para o motor
            log.error("falha ao gravar no outbox: %s", e)
            return None

    def heartbeat(self, *, mt5_connected: bool, trade_allowed: bool, robot_state: str, entries_paused: bool,
                  version: str = "", latency_ms: Optional[int] = None, message: Optional[str] = None):
        return self.publish("heartbeat", dict(
            mt5_connected=mt5_connected, trade_allowed=trade_allowed, robot_state=robot_state,
            entries_paused=entries_paused, version=version, latency_ms=latency_ms, message=message))

    def account_snapshot(self, *, balance, equity, margin=None, free_margin=None, margin_level=None,
                         floating_pnl=None):
        return self.publish("account_snapshot", dict(
            ts=_now_iso(), balance=balance, equity=equity, margin=margin, free_margin=free_margin,
            margin_level=margin_level, floating_pnl=floating_pnl))

    def risk_state(self, *, max_lot, **fields):
        """max_lot = lote configurado pelo usuário (LIMITE MÁXIMO). Demais campos: ver docs."""
        return self.publish("risk_state", dict(max_lot=max_lot, **fields))

    def decision(self, *, decision_uid: str, symbol: str, outcome: str, direction: Optional[str] = None,
                 score=None, rationale: Optional[str] = None, rejection_reasons=(), timeframes=(),
                 elliott=None, wyckoff=None, price_action=None, smc=None, sizing: Optional[dict] = None,
                 mt5_position_id: Optional[int] = None):
        """Registra a avaliação do motor. Não é execução: 'executada' exige mt5_position_id do MT5."""
        return self.publish("decision", dict(
            decision_uid=decision_uid, ts=_now_iso(), symbol=symbol, outcome=outcome, direction=direction,
            score=score, rationale=rationale, rejection_reasons=list(rejection_reasons),
            timeframes=list(timeframes), elliott=elliott, wyckoff=wyckoff, price_action=price_action, smc=smc,
            sizing=sizing or {}, mt5_position_id=mt5_position_id))

    def deal(self, **deal_fields):
        if not deal_fields.get("mt5_deal_id"):
            raise ValueError("deal exige mt5_deal_id confirmado pelo MT5")
        return self.publish("deal", deal_fields)

    def position_opened(self, **pos):
        if not pos.get("mt5_position_id"):
            raise ValueError("posição exige mt5_position_id confirmado pelo MT5")
        return self.publish("position_opened", pos)

    def position_update(self, **pos):
        return self.publish("position_update", pos)

    def position_closed(self, mt5_position_id: int, closed_at: Optional[datetime] = None):
        return self.publish("position_closed", dict(mt5_position_id=mt5_position_id,
                                                    closed_at=_iso(closed_at) if closed_at else _now_iso()))

    def alert(self, severity: str, code: str, message: str):
        return self.publish("alert", dict(severity=severity, code=code, message=message))

    def log(self, message: str, **extra):
        return self.publish("log", dict(message=message, **extra))

    def history_snapshot(self, date_from: datetime, date_to: datetime, deals: list):
        """Deals do MT5 (history_deals_get) na janela, para reconciliação no painel."""
        return self.publish("history_snapshot", {"from": _iso(date_from), "to": _iso(date_to), "deals": deals})

    # Atalhos para objetos do pacote MetaTrader5
    def deal_from_mt5(self, d):
        from .mt5_adapter import deal_to_dict
        return self.deal(**deal_to_dict(d))

    def position_from_mt5(self, p, opened: bool = False, decision_uid: Optional[str] = None):
        from .mt5_adapter import position_to_dict
        data = position_to_dict(p)
        if decision_uid:
            data["decision_uid"] = decision_uid
        return self.position_opened(**data) if opened else self.position_update(**data)

    # ------------------------------------------------------------ envio
    def _http(self, method: str, path: str, body: Optional[bytes]):
        req = urllib.request.Request(self.api_url + path, data=body, method=method, headers={
            "Authorization": f"Bearer {self._token}", "Content-Type": "application/json",
            "User-Agent": "cairo-bridge/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_s, context=self._ssl) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def flush_once(self) -> bool:
        """Envia um lote. Retorna True se não houve erro de transporte."""
        rows = self.outbox.take(self.batch_size)
        if not rows:
            return True
        events = []
        for seq, uid, typ, ts, payload in rows:
            events.append({"event_uid": uid, "seq": seq, "type": typ, "ts": ts, "payload": json.loads(payload)})
        body = json.dumps({"instance_id": self.instance_id, "events": events}).encode()
        try:
            status, raw = self._transport("POST", "/ingest/events", body)
        except Exception as e:  # noqa: BLE001
            self.last_error = f"transporte: {e}"
            return False
        if status == 200:
            res = json.loads(raw or b"{}")
            bad = {r["event_uid"]: r["error"] for r in res.get("rejected", [])}
            for row in rows:
                if row[1] in bad:
                    log.error("evento %s (%s) rejeitado: %s", row[1], row[2], bad[row[1]])
                    self.outbox.dead(row, bad[row[1]])
            self.outbox.done([r[1] for r in rows if r[1] not in bad])
            self.last_ok_at, self.last_error = time.time(), None
            return True
        if status in (400, 413, 422) and len(rows) > 1:
            self.batch_size = max(1, len(rows) // 2)  # isola o evento problemático
            return True
        if status in (400, 422):
            self.outbox.dead(rows[0], f"HTTP {status}: {raw[:300]!r}")
            return True
        self.last_error = f"HTTP {status}"
        return False

    def _sender_loop(self) -> None:
        backoff = self.flush_interval_s
        while not self._stop.is_set():
            ok = self.flush_once()
            if ok and self.outbox.size():
                continue  # há mais no outbox: segue enviando
            backoff = self.flush_interval_s if ok else min(max(backoff * 2, 1.0), 60.0)
            self._stop.wait(backoff)

    # ------------------------------------------------------------ comandos
    def poll_commands_once(self) -> int:
        try:
            status, raw = self._transport("GET", "/executor/commands", None)
        except Exception as e:  # noqa: BLE001
            self.last_error = f"comandos: {e}"
            return 0
        if status != 200:
            return 0
        handled = 0
        for c in json.loads(raw).get("commands", []):
            cid = int(c["id"])
            if self.outbox.command_seen(cid):
                continue
            cmd = Command(id=cid, command=c["command"], reason=c.get("reason"))
            if self.on_command is None:
                applied, msg = False, "executor sem handler de comandos"
            else:
                try:
                    applied, msg = self.on_command(cmd)
                except Exception as e:  # noqa: BLE001
                    applied, msg = False, f"erro no motor: {e}"
            if applied and cmd.command in ("pausar_entradas", "retomar_entradas"):
                self.outbox.set("entries_paused", cmd.command == "pausar_entradas")
            status_txt = "aplicado" if applied else "recusado"
            self.outbox.mark_command(cid, status_txt)
            self.publish("command_ack", {"command_id": cid, "status": status_txt, "message": msg})
            handled += 1
        return handled

    def _command_loop(self) -> None:
        while not self._stop.is_set():
            self.poll_commands_once()
            self._stop.wait(self.command_poll_s)

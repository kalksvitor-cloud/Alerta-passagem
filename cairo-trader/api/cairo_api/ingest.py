"""Ingestão de eventos do executor MT5.

Regras:
* Idempotente por `event_uid`.
* Execuções só entram com tickets do MT5 (deal/position). Decisões ficam separadas.
* Vigia independente: sinaliza violações das regras do Adendo, sem interferir na execução.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import psycopg

from . import audit

# Telemetria de alta frequência: aplicada, mas não gravada no registro auditável.
TELEMETRY = {"heartbeat", "account_snapshot", "position_update"}
AUDITED = {
    "risk_state", "decision", "deal", "position_opened", "position_closed",
    "alert", "log", "history_snapshot", "command_ack",
}
ALL_TYPES = TELEMETRY | AUDITED


class EventError(ValueError):
    pass


# ---------------------------------------------------------------- utilidades
def _ts(v: Any, field: str = "ts") -> datetime:
    if isinstance(v, datetime):
        dt = v
    elif isinstance(v, (int, float)):
        dt = datetime.fromtimestamp(v, tz=timezone.utc)
    elif isinstance(v, str) and v:
        try:
            dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
        except ValueError as e:
            raise EventError(f"{field} inválido: {v!r}") from e
    else:
        raise EventError(f"{field} ausente")
    if dt.tzinfo is None:
        raise EventError(f"{field} sem fuso horário (use UTC)")
    return dt


def _req(p: dict, *fields: str) -> None:
    missing = [f for f in fields if p.get(f) in (None, "")]
    if missing:
        raise EventError("campos obrigatórios ausentes: " + ", ".join(missing))


def _side(v: Any) -> str:
    v = str(v).lower()
    if v not in ("buy", "sell"):
        raise EventError(f"side inválido: {v!r}")
    return v


def _num(v: Any) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v))
    except Exception as e:  # noqa: BLE001
        raise EventError(f"número inválido: {v!r}") from e


def _alert(conn, account_id: int, severity: str, code: str, message: str, source: str = "vigia") -> None:
    # Evita repetir o mesmo alerta aberto em sequência.
    dup = conn.execute(
        """SELECT 1 FROM alerts WHERE account_id=%s AND code=%s AND message=%s
           AND acknowledged_at IS NULL AND ts > now() - interval '10 minutes'""",
        (account_id, code, message),
    ).fetchone()
    if dup:
        return
    conn.execute(
        "INSERT INTO alerts (account_id, severity, code, message, source) VALUES (%s,%s,%s,%s,%s)",
        (account_id, severity, code, message, source),
    )


def _max_lot(conn, account_id: int) -> Decimal | None:
    r = conn.execute("SELECT max_lot FROM risk_state WHERE account_id=%s", (account_id,)).fetchone()
    return r["max_lot"] if r else None


# ---------------------------------------------------------------- handlers
def h_heartbeat(conn, acc: int, p: dict, ev: dict) -> set[str]:
    state = p.get("robot_state", "desconhecido")
    if state not in ("ativo", "pausado", "bloqueado", "parado", "desconhecido"):
        raise EventError(f"robot_state inválido: {state!r}")
    prev = conn.execute("SELECT mt5_connected FROM executor_status WHERE account_id=%s", (acc,)).fetchone()
    conn.execute(
        """INSERT INTO executor_status (account_id, instance_id, version, last_heartbeat_at, mt5_connected,
                                        trade_allowed, robot_state, entries_paused, latency_ms, message, updated_at)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
           ON CONFLICT (account_id) DO UPDATE SET
             instance_id=EXCLUDED.instance_id, version=EXCLUDED.version,
             last_heartbeat_at=GREATEST(executor_status.last_heartbeat_at, EXCLUDED.last_heartbeat_at),
             mt5_connected=EXCLUDED.mt5_connected, trade_allowed=EXCLUDED.trade_allowed,
             robot_state=EXCLUDED.robot_state, entries_paused=EXCLUDED.entries_paused,
             latency_ms=EXCLUDED.latency_ms, message=EXCLUDED.message, updated_at=now()""",
        (acc, ev.get("instance_id"), p.get("version"), _ts(ev["ts"]), bool(p.get("mt5_connected")),
         bool(p.get("trade_allowed")), state, bool(p.get("entries_paused")), p.get("latency_ms"),
         p.get("message")),
    )
    if prev and prev["mt5_connected"] and not p.get("mt5_connected"):
        _alert(conn, acc, "critico", "mt5_desconectado", "Executor reporta perda de conexão com o MT5.", "executor")
    return {"status"}


def h_account_snapshot(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "balance", "equity")
    conn.execute(
        """INSERT INTO account_snapshots (account_id, ts, balance, equity, margin, free_margin, margin_level, floating_pnl)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (acc, _ts(p.get("ts", ev["ts"])), _num(p["balance"]), _num(p["equity"]), _num(p.get("margin")),
         _num(p.get("free_margin")), _num(p.get("margin_level")), _num(p.get("floating_pnl"))),
    )
    return {"account"}


def h_risk_state(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "max_lot")
    known = {"max_lot", "risk_per_trade_pct", "daily_loss_limit", "daily_loss_used", "max_exposure_pct",
             "current_exposure_pct", "max_open_positions", "open_positions", "new_entries_blocked", "block_reason"}
    extra = {k: v for k, v in p.items() if k not in known}
    conn.execute(
        """INSERT INTO risk_state (account_id, max_lot, risk_per_trade_pct, daily_loss_limit, daily_loss_used,
                                   max_exposure_pct, current_exposure_pct, max_open_positions, open_positions,
                                   new_entries_blocked, block_reason, extra, updated_at)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb, now())
           ON CONFLICT (account_id) DO UPDATE SET
             max_lot=EXCLUDED.max_lot, risk_per_trade_pct=EXCLUDED.risk_per_trade_pct,
             daily_loss_limit=EXCLUDED.daily_loss_limit, daily_loss_used=EXCLUDED.daily_loss_used,
             max_exposure_pct=EXCLUDED.max_exposure_pct, current_exposure_pct=EXCLUDED.current_exposure_pct,
             max_open_positions=EXCLUDED.max_open_positions, open_positions=EXCLUDED.open_positions,
             new_entries_blocked=EXCLUDED.new_entries_blocked, block_reason=EXCLUDED.block_reason,
             extra=EXCLUDED.extra, updated_at=now()""",
        (acc, _num(p["max_lot"]), _num(p.get("risk_per_trade_pct")), _num(p.get("daily_loss_limit")),
         _num(p.get("daily_loss_used")), _num(p.get("max_exposure_pct")), _num(p.get("current_exposure_pct")),
         p.get("max_open_positions"), p.get("open_positions"), bool(p.get("new_entries_blocked")),
         p.get("block_reason"), json.dumps(extra, default=str)),
    )
    lim, used = _num(p.get("daily_loss_limit")), _num(p.get("daily_loss_used"))
    if lim is not None and used is not None and abs(used) >= abs(lim):
        if not p.get("new_entries_blocked"):
            _alert(conn, acc, "critico", "limite_diario_sem_bloqueio",
                   f"Perda diária {used} atingiu o limite {lim}, mas novas entradas não estão bloqueadas.")
        else:
            _alert(conn, acc, "aviso", "limite_diario_atingido",
                   f"Limite de perda diária atingido ({used}/{lim}). Novas entradas bloqueadas.")
    mx, cur = _num(p.get("max_exposure_pct")), _num(p.get("current_exposure_pct"))
    if mx is not None and cur is not None and cur > mx:
        _alert(conn, acc, "critico", "exposicao_excedida", f"Exposição {cur}% acima do limite {mx}%.")
    return {"risk"}


def h_decision(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "decision_uid", "symbol", "outcome")
    outcome = p["outcome"]
    if outcome not in ("executada", "rejeitada", "pendente", "falhou"):
        raise EventError(f"outcome inválido: {outcome!r}")
    if outcome == "executada" and not p.get("mt5_position_id"):
        raise EventError("decisão 'executada' exige mt5_position_id confirmado pelo MT5")
    direction = _side(p["direction"]) if p.get("direction") else None
    analysis = {k: p[k] for k in ("elliott", "wyckoff", "price_action", "smc") if p.get(k) is not None}
    analysis.update(p.get("analysis") or {})
    sizing = p.get("sizing") or {}
    conn.execute(
        """INSERT INTO decisions (account_id, decision_uid, ts, symbol, direction, outcome, score, rationale,
                                  rejection_reasons, timeframes, analysis, sizing, mt5_position_id)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb,%s)
           ON CONFLICT (account_id, decision_uid) DO UPDATE SET
             outcome=EXCLUDED.outcome, score=COALESCE(EXCLUDED.score, decisions.score),
             rationale=COALESCE(EXCLUDED.rationale, decisions.rationale),
             rejection_reasons=EXCLUDED.rejection_reasons,
             timeframes=CASE WHEN cardinality(EXCLUDED.timeframes)>0 THEN EXCLUDED.timeframes ELSE decisions.timeframes END,
             analysis=decisions.analysis || EXCLUDED.analysis, sizing=decisions.sizing || EXCLUDED.sizing,
             mt5_position_id=COALESCE(EXCLUDED.mt5_position_id, decisions.mt5_position_id)""",
        (acc, str(p["decision_uid"]), _ts(p.get("ts", ev["ts"])), p["symbol"], direction, outcome,
         _num(p.get("score")), p.get("rationale"), list(p.get("rejection_reasons") or []),
         list(p.get("timeframes") or []), json.dumps(analysis, default=str), json.dumps(sizing, default=str),
         p.get("mt5_position_id")),
    )
    eff, mx = _num(sizing.get("effective_lot")), _num(sizing.get("max_lot")) or _max_lot(conn, acc)
    if eff is not None and mx is not None and eff > mx:
        _alert(conn, acc, "critico", "lote_acima_maximo",
               f"Decisão {p['decision_uid']} ({p['symbol']}): lote efetivo {eff} > lote máximo {mx}.")
    if outcome in ("executada", "pendente") and sizing and sizing.get("stop_loss") in (None, 0, ""):
        _alert(conn, acc, "critico", "decisao_sem_stop",
               f"Decisão {p['decision_uid']} ({p['symbol']}) sem stop loss definido.")
    return {"decisions"}


def h_deal(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "mt5_deal_id", "mt5_position_id", "symbol", "side", "entry", "volume", "price", "time")
    entry = str(p["entry"]).lower()
    if entry not in ("in", "out", "inout", "out_by"):
        raise EventError(f"entry inválido: {entry!r}")
    vals = (_num(p["volume"]), _num(p["price"]), _num(p.get("commission")) or 0, _num(p.get("swap")) or 0,
            _num(p.get("fee")) or 0, _num(p.get("profit")) or 0)
    if vals[0] <= 0:
        raise EventError("volume deve ser > 0")
    side = _side(p["side"])
    pos_id = int(p["mt5_position_id"])
    if entry == "in":
        pos = conn.execute(
            "SELECT floating_pnl, volume FROM positions WHERE account_id=%s AND mt5_position_id=%s AND status='aberta'",
            (acc, pos_id),
        ).fetchone()
        existing_in = conn.execute(
            "SELECT 1 FROM deals WHERE account_id=%s AND mt5_position_id=%s AND entry='in' AND mt5_deal_id<>%s",
            (acc, pos_id, int(p["mt5_deal_id"])),
        ).fetchone()
        if existing_in and pos and pos["floating_pnl"] is not None and pos["floating_pnl"] < 0:
            _alert(conn, acc, "critico", "aumento_posicao_perdedora",
                   f"Entrada adicional na posição perdedora #{pos_id} ({p['symbol']}).")
        mx = _max_lot(conn, acc)
        if mx is not None and vals[0] > mx:
            _alert(conn, acc, "critico", "lote_acima_maximo",
                   f"Deal #{p['mt5_deal_id']} ({p['symbol']}) com volume {vals[0]} > lote máximo {mx}.")
    row = conn.execute(
        """INSERT INTO deals (account_id, mt5_deal_id, mt5_order_id, mt5_position_id, symbol, side, entry,
                              volume, price, commission, swap, fee, profit, time, magic, comment)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
           ON CONFLICT (account_id, mt5_deal_id) DO NOTHING RETURNING id""",
        (acc, int(p["mt5_deal_id"]), p.get("mt5_order_id"), pos_id, p["symbol"], side, entry, *vals,
         _ts(p["time"], "time"), p.get("magic"), p.get("comment")),
    ).fetchone()
    if row is None:
        old = conn.execute(
            "SELECT volume, price, profit, commission, swap FROM deals WHERE account_id=%s AND mt5_deal_id=%s",
            (acc, int(p["mt5_deal_id"])),
        ).fetchone()
        if (old["volume"], old["price"], old["profit"]) != (vals[0], vals[1], vals[5]):
            _alert(conn, acc, "aviso", "deal_divergente",
                   f"Deal #{p['mt5_deal_id']} reenviado com valores diferentes; mantido o original.")
    return {"history", "positions", "metrics"}


def _upsert_position(conn, acc: int, p: dict, ev: dict, opening: bool) -> None:
    _req(p, "mt5_position_id", "symbol", "side", "volume", "open_price", "opened_at")
    pos_id = int(p["mt5_position_id"])
    vol, sl, tp = _num(p["volume"]), _num(p.get("sl")), _num(p.get("tp"))
    floating = _num(p.get("floating_pnl"))
    prev = conn.execute(
        "SELECT volume, sl, floating_pnl, status FROM positions WHERE account_id=%s AND mt5_position_id=%s",
        (acc, pos_id),
    ).fetchone()
    if prev and prev["status"] == "fechada":
        return  # atualização atrasada de posição já encerrada
    conn.execute(
        """INSERT INTO positions (account_id, mt5_position_id, symbol, side, volume, open_price, sl, tp,
                                  opened_at, current_price, floating_pnl, swap, decision_uid, updated_at)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
           ON CONFLICT (account_id, mt5_position_id) DO UPDATE SET
             volume=EXCLUDED.volume, sl=EXCLUDED.sl, tp=EXCLUDED.tp,
             current_price=COALESCE(EXCLUDED.current_price, positions.current_price),
             floating_pnl=COALESCE(EXCLUDED.floating_pnl, positions.floating_pnl),
             swap=EXCLUDED.swap, decision_uid=COALESCE(EXCLUDED.decision_uid, positions.decision_uid),
             updated_at=now()""",
        (acc, pos_id, p["symbol"], _side(p["side"]), vol, _num(p["open_price"]), sl, tp,
         _ts(p["opened_at"], "opened_at"), _num(p.get("current_price")), floating,
         _num(p.get("swap")) or 0, p.get("decision_uid")),
    )
    sym = p["symbol"]
    if sl is None or sl == 0:
        _alert(conn, acc, "critico", "posicao_sem_stop", f"Posição #{pos_id} ({sym}) aberta sem stop loss.")
    mx = _max_lot(conn, acc)
    if mx is not None and vol > mx:
        _alert(conn, acc, "critico", "lote_acima_maximo", f"Posição #{pos_id} ({sym}) com {vol} lotes > máximo {mx}.")
    if prev and vol > prev["volume"] and (prev["floating_pnl"] or 0) < 0:
        _alert(conn, acc, "critico", "aumento_posicao_perdedora",
               f"Volume da posição perdedora #{pos_id} ({sym}) aumentou de {prev['volume']} para {vol}.")
    if opening and p.get("decision_uid"):
        conn.execute(
            """UPDATE decisions SET mt5_position_id=%s, outcome='executada'
               WHERE account_id=%s AND decision_uid=%s""",
            (pos_id, acc, str(p["decision_uid"])),
        )


def h_position_opened(conn, acc, p, ev):
    _upsert_position(conn, acc, p, ev, opening=True)
    return {"positions", "decisions"}


def h_position_update(conn, acc, p, ev):
    _upsert_position(conn, acc, p, ev, opening=False)
    return {"positions"}


def h_position_closed(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "mt5_position_id")
    conn.execute(
        """UPDATE positions SET status='fechada', closed_at=%s, floating_pnl=NULL, updated_at=now()
           WHERE account_id=%s AND mt5_position_id=%s""",
        (_ts(p.get("closed_at", ev["ts"]), "closed_at"), acc, int(p["mt5_position_id"])),
    )
    return {"positions", "history", "metrics"}


def h_alert(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "severity", "code", "message")
    if p["severity"] not in ("info", "aviso", "critico"):
        raise EventError("severity inválida")
    conn.execute(
        "INSERT INTO alerts (account_id, ts, severity, code, message, source) VALUES (%s,%s,%s,%s,%s,'executor')",
        (acc, _ts(ev["ts"]), p["severity"], p["code"], p["message"]),
    )
    return {"alerts"}


def h_log(conn, acc, p, ev):
    _req(p, "message")
    return {"events"}


def h_command_ack(conn, acc: int, p: dict, ev: dict) -> set[str]:
    _req(p, "command_id", "status")
    if p["status"] not in ("aplicado", "recusado"):
        raise EventError("status de ack inválido")
    conn.execute(
        """UPDATE control_commands SET status=%s, acked_at=now(), ack_message=%s
           WHERE id=%s AND account_id=%s AND status IN ('pendente','entregue')""",
        (p["status"], p.get("message"), int(p["command_id"]), acc),
    )
    if p["status"] == "recusado":
        _alert(conn, acc, "aviso", "comando_recusado",
               f"Comando #{p['command_id']} recusado pelo motor: {p.get('message') or 'sem motivo'}", "executor")
    return {"status"}


def h_history_snapshot(conn, acc: int, p: dict, ev: dict) -> set[str]:
    """Reconcilia deals do MT5 (history_deals_get) com o banco numa janela."""
    _req(p, "from", "to")
    w_from, w_to = _ts(p["from"], "from"), _ts(p["to"], "to")
    mt5 = {int(d["mt5_deal_id"]): d for d in (p.get("deals") or [])}
    db = {
        r["mt5_deal_id"]: r
        for r in conn.execute(
            "SELECT mt5_deal_id, volume, price, profit, commission, swap, fee FROM deals "
            "WHERE account_id=%s AND time >= %s AND time <= %s",
            (acc, w_from, w_to),
        )
    }
    issues: list[dict] = []
    for did, d in mt5.items():
        if did not in db:
            h_deal(conn, acc, d, ev)
            issues.append({"mt5_deal_id": did, "tipo": "ausente_no_painel", "acao": "importado do MT5"})
            continue
        r = db[did]
        diffs = {}
        for f in ("volume", "price", "profit", "commission", "swap", "fee"):
            mv = _num(d.get(f)) or Decimal(0)
            if r[f] != mv:
                diffs[f] = {"painel": str(r[f]), "mt5": str(mv)}
        if diffs:
            conn.execute(
                f"UPDATE deals SET {', '.join(f'{k}=%s' for k in diffs)} WHERE account_id=%s AND mt5_deal_id=%s",
                (*[_num(d.get(k)) or 0 for k in diffs], acc, did),
            )
            issues.append({"mt5_deal_id": did, "tipo": "valores_divergentes", "campos": diffs,
                           "acao": "corrigido para o valor do MT5"})
    for did in db.keys() - mt5.keys():
        issues.append({"mt5_deal_id": did, "tipo": "ausente_no_mt5", "acao": "verificar manualmente"})
    status = "divergente" if issues else "ok"
    conn.execute(
        """INSERT INTO reconciliation_runs (account_id, window_from, window_to, mt5_deal_count, db_deal_count,
                                            status, issues) VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb)""",
        (acc, w_from, w_to, len(mt5), len(db), status, json.dumps(issues)),
    )
    if issues:
        sev = "critico" if any(i["tipo"] == "ausente_no_mt5" for i in issues) else "aviso"
        _alert(conn, acc, sev, "reconciliacao_divergente",
               f"Reconciliação com MT5 encontrou {len(issues)} divergência(s) entre {w_from:%d/%m %H:%M} e {w_to:%d/%m %H:%M}.",
               "sistema")
    return {"history", "metrics", "reconciliation", "alerts"}


HANDLERS = {
    "heartbeat": h_heartbeat,
    "account_snapshot": h_account_snapshot,
    "risk_state": h_risk_state,
    "decision": h_decision,
    "deal": h_deal,
    "position_opened": h_position_opened,
    "position_update": h_position_update,
    "position_closed": h_position_closed,
    "alert": h_alert,
    "log": h_log,
    "command_ack": h_command_ack,
    "history_snapshot": h_history_snapshot,
}


def _check_seq(conn, acc: int, instance_id: str | None, seqs: list[int]) -> None:
    if not seqs:
        return
    st = conn.execute("SELECT instance_id, last_seq FROM executor_status WHERE account_id=%s", (acc,)).fetchone()
    lo, hi = min(seqs), max(seqs)
    if st and st["instance_id"] == instance_id and st["last_seq"] and lo > st["last_seq"] + 1:
        _alert(conn, acc, "aviso", "eventos_perdidos",
               f"Lacuna na sequência de eventos do executor ({st['last_seq']} → {lo}).", "sistema")
    conn.execute(
        """INSERT INTO executor_status (account_id, instance_id, last_seq) VALUES (%s,%s,%s)
           ON CONFLICT (account_id) DO UPDATE SET
             last_seq = CASE WHEN executor_status.instance_id IS DISTINCT FROM EXCLUDED.instance_id
                             THEN EXCLUDED.last_seq ELSE GREATEST(executor_status.last_seq, EXCLUDED.last_seq) END,
             instance_id = EXCLUDED.instance_id""",
        (acc, instance_id, hi),
    )


def ingest_batch(conn: psycopg.Connection, account_id: int, instance_id: str | None, events: list[dict]) -> dict:
    accepted, duplicates = 0, 0
    rejected: list[dict] = []
    kinds: set[str] = set()
    seqs: list[int] = []
    for ev in events:
        uid = str(ev.get("event_uid") or "")
        try:
            if not uid:
                raise EventError("event_uid ausente")
            typ = ev.get("type")
            if typ not in HANDLERS:
                raise EventError(f"tipo desconhecido: {typ!r}")
            payload = ev.get("payload")
            if not isinstance(payload, dict):
                raise EventError("payload deve ser objeto")
            ts = _ts(ev.get("ts"))
            ev = {**ev, "instance_id": instance_id}
            with conn.transaction():
                if typ in AUDITED:
                    new_id = audit.append(
                        conn, account_id=account_id, type_=typ, payload=payload, source="executor",
                        ts_source=ts, event_uid=uid, instance_id=instance_id, seq=ev.get("seq"),
                    )
                    if new_id is None:
                        duplicates += 1
                        continue
                kinds |= HANDLERS[typ](conn, account_id, payload, ev)
            accepted += 1
            if isinstance(ev.get("seq"), int):
                seqs.append(ev["seq"])
        except EventError as e:
            rejected.append({"event_uid": uid, "error": str(e)})
        except psycopg.Error as e:
            rejected.append({"event_uid": uid, "error": f"erro de banco: {e.diag.message_primary or e}"})
    with conn.transaction():
        _check_seq(conn, account_id, instance_id, seqs)
    if accepted:
        conn.execute("SELECT pg_notify('cairo', %s)",
                     (json.dumps({"account_id": account_id, "kinds": sorted(kinds)}),))
    return {"accepted": accepted, "duplicates": duplicates, "rejected": rejected}

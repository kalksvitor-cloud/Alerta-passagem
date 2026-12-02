"""Endpoints de leitura, exportação, controle e canal do executor."""
from __future__ import annotations

import csv
import io
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import audit, metrics
from .auth import current_user, executor_account, require_admin
from .config import settings
from .db import tx
from .ingest import ingest_batch

api = APIRouter(prefix="/api", tags=["painel"])
executor = APIRouter(tags=["executor"])


def _account(conn, account_id: int) -> dict:
    acc = conn.execute(
        "SELECT id, name, broker_server, mt5_login, environment, currency FROM accounts WHERE id=%s",
        (account_id,),
    ).fetchone()
    if not acc:
        raise HTTPException(404, "conta não encontrada")
    return acc


def _mask_login(login: int) -> str:
    s = str(login)
    return "•" * max(0, len(s) - 3) + s[-3:]


# ---------------------------------------------------------------- contas e resumo
@api.get("/accounts")
def accounts(user=Depends(current_user)):
    with tx() as conn:
        rows = conn.execute(
            "SELECT id, name, broker_server, mt5_login, environment, currency FROM accounts "
            "ORDER BY CASE environment WHEN 'real' THEN 0 WHEN 'demo' THEN 1 ELSE 2 END, id"
        ).fetchall()
    return [{**r, "mt5_login": _mask_login(r["mt5_login"])} for r in rows]


@api.get("/accounts/{account_id}/summary")
def summary(account_id: int, user=Depends(current_user)):
    with tx() as conn:
        acc = _account(conn, account_id)
        return {"account": {**acc, "mt5_login": _mask_login(acc["mt5_login"])},
                "metrics": metrics.summary(conn, account_id)}


@api.get("/accounts/{account_id}/equity")
def equity(account_id: int, range: str = Query("1m", pattern="^(1d|1w|1m|3m|1y|all)$"),
           user=Depends(current_user)):
    with tx() as conn:
        _account(conn, account_id)
        return {"points": metrics.equity_curve(conn, account_id, range),
                "daily": metrics.daily_pnl(conn, account_id, 30)}


# ---------------------------------------------------------------- operações abertas
@api.get("/accounts/{account_id}/positions")
def positions(account_id: int, user=Depends(current_user)):
    with tx() as conn:
        _account(conn, account_id)
        return conn.execute(
            """SELECT p.mt5_position_id, p.symbol, p.side, p.volume::float, p.open_price::float,
                      p.sl::float, p.tp::float, p.opened_at, p.current_price::float, p.floating_pnl::float,
                      p.swap::float, p.status, p.decision_uid, p.updated_at,
                      coalesce((SELECT sum(commission) FROM deals d WHERE d.account_id=p.account_id
                                AND d.mt5_position_id=p.mt5_position_id), 0)::float AS commission
               FROM positions p WHERE p.account_id=%s AND p.status='aberta' ORDER BY p.opened_at DESC""",
            (account_id,),
        ).fetchall()


# ---------------------------------------------------------------- histórico
def _history_query(account_id: int, start: date | None, end: date | None, symbol: str | None,
                   side: str | None, limit: int | None, offset: int = 0):
    where, args = ["account_id = %(a)s"], {"a": account_id, "tz": settings.timezone}
    if start:
        where.append("closed_at >= (%(start)s::date::timestamp AT TIME ZONE %(tz)s)")
        args["start"] = start
    if end:
        where.append("closed_at < ((%(end)s::date + 1)::timestamp AT TIME ZONE %(tz)s)")
        args["end"] = end
    if symbol:
        where.append("symbol = %(symbol)s")
        args["symbol"] = symbol.upper()
    if side:
        where.append("side = %(side)s")
        args["side"] = side
    sql = f"""SELECT mt5_position_id, symbol, side, volume::float, opened_at, closed_at,
                     open_price::float, close_price::float, gross_profit::float, commission::float,
                     swap::float, fee::float, net_profit::float, deal_count
              FROM trades_closed WHERE {' AND '.join(where)} ORDER BY closed_at DESC"""
    if limit:
        sql += " LIMIT %(limit)s OFFSET %(offset)s"
        args.update(limit=limit, offset=offset)
    totals = f"""SELECT count(*) n, coalesce(sum(net_profit),0)::float net, coalesce(sum(gross_profit),0)::float gross,
                        coalesce(sum(commission),0)::float commission, coalesce(sum(swap),0)::float swap,
                        coalesce(sum(fee),0)::float fee
                 FROM trades_closed WHERE {' AND '.join(where)}"""
    return sql, totals, args


@api.get("/accounts/{account_id}/history")
def history(account_id: int, start: date | None = None, end: date | None = None, symbol: str | None = None,
            side: Literal["buy", "sell"] | None = None, page: int = Query(1, ge=1),
            page_size: int = Query(50, ge=1, le=500), user=Depends(current_user)):
    sql, totals, args = _history_query(account_id, start, end, symbol, side, page_size, (page - 1) * page_size)
    with tx() as conn:
        _account(conn, account_id)
        return {"rows": conn.execute(sql, args).fetchall(), "totals": conn.execute(totals, args).fetchone(),
                "page": page, "page_size": page_size}


EXPORT_COLS = [("mt5_position_id", "Posição MT5"), ("symbol", "Ativo"), ("side", "Direção"),
               ("volume", "Lote"), ("opened_at", "Abertura (UTC)"), ("closed_at", "Fechamento (UTC)"),
               ("open_price", "Preço entrada"), ("close_price", "Preço saída"), ("gross_profit", "Resultado bruto"),
               ("commission", "Comissão"), ("swap", "Swap"), ("fee", "Taxas"), ("net_profit", "Resultado líquido"),
               ("deal_count", "Deals")]


@api.get("/accounts/{account_id}/history/export")
def export(account_id: int, format: Literal["csv", "xlsx"] = "csv", start: date | None = None,
           end: date | None = None, symbol: str | None = None, side: Literal["buy", "sell"] | None = None,
           user=Depends(current_user)):
    sql, _, args = _history_query(account_id, start, end, symbol, side, None)
    with tx() as conn:
        acc = _account(conn, account_id)
        rows = conn.execute(sql, args).fetchall()
        audit.append(conn, account_id=account_id, type_="exportacao", source="usuario", actor=user["email"],
                     payload={"format": format, "rows": len(rows), "filters": {k: str(v) for k, v in args.items()
                                                                              if k not in ("a", "tz")}})
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    base = f"cairo-{acc['environment']}-{account_id}-historico-{stamp}"
    fmt_val = lambda v: v.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S") if isinstance(v, datetime) else v  # noqa: E731
    if format == "csv":
        buf = io.StringIO()
        buf.write("﻿")  # BOM para o Excel reconhecer UTF-8
        w = csv.writer(buf, delimiter=";")
        w.writerow([f"# Ambiente: {acc['environment'].upper()}", f"Conta: {acc['name']}"])
        w.writerow([c[1] for c in EXPORT_COLS])
        for r in rows:
            w.writerow([fmt_val(r[c[0]]) for c in EXPORT_COLS])
        return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv; charset=utf-8",
                                 headers={"Content-Disposition": f'attachment; filename="{base}.csv"'})
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = "Histórico"
    ws.append([f"Ambiente: {acc['environment'].upper()}", f"Conta: {acc['name']}", f"Moeda: {acc['currency']}"])
    ws.append([c[1] for c in EXPORT_COLS])
    for cell in ws[2]:
        cell.font = Font(bold=True)
    for r in rows:
        ws.append([fmt_val(r[c[0]]) for c in EXPORT_COLS])
    out = io.BytesIO()
    wb.save(out)
    return StreamingResponse(iter([out.getvalue()]),
                             media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": f'attachment; filename="{base}.xlsx"'})


# ---------------------------------------------------------------- inteligência
@api.get("/accounts/{account_id}/decisions")
def decisions(account_id: int, outcome: str | None = None, symbol: str | None = None,
              limit: int = Query(100, ge=1, le=500), before_id: int | None = None, user=Depends(current_user)):
    where, args = ["account_id=%s"], [account_id]
    if outcome:
        where.append("outcome=%s")
        args.append(outcome)
    if symbol:
        where.append("symbol=%s")
        args.append(symbol.upper())
    if before_id:
        where.append("id<%s")
        args.append(before_id)
    with tx() as conn:
        _account(conn, account_id)
        rows = conn.execute(
            f"""SELECT id, decision_uid, ts, symbol, direction, outcome, score::float, rationale,
                       rejection_reasons, timeframes, analysis, sizing, mt5_position_id
                FROM decisions WHERE {' AND '.join(where)} ORDER BY ts DESC, id DESC LIMIT %s""",
            (*args, limit),
        ).fetchall()
        stats = conn.execute(
            """SELECT outcome, count(*) n FROM decisions WHERE account_id=%s AND ts > now() - interval '7 days'
               GROUP BY outcome""", (account_id,),
        ).fetchall()
        reasons = conn.execute(
            """SELECT r AS reason, count(*) n FROM decisions, unnest(rejection_reasons) r
               WHERE account_id=%s AND outcome='rejeitada' AND ts > now() - interval '7 days'
               GROUP BY r ORDER BY n DESC LIMIT 8""", (account_id,),
        ).fetchall()
    return {"rows": rows, "stats_7d": {s["outcome"]: s["n"] for s in stats}, "top_rejections_7d": reasons}


@api.get("/accounts/{account_id}/events")
def events(account_id: int, type: str | None = None, limit: int = Query(100, ge=1, le=500),
           before_id: int | None = None, user=Depends(current_user)):
    where, args = ["account_id=%s", "type NOT IN ('history_snapshot')"], [account_id]
    if type:
        where.append("type=%s")
        args.append(type)
    if before_id:
        where.append("id<%s")
        args.append(before_id)
    with tx() as conn:
        _account(conn, account_id)
        return conn.execute(
            f"""SELECT id, event_uid, source, type, ts_source, received_at, actor, seq, payload, hash
                FROM events WHERE {' AND '.join(where)} ORDER BY id DESC LIMIT %s""",
            (*args, limit),
        ).fetchall()


@api.get("/accounts/{account_id}/audit/verify")
def verify(account_id: int, user=Depends(current_user)):
    with tx() as conn:
        _account(conn, account_id)
        return audit.verify_chain(conn, account_id)


@api.get("/accounts/{account_id}/reconciliation")
def reconciliation(account_id: int, user=Depends(current_user)):
    with tx() as conn:
        _account(conn, account_id)
        return conn.execute(
            "SELECT id, ran_at, window_from, window_to, mt5_deal_count, db_deal_count, status, issues "
            "FROM reconciliation_runs WHERE account_id=%s ORDER BY ran_at DESC LIMIT 20", (account_id,),
        ).fetchall()


# ---------------------------------------------------------------- controle
def _expire_commands(conn, account_id: int) -> None:
    conn.execute(
        "UPDATE control_commands SET status='expirado' WHERE account_id=%s AND status IN ('pendente','entregue') "
        "AND expires_at < now()", (account_id,),
    )


@api.get("/accounts/{account_id}/status")
def status(account_id: int, user=Depends(current_user)):
    with tx() as conn:
        _account(conn, account_id)
        _expire_commands(conn, account_id)
        ex = conn.execute("SELECT * FROM executor_status WHERE account_id=%s", (account_id,)).fetchone()
        risk = conn.execute(
            """SELECT max_lot::float, risk_per_trade_pct::float, daily_loss_limit::float, daily_loss_used::float,
                      max_exposure_pct::float, current_exposure_pct::float, max_open_positions, open_positions,
                      new_entries_blocked, block_reason, extra, updated_at
               FROM risk_state WHERE account_id=%s""", (account_id,),
        ).fetchone()
        cmds = conn.execute(
            """SELECT c.id, c.command, c.reason, c.status, c.requested_at, c.acked_at, c.ack_message, u.email
               FROM control_commands c JOIN users u ON u.id=c.requested_by
               WHERE c.account_id=%s ORDER BY c.id DESC LIMIT 10""", (account_id,),
        ).fetchall()
        alerts = conn.execute(
            """SELECT id, ts, severity, code, message, source, acknowledged_at FROM alerts
               WHERE account_id=%s ORDER BY (acknowledged_at IS NULL) DESC, ts DESC LIMIT 50""", (account_id,),
        ).fetchall()
        recon = conn.execute(
            "SELECT ran_at, status FROM reconciliation_runs WHERE account_id=%s ORDER BY ran_at DESC LIMIT 1",
            (account_id,),
        ).fetchone()
    now = datetime.now(timezone.utc)
    online = bool(ex and ex["last_heartbeat_at"]
                  and now - ex["last_heartbeat_at"] < timedelta(seconds=settings.heartbeat_timeout_s))
    return {
        "executor": ex, "executor_online": online, "risk": risk, "commands": cmds, "alerts": alerts,
        "open_alerts": sum(1 for a in alerts if a["acknowledged_at"] is None),
        "last_reconciliation": recon, "server_time": now,
        "heartbeat_timeout_s": settings.heartbeat_timeout_s,
    }


class CommandIn(BaseModel):
    command: Literal["pausar_entradas", "retomar_entradas"]
    reason: str | None = Field(default=None, max_length=300)


@api.post("/accounts/{account_id}/commands")
def send_command(account_id: int, body: CommandIn, user=Depends(require_admin)):
    with tx() as conn:
        _account(conn, account_id)
        _expire_commands(conn, account_id)
        open_ = conn.execute(
            "SELECT id FROM control_commands WHERE account_id=%s AND command=%s AND status IN ('pendente','entregue')",
            (account_id, body.command),
        ).fetchone()
        if open_:
            return {"id": open_["id"], "status": "ja_pendente"}
        row = conn.execute(
            """INSERT INTO control_commands (account_id, command, reason, requested_by, expires_at)
               VALUES (%s,%s,%s,%s, now() + make_interval(mins => %s)) RETURNING id, status""",
            (account_id, body.command, body.reason, user["id"], settings.command_ttl_min),
        ).fetchone()
        audit.append(conn, account_id=account_id, type_="comando_solicitado", source="usuario", actor=user["email"],
                     payload={"command_id": row["id"], "command": body.command, "reason": body.reason})
        conn.execute("SELECT pg_notify('cairo', %s)", (f'{{"account_id": {account_id}, "kinds": ["status"]}}',))
    return row


@api.post("/accounts/{account_id}/alerts/{alert_id}/ack")
def ack_alert(account_id: int, alert_id: int, user=Depends(current_user)):
    with tx() as conn:
        r = conn.execute(
            "UPDATE alerts SET acknowledged_by=%s, acknowledged_at=now() WHERE id=%s AND account_id=%s "
            "AND acknowledged_at IS NULL RETURNING id, code",
            (user["id"], alert_id, account_id),
        ).fetchone()
        if r:
            audit.append(conn, account_id=account_id, type_="alerta_reconhecido", source="usuario",
                         actor=user["email"], payload={"alert_id": alert_id, "code": r["code"]})
    return {"ok": bool(r)}


# ---------------------------------------------------------------- canal do executor
class IngestIn(BaseModel):
    instance_id: str = Field(max_length=100)
    events: list[dict]


@executor.post("/ingest/events")
def ingest(body: IngestIn, acc=Depends(executor_account)):
    if len(body.events) > settings.max_batch:
        raise HTTPException(413, f"máximo de {settings.max_batch} eventos por lote")
    with tx() as conn:
        return ingest_batch(conn, acc["id"], body.instance_id, body.events)


@executor.get("/executor/commands")
def pull_commands(acc=Depends(executor_account)):
    """O executor puxa comandos pendentes. Entregar não significa aplicar: o motor confirma via command_ack."""
    with tx() as conn:
        _expire_commands(conn, acc["id"])
        rows = conn.execute(
            """UPDATE control_commands SET status='entregue', delivered_at=coalesce(delivered_at, now())
               WHERE account_id=%s AND status IN ('pendente','entregue')
               RETURNING id, command, reason, requested_at, expires_at""",
            (acc["id"],),
        ).fetchall()
    return {"commands": sorted(rows, key=lambda r: r["id"])}


@executor.get("/executor/whoami")
def whoami(acc=Depends(executor_account)):
    return {"account_id": acc["id"], "environment": acc["environment"]}


@executor.get("/health")
def health():
    with tx() as conn:
        conn.execute("SELECT 1")
    return {"ok": True}

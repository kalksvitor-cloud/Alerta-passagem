"""Métricas de desempenho por conta (resultado líquido, a partir de deals confirmados)."""
from __future__ import annotations

from decimal import Decimal

from .config import settings

RANGES = {"1d": "1 day", "1w": "7 days", "1m": "30 days", "3m": "90 days", "1y": "365 days"}
BUCKETS = {"1d": "5 minutes", "1w": "1 hour", "1m": "4 hours", "3m": "12 hours", "1y": "1 day", "all": "1 day"}


def _f(v) -> float | None:
    return None if v is None else float(v)


def summary(conn, account_id: int) -> dict:
    tz = settings.timezone
    pnl = conn.execute(
        """
        WITH t AS (SELECT net_profit, closed_at FROM trades_closed WHERE account_id=%(a)s),
        b AS (SELECT
                (date_trunc('day',   now() AT TIME ZONE %(tz)s) AT TIME ZONE %(tz)s) AS d,
                (date_trunc('week',  now() AT TIME ZONE %(tz)s) AT TIME ZONE %(tz)s) AS w,
                (date_trunc('month', now() AT TIME ZONE %(tz)s) AT TIME ZONE %(tz)s) AS m)
        SELECT
          coalesce(sum(net_profit) FILTER (WHERE closed_at >= b.d), 0) AS day,
          coalesce(sum(net_profit) FILTER (WHERE closed_at >= b.w), 0) AS week,
          coalesce(sum(net_profit) FILTER (WHERE closed_at >= b.m), 0) AS month,
          coalesce(sum(net_profit), 0)                                 AS total,
          count(*)                                                     AS trades,
          count(*) FILTER (WHERE net_profit > 0)                       AS wins,
          count(*) FILTER (WHERE net_profit < 0)                       AS losses,
          coalesce(sum(net_profit) FILTER (WHERE net_profit > 0), 0)   AS gross_win,
          coalesce(sum(net_profit) FILTER (WHERE net_profit < 0), 0)   AS gross_loss,
          count(*) FILTER (WHERE closed_at >= b.d)                     AS trades_day
        FROM t, b GROUP BY b.d, b.w, b.m
        """,
        {"a": account_id, "tz": tz},
    ).fetchone() or {}
    costs = conn.execute(
        "SELECT coalesce(sum(commission),0) c, coalesce(sum(swap),0) s, coalesce(sum(fee),0) f "
        "FROM deals WHERE account_id=%s", (account_id,),
    ).fetchone()
    dd = conn.execute(
        """WITH s AS (SELECT ts, equity, max(equity) OVER (ORDER BY ts) AS peak
                      FROM account_snapshots WHERE account_id=%s)
           SELECT max((peak - equity) / nullif(peak, 0)) * 100 AS max_pct, max(peak - equity) AS max_abs,
                  (array_agg((peak - equity) / nullif(peak, 0) * 100 ORDER BY ts DESC))[1] AS cur_pct
           FROM s""",
        (account_id,),
    ).fetchone()
    last = conn.execute(
        "SELECT ts, balance, equity, margin, free_margin, margin_level, floating_pnl "
        "FROM account_snapshots WHERE account_id=%s ORDER BY ts DESC LIMIT 1", (account_id,),
    ).fetchone()
    open_n = conn.execute(
        "SELECT count(*) n, coalesce(sum(floating_pnl),0) f FROM positions WHERE account_id=%s AND status='aberta'",
        (account_id,),
    ).fetchone()

    trades = int(pnl.get("trades") or 0)
    wins = int(pnl.get("wins") or 0)
    gw, gl = Decimal(pnl.get("gross_win") or 0), Decimal(pnl.get("gross_loss") or 0)
    return {
        "pnl": {"day": _f(pnl.get("day", 0)), "week": _f(pnl.get("week", 0)),
                "month": _f(pnl.get("month", 0)), "total": _f(pnl.get("total", 0))},
        "trades": trades,
        "trades_day": int(pnl.get("trades_day") or 0),
        "wins": wins,
        "losses": int(pnl.get("losses") or 0),
        "win_rate": (wins / trades * 100) if trades else None,
        "profit_factor": float(gw / abs(gl)) if gl != 0 else None,  # sem perdas: indefinido
        "expectancy": float((gw + gl) / trades) if trades else None,
        "avg_win": float(gw / wins) if wins else None,
        "avg_loss": float(gl / int(pnl["losses"])) if pnl.get("losses") else None,
        "costs": {"commission": _f(costs["c"]), "swap": _f(costs["s"]), "fee": _f(costs["f"])},
        "drawdown": {"max_pct": _f(dd["max_pct"]), "max_abs": _f(dd["max_abs"]), "current_pct": _f(dd["cur_pct"])},
        "account": None if not last else {k: (_f(v) if k != "ts" else v) for k, v in last.items()},
        "open_positions": int(open_n["n"]),
        "floating_pnl": _f(open_n["f"]),
    }


def equity_curve(conn, account_id: int, range_: str) -> list[dict]:
    bucket = BUCKETS.get(range_, "1 day")
    where = "" if range_ not in RANGES else f"AND ts >= now() - interval '{RANGES[range_]}'"
    rows = conn.execute(
        f"""SELECT date_bin(%s::interval, ts, timestamptz '2000-01-01') AS t,
                   (array_agg(balance ORDER BY ts DESC))[1] AS balance,
                   (array_agg(equity  ORDER BY ts DESC))[1] AS equity,
                   min(equity) AS equity_min
            FROM account_snapshots WHERE account_id=%s {where}
            GROUP BY 1 ORDER BY 1""",
        (bucket, account_id),
    ).fetchall()
    return [{"t": r["t"], "balance": _f(r["balance"]), "equity": _f(r["equity"]),
             "equity_min": _f(r["equity_min"])} for r in rows]


def daily_pnl(conn, account_id: int, days: int = 30) -> list[dict]:
    rows = conn.execute(
        """SELECT (closed_at AT TIME ZONE %(tz)s)::date AS d, sum(net_profit) AS net, count(*) AS n
           FROM trades_closed WHERE account_id=%(a)s AND closed_at >= now() - make_interval(days => %(days)s)
           GROUP BY 1 ORDER BY 1""",
        {"tz": settings.timezone, "a": account_id, "days": days},
    ).fetchall()
    return [{"date": r["d"].isoformat(), "net": _f(r["net"]), "trades": r["n"]} for r in rows]

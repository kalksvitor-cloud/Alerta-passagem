"""Conversão de objetos do pacote `MetaTrader5` para o contrato de eventos.

Não importa o MetaTrader5: recebe os namedtuples já obtidos pelo executor
(`mt5.history_deals_get`, `mt5.positions_get`, `mt5.account_info`).
"""
from __future__ import annotations

from datetime import datetime, timezone

# Constantes do MT5 (mt5.DEAL_TYPE_*, mt5.DEAL_ENTRY_*, mt5.POSITION_TYPE_*)
DEAL_TYPE_BUY, DEAL_TYPE_SELL = 0, 1
DEAL_ENTRY = {0: "in", 1: "out", 2: "inout", 3: "out_by"}
POSITION_TYPE_BUY = 0


def _ts(seconds: int, msc: int = 0) -> str:
    v = msc / 1000 if msc else seconds
    return datetime.fromtimestamp(v, tz=timezone.utc).isoformat()


def deal_to_dict(d) -> dict:
    """Converte TradeDeal. Ignore deals que não são compra/venda (saldo, crédito) antes de chamar."""
    if d.type not in (DEAL_TYPE_BUY, DEAL_TYPE_SELL):
        raise ValueError(f"deal {d.ticket} não é de negociação (type={d.type})")
    return {
        "mt5_deal_id": int(d.ticket),
        "mt5_order_id": int(d.order),
        "mt5_position_id": int(d.position_id),
        "symbol": d.symbol,
        "side": "buy" if d.type == DEAL_TYPE_BUY else "sell",
        "entry": DEAL_ENTRY.get(int(d.entry), "in"),
        "volume": float(d.volume),
        "price": float(d.price),
        "commission": float(d.commission),
        "swap": float(d.swap),
        "fee": float(getattr(d, "fee", 0.0)),
        "profit": float(d.profit),
        "time": _ts(d.time, getattr(d, "time_msc", 0)),
        "magic": int(d.magic),
        "comment": d.comment,
    }


def is_trade_deal(d) -> bool:
    return d.type in (DEAL_TYPE_BUY, DEAL_TYPE_SELL)


def position_to_dict(p) -> dict:
    return {
        "mt5_position_id": int(p.ticket),
        "symbol": p.symbol,
        "side": "buy" if p.type == POSITION_TYPE_BUY else "sell",
        "volume": float(p.volume),
        "open_price": float(p.price_open),
        "sl": float(p.sl) or None,
        "tp": float(p.tp) or None,
        "opened_at": _ts(p.time, getattr(p, "time_msc", 0)),
        "current_price": float(p.price_current),
        "floating_pnl": float(p.profit),
        "swap": float(p.swap),
    }


def account_to_dict(a) -> dict:
    return {
        "balance": float(a.balance), "equity": float(a.equity), "margin": float(a.margin),
        "free_margin": float(a.margin_free), "margin_level": float(a.margin_level or 0),
        "floating_pnl": float(a.profit),
    }

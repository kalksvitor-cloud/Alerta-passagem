"""Gera dados de SIMULAÇÃO para demonstrar o painel, usando o mesmo cairo_bridge do executor.

Use apenas com uma conta criada com environment=simulacao. O script recusa rodar se a API
indicar que a conta do token não é de simulação.

  python tools/simulador.py --api http://127.0.0.1:8000 --token TOKEN [--dias 30] [--ao-vivo]
"""
from __future__ import annotations

import argparse
import random
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bridge"))
from cairo_bridge import CairoBridge, Command  # noqa: E402

SYMBOLS = {"EURUSD": 1.0850, "GBPUSD": 1.2700, "USDJPY": 151.20, "USDCHF": 0.8820, "USDCAD": 1.3600,
           "AUDUSD": 0.6600, "NZDUSD": 0.6050, "XAUUSD": 2350.0}
PIP = {s: (0.01 if "JPY" in s else 0.1 if s == "XAUUSD" else 0.0001) for s in SYMBOLS}
REJ = ["Sinais contraditórios entre H4 e M15", "Spread acima do limite", "Correlação alta com posição aberta",
       "Estrutura Wyckoff incompleta", "Volatilidade fora da faixa", "Relação retorno/risco < 2",
       "Notícia de alto impacto próxima", "Limite de exposição da carteira"]
MAX_LOT = 1.00


def iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat()


def analysis(sym: str, side: str) -> dict:
    up = side == "buy"
    return {
        "elliott": {"grau": "menor", "onda": random.choice(["3", "5", "C"]),
                    "invalidacao": "abaixo da onda 2" if up else "acima da onda 2"},
        "wyckoff": {"fase": random.choice(["C", "D"]), "evento": "spring" if up else "UTAD",
                    "volume": "confirmado"},
        "price_action": {"padrao": random.choice(["pin bar", "engolfo", "inside bar rompido"]),
                         "zona": "suporte H4" if up else "resistência H4"},
        "smc": {"bos": True, "choch": random.random() > 0.5, "order_block": "H1",
                "liquidez": "sell-side capturada" if up else "buy-side capturada", "fvg": random.random() > 0.4},
    }


class Sim:
    def __init__(self, bridge: CairoBridge, balance: float):
        self.b = bridge
        self.balance = balance
        self.deal_id = random.randint(10_000_000, 20_000_000)
        self.pos_id = self.deal_id + 5_000_000
        self.paused = False

    def handle(self, cmd: Command):
        if cmd.command == "pausar_entradas":
            self.paused = True
            return True, "SIMULAÇÃO: novas entradas pausadas"
        self.paused = False
        return True, "SIMULAÇÃO: entradas retomadas"

    def next_ids(self):
        self.deal_id += 2
        self.pos_id += 1
        return self.deal_id, self.pos_id

    def trade(self, when: datetime, close: bool = True):
        sym = random.choice(list(SYMBOLS))
        side = random.choice(["buy", "sell"])
        px = SYMBOLS[sym] * (1 + random.uniform(-0.01, 0.01))
        stop_pips = random.uniform(15, 35) * (10 if sym == "XAUUSD" else 1)
        risk_amt = self.balance * 0.005
        pip_value = 10.0
        lot = round(min(MAX_LOT, max(0.01, risk_amt / (stop_pips * pip_value * (0.1 if sym == "XAUUSD" else 1)))), 2)
        sgn = 1 if side == "buy" else -1
        sl = px - sgn * stop_pips * PIP[sym]
        tp = px + sgn * stop_pips * 2.2 * PIP[sym]
        uid = str(uuid.uuid4())
        did, pid = self.next_ids()
        self.b.publish("decision", dict(
            decision_uid=uid, ts=iso(when - timedelta(seconds=3)), symbol=sym, outcome="pendente", direction=side,
            score=round(random.uniform(72, 94), 1),
            rationale=f"Confluência {'altista' if side == 'buy' else 'baixista'} D1/H4 com gatilho M15; custos dentro do limite.",
            timeframes=["D1", "H4", "H1", "M15"], **analysis(sym, side),
            sizing=dict(max_lot=MAX_LOT, effective_lot=lot, risk_pct=0.5, risk_amount=round(risk_amt, 2),
                        stop_loss=round(sl, 5), take_profit=round(tp, 5), stop_distance_pips=round(stop_pips, 1),
                        reward_risk=2.2, correlation_penalty=round(random.uniform(0.7, 1.0), 2),
                        spread_pips=round(random.uniform(0.2, 1.4), 1))), ts=when)
        comm = -round(lot * 7, 2)
        self.b.publish("deal", dict(mt5_deal_id=did, mt5_order_id=did, mt5_position_id=pid, symbol=sym, side=side,
                                    entry="in", volume=lot, price=round(px, 5), commission=comm / 2, swap=0, fee=0,
                                    profit=0, time=iso(when)), ts=when)
        self.b.publish("position_opened", dict(mt5_position_id=pid, symbol=sym, side=side, volume=lot,
                                               open_price=round(px, 5), sl=round(sl, 5), tp=round(tp, 5),
                                               opened_at=iso(when), current_price=round(px, 5), floating_pnl=0,
                                               decision_uid=uid), ts=when)
        if not close:
            move = random.uniform(-0.6, 1.0) * stop_pips
            cur = px + sgn * move * PIP[sym]
            fl = round(move * pip_value * lot * (0.1 if sym == "XAUUSD" else 1), 2)
            self.b.publish("position_update", dict(mt5_position_id=pid, symbol=sym, side=side, volume=lot,
                                                   open_price=round(px, 5), sl=round(sl, 5), tp=round(tp, 5),
                                                   opened_at=iso(when), current_price=round(cur, 5),
                                                   floating_pnl=fl))
            return fl
        win = random.random() < 0.44
        r_mult = 2.2 if win else -1.0
        profit = round(r_mult * risk_amt * random.uniform(0.85, 1.0), 2)
        out_px = px + sgn * (stop_pips * (2.2 if win else -1)) * PIP[sym]
        closed = when + timedelta(minutes=random.randint(25, 600))
        swap = -round(random.uniform(0, 2), 2) if (closed - when) > timedelta(hours=6) else 0
        self.b.publish("deal", dict(mt5_deal_id=did + 1, mt5_order_id=did + 1, mt5_position_id=pid, symbol=sym,
                                    side="sell" if side == "buy" else "buy", entry="out", volume=lot,
                                    price=round(out_px, 5), commission=comm / 2, swap=swap, fee=0, profit=profit,
                                    time=iso(closed)), ts=closed)
        self.b.publish("position_closed", dict(mt5_position_id=pid, closed_at=iso(closed)), ts=closed)
        self.balance += profit + comm + swap
        return 0.0

    def reject(self, when: datetime):
        sym = random.choice(list(SYMBOLS))
        side = random.choice(["buy", "sell"])
        self.b.publish("decision", dict(
            decision_uid=str(uuid.uuid4()), ts=iso(when), symbol=sym, outcome="rejeitada", direction=side,
            score=round(random.uniform(35, 68), 1), rationale="Oportunidade avaliada e descartada pelo perfil seletivo.",
            rejection_reasons=random.sample(REJ, k=random.choice([1, 1, 2])), timeframes=["H4", "H1", "M15"],
            **analysis(sym, side)), ts=when)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--token", required=True)
    ap.add_argument("--dias", type=int, default=30)
    ap.add_argument("--saldo", type=float, default=10_000)
    ap.add_argument("--outbox", default="simulador_outbox.db")
    ap.add_argument("--ao-vivo", action="store_true")
    a = ap.parse_args()

    random.seed(7)
    bridge = CairoBridge(a.api, a.token, "simulador", outbox_path=a.outbox)
    status, raw = bridge._transport("GET", "/executor/whoami", None)
    import json
    if status != 200 or json.loads(raw).get("environment") != "simulacao":
        print("Recusado: o token não pertence a uma conta de SIMULAÇÃO.", file=sys.stderr)
        return 2
    sim = Sim(bridge, a.saldo)
    bridge.on_command = sim.handle
    now = datetime.now(timezone.utc)
    t = now - timedelta(days=a.dias)
    floating = 0.0
    while t < now - timedelta(hours=2):
        if t.weekday() < 5:
            for _ in range(random.choice([0, 0, 0, 0, 1])):
                sim.trade(t + timedelta(hours=random.uniform(0, 3)))
            for _ in range(random.choice([0, 1, 1, 2])):
                sim.reject(t + timedelta(hours=random.uniform(0, 4)))
        bridge.publish("account_snapshot", dict(ts=iso(t), balance=round(sim.balance, 2),
                                                equity=round(sim.balance + random.uniform(-40, 40), 2)), ts=t)
        t += timedelta(hours=4)
    for _ in range(3):
        floating += sim.trade(now - timedelta(minutes=random.randint(20, 240)), close=False)
    bridge.publish("risk_state", dict(max_lot=MAX_LOT, risk_per_trade_pct=0.5, daily_loss_limit=-300,
                                      daily_loss_used=-62.4, max_exposure_pct=3.0, current_exposure_pct=1.5,
                                      max_open_positions=4, open_positions=3, new_entries_blocked=False,
                                      max_correlated_positions=2, min_reward_risk=2.0))
    bridge.publish("account_snapshot", dict(ts=iso(now), balance=round(sim.balance, 2),
                                            equity=round(sim.balance + floating, 2), margin=420.0,
                                            free_margin=round(sim.balance + floating - 420, 2), margin_level=2400,
                                            floating_pnl=floating))
    bridge.heartbeat(mt5_connected=True, trade_allowed=True, robot_state="ativo", entries_paused=False,
                     version="sim-1.0", latency_ms=42, message="SIMULAÇÃO — nenhum dado real")
    bridge.alert("aviso", "spread_alto", "SIMULAÇÃO: spread elevado em XAUUSD; entradas no ativo suspensas por 15 min.")
    while bridge.outbox.size():
        if not bridge.flush_once():
            print("API indisponível:", bridge.last_error)
            return 1
    print(f"Simulação carregada. Saldo final {sim.balance:.2f}")
    if not a.ao_vivo:
        return 0
    bridge.command_poll_s = 2
    bridge.start()
    print("Modo ao vivo (Ctrl+C para sair)")
    try:
        while True:
            bridge.heartbeat(mt5_connected=True, trade_allowed=True, robot_state="pausado" if sim.paused else "ativo",
                             entries_paused=sim.paused, version="sim-1.0", latency_ms=random.randint(30, 80),
                             message="SIMULAÇÃO — nenhum dado real")
            bridge.publish("account_snapshot", dict(ts=iso(datetime.now(timezone.utc)), balance=round(sim.balance, 2),
                                                    equity=round(sim.balance + random.uniform(-60, 90), 2)))
            if not sim.paused and random.random() < 0.05:
                sim.reject(datetime.now(timezone.utc))
            time.sleep(5)
    except KeyboardInterrupt:
        bridge.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

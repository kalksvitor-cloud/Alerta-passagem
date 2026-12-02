import io
from datetime import datetime, timedelta, timezone

import psycopg
import pytest
from cairo_bridge import CairoBridge
from conftest import H, login

NOW = datetime.now(timezone.utc).replace(microsecond=0)


def make_bridge(client, token, tmp_path, **kw):
    def transport(method, path, body):
        r = client.request(method, path, content=body,
                           headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        return r.status_code, r.content
    return CairoBridge("http://test", token, "vps-01", outbox_path=str(tmp_path / "outbox.db"),
                       transport=transport, **kw)


def deal(i, pos, side, entry, vol, price, profit=0.0, commission=-0.5, when=NOW):
    return dict(mt5_deal_id=i, mt5_order_id=i, mt5_position_id=pos, symbol="EURUSD", side=side, entry=entry,
                volume=vol, price=price, commission=commission, swap=0, fee=0, profit=profit,
                time=when.isoformat())


def flush(b):
    for _ in range(20):
        if not b.outbox.size():
            return
        assert b.flush_once()
    assert b.outbox.size() == 0


def acc_ids(client):
    rows = client.get("/api/accounts").json()
    return {r["environment"]: r["id"] for r in rows}


# ---------------------------------------------------------------- autenticação
def test_auth_required_and_csrf_and_roles(app_client):
    assert app_client.get("/api/accounts").status_code == 401
    assert app_client.post("/api/auth/login", json={"email": "admin@cairo.local", "password": "x"}).status_code == 401
    login(app_client)
    ids = acc_ids(app_client)
    assert app_client.get("/api/accounts").json()[0]["mt5_login"].endswith("456")
    assert "123456" not in app_client.get("/api/accounts").text  # login MT5 mascarado
    r = app_client.post(f"/api/accounts/{ids['real']}/commands", json={"command": "pausar_entradas"})
    assert r.status_code == 403  # sem X-Requested-With
    app_client.post("/api/auth/logout", headers=H)
    login(app_client, "leitor@cairo.local")
    r = app_client.post(f"/api/accounts/{ids['real']}/commands", json={"command": "pausar_entradas"}, headers=H)
    assert r.status_code == 403  # papel leitura


def test_ingest_requires_token(app_client):
    r = app_client.post("/ingest/events", json={"instance_id": "x", "events": []},
                        headers={"Authorization": "Bearer errado"})
    assert r.status_code == 401


# ---------------------------------------------------------------- fluxo completo
def test_full_trade_flow_metrics_and_history(app_client, tmp_path):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    b.heartbeat(mt5_connected=True, trade_allowed=True, robot_state="ativo", entries_paused=False, version="1.0")
    b.risk_state(max_lot=0.50, risk_per_trade_pct=0.5, daily_loss_limit=-300, daily_loss_used=0,
                 max_exposure_pct=3, current_exposure_pct=0.5)
    b.account_snapshot(balance=10000, equity=10000)
    b.decision(decision_uid="d-rej", symbol="GBPUSD", outcome="rejeitada", direction="sell",
               rejection_reasons=["correlação alta com EURUSD", "spread acima do limite"], timeframes=["H4", "H1"])
    b.decision(decision_uid="d-1", symbol="EURUSD", outcome="pendente", direction="buy", score=82,
               rationale="Spring Wyckoff + BOS M15", timeframes=["D1", "H4", "M15"],
               elliott={"onda": "3"}, wyckoff={"fase": "C", "evento": "spring"},
               price_action={"padrao": "pin bar"}, smc={"bos": True, "order_block": "1.0832-1.0840"},
               sizing={"max_lot": 0.5, "effective_lot": 0.2, "stop_loss": 1.0820, "risk_pct": 0.5})
    b.deal(**deal(1001, 7001, "buy", "in", 0.2, 1.0850))
    b.position_opened(mt5_position_id=7001, symbol="EURUSD", side="buy", volume=0.2, open_price=1.0850,
                      sl=1.0820, tp=1.0910, opened_at=NOW.isoformat(), decision_uid="d-1")
    b.position_update(mt5_position_id=7001, symbol="EURUSD", side="buy", volume=0.2, open_price=1.0850,
                      sl=1.0835, tp=1.0910, opened_at=NOW.isoformat(), current_price=1.0870, floating_pnl=40)
    flush(b)

    login(app_client)
    acc = acc_ids(app_client)["real"]
    pos = app_client.get(f"/api/accounts/{acc}/positions").json()
    assert len(pos) == 1 and pos[0]["sl"] == 1.0835 and pos[0]["floating_pnl"] == 40
    dec = app_client.get(f"/api/accounts/{acc}/decisions").json()
    by_uid = {d["decision_uid"]: d for d in dec["rows"]}
    assert by_uid["d-1"]["outcome"] == "executada" and by_uid["d-1"]["mt5_position_id"] == 7001
    assert by_uid["d-1"]["analysis"]["wyckoff"]["evento"] == "spring"
    assert "spread acima do limite" in by_uid["d-rej"]["rejection_reasons"]

    # Ainda sem fechamento: histórico vazio (nada "executado" antes do deal de saída do MT5)
    assert app_client.get(f"/api/accounts/{acc}/history").json()["rows"] == []

    b.deal(**deal(1002, 7001, "sell", "out", 0.2, 1.0890, profit=80, commission=-0.5))
    b.position_closed(7001)
    # segunda operação, perdedora
    b.deal(**deal(1003, 7002, "sell", "in", 0.1, 1.0900))
    b.deal(**deal(1004, 7002, "buy", "out", 0.1, 1.0920, profit=-20, commission=-0.3))
    b.account_snapshot(balance=10059.2, equity=10059.2)
    flush(b)

    hist = app_client.get(f"/api/accounts/{acc}/history").json()
    assert len(hist["rows"]) == 2
    t = {r["mt5_position_id"]: r for r in hist["rows"]}
    assert t[7001]["net_profit"] == pytest.approx(79.0) and t[7001]["commission"] == pytest.approx(-1.0)
    assert t[7002]["net_profit"] == pytest.approx(-20.8)
    assert app_client.get(f"/api/accounts/{acc}/positions").json() == []

    m = app_client.get(f"/api/accounts/{acc}/summary").json()["metrics"]
    assert m["trades"] == 2 and m["win_rate"] == 50
    assert m["profit_factor"] == pytest.approx(79.0 / 20.8)
    assert m["pnl"]["total"] == pytest.approx(58.2) and m["pnl"]["day"] == pytest.approx(58.2)

    f = app_client.get(f"/api/accounts/{acc}/history", params={"side": "sell"}).json()
    assert [r["mt5_position_id"] for r in f["rows"]] == [7002]

    eq = app_client.get(f"/api/accounts/{acc}/equity", params={"range": "1d"}).json()
    assert eq["points"]

    # Separação real × simulado: nada vaza para a conta de simulação
    sim = acc_ids(app_client)["simulacao"]
    assert app_client.get(f"/api/accounts/{sim}/summary").json()["metrics"]["trades"] == 0

    st = app_client.get(f"/api/accounts/{acc}/status").json()
    assert st["executor_online"] and st["risk"]["max_lot"] == 0.5


def test_execution_requires_mt5_confirmation(app_client, tmp_path):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    with pytest.raises(ValueError):
        b.deal(symbol="EURUSD")  # sem ticket nem chega ao outbox
    b.publish("decision", {"decision_uid": "x", "symbol": "EURUSD", "outcome": "executada"})
    b.publish("deal", {"symbol": "EURUSD", "side": "buy"})
    flush(b)
    dead = b.outbox._db.execute("SELECT type, error FROM dead").fetchall()
    assert {d[0] for d in dead} == {"decision", "deal"}
    assert "mt5_position_id" in dict(dead)["decision"]


def test_idempotent_resend(app_client, tmp_path, db_url):
    tok = app_client.tokens["real"]
    ev = {"event_uid": "fixed-uid", "seq": 1, "type": "deal", "ts": NOW.isoformat(),
          "payload": deal(5001, 9001, "buy", "in", 0.1, 1.1)}
    for _ in range(2):
        r = app_client.post("/ingest/events", json={"instance_id": "a", "events": [ev]},
                            headers={"Authorization": f"Bearer {tok}"})
    assert r.json()["duplicates"] == 1
    with psycopg.connect(db_url) as c:
        assert c.execute("SELECT count(*) FROM deals").fetchone()[0] == 1


# ---------------------------------------------------------------- vigia do Adendo
def test_watchdog_alerts(app_client, tmp_path):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    b.risk_state(max_lot=0.3, daily_loss_limit=-100, daily_loss_used=-120, new_entries_blocked=False)
    b.position_opened(mt5_position_id=1, symbol="XAUUSD", side="buy", volume=0.5, open_price=2000,
                      sl=None, opened_at=NOW.isoformat(), floating_pnl=-50)
    b.position_update(mt5_position_id=1, symbol="XAUUSD", side="buy", volume=0.8, open_price=2000,
                      sl=None, opened_at=NOW.isoformat(), floating_pnl=-60)
    flush(b)
    login(app_client)
    acc = acc_ids(app_client)["real"]
    codes = {a["code"] for a in app_client.get(f"/api/accounts/{acc}/status").json()["alerts"]}
    assert {"posicao_sem_stop", "lote_acima_maximo", "aumento_posicao_perdedora",
            "limite_diario_sem_bloqueio"} <= codes


# ---------------------------------------------------------------- reconciliação
def test_reconciliation(app_client, tmp_path):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    b.deal(**deal(1, 10, "buy", "in", 0.1, 1.1))
    b.deal(**deal(2, 10, "sell", "out", 0.1, 1.2, profit=100))
    b.deal(**deal(9, 11, "buy", "in", 0.1, 1.1))  # não existe no MT5
    flush(b)
    mt5 = [deal(1, 10, "buy", "in", 0.1, 1.1), deal(2, 10, "sell", "out", 0.1, 1.2, profit=95),
           deal(3, 12, "buy", "in", 0.1, 1.3)]
    b.history_snapshot(NOW - timedelta(hours=1), NOW + timedelta(hours=1), mt5)
    flush(b)
    login(app_client)
    acc = acc_ids(app_client)["real"]
    run = app_client.get(f"/api/accounts/{acc}/reconciliation").json()[0]
    kinds = {i["mt5_deal_id"]: i["tipo"] for i in run["issues"]}
    assert run["status"] == "divergente"
    assert kinds == {2: "valores_divergentes", 3: "ausente_no_painel", 9: "ausente_no_mt5"}
    hist = app_client.get(f"/api/accounts/{acc}/history").json()["rows"]
    assert hist[0]["gross_profit"] == 95  # corrigido para o valor do MT5


# ---------------------------------------------------------------- controle
def test_pause_resume_commands(app_client, tmp_path):
    received = []

    def engine(cmd):
        received.append(cmd.command)
        if cmd.command == "retomar_entradas":
            return False, "limite diário atingido: bloqueio do motor mantido"
        return True, "novas entradas pausadas"

    b = make_bridge(app_client, app_client.tokens["real"], tmp_path, on_command=engine)
    login(app_client)
    acc = acc_ids(app_client)["real"]
    r = app_client.post(f"/api/accounts/{acc}/commands", json={"command": "pausar_entradas", "reason": "teste"},
                        headers=H)
    assert r.status_code == 200
    again = app_client.post(f"/api/accounts/{acc}/commands", json={"command": "pausar_entradas"}, headers=H)
    assert again.json()["status"] == "ja_pendente"
    assert b.poll_commands_once() == 1
    assert b.poll_commands_once() == 0  # não reaplica
    assert b.entries_paused_by_dashboard
    app_client.post(f"/api/accounts/{acc}/commands", json={"command": "retomar_entradas"}, headers=H)
    b.poll_commands_once()
    flush(b)
    cmds = {c["command"]: c for c in app_client.get(f"/api/accounts/{acc}/status").json()["commands"]}
    assert cmds["pausar_entradas"]["status"] == "aplicado"
    assert cmds["retomar_entradas"]["status"] == "recusado"
    assert b.entries_paused_by_dashboard  # recusa mantém a pausa
    assert received == ["pausar_entradas", "retomar_entradas"]


# ---------------------------------------------------------------- auditoria e exportação
def test_audit_chain_and_immutability(app_client, tmp_path, db_url):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    for i in range(3):
        b.log(f"evento {i}")
    flush(b)
    login(app_client)
    acc = acc_ids(app_client)["real"]
    v = app_client.get(f"/api/accounts/{acc}/audit/verify").json()
    assert v["ok"] and v["checked"] == 3
    with psycopg.connect(db_url) as c:
        with pytest.raises(psycopg.errors.RaiseException):
            c.execute("UPDATE events SET payload='{}'::jsonb")


def test_export_csv_xlsx(app_client, tmp_path):
    b = make_bridge(app_client, app_client.tokens["real"], tmp_path)
    b.deal(**deal(1, 10, "buy", "in", 0.1, 1.1))
    b.deal(**deal(2, 10, "sell", "out", 0.1, 1.2, profit=100))
    flush(b)
    login(app_client)
    acc = acc_ids(app_client)["real"]
    csv = app_client.get(f"/api/accounts/{acc}/history/export", params={"format": "csv"})
    assert csv.status_code == 200 and "REAL" in csv.text and "Resultado líquido" in csv.text
    x = app_client.get(f"/api/accounts/{acc}/history/export", params={"format": "xlsx"})
    from openpyxl import load_workbook
    ws = load_workbook(io.BytesIO(x.content)).active
    assert ws.cell(3, 13).value == pytest.approx(99.0)


# ---------------------------------------------------------------- resiliência da ponte
def test_bridge_survives_api_outage(tmp_path):
    calls = {"n": 0}

    def down(method, path, body):
        calls["n"] += 1
        raise ConnectionError("API fora do ar")

    b = CairoBridge("http://x", "t", "i", outbox_path=str(tmp_path / "o.db"), transport=down)
    for i in range(100):
        assert b.log(f"m{i}") is not None  # publicar nunca falha
    assert not b.flush_once() and b.outbox.size() == 100
    assert b.poll_commands_once() == 0

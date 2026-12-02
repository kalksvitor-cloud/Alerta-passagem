# CAIRO AI TRADER — Web Dashboard

Painel web responsivo (escuro, desktop e celular) para acompanhar remotamente o CAIRO AI TRADER:
resultados, operações em tempo real, histórico auditável, justificativas do motor e controle
restrito (pausar/retomar novas entradas).

**O painel não negocia.** Ele não decide, não dimensiona e não envia ordens. O motor e o executor MT5
continuam sendo a única fonte de decisão e execução. Arquitetura e modelo de dados:
[`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

```
cairo-trader/
├── docs/ARQUITETURA.md        arquitetura, modelo de dados, contrato de ingestão
├── db/001_schema.sql          esquema PostgreSQL (aplicado automaticamente)
├── api/                       FastAPI: ingestão, métricas, exportação, controle, WebSocket
├── bridge/cairo_bridge/       biblioteca para o executor MT5 (stdlib pura, outbox local)
├── web/                       Next.js (App Router) — interface
├── tools/simulador.py         gera dados de SIMULAÇÃO para demonstração
└── docker-compose.yml
```

## Telas

| Tela | Conteúdo |
|---|---|
| Dashboard | Equity, saldo, flutuante, P/L dia/semana/mês/acumulado (líquido), nº de operações, taxa de acerto, Profit Factor, expectativa, drawdown máximo/atual, curva de patrimônio, P/L diário, custos |
| Operações | Posições abertas confirmadas no MT5: ativo, direção, lote, entrada, SL, TP, horário, preço atual, flutuante, estado |
| Histórico | Operações encerradas (derivadas dos deals do MT5) com bruto, comissão, swap, taxas e líquido; filtros por período, ativo e direção; exportação CSV/Excel |
| Inteligência | Decisões do motor (executadas, rejeitadas, falhas) com justificativa, Elliott, Wyckoff, Price Action, SMC, timeframes, dimensionamento (lote máximo × efetivo); motivos de rejeição; registro de eventos com cadeia de hash |
| Controle | Status do executor, MT5 e robô; pausar/retomar novas entradas; lote máximo; limites de risco e consumo; alertas; histórico de pedidos |

## Desenvolvimento local

Requisitos: Python ≥ 3.11, Node ≥ 20, PostgreSQL 16.

```bash
# banco
createdb cairo   # usuário/senha conforme DATABASE_URL

# API
cd api
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql://cairo:cairo@localhost:5432/cairo COOKIE_SECURE=0
python -m cairo_api.admin migrate
python -m cairo_api.admin create-user voce@exemplo.com              # pede a senha (≥ 12 caracteres)
python -m cairo_api.admin create-account "Simulação" Sim 1 simulacao # imprime o token de ingestão
uvicorn cairo_api.main:app --port 8000

# Frontend (outro terminal)
cd web && npm install && npm run dev        # http://localhost:3000

# Dados de demonstração (somente em conta de simulação; o script recusa contas reais)
python tools/simulador.py --token TOKEN_DA_CONTA_SIMULACAO [--ao-vivo]
```

Testes (exigem um PostgreSQL de teste; o esquema `public` desse banco é recriado):

```bash
cd api && DATABASE_URL=postgresql://cairo:cairo@localhost:5432/cairo_test python -m pytest -q
```

## Produção

```bash
cp .env.exemplo .env       # defina POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec api python -m cairo_api.admin create-user voce@exemplo.com
docker compose exec api python -m cairo_api.admin create-account "Conta Real" SERVIDOR LOGIN real
```

Coloque um proxy com TLS na frente da porta 3000. O Next.js encaminha `/api`, `/ws`, `/ingest` e
`/executor` para a API, então um único domínio HTTPS atende navegador e executor.

## Integração com o executor MT5

Copie `bridge/cairo_bridge` para a máquina do MT5 (ou `pip install ./bridge`). Exemplo:

```python
import os, uuid
import MetaTrader5 as mt5
from cairo_bridge import CairoBridge, mt5_adapter

def on_dashboard_command(cmd):
    # O MOTOR decide. Retomar nunca deve sobrepor bloqueios de risco do próprio motor.
    if cmd.command == "pausar_entradas":
        engine.pause_new_entries(reason=cmd.reason)
        return True, "novas entradas pausadas"
    if engine.risk_lock_active():
        return False, f"bloqueio de risco ativo: {engine.risk_lock_reason()}"
    engine.resume_new_entries()
    return True, "entradas retomadas"

bridge = CairoBridge(api_url="https://painel.seudominio.com", token=os.environ["CAIRO_INGEST_TOKEN"],
                     instance_id="vps-01", outbox_path="cairo_outbox.db",
                     on_command=on_dashboard_command).start()

# 1) Avaliação do motor (aceita ou rejeitada) — NÃO é execução
uid = str(uuid.uuid4())
bridge.decision(decision_uid=uid, symbol="EURUSD", outcome="pendente", direction="buy", score=84,
                rationale="Spring Wyckoff + BOS M15", timeframes=["D1", "H4", "M15"],
                elliott={...}, wyckoff={...}, price_action={...}, smc={...},
                sizing={"max_lot": 1.0, "effective_lot": 0.20, "risk_pct": 0.5, "stop_loss": 1.0820})

# 2) Envio da ordem ao MT5 pelo executor (fora do painel)
result = mt5.order_send(request)

# 3) Somente após confirmação do MT5
if result.retcode == mt5.TRADE_RETCODE_DONE:
    for d in mt5.history_deals_get(position=result.order) or []:
        if mt5_adapter.is_trade_deal(d):
            bridge.deal_from_mt5(d)
    for p in mt5.positions_get(ticket=result.order) or []:
        bridge.position_from_mt5(p, opened=True, decision_uid=uid)

# 4) A cada ciclo
bridge.heartbeat(mt5_connected=mt5.terminal_info().connected, trade_allowed=..., robot_state="ativo",
                 entries_paused=engine.entries_paused, version=engine.version)
bridge.account_snapshot(**mt5_adapter.account_to_dict(mt5.account_info()))
bridge.risk_state(max_lot=config.max_lot, risk_per_trade_pct=..., daily_loss_limit=..., daily_loss_used=...,
                  max_exposure_pct=..., current_exposure_pct=..., new_entries_blocked=..., block_reason=...)
for p in mt5.positions_get() or []:
    bridge.position_from_mt5(p)

# 5) Periodicamente (ex.: a cada 15 min): reconciliação
deals = [mt5_adapter.deal_to_dict(d) for d in mt5.history_deals_get(inicio, fim) if mt5_adapter.is_trade_deal(d)]
bridge.history_snapshot(inicio, fim, deals)
```

Garantias da ponte: `publish()` só grava num SQLite local e retorna; o envio acontece numa thread com
backoff. Se a API, o banco ou a rede caírem, o executor segue operando e os eventos são enviados
depois, sem duplicar (idempotência por `event_uid`). Eventos que a API rejeita vão para a tabela local
`dead` e aparecem no log.

## Vigia independente das regras do Adendo

A API gera alertas críticos, sem interferir na execução, quando recebe:
posição sem stop loss · lote acima do lote máximo · aumento de posição perdedora ·
perda diária no limite sem bloqueio de novas entradas · exposição acima do limite ·
decisão executada/pendente sem stop · perda de conexão com o MT5 · lacunas na sequência de eventos ·
divergências na reconciliação com o histórico do MT5.

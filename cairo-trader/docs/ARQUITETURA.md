# CAIRO AI TRADER — Web Dashboard: Arquitetura e Modelo de Dados

> Módulo de **observação e controle restrito**. O dashboard nunca decide, dimensiona
> nem envia ordens. O motor de negociação e o executor MT5 continuam sendo a única
> fonte de decisão e execução.

## 1. Princípios

| Requisito | Como a arquitetura garante |
|---|---|
| Dashboard não é ponto único de falha | O executor publica eventos num **outbox local (SQLite)** e segue operando se a API/DB caírem. Nenhuma chamada do executor espera resposta do dashboard. |
| Nunca registrar operação antes da confirmação do MT5 | A tabela `deals` só aceita linhas com `mt5_deal_id`; `positions` só com `mt5_position_id`. Decisões ficam em `decisions` (intenção), separadas da execução. Histórico encerrado é uma **view** sobre `deals`. |
| Separar real e simulado | Cada conta tem `environment ∈ {real, demo, simulacao}`. Toda consulta exige `account_id`; nunca há agregação entre contas. A UI exibe selo permanente do ambiente. |
| Histórico auditável | `events` é *append-only* (trigger bloqueia UPDATE/DELETE) com **cadeia de hash** SHA-256 por conta. Ações de usuário (login, pausa, exportação) também viram eventos. |
| Reconciliação com MT5 | O executor envia periodicamente `history_snapshot` (`history_deals_get`). A API compara com `deals` e grava `reconciliation_runs` + alertas de divergência. |
| Controle sem risco | Comandos permitidos: apenas `pausar_entradas` e `retomar_entradas`. São **puxados** pelo executor (pull), aplicados pelo motor e confirmados (`command_ack`). `retomar` nunca sobrepõe bloqueios de risco do motor. O dashboard não altera lote, stop, estratégia ou limites. |
| Credenciais protegidas | Senhas com `scrypt`; sessão opaca em cookie `HttpOnly; Secure; SameSite=Strict`, armazenada só como hash; token de ingestão por conta armazenado só como hash SHA-256. Nenhuma credencial do MT5 passa pelo dashboard. |
| Regras do Adendo | O motor as aplica. A API atua como **vigia independente**: posição sem stop, lote efetivo > lote máximo, aumento de posição perdedora, limite diário excedido → alerta crítico. |

## 2. Componentes

```
 ┌──────────────── Máquina do MT5 (Windows/VPS) ────────────────┐
 │  Motor CAIRO AI TRADER ──► Executor MT5 ──► Terminal MT5     │
 │        │  (decisões, risco)     │ (ordens, confirmações)     │
 │        └───────────┬────────────┘                            │
 │              cairo_bridge (biblioteca, stdlib)               │
 │     outbox SQLite ─► thread de envio ─► HTTPS /ingest        │
 │     thread de comandos ◄─ HTTPS /executor/commands (pull)    │
 └──────────────────────────────┬───────────────────────────────┘
                                │ HTTPS (Bearer token por conta)
 ┌──────────────── Servidor ────▼───────────────────────────────┐
 │  API Python (FastAPI)                                        │
 │   • /ingest  validação, idempotência, vigia de regras       │
 │   • /api/*   leitura, métricas, exportação, comandos         │
 │   • /ws      WebSocket (avisos de mudança)                   │
 │        │  LISTEN/NOTIFY                                      │
 │  PostgreSQL 16  (fonte persistente, auditoria)               │
 │                                                              │
 │  Next.js (frontend) ── proxy /api e /ws ──► API              │
 └──────────────────────────────────────────────────────────────┘
                                ▲ HTTPS
                     Navegador (desktop/celular)
```

### 2.1 Fluxo de dados (executor → painel)

1. Motor avalia oportunidade → `bridge.decision(...)` (aceita ou rejeitada, com justificativa,
   Elliott/Wyckoff/PA/SMC, timeframes e cálculo de lote).
2. Executor envia ordem ao MT5. **Nada é publicado como execução neste momento.**
3. MT5 confirma (retcode `DONE` + `deal`/`position` ticket) → `bridge.deal(...)` e
   `bridge.position_opened(...)` com os tickets reais.
4. A cada ciclo: `account_snapshot`, `position_update`, `heartbeat`, `risk_state`.
5. Fechamento confirmado pelo MT5 → `deal` (entry=out) + `position_closed`.
6. A cada N minutos: `history_snapshot` para reconciliação.

Cada evento tem `event_uid` (UUID), `seq` monotônico por instância e `ts` da origem.
A API é **idempotente** (`event_uid` único): reenvios do outbox não duplicam nada.
Lacunas de `seq` geram alerta.

### 2.2 Fluxo de controle (painel → executor)

1. Usuário clica “Pausar novas entradas” → `control_commands` (status `pendente`) + evento de auditoria.
2. Bridge consulta `GET /executor/commands` a cada poucos segundos → status `entregue`.
3. Motor aplica e responde `command_ack` (`aplicado` ou `recusado` + motivo) → status final.
4. O estado efetivo exibido vem do `heartbeat` do executor, não do comando.
5. Se o dashboard cair, o executor mantém o último estado aplicado. Pausas são persistidas
   localmente pelo bridge.

### 2.3 Tempo real

Após cada lote ingerido, a API executa `pg_notify('cairo', {account_id, kinds})`. Um listener
assíncrono repassa o aviso aos WebSockets da conta; o frontend recarrega apenas os recursos
afetados. Se o WebSocket cair, o frontend faz *polling* a cada 15 s e reconecta com backoff.

## 3. Modelo de dados (PostgreSQL)

DDL completo em [`db/001_schema.sql`](../db/001_schema.sql).

```
users ─┬─< sessions
       └─< control_commands >── accounts ──┬─< events (append-only, hash chain)
                                           ├─< account_snapshots (série temporal)
                                           ├─< deals  (verdade do MT5) ──► view trades_closed
                                           ├─< positions (estado atual por ticket)
                                           ├─< decisions (intenções/rejeições)
                                           ├─< alerts
                                           ├─< reconciliation_runs
                                           ├── executor_status (1:1)
                                           └── risk_state      (1:1)
```

| Tabela | Papel | Chaves e restrições relevantes |
|---|---|---|
| `users` | Usuários do painel | `email` único, `password_hash` scrypt, `role ∈ {admin, leitura}` |
| `sessions` | Sessões opacas | só `token_hash`; expiração; revogáveis |
| `accounts` | Conta MT5 monitorada | `environment ∈ {real, demo, simulacao}`, `(broker_server, mt5_login, environment)` único, `ingest_token_hash` |
| `executor_status` | Estado vivo do robô | `mt5_connected`, `robot_state`, `entries_paused`, `last_heartbeat_at`, `last_seq` |
| `risk_state` | Limites e consumo atual (informados pelo motor) | `max_lot`, `risk_per_trade_pct`, `daily_loss_limit`, `daily_loss_used`, `max_exposure`, `new_entries_blocked`, `block_reason` |
| `account_snapshots` | Saldo/equity/margem | PK `(account_id, ts)` |
| `deals` | Execuções confirmadas | `mt5_deal_id NOT NULL`, único por conta; comissão, swap, taxa, lucro |
| `trades_closed` (view) | Operações encerradas | agrega `deals` por `mt5_position_id`; `net = profit + commission + swap + fee` |
| `positions` | Posições abertas/fechadas | `mt5_position_id NOT NULL`, `decision_uid`; posição sem `sl` é registrada (reflete o MT5 real) e gera alerta crítico do vigia |
| `decisions` | Avaliações do motor | `outcome ∈ {executada, rejeitada, pendente, falhou}`, `analysis jsonb` (elliott, wyckoff, price_action, smc), `timeframes[]`, `rejection_reasons[]`, `sizing jsonb` |
| `events` | Registro auditável | `event_uid` único, `prev_hash`, `hash`; trigger impede UPDATE/DELETE |
| `alerts` | Falhas e limites | `severity ∈ {info, aviso, critico}`, reconhecimento por usuário |
| `control_commands` | Pausar/retomar | `command ∈ {pausar_entradas, retomar_entradas}`, ciclo `pendente→entregue→aplicado/recusado/expirado` |
| `reconciliation_runs` | Conferência com MT5 | contagens, divergências (`issues jsonb`), `status ∈ {ok, divergente}` |

### 3.1 Por que `deals` é a verdade

O MT5 contabiliza resultado por *deal*. Uma posição pode ter vários deals (parciais).
O histórico (`trades_closed`) é derivado e, portanto, sempre reconciliável linha a linha
com `history_deals_get`. Não existe tabela de “trades” editável.

### 3.2 Métricas

Calculadas na API, por conta, a partir de `trades_closed` (resultado líquido) e
`account_snapshots`:

* P/L do dia, semana, mês (fuso configurável, padrão `America/Sao_Paulo`) e acumulado.
* Nº de operações, taxa de acerto (`net > 0`), Profit Factor (`Σganhos / |Σperdas|`).
* Drawdown máximo e atual sobre a curva de equity (pico → vale).
* Expectativa líquida por operação.

## 4. Contrato de ingestão

`POST /ingest/events` — `Authorization: Bearer <token da conta>`

```json
{"instance_id": "vps-01", "events": [
  {"event_uid": "uuid", "seq": 812, "type": "deal", "ts": "2026-12-02T13:04:11Z",
   "payload": {"mt5_deal_id": 9912, "mt5_order_id": 8812, "mt5_position_id": 7712,
               "symbol": "EURUSD", "side": "buy", "entry": "in", "volume": 0.12,
               "price": 1.08412, "commission": -0.84, "swap": 0, "fee": 0, "profit": 0,
               "time": "2026-12-02T13:04:11Z"}}]}
```

Tipos: `heartbeat`, `account_snapshot`, `risk_state`, `decision`, `deal`,
`position_opened`, `position_update`, `position_closed`, `alert`, `log`,
`history_snapshot`, `command_ack`. Resposta: `{accepted, duplicates, rejected:[{event_uid, error}]}`.
Eventos rejeitados não bloqueiam o lote; o bridge os descarta após registrar localmente.

## 5. Segurança

* TLS obrigatório em produção (proxy reverso). Cookies `Secure` quando `COOKIE_SECURE=1`.
* Mutações exigem cabeçalho `X-Requested-With: cairo` (defesa CSRF adicional ao SameSite).
* Login com limite de tentativas por IP/e-mail.
* Papel `leitura` não envia comandos.
* Tokens de ingestão gerados por `tools/admin.py`, exibidos uma única vez.
* Nenhuma senha/servidor de MT5 é enviada ao dashboard.

## 6. Implantação

`docker-compose.yml` sobe PostgreSQL, API e Next.js. O executor fica na máquina do MT5 e
só precisa de `cairo_bridge` (stdlib pura, Python ≥ 3.9) e da URL/token.

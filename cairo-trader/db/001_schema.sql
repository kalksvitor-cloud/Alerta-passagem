-- CAIRO AI TRADER — Web Dashboard — esquema PostgreSQL 16
-- Idempotente o suficiente para rodar em banco vazio.

CREATE TABLE IF NOT EXISTS schema_migrations (
    version     text PRIMARY KEY,
    applied_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- usuários
CREATE TABLE users (
    id             bigserial PRIMARY KEY,
    email          text NOT NULL UNIQUE,
    password_hash  text NOT NULL,
    role           text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'leitura')),
    active         boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    last_login_at  timestamptz
);

CREATE TABLE sessions (
    token_hash   text PRIMARY KEY,
    user_id      bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at   timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    ip           text,
    user_agent   text,
    revoked_at   timestamptz
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

-- ---------------------------------------------------------------- contas
CREATE TABLE accounts (
    id                 bigserial PRIMARY KEY,
    name               text NOT NULL,
    broker_server      text NOT NULL,
    mt5_login          bigint NOT NULL,
    environment        text NOT NULL CHECK (environment IN ('real', 'demo', 'simulacao')),
    currency           text NOT NULL DEFAULT 'USD',
    ingest_token_hash  text NOT NULL UNIQUE,
    created_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (broker_server, mt5_login, environment)
);

CREATE TABLE executor_status (
    account_id         bigint PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    instance_id        text,
    version            text,
    last_heartbeat_at  timestamptz,
    mt5_connected      boolean NOT NULL DEFAULT false,
    trade_allowed      boolean NOT NULL DEFAULT false,
    robot_state        text NOT NULL DEFAULT 'desconhecido'
                       CHECK (robot_state IN ('ativo', 'pausado', 'bloqueado', 'parado', 'desconhecido')),
    entries_paused     boolean NOT NULL DEFAULT false,
    last_seq           bigint NOT NULL DEFAULT 0,
    latency_ms         integer,
    message            text,
    updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE risk_state (
    account_id           bigint PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    max_lot              numeric(12,2) NOT NULL,
    risk_per_trade_pct   numeric(6,3),
    daily_loss_limit     numeric(14,2),
    daily_loss_used      numeric(14,2),
    max_exposure_pct     numeric(6,2),
    current_exposure_pct numeric(6,2),
    max_open_positions   integer,
    open_positions       integer,
    new_entries_blocked  boolean NOT NULL DEFAULT false,
    block_reason         text,
    extra                jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at           timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- séries e execução
CREATE TABLE account_snapshots (
    account_id    bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    ts            timestamptz NOT NULL,
    balance       numeric(16,2) NOT NULL,
    equity        numeric(16,2) NOT NULL,
    margin        numeric(16,2),
    free_margin   numeric(16,2),
    margin_level  numeric(12,2),
    floating_pnl  numeric(16,2),
    PRIMARY KEY (account_id, ts)
);

-- Execuções confirmadas pelo MT5. Única fonte de resultado realizado.
CREATE TABLE deals (
    id               bigserial PRIMARY KEY,
    account_id       bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    mt5_deal_id      bigint NOT NULL,
    mt5_order_id     bigint,
    mt5_position_id  bigint NOT NULL,
    symbol           text NOT NULL,
    side             text NOT NULL CHECK (side IN ('buy', 'sell')),
    entry            text NOT NULL CHECK (entry IN ('in', 'out', 'inout', 'out_by')),
    volume           numeric(12,2) NOT NULL CHECK (volume > 0),
    price            numeric(18,6) NOT NULL,
    commission       numeric(14,2) NOT NULL DEFAULT 0,
    swap             numeric(14,2) NOT NULL DEFAULT 0,
    fee              numeric(14,2) NOT NULL DEFAULT 0,
    profit           numeric(14,2) NOT NULL DEFAULT 0,
    time             timestamptz NOT NULL,
    magic            bigint,
    comment          text,
    received_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (account_id, mt5_deal_id)
);
CREATE INDEX deals_position_idx ON deals(account_id, mt5_position_id);
CREATE INDEX deals_time_idx ON deals(account_id, time);

CREATE TABLE decisions (
    id                 bigserial PRIMARY KEY,
    account_id         bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    decision_uid       text NOT NULL,
    ts                 timestamptz NOT NULL,
    symbol             text NOT NULL,
    direction          text CHECK (direction IN ('buy', 'sell')),
    outcome            text NOT NULL CHECK (outcome IN ('executada', 'rejeitada', 'pendente', 'falhou')),
    score              numeric(6,2),
    rationale          text,
    rejection_reasons  text[] NOT NULL DEFAULT '{}',
    timeframes         text[] NOT NULL DEFAULT '{}',
    analysis           jsonb NOT NULL DEFAULT '{}'::jsonb,  -- elliott, wyckoff, price_action, smc
    sizing             jsonb NOT NULL DEFAULT '{}'::jsonb,  -- risco, stop, volatilidade, lote máx./efetivo
    mt5_position_id    bigint,
    UNIQUE (account_id, decision_uid)
);
CREATE INDEX decisions_ts_idx ON decisions(account_id, ts DESC);

CREATE TABLE positions (
    id               bigserial PRIMARY KEY,
    account_id       bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    mt5_position_id  bigint NOT NULL,
    symbol           text NOT NULL,
    side             text NOT NULL CHECK (side IN ('buy', 'sell')),
    volume           numeric(12,2) NOT NULL CHECK (volume > 0),
    open_price       numeric(18,6) NOT NULL,
    sl               numeric(18,6),
    tp               numeric(18,6),
    opened_at        timestamptz NOT NULL,
    current_price    numeric(18,6),
    floating_pnl     numeric(14,2),
    swap             numeric(14,2) NOT NULL DEFAULT 0,
    status           text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'fechada')),
    decision_uid     text,
    closed_at        timestamptz,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (account_id, mt5_position_id)
);
CREATE INDEX positions_open_idx ON positions(account_id) WHERE status = 'aberta';

-- Histórico de operações encerradas derivado exclusivamente dos deals do MT5.
CREATE VIEW trades_closed AS
SELECT
    d.account_id,
    d.mt5_position_id,
    min(d.symbol)                                               AS symbol,
    (array_agg(d.side ORDER BY d.time) FILTER (WHERE d.entry = 'in'))[1] AS side,
    sum(d.volume) FILTER (WHERE d.entry = 'in')                 AS volume,
    min(d.time)  FILTER (WHERE d.entry = 'in')                  AS opened_at,
    max(d.time)  FILTER (WHERE d.entry IN ('out', 'out_by', 'inout')) AS closed_at,
    (sum(d.price * d.volume) FILTER (WHERE d.entry = 'in')
        / nullif(sum(d.volume) FILTER (WHERE d.entry = 'in'), 0))  AS open_price,
    (sum(d.price * d.volume) FILTER (WHERE d.entry <> 'in')
        / nullif(sum(d.volume) FILTER (WHERE d.entry <> 'in'), 0)) AS close_price,
    sum(d.profit)      AS gross_profit,
    sum(d.commission)  AS commission,
    sum(d.swap)        AS swap,
    sum(d.fee)         AS fee,
    sum(d.profit + d.commission + d.swap + d.fee) AS net_profit,
    count(*)           AS deal_count
FROM deals d
GROUP BY d.account_id, d.mt5_position_id
HAVING bool_or(d.entry = 'in')
   AND coalesce(sum(d.volume) FILTER (WHERE d.entry <> 'in'), 0)
       >= sum(d.volume) FILTER (WHERE d.entry = 'in');

-- ---------------------------------------------------------------- auditoria
CREATE TABLE events (
    id           bigserial PRIMARY KEY,
    account_id   bigint REFERENCES accounts(id) ON DELETE RESTRICT,
    event_uid    text NOT NULL UNIQUE,
    source       text NOT NULL CHECK (source IN ('executor', 'usuario', 'sistema')),
    instance_id  text,
    seq          bigint,
    type         text NOT NULL,
    ts_source    timestamptz NOT NULL,
    received_at  timestamptz NOT NULL DEFAULT now(),
    actor        text,
    payload      jsonb NOT NULL,
    prev_hash    text NOT NULL,
    hash         text NOT NULL
);
CREATE INDEX events_account_idx ON events(account_id, id DESC);
CREATE INDEX events_type_idx ON events(account_id, type, id DESC);

CREATE OR REPLACE FUNCTION events_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'events é append-only (operação % bloqueada)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER events_no_update BEFORE UPDATE OR DELETE ON events
    FOR EACH ROW EXECUTE FUNCTION events_immutable();
CREATE TRIGGER events_no_truncate BEFORE TRUNCATE ON events
    FOR EACH STATEMENT EXECUTE FUNCTION events_immutable();

CREATE TABLE alerts (
    id               bigserial PRIMARY KEY,
    account_id       bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    ts               timestamptz NOT NULL DEFAULT now(),
    severity         text NOT NULL CHECK (severity IN ('info', 'aviso', 'critico')),
    code             text NOT NULL,
    message          text NOT NULL,
    source           text NOT NULL DEFAULT 'executor' CHECK (source IN ('executor', 'vigia', 'sistema')),
    acknowledged_by  bigint REFERENCES users(id),
    acknowledged_at  timestamptz
);
CREATE INDEX alerts_open_idx ON alerts(account_id, ts DESC) WHERE acknowledged_at IS NULL;

CREATE TABLE control_commands (
    id            bigserial PRIMARY KEY,
    account_id    bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    command       text NOT NULL CHECK (command IN ('pausar_entradas', 'retomar_entradas')),
    reason        text,
    requested_by  bigint NOT NULL REFERENCES users(id),
    requested_at  timestamptz NOT NULL DEFAULT now(),
    expires_at    timestamptz NOT NULL,
    status        text NOT NULL DEFAULT 'pendente'
                  CHECK (status IN ('pendente', 'entregue', 'aplicado', 'recusado', 'expirado')),
    delivered_at  timestamptz,
    acked_at      timestamptz,
    ack_message   text
);
CREATE INDEX control_pending_idx ON control_commands(account_id) WHERE status IN ('pendente', 'entregue');

CREATE TABLE reconciliation_runs (
    id              bigserial PRIMARY KEY,
    account_id      bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    ran_at          timestamptz NOT NULL DEFAULT now(),
    window_from     timestamptz NOT NULL,
    window_to       timestamptz NOT NULL,
    mt5_deal_count  integer NOT NULL,
    db_deal_count   integer NOT NULL,
    status          text NOT NULL CHECK (status IN ('ok', 'divergente')),
    issues          jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX reconciliation_idx ON reconciliation_runs(account_id, ran_at DESC);

INSERT INTO schema_migrations(version) VALUES ('001_schema');

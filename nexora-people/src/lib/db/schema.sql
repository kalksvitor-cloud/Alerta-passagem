-- Nexora People — esquema PostgreSQL. Idempotente (executado na inicialização).
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','rh','financeiro')),
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS stations (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  neighborhood TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT 'Belo Horizonte',
  cep TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS stations_name_uq ON stations (lower(name));

CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  cep TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  role TEXT NOT NULL,
  shift_start INT NOT NULL,          -- minutos desde 00:00
  shift_end INT NOT NULL,
  scale TEXT NOT NULL DEFAULT '6x1' CHECK (scale IN ('5x2','6x1','12x36','custom')),
  custom_days INT,
  station_id INT REFERENCES stations(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dismissed')),
  hired_at DATE NOT NULL DEFAULT CURRENT_DATE,
  dismissed_at DATE,
  dismissal_reason TEXT,
  candidate_id INT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  retention_until DATE,               -- política de retenção (LGPD) após desligamento
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vacancies (
  id SERIAL PRIMARY KEY,
  station_id INT NOT NULL REFERENCES stations(id),
  role TEXT NOT NULL,
  shift_start INT NOT NULL,
  shift_end INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','hiring','filled','closed')),
  employee_id INT REFERENCES employees(id),
  candidate_id INT,                   -- candidato em contratação (encaminhado)
  notes TEXT NOT NULL DEFAULT '',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  CONSTRAINT filled_has_employee CHECK ((status = 'filled') = (employee_id IS NOT NULL))
);
-- Impede que um funcionário ocupe duas vagas e que dois candidatos disputem a mesma vaga.
CREATE UNIQUE INDEX IF NOT EXISTS vacancies_employee_uq ON vacancies (employee_id) WHERE employee_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS vacancies_candidate_uq ON vacancies (candidate_id) WHERE candidate_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vacancies_station_idx ON vacancies (station_id, status);

CREATE TABLE IF NOT EXISTS candidates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  cep TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  geocode_label TEXT,
  role TEXT NOT NULL,
  shift_start INT NOT NULL,
  shift_end INT NOT NULL,
  scale TEXT NOT NULL DEFAULT '6x1',
  availability TEXT NOT NULL DEFAULT '',
  approved_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','analyzed','manual_review','referred','reserve','hired','archived')),
  reserve_station_id INT REFERENCES stations(id),
  referred_vacancy_id INT REFERENCES vacancies(id),
  analysis JSONB,
  analyzed_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trajeto validado (vale-transporte) por funcionário. Um plano vigente por funcionário.
CREATE TABLE IF NOT EXISTS commute_plans (
  id SERIAL PRIMARY KEY,
  employee_id INT NOT NULL UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
  station_id INT NOT NULL REFERENCES stations(id),
  status TEXT NOT NULL CHECK (status IN ('validated','incompatible','manual_review','exception')),
  daily_cents INT,
  bhbus_daily_cents INT NOT NULL DEFAULT 0,
  otimo_daily_cents INT NOT NULL DEFAULT 0,
  cards TEXT NOT NULL DEFAULT '',
  lines TEXT NOT NULL DEFAULT '',
  plan JSONB NOT NULL,
  exception_reason TEXT,
  exception_by INT REFERENCES users(id),
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ajustes mensais (férias, afastamentos, proporcional, dias definidos manualmente)
CREATE TABLE IF NOT EXISTS vt_adjustments (
  id SERIAL PRIMARY KEY,
  employee_id INT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  month TEXT NOT NULL,                -- YYYY-MM
  days_override INT,
  days_off INT NOT NULL DEFAULT 0,    -- férias/afastamentos no mês
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE (employee_id, month)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by INT
);

CREATE TABLE IF NOT EXISTS geocode_cache (
  query_key TEXT PRIMARY KEY,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  label TEXT,
  provider TEXT NOT NULL,
  found BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Histórico de alterações. Não armazena endereço/telefone: somente ids e campos não sensíveis.
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id INT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INT,
  details JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS audit_entity_idx ON audit_log (entity, entity_id);

-- Cidade da residência (postos e funcionários também fora de BH: Contagem, Betim, Nova Lima, Itaúna...).
ALTER TABLE employees ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Belo Horizonte';
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Belo Horizonte';

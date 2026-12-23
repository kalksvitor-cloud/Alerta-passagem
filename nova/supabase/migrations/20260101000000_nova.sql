-- NOVA: esquema completo. Pode ser colado inteiro no SQL Editor do Supabase.
-- Valores sempre em centavos inteiros (bigint).
begin;

-- ---------------------------------------------------------------- utilidades
create function public.nova_today() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Dia "d" dentro do mês de "m", limitado ao último dia do mês.
create function public.nova_day_in_month(m date, d int) returns date
language sql immutable set search_path = '' as
$$ select (date_trunc('month', m) + make_interval(days =>
     least(d, extract(day from date_trunc('month', m) + interval '1 month - 1 day')::int) - 1))::date $$;

-- Fatura (identificada pelo mês de VENCIMENTO, dia 1) em que cai uma compra.
-- Compra feita no dia do fechamento já entra na próxima fatura.
create function public.nova_invoice_month(d date, closing int, due int) returns date
language sql immutable set search_path = '' as
$$ select (date_trunc('month', d)
     + case when d >= public.nova_day_in_month(d, closing) then interval '1 month' else interval '0' end
     + case when due > closing then interval '0' else interval '1 month' end)::date $$;

-- ------------------------------------------------------------------- tabelas
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  opening_balance_cents bigint not null default 0 check (abs(opening_balance_cents) <= 1000000000000),
  monthly_budget_cents bigint check (monthly_budget_cents between 1 and 1000000000000),
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('expense','income')),
  icon text not null default 'tag' check (char_length(icon) <= 30),
  monthly_limit_cents bigint check (monthly_limit_cents between 1 and 1000000000000),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_name_uq on public.categories (user_id, kind, lower(btrim(name)));

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  limit_cents bigint not null check (limit_cents between 1 and 1000000000000),
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents between 1 and 1000000000000),
  category_id uuid,
  card_id uuid, -- com cartão: lança a compra na fatura; sem cartão: gera conta a pagar
  day_of_month int not null check (day_of_month between 1 and 31),
  start_date date not null check (start_date between '2000-01-01' and '2100-12-31'),
  end_date date check (end_date >= start_date),
  active boolean not null default true,
  generated_until date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (card_id, user_id) references public.cards (id, user_id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents between 1 and 1000000000000),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  kind text not null check (kind in ('expense','income')),
  category_id uuid,
  payment_method text not null default 'nao_informado'
    check (payment_method in ('pix','dinheiro','debito','credito','boleto','transferencia','nao_informado')),
  notes text check (char_length(notes) <= 500),
  card_id uuid,
  purchase_date date,
  invoice_month date,
  installment_group uuid,
  installment_number int,
  installment_total int,
  recurring_id uuid,
  recurring_month date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (recurring_id, recurring_month),
  unique (installment_group, installment_number),
  check ((payment_method = 'credito') = (card_id is not null)),
  check (card_id is null or kind = 'expense'),
  check ((installment_group is null and installment_number is null and installment_total is null)
      or (installment_group is not null and card_id is not null
          and installment_total between 2 and 72 and installment_number between 1 and installment_total)),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (card_id, user_id) references public.cards (id, user_id),
  foreign key (recurring_id, user_id) references public.recurring (id, user_id) on delete set null (recurring_id)
);
create index transactions_user_date on public.transactions (user_id, date desc);
create index transactions_card on public.transactions (card_id, invoice_month) where card_id is not null;
create index transactions_category on public.transactions (category_id);

create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null,
  invoice_month date not null check (extract(day from invoice_month) = 1),
  amount_cents bigint not null check (amount_cents between 1 and 1000000000000),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  created_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.cards (id, user_id)
);
create index invoice_payments_card on public.invoice_payments (card_id, invoice_month);
create index invoice_payments_user on public.invoice_payments (user_id);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents between 1 and 1000000000000),
  due_date date not null check (due_date between '2000-01-01' and '2100-12-31'),
  category_id uuid,
  paid_transaction_id uuid unique, -- nulo = em aberto; apagar o pagamento reabre a conta
  recurring_id uuid,
  recurring_month date,
  created_at timestamptz not null default now(),
  unique (recurring_id, recurring_month),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (paid_transaction_id, user_id) references public.transactions (id, user_id) on delete set null (paid_transaction_id),
  foreign key (recurring_id, user_id) references public.recurring (id, user_id) on delete set null (recurring_id)
);
create index bills_user_due on public.bills (user_id, due_date);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  icon text not null default 'target' check (char_length(icon) <= 30),
  image text check (char_length(image) <= 400000 and image like 'data:image/%'),
  target_cents bigint not null check (target_cents between 1 and 1000000000000),
  deadline date check (deadline between '2000-01-01' and '2100-12-31'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Aporte (positivo) ou retirada (negativo). Nunca é despesa.
create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null,
  amount_cents bigint not null check (amount_cents <> 0 and abs(amount_cents) <= 1000000000000),
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index goal_contributions_goal on public.goal_contributions (goal_id);
create index goal_contributions_user on public.goal_contributions (user_id);

-- ------------------------------------------------------------------ gatilhos
create function public.nova_tx_before() returns trigger
language plpgsql set search_path = '' as $$
declare c public.cards; k text;
begin
  if new.category_id is not null then
    select kind into k from public.categories where id = new.category_id and user_id = new.user_id;
    if k is not null and k <> new.kind then
      raise exception 'A categoria não corresponde ao tipo da movimentação' using errcode = '23514';
    end if;
  end if;
  if new.card_id is null then
    new.invoice_month := null; new.purchase_date := null;
    return new;
  end if;
  if new.installment_group is null then new.purchase_date := new.date; end if;
  if new.purchase_date is null then new.purchase_date := new.date; end if;
  -- Fatura já informada só acontece na restauração de backup: preserva o histórico.
  if tg_op = 'INSERT' and new.invoice_month is not null then return new; end if;
  if tg_op = 'UPDATE' and new.card_id is not distinct from old.card_id
     and new.purchase_date is not distinct from old.purchase_date and old.invoice_month is not null then
    new.invoice_month := old.invoice_month;
    return new;
  end if;
  select * into c from public.cards where id = new.card_id and user_id = new.user_id;
  if c.id is null then raise exception 'Cartão não encontrado' using errcode = '23503'; end if;
  new.invoice_month := (public.nova_invoice_month(new.purchase_date, c.closing_day, c.due_day)
    + make_interval(months => coalesce(new.installment_number, 1) - 1))::date;
  return new;
end $$;
create trigger nova_tx_before before insert or update on public.transactions
  for each row execute function public.nova_tx_before();

-- Saldo de uma meta nunca fica negativo.
create function public.nova_goal_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.goals where id = new.goal_id for update;
  if (select coalesce(sum(amount_cents), 0) from public.goal_contributions
      where goal_id = new.goal_id and id <> new.id) + new.amount_cents < 0 then
    raise exception 'A retirada é maior que o valor guardado na meta' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger nova_goal_guard before insert or update on public.goal_contributions
  for each row when (new.amount_cents < 0) execute function public.nova_goal_guard();

-- Editar uma recorrência refaz apenas as contas futuras ainda em aberto.
create function public.nova_recurring_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.bills where recurring_id = old.id and paid_transaction_id is null
    and due_date >= public.nova_today();
  if tg_op = 'DELETE' then return old; end if;
  new.generated_until := least(old.generated_until, public.nova_today() - 1);
  return new;
end $$;
create trigger nova_recurring_update before update on public.recurring for each row
  when ((old.description, old.amount_cents, old.category_id, old.card_id, old.day_of_month, old.start_date, old.end_date, old.active)
     is distinct from (new.description, new.amount_cents, new.category_id, new.card_id, new.day_of_month, new.start_date, new.end_date, new.active))
  execute function public.nova_recurring_changed();
create trigger nova_recurring_delete before delete on public.recurring for each row
  execute function public.nova_recurring_changed();

-- App de uso pessoal: aceita uma única conta, mesmo se o cadastro público
-- for deixado aberto por engano no painel do Supabase. A chave primária
-- constante garante isso até com dois cadastros simultâneos.
create table public.nova_owner (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table public.nova_owner enable row level security; -- sem políticas: ninguém acessa pela API
revoke all on public.nova_owner from anon, authenticated, public;
insert into public.nova_owner (user_id) select id from auth.users order by created_at limit 1;

create function public.nova_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.nova_owner (user_id) values (new.id);
  return new;
exception when unique_violation then
  raise exception 'NOVA é de uso pessoal: já existe uma conta cadastrada';
end $$;
create trigger nova_single_owner after insert on auth.users
  for each row execute function public.nova_single_owner();

-- ------------------------------------------------------------------- funções
-- Primeiro acesso: cria perfil e categorias padrão (só uma vez).
create function public.nova_ensure_profile() returns void
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sessão inválida' using errcode = '42501'; end if;
  insert into public.profiles (user_id) values (auth.uid()) on conflict do nothing;
  if not found then return; end if;
  insert into public.categories (name, kind, icon) values
    ('Alimentação','expense','utensils'), ('Transporte','expense','car'), ('Moradia','expense','house'),
    ('Saúde','expense','heart-pulse'), ('Lazer','expense','party'), ('Compras','expense','shopping-bag'),
    ('Assinaturas','expense','repeat'), ('Serviços','expense','wifi'), ('Educação','expense','book'),
    ('Outros','expense','tag'),
    ('Salário','income','briefcase'), ('Renda extra','income','sparkles'), ('Outras receitas','income','coins')
  on conflict do nothing;
end $$;

-- Gera contas a pagar (até o fim do próximo mês) e compras recorrentes no cartão (até hoje).
create function public.nova_sync_recurring() returns int
language plpgsql set search_path = '' as $$
declare r public.recurring; today date := public.nova_today(); lim date; m date; due date; n int := 0; c int;
begin
  for r in select * from public.recurring where user_id = auth.uid() and active for update loop
    lim := case when r.card_id is null
      then (date_trunc('month', today) + interval '2 months - 1 day')::date else today end;
    if r.generated_until is not null and r.generated_until >= lim then continue; end if;
    m := date_trunc('month', greatest(r.start_date, coalesce(r.generated_until + 1, r.start_date)))::date;
    while m <= lim loop
      due := public.nova_day_in_month(m, r.day_of_month);
      if due >= r.start_date and due > coalesce(r.generated_until, r.start_date - 1)
         and due <= lim and (r.end_date is null or due <= r.end_date) then
        if r.card_id is null then
          insert into public.bills (description, amount_cents, due_date, category_id, recurring_id, recurring_month)
          values (r.description, r.amount_cents, due, r.category_id, r.id, m) on conflict (recurring_id, recurring_month) do nothing;
        else
          insert into public.transactions (description, amount_cents, date, kind, category_id, payment_method, card_id, recurring_id, recurring_month)
          values (r.description, r.amount_cents, due, 'expense', r.category_id, 'credito', r.card_id, r.id, m) on conflict (recurring_id, recurring_month) do nothing;
        end if;
        get diagnostics c = row_count; n := n + c;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
    update public.recurring set generated_until = lim where id = r.id;
  end loop;
  return n;
end $$;

-- Pagar conta: cria a despesa e baixa a conta numa única operação.
create function public.nova_pay_bill(p_bill uuid, p_tx uuid, p_amount bigint, p_date date, p_method text, p_card uuid default null)
returns void language plpgsql set search_path = '' as $$
declare b public.bills;
begin
  select * into b from public.bills where id = p_bill and user_id = auth.uid() for update;
  if b.id is null then raise exception 'Conta não encontrada' using errcode = 'P0002'; end if;
  if b.paid_transaction_id = p_tx then -- nova tentativa do mesmo pagamento: valem os dados mais recentes
    update public.transactions set amount_cents = p_amount, date = p_date, payment_method = p_method, card_id = p_card where id = p_tx;
    return;
  end if;
  if b.paid_transaction_id is not null then raise exception 'Esta conta já foi paga' using errcode = '23514'; end if;
  insert into public.transactions (id, description, amount_cents, date, kind, category_id, payment_method, card_id)
  values (p_tx, b.description, p_amount, p_date, 'expense', b.category_id, p_method, p_card);
  update public.bills set paid_transaction_id = p_tx where id = b.id;
end $$;

-- Compra parcelada: divide em centavos exatos (a sobra vai nas primeiras parcelas).
create function public.nova_create_installments(p_group uuid, p_description text, p_total bigint, p_count int,
  p_date date, p_category uuid, p_card uuid, p_notes text default null)
returns void language plpgsql set search_path = '' as $$
begin
  if p_count is null or p_count not between 2 and 72 then raise exception 'Informe de 2 a 72 parcelas' using errcode = '23514'; end if;
  if p_total is null or p_total < p_count then raise exception 'Valor inválido' using errcode = '23514'; end if;
  -- Repetir a mesma compra (resposta perdida) substitui, nunca duplica.
  delete from public.transactions where installment_group = p_group;
  insert into public.transactions (description, amount_cents, date, kind, category_id, payment_method, card_id, notes,
    purchase_date, installment_group, installment_number, installment_total)
  select p_description, p_total / p_count + case when i <= p_total % p_count then 1 else 0 end,
    (p_date + make_interval(months => i - 1))::date, 'expense', p_category, 'credito', p_card, p_notes,
    p_date, p_group, i, p_count
  from generate_series(1, p_count) i;
end $$;

-- Restaura backup: substitui tudo ou não altera nada (transação única).
create function public.nova_import_backup(p_data jsonb) returns void
language plpgsql set search_path = '' as $$
declare uid uuid := auth.uid(); t text; own jsonb := jsonb_build_object('user_id', auth.uid());
begin
  if uid is null then raise exception 'Sessão inválida' using errcode = '42501'; end if;
  if p_data->>'app' is distinct from 'NOVA' or p_data->>'version' is distinct from '1' then
    raise exception 'Arquivo de backup inválido' using errcode = '22023';
  end if;
  foreach t in array array['bills','goal_contributions','goals','invoice_payments','transactions','recurring','cards','categories'] loop
    execute format('delete from public.%I where user_id = $1', t) using uid;
  end loop;
  update public.profiles set name = coalesce(p_data->'profile'->>'name', ''),
    opening_balance_cents = coalesce((p_data->'profile'->>'opening_balance_cents')::bigint, 0),
    monthly_budget_cents = (p_data->'profile'->>'monthly_budget_cents')::bigint
  where user_id = uid;
  foreach t in array array['categories','cards','recurring','transactions','invoice_payments','goals','goal_contributions','bills'] loop
    execute format('insert into public.%1$I select r.* from jsonb_array_elements($1) with ordinality e(v, n),
      lateral jsonb_populate_record(null::public.%1$I, e.v || $2) r order by '
      || case when t = 'goal_contributions' then 'r.amount_cents desc' else 'e.n' end, t)
      using coalesce(p_data->t, '[]'::jsonb), own;
  end loop;
end $$;

-- ----------------------------------------------- segurança: RLS e permissões
do $$ declare t text; begin
  foreach t in array array['profiles','categories','cards','recurring','transactions','invoice_payments','bills','goals','goal_contributions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "somente o dono" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on function public.nova_ensure_profile(), public.nova_sync_recurring(),
  public.nova_pay_bill(uuid, uuid, bigint, date, text, uuid),
  public.nova_create_installments(uuid, text, bigint, int, date, uuid, uuid, text),
  public.nova_import_backup(jsonb), public.nova_single_owner() from public, anon;
grant execute on function public.nova_ensure_profile(), public.nova_sync_recurring(),
  public.nova_pay_bill(uuid, uuid, bigint, date, text, uuid),
  public.nova_create_installments(uuid, text, bigint, int, date, uuid, uuid, text),
  public.nova_import_backup(jsonb) to authenticated;

-- Sincronização ao vivo entre computador e celular (gratuita no Supabase).
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['profiles','categories','cards','recurring','transactions','invoice_payments','bills','goals','goal_contributions'] loop
      execute format('alter publication supabase_realtime add table public.%I', t);
    end loop;
  end if;
end $$;

commit;

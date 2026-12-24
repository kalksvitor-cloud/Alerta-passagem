-- NOVA: lançamentos pela Siri. Cole inteiro no SQL Editor do Supabase e execute uma vez.
-- A chave do atalho só permite anotar gastos, receitas e pagamentos de contas; não lê saldo nem transações.
begin;

create table public.nova_siri_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'), -- a chave em si nunca é guardada
  last_items text, last_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.nova_siri_keys enable row level security; -- sem políticas: só as funções abaixo acessam
revoke all on public.nova_siri_keys from anon, authenticated, public;

-- Cria/troca a chave (hash) ou, com null, desliga o atalho.
create function public.nova_siri_set(p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sessão inválida' using errcode = '42501'; end if;
  delete from public.nova_siri_keys where user_id = auth.uid();
  if p_hash is not null then insert into public.nova_siri_keys (user_id, key_hash) values (auth.uid(), p_hash); end if;
end $$;

create function public.nova_siri_active() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.nova_siri_keys where user_id = auth.uid()) $$;

-- Interna: dono da chave, ou erro.
create function public.nova_siri_user(p_key text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  select user_id into u from public.nova_siri_keys where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if u is null then raise exception 'Chave da Siri inválida' using errcode = '42501'; end if;
  return u;
end $$;

-- O mínimo para entender a frase: categorias, cartões e contas em aberto.
create function public.nova_siri_context(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.nova_siri_user(p_key);
begin
  return jsonb_build_object(
    'today', public.nova_today(),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind) order by created_at), '[]') from public.categories where user_id = u),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'archived', archived) order by created_at), '[]') from public.cards where user_id = u),
    'bills', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'description', description, 'amount_cents', amount_cents, 'due_date', due_date, 'paid_transaction_id', null) order by due_date), '[]')
              from public.bills where user_id = u and paid_transaction_id is null));
end $$;

-- Grava tudo ou nada. Devolve false se o mesmo pedido acabou de ser gravado (repetição após resposta perdida).
create function public.nova_siri_add(p_key text, p_items jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.nova_siri_user(p_key); k public.nova_siri_keys; i jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Pedido inválido' using errcode = '22023';
  end if;
  select * into k from public.nova_siri_keys where user_id = u for update;
  if k.last_items = md5(p_items::text) and k.last_at > now() - interval '30 seconds' then return false; end if;
  -- As funções e valores padrão abaixo usam auth.uid(); vale só nesta transação.
  perform set_config('request.jwt.claim.sub', u::text, true), set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  for i in select * from jsonb_array_elements(p_items) loop
    if i->>'bill_id' is not null then
      perform public.nova_pay_bill((i->>'bill_id')::uuid, gen_random_uuid(), (i->>'amount_cents')::bigint, (i->>'date')::date, i->>'payment_method', (i->>'card_id')::uuid);
    elsif coalesce((i->>'installments')::int, 1) > 1 then
      perform public.nova_create_installments(gen_random_uuid(), i->>'description', (i->>'amount_cents')::bigint, (i->>'installments')::int,
        (i->>'date')::date, (i->>'category_id')::uuid, (i->>'card_id')::uuid);
    else
      insert into public.transactions (user_id, description, amount_cents, date, kind, category_id, payment_method, card_id)
      values (u, i->>'description', (i->>'amount_cents')::bigint, (i->>'date')::date, i->>'kind', (i->>'category_id')::uuid, i->>'payment_method', (i->>'card_id')::uuid);
    end if;
  end loop;
  update public.nova_siri_keys set last_items = md5(p_items::text), last_at = now() where user_id = u;
  return true;
end $$;

revoke execute on function public.nova_siri_set(text), public.nova_siri_active(), public.nova_siri_user(text),
  public.nova_siri_context(text), public.nova_siri_add(text, jsonb) from public, anon, authenticated;
grant execute on function public.nova_siri_set(text), public.nova_siri_active() to authenticated;
grant execute on function public.nova_siri_context(text), public.nova_siri_add(text, jsonb) to anon, authenticated;

commit;

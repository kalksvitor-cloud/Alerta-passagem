-- NOVA: desfazer o último lançamento feito por atalho. Execute uma vez, depois do arquivo da Siri.
begin;

-- O que o atalho gravou por último: {"tx": [ids], "groups": [ids de parcelamento]}.
alter table public.nova_siri_keys add column last_ids jsonb;

create or replace function public.nova_siri_add(p_key text, p_items jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.nova_siri_user(p_key); k public.nova_siri_keys; i jsonb; n uuid; tx jsonb := '[]'; groups jsonb := '[]';
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Pedido inválido' using errcode = '22023';
  end if;
  select * into k from public.nova_siri_keys where user_id = u for update;
  if k.last_items = md5(p_items::text) and k.last_at > now() - interval '30 seconds' then return false; end if;
  -- As funções e valores padrão abaixo usam auth.uid(); vale só nesta transação.
  perform set_config('request.jwt.claim.sub', u::text, true), set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  for i in select * from jsonb_array_elements(p_items) loop
    n := gen_random_uuid();
    if i->>'bill_id' is not null then
      perform public.nova_pay_bill((i->>'bill_id')::uuid, n, (i->>'amount_cents')::bigint, (i->>'date')::date, i->>'payment_method', (i->>'card_id')::uuid);
      tx := tx || to_jsonb(n);
    elsif coalesce((i->>'installments')::int, 1) > 1 then
      perform public.nova_create_installments(n, i->>'description', (i->>'amount_cents')::bigint, (i->>'installments')::int,
        (i->>'date')::date, (i->>'category_id')::uuid, (i->>'card_id')::uuid);
      groups := groups || to_jsonb(n);
    else
      insert into public.transactions (id, user_id, description, amount_cents, date, kind, category_id, payment_method, card_id)
      values (n, u, i->>'description', (i->>'amount_cents')::bigint, (i->>'date')::date, i->>'kind', (i->>'category_id')::uuid, i->>'payment_method', (i->>'card_id')::uuid);
      tx := tx || to_jsonb(n);
    end if;
  end loop;
  update public.nova_siri_keys set last_items = md5(p_items::text), last_at = now(), last_ids = jsonb_build_object('tx', tx, 'groups', groups) where user_id = u;
  return true;
end $$;

-- Apaga só o que o atalho anotou por último, nas últimas 24 horas. Conta paga volta a ficar em aberto.
-- Devolve o que foi apagado: [{"description", "amount_cents"}]; vazio se não havia nada.
create function public.nova_siri_undo(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.nova_siri_user(p_key); k public.nova_siri_keys; r jsonb;
begin
  select * into k from public.nova_siri_keys where user_id = u for update;
  if k.last_ids is null or k.last_at < now() - interval '24 hours' then return '[]'; end if;
  with gone as (
    delete from public.transactions t where t.user_id = u
      and (t.id in (select x::uuid from jsonb_array_elements_text(k.last_ids->'tx') x)
        or t.installment_group in (select x::uuid from jsonb_array_elements_text(k.last_ids->'groups') x))
    returning t.id, t.installment_group, t.description, t.amount_cents
  ), whole as (select min(description) as description, sum(amount_cents)::bigint as amount_cents from gone group by coalesce(installment_group, id))
  select coalesce(jsonb_agg(jsonb_build_object('description', description, 'amount_cents', amount_cents)), '[]') into r from whole;
  update public.nova_siri_keys set last_ids = null, last_items = null where user_id = u;
  return r;
end $$;

revoke execute on function public.nova_siri_undo(text) from public, anon, authenticated;
grant execute on function public.nova_siri_undo(text) to anon, authenticated;
notify pgrst, 'reload schema';

commit;

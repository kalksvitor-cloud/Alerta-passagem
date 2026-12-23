import { execFileSync } from 'node:child_process'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { exportBackup, parseBackup } from '../src/lib/backup'
import { addMonths, monthEnd, monthStart, today } from '../src/lib/dates'
import { invoiceMonth } from '../src/lib/finance'

// Exige o backend de dev/stack.sh: NOVA_TEST_DB=1 npm test
const sql = (q: string) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54329', '-U', 'postgres', '-Atqc', q], { encoding: 'utf8' }).trim()
const client = () => createClient('http://127.0.0.1:54321', 'sb_publishable_teste', { auth: { persistSession: false } })
const TABLES = ['profiles', 'categories', 'cards', 'recurring', 'transactions', 'invoice_payments', 'bills', 'goals', 'goal_contributions']
const T = today(), uid = () => crypto.randomUUID()

describe.runIf(process.env.NOVA_TEST_DB)('banco de dados', () => {
  let a: SupabaseClient, b: SupabaseClient, card: string, food: string
  const must = async <R,>(p: PromiseLike<{ data: R; error: unknown }>) => { const r = await p; expect(r.error).toBeNull(); return r.data as NonNullable<R> }
  const all = async (c: SupabaseClient, t: string) => (await must(c.from(t).select('*').order('created_at'))) as any[]
  beforeAll(async () => {
    sql('delete from auth.users')
    a = client(); b = client()
    expect((await a.auth.signUp({ email: 'a@teste.local', password: 'senha1234' })).error).toBeNull()
    expect((await b.auth.signUp({ email: 'b@teste.local', password: 'senha1234' })).error, 'segunda conta deve ser recusada').not.toBeNull()
    expect(sql('select count(*) from auth.users')).toBe('1')
    // Só para testar o isolamento entre usuários.
    sql('alter table auth.users disable trigger nova_single_owner')
    expect((await b.auth.signUp({ email: 'b@teste.local', password: 'senha1234' })).error).toBeNull()
    sql('alter table auth.users enable trigger nova_single_owner')
    for (const c of [a, b]) for (let i = 0; i < 2; i++) await must(c.rpc('nova_ensure_profile'))
    food = (await all(a, 'categories')).find((c) => c.name === 'Alimentação').id
    card = uid(); await must(a.from('cards').insert({ id: card, name: 'Nubank', limit_cents: 500000, closing_day: 3, due_day: 10 }))
  })

  it('cria as categorias padrão uma única vez', async () => expect(await all(a, 'categories')).toHaveLength(13))
  it('anônimo não lê, não grava e não executa funções', async () => {
    const anon = client()
    for (const t of [...TABLES, 'nova_owner']) expect((await anon.from(t).select('*')).error, t).not.toBeNull()
    expect((await anon.from('goals').insert({ name: 'x', target_cents: 1 })).error).not.toBeNull()
    for (const f of ['nova_ensure_profile', 'nova_sync_recurring']) expect((await anon.rpc(f)).error, f).not.toBeNull()
  })
  it('usuário comum não mexe na trava de conta única', async () => expect((await a.from('nova_owner').delete().eq('only_one', true)).error).not.toBeNull())
  it('isola os dados por usuário', async () => {
    const id = uid(), me = (await a.auth.getUser()).data.user!.id
    await must(a.from('transactions').insert({ id, description: 'Segredo', amount_cents: 100, date: T, kind: 'expense' }))
    expect(await all(b, 'transactions')).toHaveLength(0)
    expect((await b.from('transactions').update({ description: 'x' }).eq('id', id).select()).data).toHaveLength(0)
    expect((await b.from('transactions').delete().eq('id', id).select()).data).toHaveLength(0)
    expect((await b.from('transactions').insert({ user_id: me, description: 'x', amount_cents: 1, date: T, kind: 'expense' })).error).not.toBeNull()
    expect((await b.from('transactions').insert({ category_id: food, description: 'x', amount_cents: 1, date: T, kind: 'expense' })).error, 'categoria alheia').not.toBeNull()
    expect((await b.from('transactions').insert({ card_id: card, payment_method: 'credito', description: 'x', amount_cents: 1, date: T, kind: 'expense' })).error, 'cartão alheio').not.toBeNull()
    expect((await b.rpc('nova_pay_bill', { p_bill: uid(), p_tx: uid(), p_amount: 1, p_date: T, p_method: 'pix' })).error).not.toBeNull()
    expect(sql(`select description from transactions where id='${id}'`)).toBe('Segredo')
  })
  it.each([['zero', { amount_cents: 0 }], ['negativo', { amount_cents: -5 }], ['fração', { amount_cents: 1.5 }], ['descrição vazia', { description: '  ' }], ['crédito sem cartão', { payment_method: 'credito' }], ['data absurda', { date: '1900-01-01' }], ['tipo inválido', { kind: 'x' }]])('recusa %s', async (_, bad) =>
    expect((await a.from('transactions').insert({ description: 'x', amount_cents: 1, date: T, kind: 'expense', ...bad })).error).not.toBeNull())
  it('recusa categoria de outro tipo', async () => expect((await a.from('transactions').insert({ description: 'x', amount_cents: 1, date: T, kind: 'income', category_id: food })).error).not.toBeNull())
  it('gravação em lote é tudo ou nada', async () => {
    const before = (await all(a, 'transactions')).length
    expect((await a.from('transactions').insert([{ description: 'ok', amount_cents: 1, date: T, kind: 'expense' }, { description: 'ruim', amount_cents: 0, date: T, kind: 'expense' }])).error).not.toBeNull()
    expect((await all(a, 'transactions')).length).toBe(before)
  })
  it('parcelas somam o total exato, em faturas seguidas, e repetir não duplica', async () => {
    const g = uid(), args = { p_group: g, p_description: 'TV', p_total: 100000, p_count: 3, p_date: '2026-01-31', p_category: null, p_card: card }
    await must(a.rpc('nova_create_installments', { ...args, p_total: 90000 })); await must(a.rpc('nova_create_installments', args))
    const x = (await all(a, 'transactions')).filter((t) => t.installment_group === g).sort((p, q) => p.installment_number - q.installment_number)
    expect(x.map((t) => t.amount_cents)).toEqual([33334, 33333, 33333])
    expect(x.map((t) => t.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(x.map((t) => t.invoice_month)).toEqual(['2026-02-01', '2026-03-01', '2026-04-01'])
  })
  it('regra de fatura do app é idêntica à do banco', () => {
    const cases = ['2026-01-31', '2026-02-27', '2026-02-28', '2028-02-29', '2026-04-30', '2026-12-28', '2026-05-10'].flatMap((d) => [[3, 10], [28, 5], [31, 7], [30, 31], [10, 1]].map(([c, v]) => [d, c, v] as const))
    const db = sql(`select string_agg(nova_invoice_month(d::date,c,v)::text, ',' order by n) from (values ${cases.map(([d, c, v], n) => `(${n},'${d}',${c},${v})`).join(',')}) x(n,d,c,v)`).split(',')
    expect(cases.map(([d, closing_day, due_day]) => invoiceMonth(d, { closing_day, due_day }))).toEqual(db)
  })
  it('recorrência gera contas uma vez, respeita exclusão e edição', async () => {
    const id = uid(), bills = async () => (await all(a, 'bills')).filter((x) => x.recurring_id === id)
    await must(a.from('recurring').insert({ id, description: 'Aluguel', amount_cents: 120000, day_of_month: 31, start_date: monthStart(T), category_id: null }))
    await Promise.all([a.rpc('nova_sync_recurring'), a.rpc('nova_sync_recurring')])
    expect((await bills()).map((x) => x.due_date).sort()).toEqual([monthEnd(T), monthEnd(addMonths(monthStart(T), 1))])
    const pay = (await bills()).find((x) => x.due_date === monthEnd(T)), tx = uid(), args = { p_bill: pay.id, p_tx: tx, p_amount: 119000, p_date: T, p_method: 'pix' }
    await must(a.rpc('nova_pay_bill', args)); await must(a.rpc('nova_pay_bill', args))
    expect((await a.rpc('nova_pay_bill', { ...args, p_tx: uid() })).error?.message).toContain('já foi paga')
    expect((await all(a, 'transactions')).filter((t) => t.description === 'Aluguel')).toHaveLength(1)
    await must(a.from('recurring').update({ amount_cents: 130000 }).eq('id', id)); await must(a.rpc('nova_sync_recurring'))
    expect((await bills()).map((x) => [x.amount_cents, !!x.paid_transaction_id]).sort()).toEqual([[120000, true], [130000, false]])
    await must(a.from('bills').delete().eq('recurring_id', id).is('paid_transaction_id', null)); await must(a.rpc('nova_sync_recurring'))
    expect(await bills(), 'conta excluída não volta').toHaveLength(1)
    await must(a.from('transactions').delete().eq('id', tx)); expect((await bills())[0].paid_transaction_id, 'apagar o pagamento reabre').toBeNull()
  })
  it('recorrência no cartão lança compra, não conta', async () => {
    const id = uid(); await must(a.from('recurring').insert({ id, description: 'Netflix', amount_cents: 5590, day_of_month: Number(T.slice(8)), start_date: T, card_id: card }))
    await must(a.rpc('nova_sync_recurring')); await must(a.rpc('nova_sync_recurring'))
    const x = (await all(a, 'transactions')).filter((t) => t.recurring_id === id)
    expect(x).toHaveLength(1); expect(x[0]).toMatchObject({ card_id: card, payment_method: 'credito', date: T })
    expect((await all(a, 'bills')).filter((t) => t.recurring_id === id)).toHaveLength(0)
  })
  it('meta não fica negativa', async () => {
    const g = uid(); await must(a.from('goals').insert({ id: g, name: 'Carro', target_cents: 1000000 }))
    await must(a.from('goal_contributions').insert({ goal_id: g, amount_cents: 5000, date: T }))
    expect((await a.from('goal_contributions').insert({ goal_id: g, amount_cents: -5001, date: T })).error?.message).toContain('maior que o valor guardado')
    await must(a.from('goal_contributions').insert({ goal_id: g, amount_cents: -2000, date: T }))
  })
  it('apagar categoria preserva as transações', async () => {
    const c = uid(), t = uid(); await must(a.from('categories').insert({ id: c, name: 'Pets', kind: 'expense' })); await must(a.from('transactions').insert({ id: t, description: 'Ração', amount_cents: 1, date: T, kind: 'expense', category_id: c }))
    await must(a.from('categories').delete().eq('id', c)); expect((await all(a, 'transactions')).find((x) => x.id === t).category_id).toBeNull()
  })
  it('backup: exporta, restaura idêntico e desfaz tudo se falhar', async () => {
    await must(a.from('invoice_payments').insert({ card_id: card, invoice_month: '2026-02-01', amount_cents: 100, date: T }))
    const names = TABLES.slice(1), read = async () => ({ profile: (await all(a, 'profiles'))[0], ...Object.fromEntries(await Promise.all(names.map(async (t) => [t, await all(a, t)]))) }) as any
    const norm = (d: any) => JSON.stringify(names.map((t) => [...d[t]].sort((x, y) => (x.id < y.id ? -1 : 1))))
    const before = await read(), json = exportBackup(before), parsed = parseBackup(json)
    expect(json).not.toContain('user_id')
    await must(a.from('transactions').delete().neq('id', uid())); await must(a.rpc('nova_import_backup', { p_data: parsed }))
    expect(norm(await read())).toBe(norm(before))
    const broken = { ...parsed, transactions: [...parsed.transactions, { ...parsed.transactions[0], id: uid(), amount_cents: 0 }] }
    expect((await a.rpc('nova_import_backup', { p_data: broken })).error).not.toBeNull()
    expect(norm(await read())).toBe(norm(before)); expect(await all(b, 'categories')).toHaveLength(13)
    expect(() => parseBackup('{}')).toThrow(); expect(() => parseBackup('nada')).toThrow()
  })
})

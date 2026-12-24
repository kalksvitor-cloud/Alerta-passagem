import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import worker from '../worker/index'

const env = { SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_KEY: 'sb_publishable_teste' }
const post = async (body: BodyInit, e = env) => (await worker.fetch(new Request('https://x/api/siri', { method: 'POST', body }), e)).text()
it('recusa rota, método e pedido vazio', async () => {
  expect((await worker.fetch(new Request('https://x/api/outra'), env)).status).toBe(404); expect((await worker.fetch(new Request('https://x/api/siri'), env)).status).toBe(405)
  expect(await post('{}')).toMatch(/sem a chave.*Nada foi anotado/); expect(await post('null')).toMatch(/Nada foi anotado/); expect(await post('{"chave":"k"}')).toMatch(/Não ouvi nada/)
  expect(await post('{"chave":"k","texto":"50 no mercado"}', { ...env, SUPABASE_URL: 'http://127.0.0.1:1' })).toMatch(/Nada foi anotado/)
})
describe.runIf(process.env.NOVA_TEST_DB)('com banco', () => {
  const sql = (q: string) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54329', '-U', 'postgres', '-Atqc', q], { encoding: 'utf8' }).trim()
  const key = 'chave-de-teste', a = createClient(env.SUPABASE_URL, env.SUPABASE_KEY, { auth: { persistSession: false } }), say = (texto: string) => post(JSON.stringify({ chave: key, texto }))
  let me = ''; const rows = () => sql(`select string_agg(t.description||':'||t.amount_cents||':'||t.kind||':'||coalesce(c.name,'-'), ',' order by t.amount_cents) from public.transactions t left join public.categories c on c.id=t.category_id where t.user_id='${me}'`)
  beforeAll(async () => {
    sql('alter table auth.users disable trigger nova_single_owner'); const s = await a.auth.signUp({ email: `siri${Date.now()}@teste.local`, password: 'senha1234' }); sql('alter table auth.users enable trigger nova_single_owner')
    me = s.data.user!.id; await a.rpc('nova_ensure_profile'); expect((await a.rpc('nova_siri_set', { p_hash: createHash('sha256').update(key).digest('hex') })).error).toBeNull()
  })
  it('anota direto, sem duplicar a repetição imediata', async () => {
    expect(await say('50 reais no restaurante')).toMatch(/^Anotado: R\$\s50,00, Restaurante, em Alimentação\.$/); expect(await say('50 reais no restaurante')).toMatch(/^Isso já tinha sido anotado/)
    expect(rows()).toBe('Restaurante:5000:expense:Alimentação')
    expect(await say('recebi 1500 de salário e gastei 30 no uber')).toMatch(/^Anotado:.*receita de/); expect(rows()).toBe('Uber:3000:expense:Transporte,Restaurante:5000:expense:Alimentação,Salário:150000:income:Salário')
    expect(await post(new URLSearchParams({ chave: key, texto: 'gastei 12 na padaria' }).toString())).toMatch(/^Anotado/)
  })
  it('conta, cartão e parcelas', async () => {
    await a.from('bills').insert({ description: 'Internet', amount_cents: 9990, due_date: sql('select public.nova_today()') })
    expect(await say('paguei a internet')).toMatch(/^Anotado: conta Internet paga/); expect(sql(`select count(*) from public.bills where user_id='${me}' and paid_transaction_id is not null`)).toBe('1')
    expect(await say('comprei fone por 300 em 3x no crédito')).toMatch(/cartão.*Nada foi anotado/i)
    expect((await a.from('cards').insert({ name: 'Nubank', limit_cents: 500000, closing_day: 3, due_day: 10 })).error).toBeNull()
    expect(await say('comprei fone por 300 em 3x no Nubank')).toMatch(/^Anotado:.*em 3 vezes/); expect(sql(`select count(*) from public.transactions where user_id='${me}' and installment_total=3 and invoice_month is not null`)).toBe('3')
  })
  it('não grava o que não entende nem revela dados', async () => {
    const n = rows(); for (const t of ['gastei no mercado', 'qual é meu saldo', 'crie uma meta de 500 reais para viagem', 'bom dia']) expect(await say(t), t).toMatch(/Nada foi anotado/); expect(rows()).toBe(n)
  })
  it('chave errada, desligada e acesso direto são recusados', async () => {
    expect(await post(JSON.stringify({ chave: 'x', texto: '50 no mercado' }))).toMatch(/não vale mais/)
    const anon = createClient(env.SUPABASE_URL, env.SUPABASE_KEY, { auth: { persistSession: false } })
    for (const c of [anon, a]) { expect((await c.from('nova_siri_keys').select('*')).error).not.toBeNull(); expect((await c.rpc('nova_siri_user', { p_key: key })).error).not.toBeNull() }
    expect((await anon.rpc('nova_siri_set', { p_hash: null })).error).not.toBeNull()
    await a.rpc('nova_siri_set', { p_hash: null }); expect(await say('50 no mercado')).toMatch(/não vale mais/)
  })
})

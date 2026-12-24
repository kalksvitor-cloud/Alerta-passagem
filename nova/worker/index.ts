// Recebe a frase do atalho da Siri, entende com as mesmas regras do app e grava no Supabase.
// Usa só a chave pública do Supabase + a chave do atalho. Nada é registrado em log nem enviado a terceiros.
import { interpret, isCancel, type TxDraft } from '../src/assistant/engine'
import { formatMoney } from '../src/lib/money'
import type { Data } from '../src/lib/types'
import { txProblem } from '../src/save'
import { fold } from '../src/lib/text'
import { purchase, reais, shop } from './purchase'

interface Env { SUPABASE_URL: string; SUPABASE_KEY: string }
type Context = Pick<Data, 'categories' | 'cards' | 'bills'> & { today: string }
class Fail extends Error {}
const NOTHING = 'Nada foi anotado.'

async function rpc<T>(env: Env, fn: string, args: object, lost: string): Promise<T> {
  let r: Response, body: { code?: string; message?: string } | null
  try {
    r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: env.SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12_000) })
    body = await r.json()
  } catch { throw new Fail(lost) }
  if (r.ok) return body as T
  if (body?.code === '42501') throw new Fail(`A chave da Siri não vale mais. Gere outra nas configurações do NOVA. ${NOTHING}`)
  if (body?.code === 'PGRST202') throw new Fail(`Falta executar o código dos atalhos no Supabase. ${NOTHING}`)
  throw new Fail(r.status >= 500 ? lost : `O banco recusou o lançamento. ${NOTHING}`)
}
async function read(q: Request) {
  const raw = await q.text(); if (raw.length > 5000) throw new Fail(NOTHING)
  let b: Record<string, unknown>
  try { b = JSON.parse(raw) } catch { b = Object.fromEntries(new URLSearchParams(raw)) }
  const s = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, 500) : '')
  return { key: s(b?.chave), text: s(b?.texto), paid: ['valor', 'loja', 'cartao'].some((k) => k in (b ?? {})), amount: s(b?.valor), shop: s(b?.loja), card: s(b?.cartao) }
}
const label = (t: TxDraft, c: Context) => {
  const cat = c.categories.find((x) => x.id === t.category_id)?.name
  return `${t.kind === 'income' ? 'receita de ' : ''}${formatMoney(t.amount_cents!)}, ${t.description}${t.installments > 1 ? `, em ${t.installments} vezes` : ''}${cat && cat !== t.description ? `, em ${cat}` : ''}`
}

/** "desfazer", "apaga o último gasto"… e nada além disso. */
export const isUndo = (t: string) => /^(desfaz\w*|desfac\w*|apag\w+|remov\w+|exclu\w+|delet\w+)( (isso|esse|essa|este|esta|o|a|ultim[oa]|gasto|lancamento|compra|anotacao|registro|receita))*[.!]?$/.test(fold(t))

export async function note(q: Request, env: Env): Promise<string> {
  const { key, text, ...p } = await read(q)
  if (!key) throw new Fail(`O atalho está sem a chave. ${NOTHING}`)
  if (p.paid && (isUndo(text) || isCancel(text))) return `Tudo bem. ${NOTHING}`
  if (isUndo(text)) {
    const gone = await rpc<{ description: string; amount_cents: number }[]>(env, 'nova_siri_undo', { p_key: key }, 'O banco não confirmou. Confira no NOVA.')
    return gone.length ? `Apagado: ${gone.map((g) => `${formatMoney(g.amount_cents)}, ${g.description}`).join('; ')}.` : 'Não há nada recente para desfazer. Só apago o último lançamento feito por atalho nas últimas 24 horas.'
  }
  if (!text && !p.paid) throw new Fail(`Não ouvi nada. ${NOTHING}`)
  const cents = p.paid ? reais(p.amount) : null
  if (p.paid && p.amount && !cents) throw new Fail(`Não reconheci o valor “${p.amount}” em reais. ${NOTHING} Use o atalho Escrever gasto.`)
  if (p.paid && !cents && !/\d/.test(text)) throw new Fail(`O banco não informou o valor desta compra${p.shop ? ` em ${shop(p.shop)}` : ''}. ${NOTHING} Use o atalho Escrever gasto.`)
  const c = await rpc<Context>(env, 'nova_siri_context', { p_key: key }, `Não consegui falar com o banco. ${NOTHING}`)
  const data = { ...c, recurring: [], transactions: [], invoice_payments: [], goals: [], goal_contributions: [], profile: { user_id: '', name: '', opening_balance_cents: 0, monthly_budget_cents: null } } as Data
  if (cents) {
    const t = purchase({ cents, shop: p.shop, card: p.card, text }, data, c.today)
    const saved = await rpc<boolean>(env, 'nova_siri_add', { p_key: key, p_items: [t] }, 'O banco não confirmou. Confira no NOVA antes de repetir.')
    const on = c.cards.find((x) => x.id === t.card_id)?.name
    return saved === true ? `Anotado: ${label(t, c)}${on ? `, na fatura ${on}` : ''}.` : `Isso já tinha sido anotado agora há pouco: ${label(t, c)}.`
  }
  const r = interpret(text, data, c.today), heard = `Entendi: “${text}”.`
  if (r.type === 'ask') throw new Fail(`${heard} ${r.text} ${NOTHING} Repita a frase completa.`)
  if (r.type !== 'preview' || (r.draft.type !== 'transactions' && r.draft.type !== 'pay_bill')) throw new Fail(`${heard} Pela Siri eu só anoto gastos, receitas e contas pagas. ${NOTHING}`)
  let items: object[], done: string
  if (r.draft.type === 'pay_bill') {
    const d = r.draft
    if (d.payment_method === 'credito' && !d.card_id) throw new Fail(`${heard} Diga também o nome do cartão. ${NOTHING}`)
    items = [d]; done = `conta ${c.bills.find((b) => b.id === d.bill_id)?.description} paga, ${formatMoney(d.amount_cents)}`
  } else {
    for (const t of r.draft.items) { const p = txProblem(t); if (p) throw new Fail(`${heard} ${p} ${NOTHING}`) }
    items = r.draft.items; done = r.draft.items.map((t) => label(t, c)).join('; ')
  }
  const saved = await rpc<boolean>(env, 'nova_siri_add', { p_key: key, p_items: items }, 'O banco não confirmou. Confira no NOVA antes de repetir.')
  return saved === true ? `Anotado: ${done}.` : `Isso já tinha sido anotado agora há pouco: ${done}.`
}

export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const reply = (t: string, status = 200) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
    if (new URL(q.url).pathname !== '/api/siri') return reply('Não encontrado.', 404)
    if (q.method !== 'POST') return reply('O atalho precisa usar o método POST.', 405)
    // Sempre 200 para a Siri ler a mensagem; só diz "Anotado" com a confirmação do banco.
    try { return reply(await note(q, env)) } catch (e) { return reply(e instanceof Fail ? e.message : `Algo deu errado. ${NOTHING}`) }
  },
}

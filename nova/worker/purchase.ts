// Compra no Apple Pay: a automação do iPhone manda valor, loja e cartão; a pessoa só diz o que foi.
import { classify, words } from '../src/assistant/categories'
import { interpret, type TxDraft } from '../src/assistant/engine'
import { formatMoney, parseMoney } from '../src/lib/money'
import { capitalize } from '../src/lib/text'
import type { Data } from '../src/lib/types'

/** Valor em reais, ou null (vazio, inválido ou outra moeda). */
export function reais(v: string): number | null {
  const c = parseMoney(v.replace(/\bBRL\b/i, '').replace(/[\s\u202f]/g, '').replace(/^[-−]/, ''))
  return c && c > 0 ? c : null
}
/** "PAG*JOAO LANCHES 0123" → "Joao Lanches". */
export function shop(raw: string) {
  const s = raw.replace(/^\s*ifd\s*\*/i, 'iFood ').replace(/^\s*(pag|pagseguro|pg|mp|mercado ?pago|ec|sumup|stone|ton|cielo|rede|getnet|izettle|zp|infinitepay|dl|picpay)\s*\*\s*/i, '')
    .replace(/[*_|]+/g, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : s
}
const HINT = /lanch|pizza|restaurante|hamburg|padaria|mercado|drogaria|farmacia|posto|estacionamento|hotel|cinema|academia/g
const category = (text: string, d: Data) => classify(text, 'expense', d) ?? classify((words(text).join('').match(HINT) ?? []).join(' '), 'expense', d)

export function purchase(p: { cents: number; shop: string; card: string; text: string }, d: Data, today: string): TxDraft {
  const store = shop(p.shop), r = p.text ? interpret(`gastei ${formatMoney(p.cents)} em ${p.text}`, d, today) : null
  const own = r?.type === 'preview' && r.draft.type === 'transactions' && r.draft.items.length === 1 && r.draft.items[0].amount_cents === p.cents ? r.draft.items[0] : null
  const t: TxDraft = { description: (own?.description || capitalize(p.text) || store || 'Compra no Apple Pay').slice(0, 120), amount_cents: p.cents, date: own?.date ?? today, kind: 'expense', category_id: null, payment_method: own?.payment_method ?? 'nao_informado', card_id: own?.card_id ?? null, installments: own?.installments ?? 1, notes: '' }
  t.category_id = category(t.description, d) ?? category(store, d) ?? d.categories.find((c) => c.kind === 'expense' && c.name === 'Outros')?.id ?? null
  // Cartão cadastrado no NOVA com o mesmo nome: entra na fatura, a menos que a pessoa diga "débito".
  if (!t.card_id && (t.payment_method === 'nao_informado' || t.payment_method === 'credito')) {
    const w = words(p.card), hit = d.cards.filter((c) => !c.archived && words(c.name).length > 0 && words(c.name).every((x: string) => (w as string[]).includes(x)))
    if (hit.length === 1) { t.payment_method = 'credito'; t.card_id = hit[0].id }
    // A compra já aconteceu: sem cartão reconhecido, melhor registrar à vista do que perder.
    else { t.payment_method = 'nao_informado'; t.installments = 1 }
  }
  return t
}

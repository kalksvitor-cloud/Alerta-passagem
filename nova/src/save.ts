import type { TxDraft } from './assistant/engine'
import type { useStore } from './store'
type Store = ReturnType<typeof useStore>
export type DraftWithId = TxDraft & { id: string }

/** Problema que impede salvar, ou null. */
export function txProblem(t: TxDraft): string | null {
  if (!t.description.trim()) return 'Informe a descrição.'
  if (!t.amount_cents || t.amount_cents < 1) return 'Informe um valor maior que zero.'
  if (!t.kind) return 'Escolha receita ou despesa.'
  if (!t.date) return 'Informe a data.'
  if (t.payment_method === 'credito' && !t.card_id) return 'Escolha o cartão de crédito.'
  if (t.installments > 1 && t.amount_cents < t.installments) return 'O valor é pequeno demais para parcelar.'
  return null
}
/** À vista: gravação única (tudo ou nada). Parceladas: uma operação por compra. */
export async function saveTransactions(s: Store, items: DraftWithId[]) {
  for (const t of items) { const p = txProblem(t); if (p) throw new Error(items.length > 1 ? `${t.description || 'Lançamento'}: ${p}` : p) }
  const plain = items.filter((t) => t.installments < 2), split = items.filter((t) => t.installments > 1)
  if (plain.length) await s.insert('transactions', plain.map((t) => ({ id: t.id, description: t.description.trim(), amount_cents: t.amount_cents!, date: t.date, kind: t.kind!, category_id: t.category_id, payment_method: t.payment_method, card_id: t.card_id, notes: t.notes.trim() || null })))
  for (const t of split) await s.rpc('nova_create_installments', { p_group: t.id, p_description: t.description.trim(), p_total: t.amount_cents, p_count: t.installments, p_date: t.date, p_category: t.category_id, p_card: t.card_id, p_notes: t.notes.trim() || null }, ['transactions'])
}

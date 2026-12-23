import type { Card, Data, Goal, Transaction } from '../src/lib/types'
let n = 0
export const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const cat = (name: string, kind: 'expense' | 'income') => ({ id: `cat:${name}`, name, kind, icon: 'tag', monthly_limit_cents: null, created_at: '' })
export const base = (): Data => ({
  profile: { user_id: 'u', name: 'V', opening_balance_cents: 0, monthly_budget_cents: null },
  categories: [...['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer', 'Compras', 'Assinaturas', 'Serviços', 'Educação', 'Outros'].map((x) => cat(x, 'expense')), ...['Salário', 'Renda extra', 'Outras receitas'].map((x) => cat(x, 'income'))],
  cards: [], recurring: [], transactions: [], invoice_payments: [], bills: [], goals: [], goal_contributions: [],
})
export const tx = (o: Partial<Transaction>): Transaction => ({ id: id(), description: 'x', amount_cents: 100, date: '2026-05-10', kind: 'expense', category_id: null, payment_method: 'pix', notes: null, card_id: null, purchase_date: null, invoice_month: null, installment_group: null, installment_number: null, installment_total: null, recurring_id: null, recurring_month: null, created_at: '', ...o })
export const card = (o: Partial<Card> = {}): Card => ({ id: 'nu', name: 'Nubank', limit_cents: 500000, closing_day: 3, due_day: 10, archived: false, created_at: '', ...o })
export const goal = (o: Partial<Goal>): Goal => ({ id: id(), name: 'Carro', icon: 'target', image: null, target_cents: 2000000, deadline: null, created_at: '', ...o })

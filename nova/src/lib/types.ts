export type Kind = 'expense' | 'income'
export type PaymentMethod = 'pix' | 'dinheiro' | 'debito' | 'credito' | 'boleto' | 'transferencia' | 'nao_informado'

/** Datas trafegam como 'AAAA-MM-DD' e valores como centavos inteiros. */
export interface Profile { user_id: string; name: string; opening_balance_cents: number; monthly_budget_cents: number | null }
export interface Category { id: string; name: string; kind: Kind; icon: string; monthly_limit_cents: number | null; created_at: string }
export interface Card { id: string; name: string; limit_cents: number; closing_day: number; due_day: number; archived: boolean; created_at: string }
export interface Recurring {
  id: string; description: string; amount_cents: number; category_id: string | null; card_id: string | null
  day_of_month: number; start_date: string; end_date: string | null; active: boolean; generated_until: string | null; created_at: string
}
export interface Transaction {
  id: string; description: string; amount_cents: number; date: string; kind: Kind; category_id: string | null
  payment_method: PaymentMethod; notes: string | null; card_id: string | null; purchase_date: string | null; invoice_month: string | null
  installment_group: string | null; installment_number: number | null; installment_total: number | null
  recurring_id: string | null; recurring_month: string | null; created_at: string
}
export interface InvoicePayment { id: string; card_id: string; invoice_month: string; amount_cents: number; date: string; created_at: string }
export interface Bill {
  id: string; description: string; amount_cents: number; due_date: string; category_id: string | null
  paid_transaction_id: string | null; recurring_id: string | null; recurring_month: string | null; created_at: string
}
export interface Goal { id: string; name: string; icon: string; image: string | null; target_cents: number; deadline: string | null; created_at: string }
export interface GoalContribution { id: string; goal_id: string; amount_cents: number; date: string; note: string | null; created_at: string }

export interface Tables {
  categories: Category; cards: Card; recurring: Recurring; transactions: Transaction
  invoice_payments: InvoicePayment; bills: Bill; goals: Goal; goal_contributions: GoalContribution
}
export type TableName = keyof Tables
export type Data = { profile: Profile } & { [K in TableName]: Tables[K][] }

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Cartão de débito', credito: 'Cartão de crédito',
  boleto: 'Boleto', transferencia: 'Transferência', nao_informado: 'Não informado',
}

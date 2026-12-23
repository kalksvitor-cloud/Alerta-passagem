import { addDays, addMonths, diffDays, iso, monthEnd, monthsBetween, monthStart, parts, daysInMonth, type Period } from './dates'
import { percent, sum } from './money'
import type { Bill, Card, Data, Goal, Transaction } from './types'

/*
 * Regras contábeis do NOVA
 *  - Despesa conta no mês da compra (ou de cada parcela), mesmo no crédito.
 *  - Compra no crédito não mexe no saldo; quem mexe é o pagamento da fatura,
 *    que por sua vez não é despesa. Assim nada é contado duas vezes.
 *  - Aporte em meta sai do saldo disponível, mas não é despesa.
 *  - Lançamentos com data futura não afetam o saldo de hoje.
 */

export const inPeriod = (date: string, p: Period) => date >= p.from && date <= p.to

/** Todos os movimentos de caixa, com sinal. */
export function cashFlow(d: Data): { date: string; cents: number }[] {
  return [
    ...d.transactions.filter((t) => !t.card_id).map((t) => ({ date: t.date, cents: t.kind === 'income' ? t.amount_cents : -t.amount_cents })),
    ...d.invoice_payments.map((p) => ({ date: p.date, cents: -p.amount_cents })),
    ...d.goal_contributions.map((c) => ({ date: c.date, cents: -c.amount_cents })),
  ]
}
export const balanceAt = (d: Data, date: string) =>
  d.profile.opening_balance_cents + sum(cashFlow(d).filter((f) => f.date <= date), (f) => f.cents)

/** Série do saldo: diária até ~3 meses, mensal acima disso. Nunca projeta o futuro. */
export function balanceSeries(d: Data, p: Period, today: string) {
  const to = p.to < today ? p.to : today
  if (p.from > to) return []
  const dates: string[] = []
  if (diffDays(p.from, to) <= 92) for (let x = p.from; x <= to; x = addDays(x, 1)) dates.push(x)
  else for (const m of monthsBetween({ from: p.from, to })) dates.push(monthEnd(m) < to ? monthEnd(m) : to)
  const flows = cashFlow(d).sort((a, b) => (a.date < b.date ? -1 : 1))
  let i = 0, acc = d.profile.opening_balance_cents
  return dates.map((date) => {
    while (i < flows.length && flows[i].date <= date) acc += flows[i++].cents
    return { date, cents: acc }
  })
}

export function totals(txs: Transaction[], p: Period) {
  let income = 0, expense = 0
  for (const t of txs) if (inPeriod(t.date, p)) t.kind === 'income' ? (income += t.amount_cents) : (expense += t.amount_cents)
  return { income, expense, net: income - expense }
}

export function byCategory(d: Data, p: Period, kind: 'expense' | 'income' = 'expense') {
  const map = new Map<string | null, number>()
  for (const t of d.transactions) if (t.kind === kind && inPeriod(t.date, p)) map.set(t.category_id, (map.get(t.category_id) ?? 0) + t.amount_cents)
  const total = sum([...map.values()], (v) => v)
  return [...map].map(([id, cents]) => {
    const c = d.categories.find((x) => x.id === id)
    return { id, name: c?.name ?? 'Sem categoria', icon: c?.icon ?? 'tag', cents, share: percent(cents, total) }
  }).sort((a, b) => b.cents - a.cents)
}

export const monthly = (d: Data, p: Period) =>
  monthsBetween(p).map((m) => ({ month: m, ...totals(d.transactions, { from: m, to: monthEnd(m) }) }))

// ---------------------------------------------------------------- metas
export function goalStatus(d: Data, g: Goal, today: string) {
  const saved = sum(d.goal_contributions.filter((c) => c.goal_id === g.id), (c) => c.amount_cents)
  const remaining = Math.max(0, g.target_cents - saved)
  let monthsLeft: number | null = null, perMonth: number | null = null
  if (g.deadline) {
    // Meses cheios até o mês do prazo; prazo neste mês ou vencido conta como 1.
    const [y1, m1] = parts(today), [y2, m2] = parts(g.deadline)
    monthsLeft = Math.max(1, (y2 - y1) * 12 + (m2 - m1))
    perMonth = Math.ceil(remaining / monthsLeft)
  }
  return { saved, remaining, percent: Math.min(100, percent(saved, g.target_cents)), monthsLeft, perMonth, done: remaining === 0, late: !!g.deadline && g.deadline < today && remaining > 0 }
}

// --------------------------------------------------------------- cartões
const dayIn = (month: string, day: number) => { const [y, m] = parts(month); return iso(y, m, Math.min(day, daysInMonth(y, m))) }
/** Mesma regra de nova_invoice_month no banco. O mês da fatura é o do vencimento. */
export function invoiceMonth(date: string, c: Pick<Card, 'closing_day' | 'due_day'>) {
  let m = monthStart(date)
  if (date >= dayIn(m, c.closing_day)) m = addMonths(m, 1)
  return c.due_day > c.closing_day ? m : addMonths(m, 1)
}
export function invoiceDates(month: string, c: Pick<Card, 'closing_day' | 'due_day'>) {
  return { closing: dayIn(c.due_day > c.closing_day ? month : addMonths(month, -1), c.closing_day), due: dayIn(month, c.due_day) }
}
export type InvoiceState = 'aberta' | 'fechada' | 'vencida' | 'paga'
export interface Invoice { card: Card; month: string; total: number; paid: number; remaining: number; closing: string; due: string; state: InvoiceState; items: Transaction[] }
export function invoice(d: Data, card: Card, month: string, today: string): Invoice {
  const items = d.transactions.filter((t) => t.card_id === card.id && t.invoice_month === month)
  const total = sum(items, (t) => t.amount_cents)
  const paid = sum(d.invoice_payments.filter((p) => p.card_id === card.id && p.invoice_month === month), (p) => p.amount_cents)
  const { closing, due } = invoiceDates(month, card), remaining = Math.max(0, total - paid)
  const state: InvoiceState = today < closing ? 'aberta' : remaining === 0 ? 'paga' : today > due ? 'vencida' : 'fechada'
  return { card, month, total, paid, remaining, closing, due, state, items }
}
export function invoices(d: Data, card: Card, today: string) {
  const months = new Set([invoiceMonth(today, card)])
  for (const t of d.transactions) if (t.card_id === card.id && t.invoice_month) months.add(t.invoice_month)
  for (const p of d.invoice_payments) if (p.card_id === card.id) months.add(p.invoice_month)
  return [...months].sort().map((m) => invoice(d, card, m, today))
}
/** Tudo que ainda não foi pago ocupa o limite, inclusive parcelas futuras. */
export const cardUsed = (d: Data, card: Card, today: string) => sum(invoices(d, card, today), (i) => i.remaining)

// --------------------------------------------------------------- contas
export interface Payable { key: string; label: string; cents: number; due: string; icon: string; late: boolean; bill?: Bill; invoice?: Invoice }
/** Contas em aberto e faturas com valor pendente, por vencimento. */
export function payables(d: Data, until: string, today: string): Payable[] {
  const bills = d.bills.filter((b) => !b.paid_transaction_id && b.due_date <= until).map((b): Payable => ({
    key: b.id, label: b.description, cents: b.amount_cents, due: b.due_date, late: b.due_date < today,
    icon: d.categories.find((c) => c.id === b.category_id)?.icon ?? 'receipt', bill: b,
  }))
  const inv = d.cards.flatMap((c) => invoices(d, c, today)).filter((i) => i.remaining > 0 && i.due <= until).map((i): Payable => ({
    key: i.card.id + i.month, label: `Fatura ${i.card.name}`, cents: i.remaining, due: i.due, late: i.due < today, icon: 'credit-card', invoice: i,
  }))
  return [...bills, ...inv].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.label.localeCompare(b.label)))
}

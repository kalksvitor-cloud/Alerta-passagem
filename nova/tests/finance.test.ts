import { describe, expect, it } from 'vitest'
import { addMonths, isValidDate, monthEnd, periodOf } from '../src/lib/dates'
import { balanceAt, balanceSeries, byCategory, cardUsed, goalStatus, invoice, invoiceDates, invoiceMonth, payables, totals } from '../src/lib/finance'
import { centsToInput, formatMoney, parseMoney } from '../src/lib/money'
import { base, card, goal, id, tx } from './fixtures'

describe('dinheiro', () => {
  it.each<[string, number | null]>([['1.500', 150000], ['1.500,50', 150050], ['1500.5', 150050], ['R$ 12,3', 1230], ['0,29', 29], ['1.005,10', 100510], ['-50', -5000], ['1,234', null], ['abc', null], ['', null], ['1.2.3', null], ['99999999999999', null]])('%s', (s, c) => expect(parseMoney(s)).toBe(c))
  it('ida e volta', () => { for (const c of [0, 1, 99, 100, 123456789, -5]) expect(parseMoney(centsToInput(c))).toBe(c); expect(formatMoney(485000)).toBe('R$ 4.850,00') })
})
describe('datas', () => {
  it('meses e validade', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28'); expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
    expect(monthEnd('2028-02-01')).toBe('2028-02-29'); expect(isValidDate('2026-02-30')).toBe(false)
    expect(periodOf('30d', '2026-01-30')).toEqual({ from: '2026-01-01', to: '2026-01-30' })
  })
})
describe('regras financeiras', () => {
  const T = '2026-05-20', d = base()
  d.profile.opening_balance_cents = 100000; d.cards = [card()]
  d.transactions = [
    tx({ kind: 'income', amount_cents: 500000, date: '2026-05-01' }), tx({ amount_cents: 20000, date: '2026-05-05', category_id: 'cat:Alimentação' }),
    tx({ amount_cents: 70000, date: '2026-05-10', card_id: 'nu', payment_method: 'credito', invoice_month: '2026-06-01', category_id: 'cat:Compras' }),
    tx({ amount_cents: 99900, date: '2026-05-30' }),
  ]
  it('crédito é despesa mas não mexe no saldo; futuro não conta hoje', () => {
    expect(balanceAt(d, T)).toBe(580000)
    expect(totals(d.transactions, periodOf('month', T)).expense).toBe(189900)
  })
  it('pagar fatura e aportar mexem no saldo, mas não são despesa', () => {
    const e = { ...d, goals: [goal({ id: 'g' })], invoice_payments: [{ id: id(), card_id: 'nu', invoice_month: '2026-06-01', amount_cents: 70000, date: T, created_at: '' }], goal_contributions: [{ id: id(), goal_id: 'g', amount_cents: 10000, date: T, note: null, created_at: '' }] }
    expect(balanceAt(e, T)).toBe(500000)
    expect(totals(e.transactions, periodOf('month', T)).expense).toBe(189900)
    expect(cardUsed(e, card(), T)).toBe(0)
  })
  it('fatura: fechamento, vencimento e estados', () => {
    const c = card()
    expect(invoiceMonth('2026-05-02', c)).toBe('2026-05-01'); expect(invoiceMonth('2026-05-03', c)).toBe('2026-06-01')
    expect(invoiceMonth('2026-05-10', card({ closing_day: 28, due_day: 5 }))).toBe('2026-06-01')
    expect(invoiceMonth('2026-05-28', card({ closing_day: 28, due_day: 5 }))).toBe('2026-07-01')
    expect(invoiceDates('2026-07-01', card({ closing_day: 28, due_day: 5 }))).toEqual({ closing: '2026-06-28', due: '2026-07-05' })
    expect(invoice(d, c, '2026-06-01', T).state).toBe('aberta'); expect(invoice(d, c, '2026-06-01', '2026-06-05').state).toBe('fechada'); expect(invoice(d, c, '2026-06-01', '2026-06-11').state).toBe('vencida')
    expect(payables(d, '2026-06-30', T)).toMatchObject([{ label: 'Fatura Nubank', cents: 70000, due: '2026-06-10' }])
  })
  it('metas: percentual, restante e valor mensal', () => {
    const g = goal({ id: 'g', target_cents: 100000, deadline: '2026-08-31' }), e = { ...d, goals: [g], goal_contributions: [{ id: id(), goal_id: 'g', amount_cents: 40000, date: T, note: null, created_at: '' }] }
    expect(goalStatus(e, g, T)).toMatchObject({ saved: 40000, remaining: 60000, percent: 40, monthsLeft: 3, perMonth: 20000 })
  })
  it('séries e categorias', () => {
    const s = balanceSeries(d, periodOf('month', T), T)
    expect(s).toHaveLength(20); expect(s.at(-1)!.cents).toBe(balanceAt(d, T))
    expect(balanceSeries(d, periodOf('12m', T), T).at(-1)!.cents).toBe(balanceAt(d, T))
    expect(byCategory(d, periodOf('month', T))[0]).toMatchObject({ name: 'Sem categoria', cents: 99900 })
  })
})

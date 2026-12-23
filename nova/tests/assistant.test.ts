import { describe, expect, it } from 'vitest'
import { interpret, isCancel, isConfirm, type Draft, type Reply, type TxDraft } from '../src/assistant/engine'
import { base, card, goal, id, tx } from './fixtures'

const T = '2026-05-20' // quarta-feira
const run = (s: string, d = base()) => interpret(s, d, T)
const items = (r: Reply): TxDraft[] => { if (r.type !== 'preview' || r.draft.type !== 'transactions') throw new Error(JSON.stringify(r)); return r.draft.items }
const draft = <K extends Draft['type']>(r: Reply, k: K) => { if (r.type !== 'preview' || r.draft.type !== k) throw new Error(JSON.stringify(r)); return r.draft as Extract<Draft, { type: K }> }
const brief = (s: string, d = base()) => items(run(s, d)).map((i) => [i.description, i.amount_cents, i.kind, i.category_id?.slice(4) ?? null])

describe('lançamentos', () => {
  it.each<[string, unknown[][]]>([
    ['Gastei 120 reais com gasolina.', [['Gasolina', 12000, 'expense', 'Transporte']]],
    ['Gastei 50 reais no restaurante.', [['Restaurante', 5000, 'expense', 'Alimentação']]],
    ['Recebi 1.500 reais de salário.', [['Salário', 150000, 'income', 'Salário']]],
    ['Hoje gastei 30 reais no almoço e 100 no supermercado.', [['Almoço', 3000, 'expense', 'Alimentação'], ['Supermercado', 10000, 'expense', 'Alimentação']]],
    ['Gastei R$ 120 com gasolina.', [['Gasolina', 12000, 'expense', 'Transporte']]],
    ['gastei cento e vinte reais com gasolina', [['Gasolina', 12000, 'expense', 'Transporte']]],
    ['recebi mil e quinhentos reais de salário', [['Salário', 150000, 'income', 'Salário']]],
    ['gastei vinte e cinco reais e cinquenta centavos na padaria', [['Padaria', 2550, 'expense', 'Alimentação']]],
    ['gastei 10 reais e 50 no café', [['Café', 1050, 'expense', 'Alimentação']]],
    ['paguei R$ 1.234,56 de aluguel', [['Aluguel', 123456, 'expense', 'Moradia']]],
    ['almoço 30 reais, uber 20', [['Almoço', 3000, 'expense', 'Alimentação'], ['Uber', 2000, 'expense', 'Transporte']]],
    ['comprei 2 pizzas por 80 reais', [['2 pizzas', 8000, 'expense', 'Alimentação']]],
    ['recebi 1000 de salário e gastei 50 no mercado', [['Salário', 100000, 'income', 'Salário'], ['Mercado', 5000, 'expense', 'Alimentação']]],
    ['gastei 40 com conta de luz', [['Conta de luz', 4000, 'expense', 'Serviços']]],
    ['gastei 90 com xaropinho', [['Xaropinho', 9000, 'expense', null]]],
    ['gastei 30 no almoço, 20 no uber e 15 na farmácia', [['Almoço', 3000, 'expense', 'Alimentação'], ['Uber', 2000, 'expense', 'Transporte'], ['Farmácia', 1500, 'expense', 'Saúde']]],
    ['ganhei 2 mil de freela', [['Freela', 200000, 'income', 'Renda extra']]],
  ])('%s', (s, out) => expect(brief(s)).toEqual(out))

  it('entende datas', () => {
    const at = (s: string) => items(run(s))[0].date
    expect(at('ontem gastei 20 reais no uber')).toBe('2026-05-19')
    expect(at('gastei 20 reais no uber anteontem')).toBe('2026-05-18')
    expect(at('gastei 20 no uber dia 15')).toBe('2026-05-15')
    expect(at('gastei 20 no uber no dia 28')).toBe('2026-04-28')
    expect(at('gastei 20 no uber em 10/03')).toBe('2026-03-10')
    expect(at('gastei 20 no uber dia 5 de março')).toBe('2026-03-05')
    expect(at('gastei 20 no uber na segunda-feira')).toBe('2026-05-18')
    expect(brief('gastei 20 no uber dia 15')).toEqual([['Uber', 2000, 'expense', 'Transporte']])
  })
  it('entende forma de pagamento, cartão e parcelas', () => {
    const d = { ...base(), cards: [card()] }
    expect(items(run('gastei 80 no mercado no pix', d))[0]).toMatchObject({ payment_method: 'pix', description: 'Mercado' })
    expect(items(run('gastei 80 no mercado no cartão nubank', d))[0]).toMatchObject({ payment_method: 'credito', card_id: 'nu', description: 'Mercado' })
    expect(items(run('comprei uma TV de 2000 reais em 10 vezes no cartão', d))[0]).toMatchObject({ amount_cents: 200000, installments: 10, card_id: 'nu', description: 'TV' })
    expect(items(run('comprei uma TV em 10x de 200 reais no crédito', d))[0]).toMatchObject({ amount_cents: 200000, installments: 10, description: 'TV' })
    expect(items(run('gastei 80 no débito no mercado', d))[0]).toMatchObject({ payment_method: 'debito', card_id: null, description: 'Mercado' })
  })
  it('aprende a categoria usada antes', () => {
    const d = base(); d.transactions = [tx({ description: 'Xaropinho', category_id: 'cat:Saúde' })]
    expect(brief('gastei 90 com xaropinho', d)[0][3]).toBe('Saúde')
  })
  it('pergunta o que falta, sem inventar', () => {
    const a = run('Gastei com gasolina')
    expect(a).toMatchObject({ type: 'ask', pending: { slot: 'amount' } })
    if (a.type !== 'ask') return
    expect(items(interpret('120', base(), T, a.pending))[0]).toMatchObject({ description: 'Gasolina', amount_cents: 12000, category_id: 'cat:Transporte' })
    expect(interpret('sei lá', base(), T, a.pending)).toMatchObject({ type: 'ask' })
    const b = run('Gastei 50 reais')
    expect(b).toMatchObject({ type: 'ask', pending: { slot: 'description' } })
    if (b.type === 'ask') expect(items(interpret('no restaurante', base(), T, b.pending))[0]).toMatchObject({ description: 'Restaurante', category_id: 'cat:Alimentação' })
    const c = run('200 reais do João')
    expect(c).toMatchObject({ type: 'ask', pending: { slot: 'kind' } })
    if (c.type === 'ask') expect(items(interpret('receita', base(), T, c.pending))[0]).toMatchObject({ kind: 'income', amount_cents: 20000 })
    expect(run('banana azul')).toMatchObject({ type: 'unknown' })
  })
})

describe('metas e contas', () => {
  it('cria meta', () => {
    expect(draft(run('Crie uma meta de 20 mil reais para comprar um carro.'), 'goal')).toMatchObject({ name: 'Carro', target_cents: 2000000, deadline: null })
    expect(draft(run('crie uma meta de 5000 reais para viagem até dezembro de 2027'), 'goal')).toMatchObject({ name: 'Viagem', target_cents: 500000, deadline: '2027-12-31' })
    expect(draft(run('quero juntar 10 mil para reserva de emergência em 12 meses'), 'goal')).toMatchObject({ name: 'Reserva de emergência', target_cents: 1000000, deadline: '2027-05-20' })
    expect(run('crie uma meta para viajar')).toMatchObject({ type: 'ask', pending: { slot: 'amount' } })
  })
  it('aporta e retira', () => {
    const d = base(), g = goal({ name: 'Comprar um carro' }); d.goals = [g, goal({ name: 'Viagem' })]
    expect(draft(run('Adicione 500 reais à minha meta do carro.', d), 'contribution')).toMatchObject({ goal_id: g.id, amount_cents: 50000, withdraw: false })
    expect(draft(run('retire 100 reais da meta do carro', d), 'contribution')).toMatchObject({ goal_id: g.id, amount_cents: 10000, withdraw: true })
    const a = run('guardei 200 reais', d)
    expect(a).toMatchObject({ type: 'ask', pending: { slot: 'goal' } })
    if (a.type === 'ask') expect(draft(interpret('viagem', d, T, a.pending), 'contribution').goal_id).toBe(d.goals[1].id)
    expect(run('adicione 500 à meta do barco', d)).toMatchObject({ type: 'ask', pending: { slot: 'goal' } })
  })
  it('cadastra conta e paga conta existente sem duplicar', () => {
    expect(draft(run('conta de luz de 150 reais vence dia 10'), 'bill')).toMatchObject({ description: 'Conta de luz', amount_cents: 15000, due_date: '2026-06-10' })
    const d = base(); d.bills = [{ id: 'b', description: 'Conta de luz', amount_cents: 15000, due_date: '2026-05-25', category_id: null, paid_transaction_id: null, recurring_id: null, recurring_month: null, created_at: '' }]
    expect(draft(run('paguei a conta de luz', d), 'pay_bill')).toMatchObject({ bill_id: 'b', amount_cents: 15000 })
    expect(brief('paguei 30 reais no almoço', d)).toHaveLength(1)
  })
  it('pagamento de fatura não vira despesa', () => {
    const d = base(); d.cards = [card()]; d.transactions = [tx({ card_id: 'nu', payment_method: 'credito', amount_cents: 70000, date: '2026-04-20', invoice_month: '2026-05-01' })]
    expect(draft(run('paguei a fatura do nubank', d), 'pay_invoice')).toMatchObject({ card_id: 'nu', month: '2026-05-01', amount_cents: 70000 })
  })
})

describe('perguntas', () => {
  const d = base()
  d.profile.opening_balance_cents = 100000
  d.transactions = [
    tx({ description: 'Mercado', amount_cents: 20000, date: '2026-05-05', category_id: 'cat:Alimentação' }),
    tx({ description: 'Uber centro', amount_cents: 3000, date: '2026-05-20', category_id: 'cat:Transporte' }),
    tx({ description: 'Mercado', amount_cents: 9900, date: '2026-04-05', category_id: 'cat:Alimentação' }),
    tx({ description: 'Salário', amount_cents: 500000, date: '2026-05-01', kind: 'income', category_id: 'cat:Salário' }),
  ]
  d.bills = [{ id: 'b', description: 'Aluguel', amount_cents: 120000, due_date: '2026-05-25', category_id: null, paid_transaction_id: null, recurring_id: null, recurring_month: null, created_at: '' }]
  d.goals = [goal({ name: 'Carro' })]; d.goal_contributions = [{ id: id(), goal_id: d.goals[0].id, amount_cents: 50000, date: '2026-05-02', note: null, created_at: '' }]
  it.each([
    ['Quanto gastei este mês?', 'R$ 230,00 neste mês'], ['Qual é meu saldo?', 'R$ 5.171,00'.replace('5.171', '5.171')],
    ['Quanto gastei com alimentação?', 'R$ 200,00 com Alimentação'], ['Quais contas preciso pagar?', 'Aluguel, R$ 1.200,00'],
    ['quanto gastei com uber', 'R$ 30,00 com “Uber”'], ['quanto gastei mês passado', 'R$ 99,00 no mês passado'], ['quanto gastei em abril', 'R$ 99,00 em abril'],
    ['quanto gastei hoje', 'R$ 30,00 hoje'], ['quanto recebi este mês', 'R$ 5.000,00'], ['quanto gastei com alimentação em abril', 'R$ 99,00 com Alimentação em abril'],
    ['quanto falta para a meta do carro', 'R$ 19.500,00'], ['qual foi meu maior gasto', 'Mercado, de R$ 200,00'], ['onde eu gasto mais', 'Alimentação, R$ 200,00'],
    ['quanto gastei com sushi', 'Não encontrei despesas com “Sushi”'], ['resumo do mês', 'recebeu R$ 5.000,00 e gastou R$ 230,00'], ['quanto ainda posso gastar', 'ainda não definiu um orçamento'],
  ])('%s', (s, part) => { const r = run(s, d); expect(r.type).toBe('answer'); expect(r.text).toContain(part) })
  it('confirma e cancela', () => { expect(isConfirm('Sim.')).toBe(true); expect(isConfirm('pode salvar')).toBe(true); expect(isCancel('cancelar')).toBe(true); expect(isConfirm('gastei 10')).toBe(false) })
})

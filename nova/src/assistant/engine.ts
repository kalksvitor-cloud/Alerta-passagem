import { addDays, addMonths, dateFull, dayRelative, iso, monthEnd, MONTHS, monthStart, parts, periodOf, weekday, type Period } from '../lib/dates'
import { balanceAt, byCategory, cardUsed, goalStatus, inPeriod, invoices, payables, totals } from '../lib/finance'
import { formatMoney, sum } from '../lib/money'
import { capitalize, fold } from '../lib/text'
import type { Card, Data, Goal, Kind, PaymentMethod } from '../lib/types'
import { categoryByName, classify, guessKind, words } from './categories'
import { findAmounts, findDates, findDeadline, findInstallments, monthIndex, readNumber, tokenize, type Span, type Token } from './lexer'

export interface TxDraft {
  description: string; amount_cents: number | null; date: string; kind: Kind | null; category_id: string | null
  payment_method: PaymentMethod; card_id: string | null; installments: number; notes: string
}
export type Draft =
  | { type: 'transactions'; items: TxDraft[] }
  | { type: 'goal'; name: string; target_cents: number | null; deadline: string | null }
  | { type: 'contribution'; goal_id: string | null; amount_cents: number | null; withdraw: boolean; date: string }
  | { type: 'bill'; description: string; amount_cents: number | null; due_date: string | null; category_id: string | null }
  | { type: 'pay_bill'; bill_id: string; amount_cents: number; date: string; payment_method: PaymentMethod; card_id: string | null }
  | { type: 'pay_invoice'; card_id: string; month: string; amount_cents: number; date: string }
export type Slot = 'amount' | 'description' | 'kind' | 'goal' | 'due'
export interface Pending { slot: Slot; item: number; draft: Draft }
export type Reply =
  | { type: 'preview'; text: string; draft: Draft }
  | { type: 'ask'; text: string; pending: Pending; options?: string[] }
  | { type: 'answer'; text: string }
  | { type: 'unknown'; text: string }

const EXPENSE = /^(gast\w*|pag(uei|ar|o|amos)|compr(ei|ar|o|amos)|custou|torrei|debit\w+|saiu)$/
const INCOME = /^(receb\w*|ganh(ei|ar|o|amos)|entrou|caiu|vendi|faturei)$/
const EDGE = /^(o|a|os|as|um|uma|uns|umas|de|do|da|dos|das|no|na|nos|nas|num|numa|com|em|e|por|para|pra|pro|ao|eu|que|foi|foram|mais|tambem|meu|minha|meus|minhas|la|ai|hoje|valor|reais|real|depois|outro|outra|outros|outras|deu|registr\w+|lanc\w+|anot\w+|adicion\w+|coloc\w+|cadastr\w+|despesas?|receitas?|gastos?|nova|novo|r|sobre|porque|pois|tive|,|;|\+|\?|passado|passada|cartao|parcelad[oa]|parcelei|dividi)$/

export const isConfirm = (s: string) => /^(sim|confirm\w*|pode (salvar|confirmar|registrar|lancar)|salv\w+|isso( mesmo)?|ok|certo|correto|beleza|registr\w+|claro)$/.test(words(s).join(' '))
export const isCancel = (s: string) => /^(nao|cancel\w*|descart\w*|esquec\w+|deixa (pra|para) la|para|nada)$/.test(words(s).join(' '))

export const HELP = 'Você pode dizer, por exemplo: “gastei 50 reais no restaurante”, “recebi 1.500 de salário”, “quanto gastei este mês?” ou “adicione 500 à meta do carro”.'

class Phrase {
  tk: Token[]; f: string
  constructor(public text: string) { this.tk = tokenize(text); this.f = this.tk.map((t) => t.t).join(' ') }
  has(re: RegExp) { return re.test(this.f) }
  /** Texto original entre tokens [a,b), sem trechos consumidos nem palavras de ligação nas pontas. */
  slice(a: number, b: number, taken: Span[]) {
    const idx: number[] = []
    for (let i = a; i < b; i++) if (!taken.some((s) => i >= s.a && i < s.b)) idx.push(i)
    const edge = (i: number) => EDGE.test(this.tk[i].t) || EXPENSE.test(this.tk[i].t) || INCOME.test(this.tk[i].t)
    while (idx.length && edge(idx[0])) idx.shift()
    while (idx.length && edge(idx[idx.length - 1])) idx.pop()
    let out = '', prev = -1
    for (const i of idx) { out += (out && !/^[,;?]$/.test(this.tk[i].t) ? ' ' : '') + this.text.slice(this.tk[i].s, this.tk[i].e); if (prev >= 0 && this.tk[i].s === this.tk[prev].e) out = out.replace(/ (\S+)$/, '$1'); prev = i }
    return capitalize(out.trim()).slice(0, 120)
  }
}

function findCard(p: Phrase, d: Data): (Span & { card: Card }) | null {
  for (const card of d.cards.filter((c) => !c.archived).sort((a, b) => b.name.length - a.name.length)) {
    const w = words(card.name)
    for (let i = 0; w.length && i + w.length <= p.tk.length; i++) if (w.every((x, k) => p.tk[i + k].t === x)) return { a: i, b: i + w.length, card }
  }
  return null
}

function findPayment(p: Phrase, d: Data): { method: PaymentMethod; card_id: string | null; spans: Span[] } {
  const spans: Span[] = [], active = d.cards.filter((c) => !c.archived), hit = findCard(p, d)
  let method: PaymentMethod | null = null, mention = false
  for (let i = 0; i < p.tk.length; i++) {
    const t = p.tk[i].t
    const m: PaymentMethod | null = t === 'pix' ? 'pix' : t === 'debito' ? 'debito' : t === 'credito' ? 'credito' : t === 'boleto' ? 'boleto'
      : /^(transferencia|ted)$/.test(t) ? 'transferencia' : t === 'dinheiro' && /^(em|no|com|de)$/.test(p.tk[i - 1]?.t ?? '') ? 'dinheiro' : null
    if (!m && t !== 'cartao') continue
    if (m) method = m; else mention = true
    let a = i; while (a > 0 && /^(no|na|com|via|pelo|por|em|de|do|da|o|a|meu|cartao|paguei|pago|fiz|um)$/.test(p.tk[a - 1].t) && !spans.some((s) => a - 1 < s.b)) a--
    spans.push({ a, b: i + 1 })
  }
  if (hit && (mention || method === 'credito' || !method) && /^(no|do|da|na|cartao|credito|pelo|com|o)$/.test(p.tk[hit.a - 1]?.t ?? '')) {
    let a = hit.a; while (a > 0 && /^(no|na|do|da|com|pelo|o|meu)$/.test(p.tk[a - 1].t)) a--
    spans.push({ a, b: hit.b })
    return { method: 'credito', card_id: hit.card.id, spans }
  }
  if (!method && mention && active.length) method = 'credito'
  return { method: method ?? 'nao_informado', card_id: method === 'credito' && active.length === 1 ? active[0].id : null, spans }
}

const similar = (name: string, text: string) => {
  const skip = /^(comprar?|uma?|de|do|da|o|a|para|pra|minha|meu|fazer|novo|nova|meta|conta|e)$/
  const a = words(name).filter((w) => !skip.test(w)), b = new Set(words(text))
  return a.filter((w) => b.has(w)).length / (a.length || 1)
}
const bestMatch = <T,>(xs: T[], name: (x: T) => string, text: string) => {
  const r = xs.map((x) => ({ x, s: similar(name(x), text) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s)
  return r.length && (r.length === 1 || r[0].s > r[1].s) ? r[0].x : null
}

// ------------------------------------------------------- próximo passo do rascunho
/** Pergunta o que falta ou mostra a prévia. Nunca preenche por conta própria. */
export function next(draft: Draft, d: Data): Reply {
  const ask = (slot: Slot, text: string, item = 0, options?: string[]): Reply => ({ type: 'ask', text, pending: { slot, item, draft }, options })
  switch (draft.type) {
    case 'transactions': {
      for (const [i, t] of draft.items.entries()) {
        const what = t.description ? ` de “${t.description}”` : ''
        if (t.amount_cents === null) return ask('amount', `Qual foi o valor${what}?`, i)
        if (!t.kind) return ask('kind', `${formatMoney(t.amount_cents)}${what}: foi uma despesa ou uma receita?`, i, ['Despesa', 'Receita'])
        if (!t.description) return ask('description', t.kind === 'income' ? `De onde veio esse valor de ${formatMoney(t.amount_cents)}?` : `Com o que foi esse gasto de ${formatMoney(t.amount_cents)}?`, i)
      }
      return { type: 'preview', draft, text: draft.items.length > 1 ? `Entendi ${draft.items.length} lançamentos. Confira e confirme.` : 'Confira os dados e confirme o lançamento.' }
    }
    case 'goal':
      if (!draft.name) return ask('description', 'Qual é o nome dessa meta?')
      if (draft.target_cents === null) return ask('amount', `Qual valor você quer juntar para “${draft.name}”?`)
      return { type: 'preview', draft, text: 'Confira a meta e confirme.' }
    case 'contribution':
      if (!d.goals.length) return { type: 'answer', text: 'Você ainda não tem metas. Diga, por exemplo: “crie uma meta de 20 mil reais para comprar um carro”.' }
      if (draft.amount_cents === null) return ask('amount', draft.withdraw ? 'Quanto você quer retirar?' : 'Quanto você quer guardar?')
      if (!draft.goal_id) return ask('goal', 'Em qual meta?', 0, d.goals.slice(0, 6).map((g) => g.name))
      return { type: 'preview', draft, text: draft.withdraw ? 'Confira a retirada e confirme.' : 'Confira o aporte e confirme.' }
    case 'bill':
      if (!draft.description) return ask('description', 'Qual é o nome dessa conta?')
      if (draft.amount_cents === null) return ask('amount', `Qual é o valor da conta “${draft.description}”?`)
      if (!draft.due_date) return ask('due', `Quando vence “${draft.description}”?`)
      return { type: 'preview', draft, text: 'Confira a conta a pagar e confirme.' }
    case 'pay_bill': return { type: 'preview', draft, text: 'Encontrei essa conta em aberto. Confirme o pagamento.' }
    case 'pay_invoice': return { type: 'preview', draft, text: 'O pagamento da fatura sai do saldo, mas não conta como nova despesa. Confirme.' }
  }
}

function fill(p: Pending, text: string, d: Data, today: string): Reply {
  const ph = new Phrase(text), draft = structuredClone(p.draft)
  const amt = () => { const n = findAmounts(ph.tk, []); return n.length === 1 ? n[0].cents : null }
  const retry = (msg: string): Reply => ({ type: 'ask', text: msg, pending: p })
  if (p.slot === 'amount') {
    const v = amt()
    if (v === null) return retry('Não identifiquei o valor. Diga só o número, como “120 reais”.')
    if (draft.type === 'transactions') draft.items[p.item].amount_cents = v
    else if (draft.type === 'goal') draft.target_cents = v
    else draft.amount_cents = v
  } else if (p.slot === 'kind' && draft.type === 'transactions') {
    const it = draft.items[p.item]
    it.kind = ph.has(/\b(receita|receb\w*|entrada|ganh\w+)\b/) ? 'income' : ph.has(/\b(despesa|gast\w*|saida|pag\w+)\b/) ? 'expense' : null
    if (!it.kind) return retry('Foi uma despesa ou uma receita?')
    it.category_id = classify(it.description, it.kind, d)
    if (it.kind === 'income' && it.payment_method === 'credito') { it.payment_method = 'nao_informado'; it.card_id = null }
  } else if (p.slot === 'description') {
    const s = ph.slice(0, ph.tk.length, [])
    if (!s) return retry('Não entendi a descrição. Pode repetir?')
    if (draft.type === 'transactions') { const it = draft.items[p.item]; it.description = s; if (it.kind) it.category_id = classify(s, it.kind, d) }
    else if (draft.type === 'goal') draft.name = s.slice(0, 60)
    else if (draft.type === 'bill') { draft.description = s; draft.category_id = classify(s, 'expense', d) }
  } else if (p.slot === 'goal' && draft.type === 'contribution') {
    const g = bestMatch(d.goals, (x) => x.name, text)
    if (!g) return { type: 'ask', text: 'Não encontrei essa meta. Qual delas?', pending: p, options: d.goals.slice(0, 6).map((x) => x.name) }
    draft.goal_id = g.id
  } else if (p.slot === 'due' && draft.type === 'bill') {
    const n = readNumber(ph.tk, 0), dt = findDates(ph.tk, today, true)[0] ?? (n && n.b === ph.tk.length ? findDates(tokenize('dia ' + text), today, true)[0] : undefined)
    if (!dt) return retry('Não entendi a data. Diga, por exemplo, “dia 10”.')
    draft.due_date = dt.date
  }
  return next(draft, d)
}

// ------------------------------------------------------------------- comandos
/** Ponto de entrada: comando novo ou resposta a uma pergunta pendente. */
export function interpret(raw: string, d: Data, today: string, pending: Pending | null = null): Reply {
  const text = raw.normalize('NFC').trim().slice(0, 500), p = new Phrase(text)
  if (!p.tk.length) return { type: 'unknown', text: 'Não ouvi nada. Tente de novo.' }
  if (pending) {
    // Um comando completo durante uma pergunta substitui a conversa anterior.
    const fresh = isQuestion(p) || (p.tk.some((t) => EXPENSE.test(t.t) || INCOME.test(t.t)) && findAmounts(p.tk, []).length > 0 && p.tk.length > 3)
    if (!fresh) return fill(pending, text, d, today)
  }
  if (p.has(/^(ajuda|socorro|o que voce (faz|sabe)|oi|ola|bom dia|boa (tarde|noite))\b/)) return { type: 'answer', text: HELP }
  if (p.has(/\b(apag\w+|exclu\w+|delet\w+|remov\w+)\b/)) return { type: 'answer', text: 'Por segurança, exclusões são feitas na tela de Transações: abra o lançamento e toque em Excluir.' }

  const createsGoal = p.has(/\b(cri[ea]r?|nova|cadastr\w+|uma|definir?|faca|quero)( uma)?( nova)? meta\b/) || p.has(/^(quero|preciso|pretendo) (juntar|guardar|economizar|poupar)\b/)
  if (isQuestion(p) && !createsGoal) return query(p, d, today)
  if (createsGoal) return goalCommand(p, d, today)

  const saving = p.has(/\b(guard\w+|poup\w+|aport\w+|econom\w+)\b/), withdraw = p.has(/\b(retir\w+|tir(e|ei|ar)|resgat\w+|saqu\w+)\b/)
  if ((p.has(/\b(metas?|objetivo)\b/) || (saving && !p.has(/\bguarda (roupa|chuva)/))) && !p.has(/^(gast|compr)/)) {
    const dates = findDates(p.tk, today), a = findAmounts(p.tk, dates)
    if (a.length || saving || withdraw || p.has(/\b(adicion\w+|coloc\w+|deposit\w+|transf\w+|invest\w+|separ\w+|bot\w+)\b/)) {
      const goal = bestMatch(d.goals, (g) => g.name, text) ?? (d.goals.length === 1 && !p.has(/\bmeta (do|da|de|para|pra) /) ? d.goals[0] : null)
      return next({ type: 'contribution', goal_id: goal?.id ?? null, amount_cents: a.length === 1 ? a[0].cents : null, withdraw, date: dates[0]?.date ?? today }, d)
    }
    return query(p, d, today)
  }

  if (p.has(/\bfatura\b/) && p.has(/\bpag\w+\b/)) return invoiceCommand(p, d, today)
  if (p.has(/\b(vence\w*|vencimento|tenho que pagar|preciso pagar|conta a pagar|vou pagar)\b/) || p.has(/\b(adicion\w+|cri[ea]r?|cadastr\w+|nova|lembr\w+)\b.*\b(conta|boleto)\b/)) return billCommand(p, d, today)
  return transactionCommand(p, d, today)
}

const isQuestion = (p: Phrase) => p.has(/\b(quanto|quantos|quantas|qual|quais|onde|quando)\b|\?|^(como|mostr\w+|list\w+|ver|veja|resumo|saldo|meu saldo|me (diga|mostre|fale)|tenho (contas?|algum\w*)|com o que)\b/) && !p.has(/^(gastei|paguei|recebi|comprei) .*\d.* \?$/)

function goalCommand(p: Phrase, d: Data, today: string): Reply {
  const dl = findDeadline(p.tk, today), taken: Span[] = dl ? [dl] : [], a = findAmounts(p.tk, taken)
  taken.push(...a)
  const m = p.tk.findIndex((t) => t.t === 'meta'), verb = p.tk.findIndex((t) => /^(juntar|guardar|economizar|poupar)$/.test(t.t))
  let name = p.slice(Math.max(m, verb) + 1, p.tk.length, taken)
  name = capitalize(name.replace(/^(chamada|para|pra|de|com o nome)\s+/i, ''))
  return next({ type: 'goal', name: name.slice(0, 60), target_cents: a.length === 1 ? a[0].cents : null, deadline: dl?.date ?? null }, d)
}

function invoiceCommand(p: Phrase, d: Data, today: string): Reply {
  const active = d.cards.filter((c) => !c.archived), card = findCard(p, d)?.card ?? (active.length === 1 ? active[0] : null)
  if (!active.length) return { type: 'answer', text: 'Você ainda não cadastrou cartões. Cadastre em Planejamento, na aba Cartões.' }
  if (!card) return { type: 'answer', text: `De qual cartão? Diga, por exemplo: “paguei a fatura do ${active[0].name}”.` }
  const open = invoices(d, card, today).filter((i) => i.remaining > 0)
  const inv = open.find((i) => i.state !== 'aberta') ?? open[0]
  if (!inv) return { type: 'answer', text: `A fatura do ${card.name} não tem valor em aberto.` }
  const dates = findDates(p.tk, today), a = findAmounts(p.tk, dates)
  return next({ type: 'pay_invoice', card_id: card.id, month: inv.month, amount_cents: a.length === 1 ? a[0].cents : inv.remaining, date: dates[0]?.date ?? today }, d)
}

function billCommand(p: Phrase, d: Data, today: string): Reply {
  const dates = findDates(p.tk, today, true), a = findAmounts(p.tk, dates), taken: Span[] = [...dates, ...a]
  p.tk.forEach((t, i) => { if (/^(venc\w+|tenho|preciso|pagar|vou|lembr\w+|cri[ea]r?|me|vencendo|boleto)$/.test(t.t) || (t.t === 'conta' && /^(a|uma|nova)$/.test(p.tk[i - 1]?.t ?? '') && p.tk[i + 1]?.t !== 'de')) taken.push({ a: i, b: i + 1 }) })
  const description = p.slice(0, p.tk.length, taken)
  return next({ type: 'bill', description, amount_cents: a.length === 1 ? a[0].cents : null, due_date: dates[0]?.date ?? null, category_id: classify(description, 'expense', d) }, d)
}

function transactionCommand(p: Phrase, d: Data, today: string): Reply {
  const inst = findInstallments(p.tk), dates = findDates(p.tk, today), pay = findPayment(p, d)
  const base: Span[] = [...dates, ...(inst ? [inst] : [])], amounts = findAmounts(p.tk, base), taken = [...base, ...pay.spans, ...amounts]
  const verbs = p.tk.flatMap((t, i): { i: number; kind: Kind }[] => EXPENSE.test(t.t) ? [{ i, kind: 'expense' }] : INCOME.test(t.t) ? [{ i, kind: 'income' }] : [])
  if (p.has(/\bme (pagou|pagaram|depositou|depositaram|transferiu)\b/)) verbs.push({ i: 0, kind: 'income' })
  const n = amounts.length

  // Pagamento de uma conta já cadastrada: baixa a conta em vez de duplicar a despesa.
  if (n <= 1 && p.has(/\b(paguei|pagar|pago)\b/)) {
    const bill = bestMatch(d.bills.filter((b) => !b.paid_transaction_id && b.due_date <= addDays(today, 40)).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
      .filter((b, i, xs) => xs.findIndex((x) => fold(x.description) === fold(b.description)) === i), (b) => b.description, p.text)
    if (bill && similar(bill.description, p.text) >= 0.5) return next({ type: 'pay_bill', bill_id: bill.id, amount_cents: amounts[0]?.cents ?? bill.amount_cents, date: dates[0]?.date ?? today, payment_method: pay.method, card_id: pay.card_id }, d)
  }

  const make = (description: string, cents: number | null, at: number): TxDraft => {
    const before = verbs.filter((v) => v.i <= at).pop() ?? verbs[0], kind = before?.kind ?? guessKind(description, d)
    const dt = dates.length > 1 ? (dates.filter((x) => x.a <= at).pop() ?? dates[0]) : dates[0]
    const credit = pay.method === 'credito' && kind !== 'income', split = !!inst && n === 1 && kind !== 'income'
    const active = d.cards.filter((c) => !c.archived)
    return {
      description, amount_cents: split && inst.each && cents ? cents * inst.count : cents, date: dt?.date ?? today, kind,
      category_id: kind ? classify(description, kind, d) : null,
      payment_method: credit || split ? 'credito' : pay.method === 'credito' ? 'nao_informado' : pay.method,
      card_id: credit ? pay.card_id : split && active.length === 1 ? active[0].id : null, installments: split ? inst.count : 1, notes: '',
    }
  }
  if (n === 0) {
    if (!verbs.length) return { type: 'unknown', text: `Não entendi esse comando. ${HELP}` }
    return next({ type: 'transactions', items: [make(p.slice(0, p.tk.length, taken), null, p.tk.length)] }, d)
  }
  // Trechos de texto ao redor de cada valor.
  const chunk = (i: number) => p.slice(i === 0 ? 0 : amounts[i - 1].b, i === n ? p.tk.length : amounts[i].a, taken)
  const chunks = Array.from({ length: n + 1 }, (_, i) => chunk(i))
  let desc: string[]
  if (n === 1) desc = [[chunks[0], chunks[1]].filter(Boolean).join(' - ')]
  else if (chunks[n]) desc = amounts.map((_, i) => chunks[i + 1] || (i === 0 ? chunks[0] : ''))
  else desc = amounts.map((_, i) => chunks[i])
  if (!verbs.length && desc.every((x) => !x)) return { type: 'unknown', text: `Entendi o valor ${formatMoney(amounts[0].cents)}, mas não o que fazer com ele. ${HELP}` }
  return next({ type: 'transactions', items: amounts.map((a, i) => make(desc[i], a.cents, a.a)) }, d)
}

// ------------------------------------------------------------------ perguntas
function periodFrom(p: Phrase, today: string): { period: Period; label: string; span: Span | null } {
  const f = p.f, m = monthStart(today), wk = addDays(today, -((weekday(today) + 6) % 7))
  const r = (period: Period, label: string) => ({ period, label, span: null })
  if (/\bhoje\b/.test(f)) return r({ from: today, to: today }, 'hoje')
  if (/\banteontem\b/.test(f)) { const x = addDays(today, -2); return r({ from: x, to: x }, 'anteontem') }
  if (/\bontem\b/.test(f)) { const x = addDays(today, -1); return r({ from: x, to: x }, 'ontem') }
  if (/\bsemana passada\b/.test(f)) return r({ from: addDays(wk, -7), to: addDays(wk, -1) }, 'na semana passada')
  if (/\bsemana\b/.test(f)) return r({ from: wk, to: addDays(wk, 6) }, 'nesta semana')
  if (/\bmes passado\b|\bultimo mes\b/.test(f)) return r(periodOf('prev', today), 'no mês passado')
  if (/\bano passado\b/.test(f)) { const y = parts(today)[0] - 1; return r({ from: `${y}-01-01`, to: `${y}-12-31` }, 'no ano passado') }
  if (/\b(este|esse|neste|nesse|no|do) ano\b/.test(f)) return r(periodOf('year', today), 'neste ano')
  for (let i = 0; i < p.tk.length; i++) {
    if (/^ultim[oa]s$/.test(p.tk[i].t)) {
      const n = readNumber(p.tk, i + 1), u = n && p.tk[n.b]?.t
      if (n && u && n.v % 100 === 0 && n.v <= 100_000) {
        const k = n.v / 100
        if (/^dias?$/.test(u)) return r({ from: addDays(today, 1 - k), to: today }, `nos últimos ${k} dias`)
        if (/^mes(es)?$/.test(u)) return r({ from: addMonths(m, 1 - k), to: monthEnd(today) }, `nos últimos ${k} meses`)
      }
    }
    const k = monthIndex(p.tk[i].t)
    if (k && /^(em|de|no|mes)$/.test(p.tk[i - 1]?.t ?? '')) {
      const yb = p.tk[i + 1]?.t === 'de' ? i + 2 : i + 1, given = /^20\d\d$/.test(p.tk[yb]?.t ?? '') ? Number(p.tk[yb].t) : 0
      const y = given || (k > parts(today)[1] ? parts(today)[0] - 1 : parts(today)[0]), from = iso(y, k, 1)
      return { period: { from, to: monthEnd(from) }, label: `em ${MONTHS[k - 1]}${y === parts(today)[0] ? '' : ` de ${y}`}`, span: { a: i, b: given ? yb + 1 : i + 1 } }
    }
  }
  return r(periodOf('month', today), 'neste mês')
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)
const goalLine = (d: Data, g: Goal, today: string) => {
  const s = goalStatus(d, g, today)
  return s.done ? `A meta ${g.name} está concluída, com ${formatMoney(s.saved)}.`
    : `${g.name}: ${formatMoney(s.saved)} de ${formatMoney(g.target_cents)}, ${s.percent}%. Faltam ${formatMoney(s.remaining)}${s.perMonth ? `, ou ${formatMoney(s.perMonth)} por mês até ${dateFull(g.deadline!)}` : ''}.`
}

function query(p: Phrase, d: Data, today: string): Reply {
  const answer = (text: string): Reply => ({ type: 'answer', text })
  const { period, label, span } = periodFrom(p, today)

  if (p.has(/\bmetas?\b|\bobjetivos?\b|\bfalta\w*\b.*\b(para|pra)\b/)) {
    if (!d.goals.length) return answer('Você ainda não tem metas cadastradas.')
    const g = bestMatch(d.goals, (x) => x.name, p.text)
    if (g) return answer(goalLine(d, g, today))
    return answer(d.goals.slice(0, 4).map((x) => goalLine(d, x, today)).join(' '))
  }
  if (p.has(/\bfaturas?\b|\blimite\b.*\bcartao\b|\bcartao\b.*\blimite\b/)) {
    const hit = findCard(p, d)?.card, cards = hit ? [hit] : d.cards.filter((c) => !c.archived)
    if (!cards.length) return answer('Você ainda não cadastrou cartões de crédito.')
    return answer(cards.map((c) => {
      const open = invoices(d, c, today).filter((i) => i.remaining > 0), i = open[0], free = c.limit_cents - cardUsed(d, c, today)
      return `${c.name}: ${i ? `fatura ${i.state} de ${formatMoney(i.remaining)}, com vencimento em ${dateFull(i.due)}` : 'nenhuma fatura em aberto'}. ${free >= 0 ? `Limite disponível: ${formatMoney(free)}` : `Limite excedido em ${formatMoney(-free)}`}.`
    }).join(' '))
  }
  if (p.has(/\bcontas?\b(?! (corrente|de|da|do)\b)|\bboletos?\b|\bvenc\w+\b|\b(preciso|tenho que|falta) pagar\b/)) {
    const until = p.has(/\bhoje\b/) ? today : p.has(/\bsemana\b/) ? addDays(today, 7) : p.has(/\bmes\b/) ? monthEnd(today) : addDays(today, 30)
    const xs = payables(d, until, today)
    if (!xs.length) return answer(`Você não tem contas em aberto até ${dateFull(until)}.`)
    const late = xs.filter((x) => x.late).length
    return answer(`Você tem ${xs.length} ${xs.length === 1 ? 'conta' : 'contas'} até ${dateFull(until)}, somando ${formatMoney(sum(xs, (x) => x.cents))}${late ? ` (${late} ${late === 1 ? 'vencida' : 'vencidas'})` : ''}: ${list(xs.slice(0, 5).map((x) => `${x.label}, ${formatMoney(x.cents)}, ${dayRelative(x.due, today).toLowerCase()}`))}${xs.length > 5 ? `. E mais ${xs.length - 5}` : ''}.`)
  }
  if (p.has(/\borcamento\b|\b(posso|consigo) gastar\b|\blimites?\b/)) {
    const m = periodOf('month', today), cat = categoryByName(p.text, d.categories.filter((c) => c.kind === 'expense'))
    const cap = cat ? cat.monthly_limit_cents : d.profile.monthly_budget_cents
    const spent = cat ? byCategory(d, m).find((c) => c.id === cat.id)?.cents ?? 0 : totals(d.transactions, m).expense
    const of = cat ? ` de ${cat.name}` : ''
    if (!cap) return answer(`Você ainda não definiu ${cat ? `um limite para ${cat.name}` : 'um orçamento mensal'}. Defina em Planejamento. Neste mês, o gasto${of} está em ${formatMoney(spent)}.`)
    return answer(cap >= spent ? `Você ainda pode gastar ${formatMoney(cap - spent)} do ${cat ? 'limite' : 'orçamento'}${of} neste mês. Já usou ${formatMoney(spent)} de ${formatMoney(cap)}.` : `Você passou ${formatMoney(spent - cap)} do ${cat ? 'limite' : 'orçamento'}${of} de ${formatMoney(cap)} neste mês.`)
  }
  if (p.has(/\bsaldo\b|\bquanto (eu )?(ainda )?tenho\b|\bdisponivel\b|\bsobrou\b/)) {
    const b = balanceAt(d, today), kept = sum(d.goal_contributions.filter((c) => c.date <= today), (c) => c.amount_cents)
    return answer(`Seu saldo disponível é ${formatMoney(b)}.${kept > 0 ? ` Além disso, você tem ${formatMoney(kept)} guardados em metas.` : ''}`)
  }
  const inside = d.transactions.filter((t) => inPeriod(t.date, period)), spent = inside.filter((t) => t.kind === 'expense')
  if (p.has(/\bmaior(es)? (gastos?|despesas?|compras?)\b/)) {
    const top = [...spent].sort((a, b) => b.amount_cents - a.amount_cents)[0]
    return answer(top ? `Sua maior despesa ${label} foi ${top.description}, de ${formatMoney(top.amount_cents)}, em ${dateFull(top.date)}.` : `Não há despesas registradas ${label}.`)
  }
  if (p.has(/\b(onde|que) (eu )?(mais )?(gast\w+)( mais)?\b|\bcategorias?\b/)) {
    const c = byCategory(d, period).slice(0, 3)
    return answer(c.length ? `Suas maiores categorias ${label}: ${list(c.map((x) => `${x.name}, ${formatMoney(x.cents)}`))}.` : `Não há despesas registradas ${label}.`)
  }
  if (p.has(/\bultim[oa]s (\w+ )?(lancamentos?|transacoes|movimentacoes|gastos|despesas|compras)\b/)) {
    const xs = [...d.transactions].filter((t) => t.date <= today).sort((a, b) => (a.date + a.created_at < b.date + b.created_at ? 1 : -1)).slice(0, 4)
    return answer(xs.length ? `Suas últimas movimentações: ${list(xs.map((t) => `${t.description}, ${t.kind === 'income' ? 'receita' : 'despesa'} de ${formatMoney(t.amount_cents)}, ${dayRelative(t.date, today).toLowerCase()}`))}.` : 'Você ainda não tem movimentações.')
  }
  if (p.has(/\bresumo\b|\bcomo (estou|estao|esta|anda\w*|foi|vai|vao)\b/)) {
    const t = totals(d.transactions, period)
    return answer(`${capitalize(label)}, você recebeu ${formatMoney(t.income)} e gastou ${formatMoney(t.expense)}. O resultado é ${formatMoney(t.net)}, e seu saldo disponível é ${formatMoney(balanceAt(d, today))}.`)
  }
  const inc = p.has(/\b(receb\w*|receitas?|ganh\w+|entrou|renda)\b/), exp = p.has(/\b(gast\w*|despesas?|pag\w+|compr\w+|custou)\b/)
  if (!inc && !exp) return { type: 'unknown', text: `Não entendi a pergunta. ${HELP}` }
  const kind: Kind = inc && !p.has(/\bgast\w*\b/) ? 'income' : 'expense', verb = kind === 'income' ? 'recebeu' : 'gastou'
  const pool = inside.filter((t) => t.kind === kind)

  // O que sobra depois de tirar a pergunta e o período é a categoria ou o termo procurado.
  const NOISE = /^(quanto|quantos|quantas|qual|quais|total|gast\w*|receb\w*|ganh\w+|pag\w+|compr\w+|entrou|foi|foram|este|esse|esta|essa|neste|nesse|nesta|nessa|mes|ano|semana|hoje|ontem|anteontem|passad[ao]|ultim[oa]s?|dias?|meses|ja|ate|agora|me|diga|mostre|fale|voce|sabe|reais|dinheiro|categoria|renda|custou|\d+)$/
  const extra: Span[] = span ? [span] : []
  p.tk.forEach((t, i) => { if (NOISE.test(t.t)) extra.push({ a: i, b: i + 1 }) })
  const term = p.slice(0, p.tk.length, extra)
  if (term) {
    const cat = categoryByName(term, d.categories.filter((c) => c.kind === kind)), key = words(term)
    const xs = cat ? pool.filter((t) => t.category_id === cat.id) : pool.filter((t) => { const w = words(t.description); return key.every((k) => w.some((x) => x === k || (k.length > 3 && x.startsWith(k)))) })
    const name = cat?.name ?? `“${term}”`
    return answer(xs.length ? `Você ${verb} ${formatMoney(sum(xs, (t) => t.amount_cents))} com ${name} ${label}, em ${xs.length} ${xs.length === 1 ? 'lançamento' : 'lançamentos'}.` : `Não encontrei ${kind === 'income' ? 'receitas' : 'despesas'} com ${name} ${label}.`)
  }
  return answer(pool.length ? `Você ${verb} ${formatMoney(sum(pool, (t) => t.amount_cents))} ${label}, em ${pool.length} ${pool.length === 1 ? 'lançamento' : 'lançamentos'}.` : `Não há ${kind === 'income' ? 'receitas registradas' : 'despesas registradas'} ${label}.`)
}

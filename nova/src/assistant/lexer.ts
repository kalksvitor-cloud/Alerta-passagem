import { parseMoney } from '../lib/money'
import { fold } from '../lib/text'
import { addDays, addMonths, daysInMonth, iso, MONTHS, monthEnd, parts, weekday } from '../lib/dates'

export interface Token { t: string; s: number; e: number }
/** Trecho de tokens [a, b) já interpretado. */
export interface Span { a: number; b: number }
export interface Amount extends Span { cents: number; marked: boolean }
export interface DateHit extends Span { date: string; vague: boolean }

export const tokenize = (text: string): Token[] =>
  [...fold(text).matchAll(/r\$|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d+(?:[.,]\d+)*|[a-z]+|[,;+?]/g)].map((m) => ({ t: m[0], s: m.index, e: m.index + m[0].length }))

const SMALL: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
}
const TENS: Record<string, number> = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 }
const HUNDREDS: Record<string, number> = {
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500,
  quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
}
const word = (t: string) => t in SMALL ? { v: SMALL[t], rank: 1 } : t in TENS ? { v: TENS[t], rank: 2 } : t in HUNDREDS ? { v: HUNDREDS[t], rank: 3 } : null
const CURRENCY = /^(reais|real|contos?|pilas?|paus?)$/

/** Lê um número (algarismos ou por extenso) a partir do token i. Valor em centésimos. */
export function readNumber(tk: Token[], i: number): { v: number; b: number; bareOne: boolean } | null {
  let total = 0, cur = 0, rank = 9, p = i, used = 0, digits = false
  const start = i
  while (p < tk.length) {
    let q = p
    if (used && tk[q].t === 'e') q++
    if (q >= tk.length) break
    const t = tk[q].t, w = word(t)
    if (/^\d/.test(t) && !t.includes('/')) {
      const c = parseMoney(t)
      if (c === null || cur || (used && (total === 0 || c >= 100_000))) break
      cur = c; digits = true; rank = 0
    } else if (w) {
      if (digits && cur) break
      if (cur && w.rank >= rank) break
      if (cur && rank === 2 && w.v > 9) break
      cur += w.v * 100; rank = w.rank
    } else if ((t === 'mil' || (t === 'k' && digits)) && q === p) {
      if (total % 100_000_000 !== 0) break
      total += (cur || 100) * 1000; cur = 0; rank = 9
    } else if (/^(milhao|milhoes)$/.test(t) && cur && q === p) {
      total += cur * 1_000_000; cur = 0; rank = 9
    } else break
    used++; p = q + 1
  }
  if (!used || !Number.isSafeInteger(total + cur)) return null
  return { v: total + cur, b: p, bareOne: used === 1 && /^uma?$/.test(tk[start].t) }
}

const PREP = /^(no|na|nos|nas|com|em|de|do|da|pro|pra|para|por|num|numa|e|mais|reais|,|;|\+|a|ao)$/

/** Valores em dinheiro fora dos trechos já ocupados (datas, parcelas...). */
export function findAmounts(tk: Token[], taken: Span[]): Amount[] {
  const busy = (i: number) => taken.some((s) => i >= s.a && i < s.b)
  const marked: Amount[] = [], loose: (Amount & { strong: boolean })[] = []
  for (let i = 0; i < tk.length; i++) {
    if (busy(i)) continue
    const sign = tk[i].t === 'r$', n = readNumber(tk, sign ? i + 1 : i)
    if (!n) continue
    let { v, b } = n
    let money = sign
    if (tk[b]?.t === 'de' && CURRENCY.test(tk[b + 1]?.t ?? '')) b++
    if (CURRENCY.test(tk[b]?.t ?? '')) { money = true; b++ }
    if (/^centavos?$/.test(tk[b]?.t ?? '')) { v = Math.round(v / 100); money = true; b++ }
    else if (money && v % 100 === 0) {
      const j = tk[b]?.t === 'e' ? b + 1 : b, c = tk[j] ? readNumber(tk, j) : null
      if (c && c.v < 10_000 && c.v % 100 === 0) {
        const cents = /^centavos?$/.test(tk[c.b]?.t ?? '')
        // "10 reais e 50 (centavos)"; sem "centavos" só com dezena e sem nova moeda.
        if (cents || (j > b && c.v >= 1000 && !c.bareOne && !CURRENCY.test(tk[c.b]?.t ?? ''))) { v += c.v / 100; b = cents ? c.b + 1 : c.b }
      }
    }
    if (v > 0 && Number.isInteger(v)) {
      if (money) marked.push({ a: i, b, cents: v, marked: true })
      else if (!n.bareOne) loose.push({ a: i, b, cents: v, marked: false, strong: b >= tk.length || PREP.test(tk[b].t) || /^(por|r\$)$/.test(tk[i - 1]?.t ?? '') })
    }
    i = b - 1
  }
  const strong = loose.filter((x) => x.strong)
  // "2 pizzas por 80": o 2 só vira valor se não houver candidato melhor.
  const pick = marked.length || strong.length ? [...marked, ...strong] : loose.length === 1 ? loose : []
  return pick.map(({ a, b, cents, marked }) => ({ a, b, cents, marked })).sort((x, y) => x.a - y.a)
}

const MONTH_KEYS = MONTHS.map(fold)
const WEEK = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
export const monthIndex = (t: string | undefined) => (t ? MONTH_KEYS.indexOf(t) + 1 : 0)

/** Datas de lançamento. `future` escolhe a próxima ocorrência (contas a pagar) em vez da última. */
export function findDates(tk: Token[], today: string, future = false): DateHit[] {
  const out: DateHit[] = [], [Y, M] = parts(today)
  const valid = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) && y >= 2000 && y <= 2100
  const nearest = (m: number, d: number) => {
    let y = Y
    if (!future && iso(y, m, 1) > today) y--
    if (future && iso(y, m, Math.min(d, daysInMonth(y, m))) < today) y++
    return valid(y, m, d) ? iso(y, m, d) : null
  }
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i].t, push = (b: number, date: string | null, a = i) => { if (date) { out.push({ a, b, date, vague: false }); i = b - 1 } }
    if (t === 'hoje') push(i + 1, today)
    else if (t === 'anteontem') push(i + 1, addDays(today, -2))
    else if (t === 'ontem') push(i + 1, addDays(today, -1))
    else if (t === 'amanha') push(i + 1, addDays(today, 1))
    else if (t.includes('/')) {
      const [d, m, y] = t.split('/').map(Number)
      if (y) { const yy = y < 100 ? 2000 + y : y; push(i + 1, valid(yy, m, d) ? iso(yy, m, d) : null) }
      else if (valid(2024, m, d)) push(i + 1, nearest(m, d))
    } else {
      const n = t === 'dia' ? readNumber(tk, i + 1) : readNumber(tk, i)
      const isDay = n && n.v % 100 === 0 && n.v >= 100 && n.v <= 3100
      if (isDay && tk[n.b]?.t === 'de' && monthIndex(tk[n.b + 1]?.t)) {
        const m = monthIndex(tk[n.b + 1].t), d = n.v / 100
        const yb = tk[n.b + 2]?.t === 'de' ? n.b + 3 : n.b + 2, y = /^20\d\d$/.test(tk[yb]?.t ?? '') ? Number(tk[yb].t) : 0
        push(y ? yb + 1 : n.b + 2, y ? (valid(y, m, d) ? iso(y, m, d) : null) : nearest(m, d))
      } else if (isDay && t === 'dia') {
        const d = n.v / 100
        let ref = iso(Y, M, 1)
        if (!future && d > parts(today)[2]) ref = addMonths(ref, -1)
        if (future && d < parts(today)[2]) ref = addMonths(ref, 1)
        const end = monthEnd(ref)
        push(n.b, d > parts(end)[2] ? end : ref.slice(0, 8) + String(d).padStart(2, '0'))
      } else {
        const k = WEEK.indexOf(t), feira = tk[i + 1]?.t === 'feira'
        if (k >= 0 && (feira || k === 0 || k === 6 || /^(na|nesta|nessa|ultima)$/.test(tk[i - 1]?.t ?? ''))) {
          const back = (weekday(today) - k + 7) % 7 || 7
          let b = i + (feira ? 2 : 1)
          if (/^passad[ao]$/.test(tk[b]?.t ?? '')) b++
          push(b, addDays(today, future ? (7 - back) || 7 : -back))
        }
      }
    }
  }
  return out
}

/** "10x", "em 10 vezes", "12 parcelas (de 200)". */
export function findInstallments(tk: Token[]): (Span & { count: number; each: boolean }) | null {
  for (let i = 0; i < tk.length; i++) {
    const n = readNumber(tk, i)
    if (!n) continue
    if (n.v % 100 === 0 && n.v >= 200 && n.v <= 7200 && /^(x|vezes|parcelas|prestacoes)$/.test(tk[n.b]?.t ?? '')) {
      let a = i
      while (a > 0 && /^(em|de|parcelad[oa]|dividid[oa]|parcelei|dividi)$/.test(tk[a - 1].t)) a--
      return { a, b: n.b + 1, count: n.v / 100, each: tk[n.b + 1]?.t === 'de' && !!readNumber(tk, tk[n.b + 2]?.t === 'r$' ? n.b + 3 : n.b + 2) }
    }
    i = n.b - 1
  }
  return null
}

/** Prazo de meta: "até dezembro de 2027", "em 12 meses", "em 2 anos". */
export function findDeadline(tk: Token[], today: string): DateHit | null {
  for (let i = 0; i < tk.length; i++) {
    if (tk[i].t === 'ate') {
      let j = i + 1
      while (/^(o|a|fim|final|mes|de|do|em)$/.test(tk[j]?.t ?? '')) j++
      const m = monthIndex(tk[j]?.t)
      if (m) {
        const yb = tk[j + 1]?.t === 'de' ? j + 2 : j + 1, y = /^20\d\d$/.test(tk[yb]?.t ?? '') ? Number(tk[yb].t) : 0
        const guess = iso(parts(today)[0], m, 1) < today.slice(0, 8) + '01' ? parts(today)[0] + 1 : parts(today)[0]
        return { a: i, b: y ? yb + 1 : j + 1, date: monthEnd(iso(y || guess, m, 1)), vague: false }
      }
      if (/^20\d\d$/.test(tk[j]?.t ?? '')) return { a: i, b: j + 1, date: `${tk[j].t}-12-31`, vague: false }
      const d = findDates(tk.slice(j), today, true)[0]
      if (d && d.a === 0) return { a: i, b: j + d.b, date: d.date, vague: false }
    }
    if (/^(em|daqui)$/.test(tk[i].t)) {
      const j = tk[i].t === 'daqui' && tk[i + 1]?.t === 'a' ? i + 2 : i + 1, n = readNumber(tk, j), u = n && tk[n.b]?.t
      if (n && u && /^(mes|meses|anos?)$/.test(u) && n.v <= 60000) return { a: i, b: n.b + 1, date: addMonths(today, (n.v / 100) * (u.startsWith('ano') ? 12 : 1)), vague: false }
    }
  }
  return null
}

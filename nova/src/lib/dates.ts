/** Datas de calendário como texto 'AAAA-MM-DD': comparáveis e imunes a fuso horário. */
export const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
/** Hoje em Brasília, a mesma referência usada pelo banco. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export const parts = (s: string) => s.split('-').map(Number) as [number, number, number]
const utc = (s: string) => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d) }
export const addDays = (s: string, n: number) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10)
export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5)
export const weekday = (s: string) => new Date(utc(s)).getUTCDay()
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export const monthStart = (s: string) => s.slice(0, 8) + '01'
export const monthEnd = (s: string) => { const [y, m] = parts(s); return iso(y, m, daysInMonth(y, m)) }
export function addMonths(s: string, n: number) {
  const [y, m, d] = parts(s), t = y * 12 + m - 1 + n, ny = Math.floor(t / 12), nm = (t % 12) + 1
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}
export const isValidDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = parts(s)
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const monthLabel = (s: string) => { const [y, m] = parts(s); return `${MONTHS[m - 1]} de ${y}` }
export const monthShort = (s: string) => { const [y, m] = parts(s); return `${MONTHS[m - 1].slice(0, 3)}/${String(y).slice(2)}` }
export const dayShort = (s: string) => { const [, m, d] = parts(s); return `${d} ${MONTHS[m - 1].slice(0, 3)}` }
export const dateFull = (s: string) => { const [y, m, d] = parts(s); return `${pad(d)}/${pad(m)}/${y}` }
export function dayRelative(s: string, ref = today()) {
  const n = diffDays(ref, s)
  if (n === 0) return 'Hoje'
  if (n === -1) return 'Ontem'
  if (n === 1) return 'Amanhã'
  return s.slice(0, 4) === ref.slice(0, 4) ? dayShort(s) : `${dayShort(s)} ${s.slice(0, 4)}`
}

export interface Period { from: string; to: string }
export type PeriodKey = 'month' | 'prev' | '30d' | '3m' | '6m' | '12m' | 'year' | 'custom'
export const PERIOD_LABELS: Record<PeriodKey, string> = {
  month: 'Este mês', prev: 'Mês passado', '30d': 'Últimos 30 dias', '3m': 'Últimos 3 meses',
  '6m': 'Últimos 6 meses', '12m': 'Últimos 12 meses', year: 'Este ano', custom: 'Personalizado',
}
export function periodOf(key: Exclude<PeriodKey, 'custom'>, ref = today()): Period {
  const m = monthStart(ref)
  switch (key) {
    case 'month': return { from: m, to: monthEnd(ref) }
    case 'prev': { const p = addMonths(m, -1); return { from: p, to: monthEnd(p) } }
    case '30d': return { from: addDays(ref, -29), to: ref }
    case '3m': return { from: addMonths(m, -2), to: monthEnd(ref) }
    case '6m': return { from: addMonths(m, -5), to: monthEnd(ref) }
    case '12m': return { from: addMonths(m, -11), to: monthEnd(ref) }
    case 'year': return { from: `${ref.slice(0, 4)}-01-01`, to: `${ref.slice(0, 4)}-12-31` }
  }
}
export function monthsBetween({ from, to }: Period) {
  const out: string[] = []
  for (let m = monthStart(from); m <= to; m = addMonths(m, 1)) out.push(m)
  return out
}

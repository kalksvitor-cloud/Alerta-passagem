/** Limite aceito por valor (igual ao do banco): R$ 10 bilhões. */
export const MAX_CENTS = 1_000_000_000_000

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatMoney = (cents: number) => brl.format(cents / 100).replace(/\u00a0/g, ' ')

/** Rótulo curto para eixos de gráficos: "R$ 1,5 mil". */
export function formatCompact(cents: number) {
  const v = cents / 100, a = Math.abs(v)
  const f = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  if (a >= 1e6) return `R$\u00a0${f(v / 1e6)}\u00a0mi`
  if (a >= 1e4) return `R$\u00a0${f(v / 1e3)}\u00a0mil`
  return `R$\u00a0${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
}

/**
 * Converte texto em centavos sem passar por ponto flutuante.
 * Aceita "1.500", "1.500,50", "1500.5", "R$ 12,3". Devolve null se inválido.
 */
export function parseMoney(input: string): number | null {
  const s = input.replace(/r\$/i, '').replace(/\s/g, '')
  if (!/^-?\d[\d.,]*$/.test(s)) return null
  const neg = s.startsWith('-')
  let t = neg ? s.slice(1) : s
  if (t.includes(',')) {
    if (!/^(\d+|\d{1,3}(\.\d{3})+),\d{0,2}$/.test(t)) return null
    t = t.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  else if (!/^\d+(\.\d{0,2})?$/.test(t)) return null
  const [i, d = ''] = t.split('.')
  const cents = Number(i) * 100 + Number(d.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null
  return neg ? -cents : cents
}

export const centsToInput = (c: number) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100).toLocaleString('pt-BR')},${String(Math.abs(c) % 100).padStart(2, '0')}`
export const sum = <T,>(xs: readonly T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0)
export const percent = (part: number, whole: number) => (whole > 0 ? Math.floor((part * 100) / whole) : 0)

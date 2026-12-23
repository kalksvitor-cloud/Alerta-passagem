import { useNavigate } from 'react-router'
import type { Period } from '../lib/dates'
import type { byCategory } from '../lib/finance'
import { ICONS } from './icons'
import { Money } from './kit'
import { Tag } from 'lucide-react'

/** Barras por categoria. Tocar numa barra abre as transações daquela categoria no período. */
export function CategoryBars({ rows, period, limit = 6, previous }: { rows: ReturnType<typeof byCategory>; period: Period; limit?: number; previous?: ReturnType<typeof byCategory> }) {
  const go = useNavigate(), max = rows[0]?.cents ?? 1
  return <ul className="space-y-1">{rows.slice(0, limit).map((r) => {
    const I = ICONS[r.icon] ?? Tag, before = previous?.find((p) => p.id === r.id)?.cents, delta = before ? Math.round(((r.cents - before) / before) * 100) : null
    return <li key={r.id ?? 'x'}><button type="button" title={`${r.name}: ${r.share}% do total`} onClick={() => go(`/transacoes?tipo=expense&categoria=${r.id ?? 'nenhuma'}&de=${period.from}&ate=${period.to}`)} className="group -mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-1.5 text-left transition hover:bg-sage-50">
      <span className="mb-1.5 flex items-center gap-2 text-sm"><I size={16} strokeWidth={1.8} className="shrink-0 text-brand" /><span className="truncate font-medium">{r.name}</span><span className="text-soft">{r.share}%</span>{delta !== null && <span className="text-[13px] text-soft">{delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {Math.abs(delta)}%</span>}<Money cents={r.cents} className="ml-auto font-medium tabular-nums" /></span>
      <span className="block h-2 rounded-r bg-brand transition-[width] duration-700 group-hover:bg-brand-deep" style={{ width: `${Math.max(1, (r.cents / max) * 100)}%` }} />
    </button></li>
  })}</ul>
}

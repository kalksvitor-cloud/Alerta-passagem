import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dateFull, dayShort, diffDays, monthLabel, monthShort } from '../lib/dates'
import { formatCompact, formatMoney } from '../lib/money'
import { usePrefs } from '../store'

const TICK = { fontSize: 12, fill: '#5a625d' }, GRID = '#eceee9'
const INCOME = '#1f7a3d', EXPENSE = '#e08a6a'
const Tip = ({ title, rows }: { title: string; rows: [string | null, string, string?][] }) => <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-lg"><p className="text-soft">{title}</p>{rows.map(([c, v, l]) => <p key={v + l} className="flex items-center gap-2 font-semibold">{c && <span className="size-2.5 rounded-sm" style={{ background: c }} />}{l && <span className="font-normal">{l}</span>}{v}</p>)}</div>

export function BalanceChart({ data, height = 230 }: { data: { date: string; cents: number }[]; height?: number }) {
  const { hidden } = usePrefs(), last = data[data.length - 1]
  if (!last) return <p className="py-10 text-center text-sm text-soft">Não há dados nesse período.</p>
  const long = diffDays(data[0].date, last.date) > 92, vals = data.map((d) => d.cents), lo = Math.min(...vals), hi = Math.max(...vals), room = Math.max((hi - lo) * 0.15, 5000)
  return <figure><div role="img" aria-label={hidden ? 'Evolução do saldo, valores ocultos' : `Evolução do saldo: de ${formatMoney(data[0].cents)} em ${dateFull(data[0].date)} para ${formatMoney(last.cents)} em ${dateFull(last.date)}`} style={{ height }}>
    <ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 28, right: 14, left: 0, bottom: 0 }} accessibilityLayer>
      <defs><linearGradient id="saldo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={INCOME} stopOpacity={0.2} /><stop offset="1" stopColor={INCOME} stopOpacity={0.02} /></linearGradient></defs>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey="date" tick={TICK} tickLine={false} axisLine={false} minTickGap={36} tickMargin={8} tickFormatter={(d: string) => (long ? monthShort(d) : dayShort(d))} />
      <YAxis tick={TICK} tickLine={false} axisLine={false} width={hidden ? 12 : 82} tickCount={5} domain={[lo - room, hi + room]} tickFormatter={(v: number) => (hidden ? '' : formatCompact(Math.round(v / 100) * 100))} />
      <Tooltip cursor={{ stroke: '#a9cfa3' }} content={({ active, payload }) => { const p = payload?.[0]?.payload as { date: string; cents: number } | undefined; return active && p ? <Tip title={dateFull(p.date)} rows={[[null, hidden ? 'R$ ••••' : formatMoney(p.cents)]]} /> : null }} />
      <Area type="monotone" dataKey="cents" stroke={INCOME} strokeWidth={2} fill="url(#saldo)" activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} animationDuration={600} baseValue="dataMin" />
      <ReferenceDot x={last.date} y={last.cents} r={5} fill={INCOME} stroke="#fff" strokeWidth={2} />
    </AreaChart></ResponsiveContainer></div></figure>
}

export function MonthlyChart({ data }: { data: { month: string; income: number; expense: number; net: number }[] }) {
  const { hidden } = usePrefs(), m = (c: number) => (hidden ? 'R$ ••••' : formatMoney(c))
  return <figure>
    <figcaption className="mb-2 flex gap-4 text-sm text-soft">{[['Receitas', INCOME], ['Despesas', EXPENSE]].map(([l, c]) => <span key={l} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}</figcaption>
    <div style={{ height: 240 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} accessibilityLayer>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey="month" tick={TICK} tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} tickFormatter={monthShort} />
      <YAxis tick={TICK} tickLine={false} axisLine={false} width={hidden ? 12 : 82} tickFormatter={(v: number) => (hidden ? '' : formatCompact(v))} />
      <Tooltip cursor={{ fill: '#f2f7ef' }} content={({ active, payload }) => { const p = payload?.[0]?.payload as (typeof data)[number] | undefined; return active && p ? <Tip title={monthLabel(p.month)} rows={[[INCOME, m(p.income), 'Receitas'], [EXPENSE, m(p.expense), 'Despesas'], [null, m(p.net), 'Resultado']]} /> : null }} />
      <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} animationDuration={500} /><Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={22} animationDuration={500} />
    </BarChart></ResponsiveContainer></div>
  </figure>
}

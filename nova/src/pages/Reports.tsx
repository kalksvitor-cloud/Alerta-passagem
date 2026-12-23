import { useMemo, useState } from 'react'
import { addDays, diffDays, monthLabel, MONTHS, monthEnd, iso, parts, type Period } from '../lib/dates'
import { balanceAt, balanceSeries, byCategory, goalStatus, monthly, totals } from '../lib/finance'
import { percent } from '../lib/money'
import { useStore } from '../store'
import { CategoryBars } from '../ui/CategoryBars'
import { BalanceChart, MonthlyChart } from '../ui/charts'
import { cx, Empty, IconButton, Money, PageHeader, Panel, PeriodFilter, Progress, usePeriod } from '../ui/kit'
import { All } from './Home'
import { ChevronDown } from 'lucide-react'

export default function Reports() {
  const { data, today } = useStore(), f = usePeriod('6m', today), [year, setYear] = useState(parts(today)[0])
  const r = useMemo(() => {
    const days = diffDays(f.period.from, f.period.to) + 1, before: Period = { from: addDays(f.period.from, -days), to: addDays(f.period.from, -1) }
    return { t: totals(data.transactions, f.period), b: totals(data.transactions, before), cats: byCategory(data, f.period), prev: byCategory(data, before), months: monthly(data, f.period), series: balanceSeries(data, f.period, today) }
  }, [data, f.period, today])
  const annual = useMemo(() => monthly(data, { from: iso(year, 1, 1), to: iso(year, 12, 31) }).map((m) => ({ ...m, balance: monthEnd(m.month) <= today || m.month <= today ? balanceAt(data, monthEnd(m.month) < today ? monthEnd(m.month) : today) : null })), [data, year, today])
  const sumY = totals(data.transactions, { from: iso(year, 1, 1), to: iso(year, 12, 31) }), rate = r.t.income ? Math.round((r.t.net / r.t.income) * 100) : null
  const change = (now: number, old: number) => (old ? `${now >= old ? '+' : '−'}${Math.abs(Math.round(((now - old) / old) * 100))}% vs. período anterior` : 'Sem período anterior')
  const tiles = [['Receitas', <Money cents={r.t.income} />, change(r.t.income, r.b.income)], ['Despesas', <Money cents={r.t.expense} />, change(r.t.expense, r.b.expense)], ['Resultado', <Money cents={r.t.net} signed />, r.t.net >= 0 ? 'Receitas cobriram as despesas' : 'Despesas acima das receitas'], ['Sobrou da renda', rate === null ? '—' : `${rate}%`, 'Resultado ÷ receitas']] as const
  return <><PageHeader title="Relatórios" subtitle="Entenda para onde vai o seu dinheiro." action={<PeriodFilter s={f} />} />
    <dl className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{tiles.map(([l, v, d]) => <div key={l} className="min-w-0 rounded-2xl border border-line bg-white p-4"><dt className="text-sm">{l}</dt><dd className="text-[18px] font-bold sm:text-[22px]">{v}</dd><dd className="text-[13px] text-soft">{d}</dd></div>)}</dl>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Receitas versus despesas">{r.t.income || r.t.expense ? <MonthlyChart data={r.months} /> : <Empty title="Sem movimentações no período" />}</Panel>
      <Panel title="Evolução do saldo"><BalanceChart data={r.series} height={264} /></Panel>
      <Panel title="Gastos por categoria">{r.cats.length ? <><CategoryBars rows={r.cats} previous={r.prev} period={f.period} limit={12} /><p className="mt-3 text-[13px] text-soft">▲▼ variação em relação ao período anterior de mesma duração.</p></> : <Empty title="Sem despesas no período" />}</Panel>
      <Panel title="Acompanhamento das metas" action={<All to="/metas" />}>{data.goals.length ? <ul className="space-y-4">{data.goals.map((g) => { const s = goalStatus(data, g, today); return <li key={g.id}><p className="mb-1.5 flex justify-between gap-2 text-sm"><span className="truncate font-medium">{g.name}</span><b>{s.percent}%</b></p><Progress value={s.percent} label={`Progresso de ${g.name}`} /><p className="mt-1.5 text-[13px] text-soft"><Money cents={s.saved} /> de <Money cents={g.target_cents} />{s.perMonth && !s.done ? <> · guardar <Money cents={s.perMonth} />/mês</> : null}</p></li> })}</ul> : <Empty title="Nenhuma meta cadastrada" />}</Panel>
      <Panel className="lg:col-span-2" title="Histórico anual" action={<div className="flex items-center"><IconButton label="Ano anterior" disabled={year <= 2000} onClick={() => setYear(year - 1)}><ChevronDown size={18} className="rotate-90" /></IconButton><b className="font-semibold">{year}</b><IconButton label="Próximo ano" disabled={year >= 2100} onClick={() => setYear(year + 1)}><ChevronDown size={18} className="-rotate-90" /></IconButton></div>}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"><table className="w-full min-w-[520px] text-sm tabular-nums"><caption className="sr-only">Receitas, despesas, resultado e saldo por mês em {year}</caption><thead><tr className="border-b border-line text-right text-soft"><th scope="col" className="py-2 text-left font-medium">Mês</th>{['Receitas', 'Despesas', 'Resultado', 'Saldo no fim'].map((h) => <th key={h} scope="col" className="py-2 pl-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{annual.map((m, i) => <tr key={m.month} title={monthLabel(m.month)} className="border-b border-line/70 text-right"><th scope="row" className="py-2 text-left font-medium first-letter:uppercase">{MONTHS[i]}</th><td><Money cents={m.income} /></td><td><Money cents={m.expense} /></td><td className={cx(m.net < 0 && 'text-coral')}><Money cents={m.net} /></td><td>{m.balance === null ? '—' : <Money cents={m.balance} />}</td></tr>)}</tbody>
          <tfoot><tr className="text-right font-semibold"><th scope="row" className="py-2.5 text-left">Total</th><td><Money cents={sumY.income} /></td><td><Money cents={sumY.expense} /></td><td className={cx(sumY.net < 0 && 'text-coral')}><Money cents={sumY.net} /></td><td className="font-normal text-soft">{sumY.income ? `Sobrou ${percent(Math.max(0, sumY.net), sumY.income)}%` : '—'}</td></tr></tfoot></table></div></Panel>
    </div></>
}

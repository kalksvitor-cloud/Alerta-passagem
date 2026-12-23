import { ArrowDown, ArrowRight, ArrowUpRight, CalendarCheck, Mic, Plus, Target, Wallet } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAssistant } from '../assistant/context'
import { addDays, dayRelative, PERIOD_LABELS } from '../lib/dates'
import { balanceAt, balanceSeries, byCategory, goalStatus, payables, totals } from '../lib/finance'
import { sum } from '../lib/money'
import type { Transaction } from '../lib/types'
import { useStore } from '../store'
import { CategoryBars } from '../ui/CategoryBars'
import { TransactionModal } from '../ui/forms'
import { IconBadge } from '../ui/icons'
import { Button, cx, Empty, Money, Panel, PeriodFilter, Progress, usePeriod } from '../ui/kit'
import { TxRow } from '../ui/TxRow'
const BalanceChart = lazy(() => import('../ui/charts').then((m) => ({ default: m.BalanceChart })))
export const All = ({ to, children = 'Ver todas' }: { to: string; children?: ReactNode }) => <Link to={to} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand hover:underline">{children}<ArrowRight size={15} /></Link>

export default function Home() {
  const { data, today } = useStore(), a = useAssistant(), go = useNavigate(), f = usePeriod('month', today), [modal, setModal] = useState<Transaction | 'new' | null>(null)
  const t = useMemo(() => totals(data.transactions, f.period), [data, f.period]), series = useMemo(() => balanceSeries(data, f.period, today), [data, f.period, today])
  const cats = useMemo(() => byCategory(data, f.period), [data, f.period]), balance = useMemo(() => balanceAt(data, today), [data, today]), saved = sum(data.goal_contributions.filter((c) => c.date <= today), (c) => c.amount_cents)
  const recent = useMemo(() => data.transactions.filter((x) => x.date <= today).sort((x, y) => (x.date + x.created_at < y.date + y.created_at ? 1 : -1)).slice(0, 5), [data.transactions, today])
  const bills = payables(data, addDays(today, 30), today).slice(0, 5), goals = data.goals.map((g) => ({ g, s: goalStatus(data, g, today) })).filter((x) => !x.s.done).slice(0, 4)
  const label = f.key === 'custom' ? 'No período' : PERIOD_LABELS[f.key]
  return <>
    <header className="mb-5 flex items-center justify-between gap-4"><div><h1 className="text-[26px] leading-tight font-bold sm:text-[32px]">Olá{data.profile.name && `, ${data.profile.name}`}</h1><p className="mt-0.5 text-soft">Aqui está um resumo da sua vida financeira.</p></div>
      <button type="button" aria-label="Falar com a assistente" onClick={() => { a.toggle(); go('/assistente') }} className="hidden size-16 shrink-0 place-items-center rounded-full border-[6px] border-white bg-sage-100 text-brand shadow-lg transition hover:bg-sage-200 active:scale-95 lg:grid"><Mic size={24} /></button></header>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><PeriodFilter s={f} /><Button small onClick={() => setModal('new')}><Plus size={17} />Adicionar</Button></div>

    <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.4fr_1fr_1fr]">
      <section className="col-span-2 flex items-center gap-4 rounded-2xl border border-sage-200 bg-sage-100 p-4 sm:p-5 lg:col-span-1"><Wallet size={32} strokeWidth={1.6} className="shrink-0 text-brand" /><div className="min-w-0"><p className="text-sm">Saldo disponível</p><Money cents={balance} className="text-[26px] leading-tight font-bold sm:text-[30px]" />{saved > 0 && <p className="text-sm text-soft">+ <Money cents={saved} /> em metas</p>}</div></section>
      {([['Receitas', t.income, ArrowUpRight, 'bg-sage-50 text-brand'], ['Despesas', t.expense, ArrowDown, 'bg-coral-50 text-coral']] as const).map(([l, c, I, tone]) => <section key={l} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-white p-3.5 sm:flex-row sm:gap-3 sm:p-5"><span className={cx('grid size-9 shrink-0 place-items-center rounded-full', tone)}><I size={19} /></span><div className="min-w-0"><p className="text-sm">{l}</p><Money cents={c} className="text-[17px] font-bold sm:text-[22px]" /><p className="text-[13px] text-soft">{label}</p></div></section>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Panel title="Evolução do saldo"><Suspense fallback={<div className="h-[290px]" />}><BalanceChart data={series} height={290} /></Suspense></Panel>
      <Panel title="Últimas movimentações" action={<All to="/transacoes" />}>{recent.length ? recent.map((x) => <TxRow key={x.id} tx={x} onClick={() => setModal(x)} />) : <Empty title="Nada por aqui ainda" text="Registre seu primeiro lançamento por voz ou pelo botão Adicionar." />}</Panel>
      <Panel title="Gastos por categoria" action={<All to="/relatorios">Relatórios</All>}>{cats.length ? <CategoryBars rows={cats} period={f.period} /> : <Empty title="Sem despesas no período" />}</Panel>
      <Panel title="Próximos vencimentos" action={<All to="/planejamento?aba=contas" />}>{bills.length ? <ul>{bills.map((p) => <li key={p.key} className="flex items-center gap-3 py-2.5"><IconBadge icon={p.icon} tone={p.late ? 'coral' : 'sage'} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.label}</span><span className={cx('text-sm', p.late ? 'text-coral' : 'text-soft')}>{p.late ? 'Venceu' : 'Vence'} {dayRelative(p.due, today).toLowerCase()}</span></span><Money cents={p.cents} className="font-semibold tabular-nums" /></li>)}</ul> : <Empty icon={<CalendarCheck size={22} />} title="Tudo em dia" text="Nenhuma conta nos próximos 30 dias." />}</Panel>
      <Panel title="Metas" action={<All to="/metas" />} className="lg:col-span-2">{goals.length ? <ul className="divide-y divide-line">{goals.map(({ g, s }) => <li key={g.id}><Link to={`/metas?meta=${g.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_15rem_3rem] sm:gap-x-4"><IconBadge icon={g.icon} size={36} /><span className="truncate font-medium">{g.name}</span><span className="col-span-2 col-start-2 row-start-3 sm:col-span-1 sm:col-start-3 sm:row-start-1"><Progress value={s.percent} label={`Progresso de ${g.name}`} /></span><span className="col-start-2 row-start-2 text-sm text-soft sm:col-start-4 sm:row-start-1 sm:text-right"><Money cents={s.saved} /> de <Money cents={g.target_cents} /></span><span className="col-start-3 row-start-1 text-right font-semibold sm:col-start-5">{s.percent}%</span></Link></li>)}</ul> : <Empty icon={<Target size={22} />} title="Nenhuma meta em andamento" action={<Button variant="soft" small onClick={() => go('/metas?nova=1')}>Criar meta</Button>} />}</Panel>
    </div>
    {modal && <TransactionModal tx={modal === 'new' ? undefined : modal} onClose={() => setModal(null)} />}
  </>
}

import { flushSync } from 'react-dom'
import { Bell, ChartColumn, ChevronDown, CloudOff, Ellipsis, Eye, EyeOff, CalendarRange, House, List, LogOut, Mic, Settings, Target, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAssistant } from '../assistant/context'
import { addDays, dayRelative, periodOf } from '../lib/dates'
import { byCategory, payables, totals } from '../lib/finance'
import { useAuth, usePrefs, useStore } from '../store'
import { cx, IconButton, Modal, Money } from './kit'
import { Logo } from './Logo'

const NAV: [string, string, LucideIcon][] = [['/', 'Início', House], ['/transacoes', 'Transações', List], ['/metas', 'Metas', Target], ['/relatorios', 'Relatórios', ChartColumn], ['/planejamento', 'Planejamento', CalendarRange], ['/assistente', 'Assistente', Mic]]

/** Botão que abre um painel flutuante; fecha ao tocar fora, com Esc ou ao navegar. */
function Popover({ trigger, label, children, width = 'w-72' }: { trigger: ReactNode; label: string; children: ReactNode; width?: string }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), loc = useLocation()
  useEffect(() => setOpen(false), [loc])
  useEffect(() => { if (!open) return; const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('pointerdown', out); document.addEventListener('keydown', out); return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', out) } }, [open])
  return <div ref={box} className="relative"><button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl px-1.5 text-soft transition hover:bg-sage-50">{trigger}</button>
    {open && <div className={cx('absolute top-full right-0 z-40 mt-1 max-w-[calc(100vw-2rem)] animate-rise rounded-2xl border border-line bg-white p-2 shadow-xl', width)}>{children}</div>}</div>
}

export function TopActions() {
  const { data, today } = useStore(), { signOut } = useAuth(), { hidden, set } = usePrefs()
  const soon = payables(data, addDays(today, 7), today), month = periodOf('month', today), cats = byCategory(data, month)
  const over = data.categories.filter((c) => c.monthly_limit_cents && (cats.find((x) => x.id === c.id)?.cents ?? 0) > c.monthly_limit_cents)
  const budget = data.profile.monthly_budget_cents, burst = !!budget && totals(data.transactions, month).expense > budget, n = soon.length + over.length + (burst ? 1 : 0)
  return <div className="flex items-center gap-1">
    <IconButton label={hidden ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hidden} onClick={() => set({ hidden: !hidden })}>{hidden ? <EyeOff size={20} /> : <Eye size={20} />}</IconButton>
    <Popover label={n ? `Avisos: ${n}` : 'Avisos'} width="w-80" trigger={<span className="relative"><Bell size={20} />{n > 0 && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-canvas bg-brand" />}</span>}>
      <p className="px-2 pt-1 pb-2 font-semibold">Avisos</p>{!n && <p className="px-2 pb-3 text-sm text-soft">Nenhuma conta para os próximos 7 dias.</p>}
      <ul className="max-h-80 overflow-y-auto">
        {burst && <li><Link to="/planejamento" className="block rounded-xl px-2 py-2 text-sm hover:bg-sage-50"><b className="font-medium">Orçamento mensal ultrapassado</b></Link></li>}
        {over.map((c) => <li key={c.id}><Link to="/planejamento" className="block rounded-xl px-2 py-2 text-sm hover:bg-sage-50"><b className="font-medium">Limite de {c.name} ultrapassado</b></Link></li>)}
        {soon.map((p) => <li key={p.key}><Link to={p.invoice ? '/planejamento?aba=cartoes' : '/planejamento?aba=contas'} className="flex justify-between gap-3 rounded-xl px-2 py-2 text-sm hover:bg-sage-50"><span className="min-w-0"><span className="block truncate font-medium">{p.label}</span><span className={p.late ? 'text-coral' : 'text-soft'}>{p.late ? 'Venceu' : 'Vence'}: {dayRelative(p.due, today).toLowerCase()}</span></span><Money cents={p.cents} className="font-medium" /></Link></li>)}</ul>
    </Popover>
    <Popover label="Conta" width="w-52" trigger={<><span className="grid size-8 place-items-center rounded-full bg-sage-100 text-sm font-semibold text-ink">{(data.profile.name || 'N').charAt(0).toUpperCase()}</span><ChevronDown size={16} /></>}>
      <Link to="/configuracoes" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-sage-50"><Settings size={18} />Configurações</Link><button type="button" onClick={() => void signOut()} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-sage-50"><LogOut size={18} />Sair</button>
    </Popover>
  </div>
}
function SyncBanner() {
  const { online, syncError, syncedAt, reload, syncing } = useStore()
  if (online && !syncError) return null
  const at = syncedAt ? new Date(syncedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null
  return <div role="alert" className="mb-4 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-ink">{online ? <TriangleAlert size={18} className="shrink-0" /> : <CloudOff size={18} className="shrink-0" />}
    <span className="flex-1">{online ? syncError : 'Sem internet. Você pode consultar, mas não salvar.'}{at && ` Dados de ${at}.`}</span>{online && <button type="button" disabled={syncing} onClick={() => void reload()} className="font-semibold underline underline-offset-2">Tentar de novo</button>}</div>
}

export function Layout() {
  const loc = useLocation(), go = useNavigate(), a = useAssistant(), [more, setMore] = useState(false), onAssistant = loc.pathname === '/assistente'
  useEffect(() => { window.scrollTo(0, 0); setMore(false); if (loc.pathname !== '/assistente') a.leave() }, [loc.pathname])
  const item = 'flex min-h-11 items-center gap-3 rounded-xl px-3.5 transition'
  const tab = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium'
  // Iniciar dentro do próprio toque é exigência do iPhone para liberar o microfone.
  const talk = () => { if (a.keyboard && !onAssistant) { flushSync(() => { void go('/assistente') }); return a.toggle() } a.toggle(); if (!onAssistant) go('/assistente') }
  return <div className="min-h-dvh lg:pl-56">
    <a href="#conteudo" className="sr-only z-50 rounded-xl bg-white p-3 focus:not-sr-only focus:fixed">Pular para o conteúdo</a>
    <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line p-4 lg:flex"><Link to="/" className="mt-1 mb-7 px-2" aria-label="NOVA, início"><Logo /></Link>
      <nav aria-label="Principal" className="space-y-1">{NAV.map(([to, l, I]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx(item, isActive ? 'bg-sage-100 font-medium text-brand-deep' : 'hover:bg-sage-50')}><I size={19} strokeWidth={1.8} />{l}</NavLink>)}</nav>
      <NavLink to="/configuracoes" className={({ isActive }) => cx(item, 'mt-auto', isActive ? 'bg-sage-100 font-medium text-brand-deep' : 'hover:bg-sage-50')}><Settings size={19} strokeWidth={1.8} />Configurações</NavLink></aside>
    <header className="sticky top-0 z-30 flex items-center justify-between bg-canvas/90 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-md sm:px-6 lg:px-8 lg:pt-3"><Link to="/" aria-label="NOVA, início" className="lg:invisible"><Logo size={27} /></Link><TopActions /></header>
    <main id="conteudo" className="mx-auto w-full max-w-6xl px-4 pt-1 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-12"><SyncBanner /><div key={loc.pathname} className="animate-rise"><Outlet /></div></main>
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex items-end border-t border-line bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      {NAV.slice(0, 2).map(([to, l, I]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx(tab, isActive ? 'text-brand' : 'text-soft')}><I size={21} strokeWidth={1.8} />{l}</NavLink>)}
      <div className="flex flex-1 justify-center"><button type="button" onClick={talk} aria-label={a.state === 'listening' ? 'Parar de ouvir' : 'Falar com a assistente'} className={cx('mb-3 grid size-16 place-items-center rounded-full border-4 border-white bg-brand text-white shadow-lg transition active:scale-95', a.state === 'listening' && 'ring-4 ring-sage-300')}><Mic size={26} /></button></div>
      <NavLink to="/metas" className={({ isActive }) => cx(tab, isActive ? 'text-brand' : 'text-soft')}><Target size={21} strokeWidth={1.8} />Metas</NavLink>
      <button type="button" onClick={() => setMore(true)} className={cx(tab, /relatorios|planejamento|configuracoes/.test(loc.pathname) ? 'text-brand' : 'text-soft')}><Ellipsis size={21} />Mais</button></nav>
    {more && <Modal title="Mais" onClose={() => setMore(false)}><nav aria-label="Mais opções" className="space-y-1">{[...NAV.slice(3), ['/configuracoes', 'Configurações', Settings] as const].map(([to, l, I]) => <Link key={to} to={to} onClick={() => setMore(false)} className="flex min-h-13 items-center gap-3.5 rounded-xl px-2 hover:bg-sage-50"><span className="grid size-10 place-items-center rounded-xl bg-sage-50 text-brand"><I size={19} strokeWidth={1.8} /></span><span className="font-medium">{l}</span></Link>)}</nav></Modal>}
  </div>
}

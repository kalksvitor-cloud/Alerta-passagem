import { LoaderCircle, X, Check, CircleAlert, ChevronDown } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AppError } from '../lib/errors'
import { centsToInput, formatMoney, parseMoney } from '../lib/money'
import { monthLabel, monthStart, addMonths, PERIOD_LABELS, periodOf, type Period, type PeriodKey, isValidDate } from '../lib/dates'
import { usePrefs } from '../store'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-deep shadow-sm', outline: 'border border-line bg-white hover:bg-sage-50',
  ghost: 'hover:bg-sage-50 text-ink', danger: 'bg-coral text-white hover:brightness-95', soft: 'bg-sage-100 text-brand-deep hover:bg-sage-200',
}
export function Button({ variant = 'primary', busy, className, children, small, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; busy?: boolean; small?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100', small ? 'min-h-9 px-3 text-sm' : 'min-h-11 px-4', VARIANTS[variant], className)}>
    {busy && <LoaderCircle size={17} className="animate-spin" />}{children}
  </button>
}
export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('grid size-10 shrink-0 place-items-center rounded-xl text-soft transition hover:bg-sage-50 hover:text-ink disabled:opacity-50', className)} />
}
export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={cx('min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5', className)}>
    {(title || action) && <header className="mb-3 flex min-h-9 items-center justify-between gap-3"><h2 className="text-[17px] font-semibold">{title}</h2>{action}</header>}
    {children}
  </section>
}
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mb-6"><div className="min-w-0 flex-1 basis-44"><h1 className="text-[26px] leading-tight font-bold sm:text-[32px]">{title}</h1>{subtitle && <p className="mt-0.5 text-soft">{subtitle}</p>}</div>{action}</header>
}
export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">{icon && <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-sage-50 text-brand">{icon}</span>}<p className="font-medium">{title}</p>{text && <p className="max-w-sm text-sm text-soft">{text}</p>}{action && <div className="mt-3">{action}</div>}</div>
}
export function Progress({ value, tone = 'brand', label }: { value: number; tone?: 'brand' | 'over'; label: string }) {
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.min(100, value)} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 w-full overflow-hidden rounded-full', tone === 'over' ? 'bg-coral-50' : 'bg-sage-100')}>
    <div className={cx('h-full rounded-full transition-[width] duration-700', tone === 'over' ? 'bg-coral' : 'bg-brand')} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
}
/** Valor monetário que respeita o botão de ocultar. */
export function Money({ cents, signed, className }: { cents: number; signed?: boolean; className?: string }) {
  const { hidden } = usePrefs()
  return <span className={cx('whitespace-nowrap', className)}>{hidden ? <span aria-label="Valor oculto">R$ ••••</span> : `${signed && cents > 0 ? '+' : ''}${formatMoney(cents)}`}</span>
}

// ------------------------------------------------------------------ campos
export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: ReactNode; children: (p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId()
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
    {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? id + 'h' : undefined })}
    {(error || hint) && <p id={id + 'h'} className={cx('mt-1 text-[13px]', error ? 'text-coral' : 'text-soft')}>{error || hint}</p>}</div>
}
/** Campo de dinheiro: devolve centavos ou null quando o texto não é um valor. */
export function MoneyInput({ cents, onChange, ...p }: { cents: number | null; onChange: (c: number | null) => void; id?: string; autoFocus?: boolean; allowNegative?: boolean; placeholder?: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) {
  const { allowNegative, ...rest } = p
  const [text, setText] = useState(cents === null ? '' : centsToInput(cents)), known = useRef(cents)
  useEffect(() => { if (known.current !== cents) { known.current = cents; setText(cents === null ? '' : centsToInput(cents)) } }, [cents])
  return <div className="relative"><span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-soft">R$</span>
    <input {...rest} className="field pl-10 tabular-nums" inputMode={allowNegative ? 'text' : 'decimal'} autoComplete="off" placeholder={p.placeholder ?? '0,00'} value={text} maxLength={20}
      onChange={(e) => { const t = e.target.value.replace(allowNegative ? /[^\d.,-]/g : /[^\d.,]/g, ''); setText(t); const c = t ? parseMoney(t) : null; known.current = c; onChange(c) }}
      onBlur={() => { const c = text ? parseMoney(text) : null; if (c !== null) setText(centsToInput(c)) }} /></div>
}
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-sage-50 p-1">{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={cx('min-h-9 flex-1 rounded-lg px-3 text-sm font-medium transition', v === value ? 'bg-white shadow-sm' : 'text-soft hover:text-ink')}>{l}</button>)}</div>
}
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 py-2 text-left"><span><span className="block font-medium">{label}</span>{hint && <span className="block text-sm text-soft">{hint}</span>}</span>
    <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-brand' : 'bg-[#cfd4ce]')}><span className={cx('absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} /></span></button>
}

// ----------------------------------------------------------------- período
export function usePeriod(initial: Exclude<PeriodKey, 'custom'>, today: string) {
  const [key, setKey] = useState<PeriodKey>(initial), [custom, setCustom] = useState<Period>({ from: monthStart(today), to: today })
  const period = useMemo(() => (key === 'custom' ? custom : periodOf(key, today)), [key, custom, today])
  return { key, setKey, custom, setCustom, period }
}
export function PeriodFilter({ s, options = ['month', 'prev', '30d', '3m', '6m', '12m', 'year', 'custom'] }: { s: ReturnType<typeof usePeriod>; options?: PeriodKey[] }) {
  const set = (k: 'from' | 'to', v: string) => { if (!isValidDate(v)) return; const n = { ...s.custom, [k]: v }; if (n.from > n.to) k === 'from' ? (n.to = v) : (n.from = v); s.setCustom(n) }
  return <div className="flex flex-wrap items-center gap-2">
    <select aria-label="Período" className="field h-9! w-auto rounded-lg! text-sm!" value={s.key} onChange={(e) => s.setKey(e.target.value as PeriodKey)}>{options.map((o) => <option key={o} value={o}>{PERIOD_LABELS[o]}</option>)}</select>
    {s.key === 'custom' && <><input type="date" aria-label="De" className="field h-9! w-auto! rounded-lg! text-sm!" value={s.custom.from} onChange={(e) => set('from', e.target.value)} /><input type="date" aria-label="Até" className="field h-9! w-auto! rounded-lg! text-sm!" value={s.custom.to} onChange={(e) => set('to', e.target.value)} /></>}
  </div>
}
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return <div className="flex items-center gap-1"><IconButton label="Mês anterior" onClick={() => onChange(addMonths(month, -1))}><ChevronDown size={18} className="rotate-90" /></IconButton><span className="min-w-36 text-center font-medium" aria-live="polite">{monthLabel(month)}</span><IconButton label="Próximo mês" onClick={() => onChange(addMonths(month, 1))}><ChevronDown size={18} className="-rotate-90" /></IconButton></div>
}

// ------------------------------------------------------------------ modais
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = document.querySelector('dialog[open]:not([data-closing])') && document.querySelectorAll('dialog[open]').length > 1 ? 'hidden' : '' } }, [])
  return <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} className={cx('m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-0 shadow-2xl sm:m-auto sm:rounded-3xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
    <header className="sticky top-0 z-10 flex items-center justify-between bg-white/95 px-5 pt-4 pb-2 backdrop-blur"><h2 id={id} className="text-xl font-semibold">{title}</h2><IconButton label="Fechar" onClick={onClose}><X size={20} /></IconButton></header>
    <div className="px-5 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
  </dialog>
}

// -------------------------------------------------- avisos e confirmações
interface Feedback { ok: (m: string) => void; fail: (e: unknown) => void; confirm: (o: { title: string; text: string; action?: string }) => Promise<boolean> }
const FeedbackCtx = createContext<Feedback>(null!)
export const useFeedback = () => useContext(FeedbackCtx)
export const messageOf = (e: unknown) => (e instanceof AppError || e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.')

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; ok: boolean; m: string }[]>([]), seq = useRef(0), box = useRef<HTMLDivElement>(null)
  const [ask, setAsk] = useState<{ title: string; text: string; action?: string; done: (v: boolean) => void } | null>(null)
  const push = useCallback((ok: boolean, m: string) => { const id = ++seq.current; setToasts((t) => [...t.slice(-2), { id, ok, m }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ok ? 3500 : 7000) }, [])
  // Popover fica na camada superior do navegador, acima dos modais.
  useEffect(() => { const b = box.current; if (!b?.showPopover) return; if (b.matches(':popover-open')) b.hidePopover(); if (toasts.length) b.showPopover() }, [toasts])
  const value = useMemo<Feedback>(() => ({ ok: (m) => push(true, m), fail: (e) => push(false, messageOf(e)), confirm: (o) => new Promise((done) => setAsk({ ...o, done })) }), [push])
  const finish = (v: boolean) => { ask?.done(v); setAsk(null) }
  return <FeedbackCtx.Provider value={value}>{children}
    {ask && <Modal title={ask.title} onClose={() => finish(false)}><p className="text-soft">{ask.text}</p><div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => finish(false)}>Cancelar</Button><Button variant="danger" onClick={() => finish(true)}>{ask.action ?? 'Excluir'}</Button></div></Modal>}
    <div ref={box} popover="manual" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] bottom-auto mx-auto w-full max-w-md flex-col items-center gap-2 border-0 bg-transparent px-4 [&:popover-open]:flex">
      {toasts.map((t) => <div key={t.id} className={cx('pointer-events-auto flex animate-rise items-start gap-2.5 rounded-2xl border bg-white px-4 py-3 text-sm shadow-lg', t.ok ? 'border-sage-200' : 'border-coral/30')}>{t.ok ? <Check size={18} className="mt-px shrink-0 text-brand" /> : <CircleAlert size={18} className="mt-px shrink-0 text-coral" />}<span>{t.m}</span></div>)}
    </div>
  </FeedbackCtx.Provider>
}
/** Executa uma gravação: trava o botão, e só fecha/avisa sucesso se o banco confirmar. */
export function useSave() {
  const { ok, fail } = useFeedback(), [busy, setBusy] = useState(false), lock = useRef(false)
  const save = useCallback(async (job: () => Promise<unknown>, message?: string, after?: () => void) => {
    if (lock.current) return false
    lock.current = true; setBusy(true)
    try { await job(); if (message) ok(message); after?.(); return true } catch (e) { fail(e); return false } finally { lock.current = false; setBusy(false) }
  }, [ok, fail])
  return { busy, save }
}
export const FormActions = ({ busy, onCancel, onDelete, label = 'Salvar' }: { busy: boolean; onCancel: () => void; onDelete?: () => void; label?: string }) =>
  <div className="mt-6 flex items-center gap-2">{onDelete && <Button variant="ghost" className="mr-auto text-coral!" disabled={busy} onClick={onDelete}>Excluir</Button>}<Button variant="outline" className="ml-auto" onClick={onCancel}>Cancelar</Button><Button type="submit" busy={busy}>{busy ? 'Salvando…' : label}</Button></div>

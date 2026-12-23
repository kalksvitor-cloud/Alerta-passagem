import { AudioLines, CalendarDays, Check, ChevronDown, Keyboard, Mic, Pencil, SendHorizontal, Square, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { INPUT_ID, useAssistant, type ActiveDraft } from '../assistant/context'
import { voiceSupported } from '../assistant/voice'
import { dateFull, monthLabel } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { siriText } from '../lib/siri'
import { useStore } from '../store'
import { CategorySelect, PaymentFields, TxFields } from '../ui/forms'
import { IconBadge } from '../ui/icons'
import { Button, cx, Field, IconButton, MoneyInput } from '../ui/kit'
import { Orb, ORB_LABEL } from '../ui/Orb'

const EXAMPLES = ['Gastei 50 reais no restaurante', 'Quanto gastei este mês?', 'Qual é meu saldo?', 'Quais contas preciso pagar?']

export default function AssistantPage() {
  const a = useAssistant(), { online } = useStore(), [text, setText] = useState(''), input = useRef<HTMLInputElement>(null), on = a.state === 'listening'
  const { hash } = useLocation(), go = useNavigate()
  useEffect(() => { const t = siriText(hash); if (t) { void go('/assistente', { replace: true }); a.fromSiri(t) } }, [hash])
  const send = () => { const t = text.trim(); if (t) { a.send(t); setText('') } }
  const pristine = !a.reply && !a.error && !on && !a.starting
  return <div className="mx-auto flex max-w-xl flex-col items-center pt-6 text-center">
    <button type="button" onClick={a.toggle} aria-label={on ? 'Parar de ouvir' : 'Falar com a NOVA'} className={cx('relative z-0 grid place-items-center rounded-full transition-all active:scale-[0.98]', a.draft ? 'size-28' : 'size-52')}><Orb state={a.state} level={a.level} size={a.draft ? 108 : 196} /></button>
    <p role="status" className={cx('mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium', on ? 'bg-brand text-white' : 'bg-sage-50 text-soft')}>{on && <span className="size-2 animate-pulse rounded-full bg-white" />}{on ? 'Ouvindo: microfone ativo' : a.starting ? 'Ligando o microfone…' : ORB_LABEL[a.state]}</p>
    <h1 className={cx('mt-3 font-bold', a.reply && !on ? 'text-[19px] leading-snug sm:text-[22px]' : 'text-[28px] sm:text-[34px]')} aria-live="polite">{on ? a.interim || 'Pode falar…' : a.starting ? 'Só um instante…' : a.reply ? a.reply.text : a.keyboard ? 'Fale pelo teclado' : 'Como posso ajudar?'}</h1>
    {a.error && <p role="alert" className="mt-3 rounded-2xl bg-coral-50 px-4 py-3 text-sm text-coral">{a.error}</p>}
    {a.error && !a.draft && <Button small variant="soft" className="mt-3" onClick={() => input.current?.focus()}><Keyboard size={17} />Ditar pelo teclado</Button>}
    {on && <p className="mt-2 text-sm text-soft">Toque na esfera quando terminar.</p>}

    <form onSubmit={(e) => { e.preventDefault(); send() }} className="mt-5 flex w-full items-center gap-1 rounded-full border border-line bg-white p-1.5 shadow-sm transition focus-within:border-brand">
      <IconButton label={on ? 'Parar' : 'Falar'} className="rounded-full! text-brand!" onClick={a.toggle}>{on ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}</IconButton>
      <input ref={input} id={INPUT_ID} aria-label="Mensagem para a assistente" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" enterKeyHint="send" autoComplete="off" maxLength={500} placeholder={a.keyboard ? 'Toque no microfone do teclado' : a.said || 'Digite ou dite um comando'} value={text} onChange={(e) => setText(e.target.value)} />
      {on ? <AudioLines size={22} className="mr-3 animate-pulse text-brand" /> : <IconButton type="submit" label="Enviar" className="rounded-full!" disabled={!text.trim()}><SendHorizontal size={19} /></IconButton>}
    </form>

    {a.reply?.type === 'ask' && a.reply.options && !on && <div className="mt-3 flex flex-wrap justify-center gap-2">{a.reply.options.map((o) => <Button key={o} small variant="outline" onClick={() => a.send(o)}>{o}</Button>)}</div>}
    {a.draft && <Preview draft={a.draft} />}
    {pristine && <div className="mt-5 flex flex-wrap justify-center gap-2">{EXAMPLES.map((e) => <button key={e} type="button" onClick={() => a.send(e)} className="min-h-10 rounded-full border border-line bg-white px-4 text-sm text-soft transition hover:border-sage-300 hover:text-ink">{e}</button>)}</div>}
    {!a.draft && <p className="mt-6 flex items-start gap-2 text-left text-[13px] text-soft"><Keyboard size={16} className="mt-0.5 shrink-0" />{a.keyboard ? 'Toque no microfone verde, depois no microfone do teclado do iPhone. Fale e toque em enviar. Para tentar a voz direta de novo, feche e abra o NOVA.' : voiceSupported ? 'O microfone só liga quando você toca e desliga sozinho. No iPhone, você também pode tocar no campo e ditar pelo teclado.' : 'Este navegador não reconhece voz. Toque no campo de texto e use o microfone do teclado para ditar.'}</p>}
    {!online && a.draft && <p className="mt-3 text-sm text-amber-ink">Sem internet: não é possível salvar agora.</p>}
  </div>
}

function Preview({ draft }: { draft: ActiveDraft }) {
  const a = useAssistant(), { data } = useStore(), [open, setOpen] = useState<string | null>(null), box = useRef<HTMLElement>(null)
  useEffect(() => { const t = setTimeout(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 250); return () => clearTimeout(t) }, [draft.type])
  const TITLE = { transactions: draft.type === 'transactions' && draft.items.length > 1 ? 'Lançamento de transações' : 'Lançamento de transação', goal: 'Nova meta', contribution: 'Movimentação de meta', bill: 'Conta a pagar', pay_bill: 'Pagamento de conta', pay_invoice: 'Pagamento de fatura' }[draft.type]
  const LABEL = { transactions: 'Confirmar lançamento', goal: 'Criar meta', contribution: 'Confirmar', bill: 'Salvar conta', pay_bill: 'Confirmar pagamento', pay_invoice: 'Confirmar pagamento' }[draft.type]
  const set = a.setDraft, card = (id: string | null) => data.cards.find((c) => c.id === id)?.name
  return <section ref={box} aria-label="Prévia" className="mt-5 scroll-mb-32 lg:scroll-mb-8 w-full animate-rise rounded-3xl border border-line bg-white p-4 text-left shadow-lg shadow-sage-100 sm:p-5">
    <header className="mb-3 flex min-h-9 items-center justify-between"><h2 className="text-lg font-semibold">{TITLE}</h2>{draft.type === 'transactions' && <button type="button" onClick={() => setOpen(open ? null : draft.items[0].id)} className="flex min-h-9 items-center gap-1.5 text-sm font-medium text-brand underline underline-offset-4"><Pencil size={15} />{open ? 'Fechar' : 'Editar'}</button>}</header>
    {draft.type === 'transactions' && <ul className="space-y-2.5">{draft.items.map((t) => {
      const c = data.categories.find((x) => x.id === t.category_id), ex = open === t.id || (t.payment_method === 'credito' && !t.card_id)
      return <li key={t.id} className="rounded-2xl border border-line"><div className="flex items-center"><button type="button" aria-expanded={ex} onClick={() => setOpen(ex ? null : t.id)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left"><IconBadge icon={c?.icon ?? 'tag'} size={44} /><span className="min-w-0 flex-1"><span className="block font-semibold"><span className={cx(t.kind === 'income' && 'text-brand')}>{t.description || 'Sem descrição'}</span> • {t.amount_cents ? formatMoney(t.amount_cents) : 'sem valor'}{t.installments > 1 && ` em ${t.installments}x`}</span>
        <span className="mt-0.5 block text-sm text-soft"><CalendarDays size={14} className="mr-1.5 -mt-0.5 inline" />{t.date ? dateFull(t.date) : 'sem data'} • {t.kind === 'income' ? 'Receita' : 'Despesa'} • {c?.name ?? 'Sem categoria'}{card(t.card_id) && ` • ${card(t.card_id)}`}</span></span><ChevronDown size={18} className={cx('shrink-0 text-soft transition', ex && 'rotate-180')} /></button>{draft.items.length > 1 && <IconButton label={`Remover ${t.description}`} onClick={() => set({ ...draft, items: draft.items.filter((x) => x.id !== t.id) })}><Trash2 size={17} /></IconButton>}</div>
        {ex && <div className="border-t border-line p-3"><TxFields value={t} onChange={(v) => set({ ...draft, items: draft.items.map((x) => (x.id === t.id ? v : x)) })} /></div>}</li>
    })}</ul>}
    {draft.type !== 'transactions' && <div className="grid gap-4 sm:grid-cols-2">
      {draft.type === 'goal' && <><Field label="Nome">{(p) => <input {...p} className="field" maxLength={60} value={draft.name} onChange={(e) => set({ ...draft, name: e.target.value })} />}</Field><Field label="Valor desejado">{(p) => <MoneyInput {...p} cents={draft.target_cents} onChange={(target_cents) => set({ ...draft, target_cents })} />}</Field><Field label="Prazo (opcional)">{(p) => <input {...p} type="date" className="field" value={draft.deadline ?? ''} onChange={(e) => set({ ...draft, deadline: e.target.value || null })} />}</Field></>}
      {draft.type === 'contribution' && <Field label={draft.withdraw ? 'Retirar da meta' : 'Guardar na meta'}>{(p) => <select {...p} className="field" value={draft.goal_id ?? ''} onChange={(e) => set({ ...draft, goal_id: e.target.value })}>{data.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>}
      {draft.type === 'bill' && <><Field label="Descrição">{(p) => <input {...p} className="field" maxLength={120} value={draft.description} onChange={(e) => set({ ...draft, description: e.target.value })} />}</Field><Field label="Vencimento">{(p) => <input {...p} type="date" className="field" value={draft.due_date ?? ''} onChange={(e) => set({ ...draft, due_date: e.target.value || null })} />}</Field><Field label="Categoria">{(p) => <CategorySelect {...p} kind="expense" value={draft.category_id} onChange={(category_id) => set({ ...draft, category_id })} />}</Field></>}
      {draft.type === 'pay_bill' && <p className="self-end font-semibold sm:col-span-2">{data.bills.find((b) => b.id === draft.bill_id)?.description}</p>}
      {draft.type === 'pay_invoice' && <p className="font-semibold sm:col-span-2">{card(draft.card_id)} · {monthLabel(draft.month)}</p>}
      {draft.type !== 'goal' && <Field label="Valor">{(p) => <MoneyInput {...p} cents={draft.amount_cents} onChange={(c) => set({ ...draft, amount_cents: c ?? 0 })} />}</Field>}
      {(draft.type === 'contribution' || draft.type === 'pay_bill' || draft.type === 'pay_invoice') && <Field label="Data">{(p) => <input {...p} type="date" required className="field" value={draft.date} onChange={(e) => e.target.value && set({ ...draft, date: e.target.value })} />}</Field>}
      {draft.type === 'pay_bill' && <PaymentFields method={draft.payment_method} card={draft.card_id} onChange={(payment_method, card_id) => set({ ...draft, payment_method, card_id })} />}
    </div>}
    <Button className="mt-4 w-full" busy={a.saving} onClick={() => void a.confirm()}>{!a.saving && <Check size={19} />}{a.saving ? 'Salvando…' : LABEL}</Button><Button variant="outline" className="mt-2.5 w-full" disabled={a.saving} onClick={a.reset}><X size={18} />Cancelar</Button>
  </section>
}

import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { goalStatus, invoice as calcInvoice, invoiceDates, type Invoice } from '../lib/finance'
import { dateFull, dayRelative, isValidDate, monthLabel } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { PAYMENT_LABELS, type Bill, type Card, type Category, type Goal, type Kind, type PaymentMethod, type Recurring, type Transaction } from '../lib/types'
import { saveTransactions, txProblem, type DraftWithId } from '../save'
import { useStore } from '../store'
import { CATEGORY_ICONS, GOAL_ICONS, goalIcon, IconBadge, ICONS } from './icons'
import { Button, cx, Field, FormActions, IconButton, Modal, Money, MoneyInput, Progress, Segmented, useFeedback, useSave } from './kit'

export const newId = () => crypto.randomUUID()
const submit = (f: () => void) => (e: FormEvent) => { e.preventDefault(); f() }
const useNewId = () => useState(newId)[0]

export function CategorySelect({ kind, value, onChange, ...p }: { kind: Kind; value: string | null; onChange: (v: string | null) => void; id?: string }) {
  const { data } = useStore()
  return <select {...p} className="field" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}><option value="">Sem categoria</option>{data.categories.filter((c) => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
}
export function PaymentFields({ method, card, onChange, credit = true }: { method: PaymentMethod; card: string | null; onChange: (m: PaymentMethod, card: string | null) => void; credit?: boolean }) {
  const { data } = useStore(), cards = data.cards.filter((c) => !c.archived || c.id === card)
  return <><Field label="Forma de pagamento">{(p) => <select {...p} className="field" value={method} onChange={(e) => { const m = e.target.value as PaymentMethod; onChange(m, m === 'credito' ? (cards.length === 1 ? cards[0].id : card) : null) }}>{Object.entries(PAYMENT_LABELS).filter(([k]) => credit || k !== 'credito').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}</Field>
    {method === 'credito' && <Field label="Cartão" hint={cards.length ? undefined : 'Cadastre um cartão em Planejamento → Cartões.'} error={cards.length && !card ? 'Escolha o cartão.' : null}>{(p) => <select {...p} className="field" value={card ?? ''} onChange={(e) => onChange('credito', e.target.value || null)}><option value="">Selecione</option>{cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>}</>
}

/** Campos de uma movimentação; usados no formulário e na prévia da assistente. */
export function TxFields({ value: v, onChange, editing }: { value: DraftWithId; onChange: (v: DraftWithId) => void; editing?: Transaction }) {
  const set = (p: Partial<DraftWithId>) => onChange({ ...v, ...p }), inGroup = !!editing?.installment_group
  return <div className="grid gap-4 sm:grid-cols-2">
    {!inGroup && <div className="sm:col-span-2"><Segmented label="Tipo" value={v.kind ?? 'expense'} options={[['expense', 'Despesa'], ['income', 'Receita']]} onChange={(kind) => { if (kind !== v.kind) set({ kind, category_id: null, ...(kind === 'income' ? { installments: 1, ...(v.payment_method === 'credito' ? { payment_method: 'nao_informado', card_id: null } : {}) } : {}) }) }} /></div>}
    <Field label={v.installments > 1 ? 'Valor total' : 'Valor'}>{(p) => <MoneyInput {...p} cents={v.amount_cents} onChange={(amount_cents) => set({ amount_cents })} autoFocus={!editing && v.amount_cents === null} />}</Field>
    <Field label="Data">{(p) => <input {...p} type="date" required disabled={inGroup} min="2000-01-01" max="2100-12-31" className="field" value={v.date} onChange={(e) => set({ date: e.target.value })} />}</Field>
    <div className="sm:col-span-2"><Field label="Descrição">{(p) => <input {...p} className="field" maxLength={120} required value={v.description} placeholder={v.kind === 'income' ? 'Ex.: Salário' : 'Ex.: Supermercado'} onChange={(e) => set({ description: e.target.value })} />}</Field></div>
    <Field label="Categoria">{(p) => <CategorySelect {...p} kind={v.kind ?? 'expense'} value={v.category_id} onChange={(category_id) => set({ category_id })} />}</Field>
    {!inGroup && <PaymentFields method={v.payment_method} card={v.card_id} credit={v.kind !== 'income'} onChange={(payment_method, card_id) => set({ payment_method, card_id, installments: payment_method === 'credito' ? v.installments : 1 })} />}
    {!editing && v.payment_method === 'credito' && <Field label="Parcelas" hint={v.installments > 1 && v.amount_cents ? `${v.installments}x de ${formatMoney(Math.ceil(v.amount_cents / v.installments))}${v.amount_cents % v.installments ? ' (aprox.)' : ''}` : undefined}>{(p) => <select {...p} className="field" value={v.installments} onChange={(e) => set({ installments: Number(e.target.value) })}>{Array.from({ length: 72 }, (_, i) => <option key={i} value={i + 1}>{i ? `${i + 1}x` : 'À vista'}</option>)}</select>}</Field>}
    <div className="sm:col-span-2"><Field label="Observação (opcional)">{(p) => <textarea {...p} rows={2} maxLength={500} className="field" value={v.notes} onChange={(e) => set({ notes: e.target.value })} />}</Field></div>
  </div>
}

export function TransactionModal({ tx, kind = 'expense', onClose }: { tx?: Transaction; kind?: Kind; onClose: () => void }) {
  const s = useStore(), { busy, save } = useSave(), { confirm, fail } = useFeedback()
  const [v, set] = useState<DraftWithId>(() => ({
    id: tx?.id ?? newId(), kind: tx?.kind ?? kind, description: tx?.description ?? '', amount_cents: tx?.amount_cents ?? null, date: tx?.date ?? s.today, category_id: tx?.category_id ?? null,
    payment_method: tx?.payment_method ?? 'pix', card_id: tx?.card_id ?? null, installments: 1, notes: tx?.notes ?? '',
  }))
  const [all, setAll] = useState(true), group = tx?.installment_group ?? null
  const onSave = () => {
    const p = txProblem(v); if (p) return fail(new Error(p))
    void save(async () => {
      if (!tx) return saveTransactions(s, [v])
      const common = { description: v.description.trim(), category_id: v.category_id, notes: v.notes.trim() || null }
      if (group) {
        if (all) await s.updateGroup(group, common)
        if (!all || v.amount_cents !== tx.amount_cents) await s.update('transactions', tx.id, { ...common, amount_cents: v.amount_cents! })
      } else await s.update('transactions', tx.id, { ...common, amount_cents: v.amount_cents!, date: v.date, kind: v.kind!, payment_method: v.payment_method, card_id: v.card_id })
    }, tx ? 'Movimentação atualizada.' : v.installments > 1 ? `Compra em ${v.installments}x registrada.` : 'Movimentação salva.', onClose)
  }
  const onDelete = async () => {
    const whole = !!group && all, paid = s.data.bills.some((b) => b.paid_transaction_id === tx!.id)
    if (await confirm({ title: whole ? 'Excluir compra parcelada?' : 'Excluir movimentação?', text: whole ? `Todas as ${tx!.installment_total} parcelas de “${tx!.description}” serão excluídas.` : `“${tx!.description}”, de ${formatMoney(tx!.amount_cents)}, será excluída definitivamente.${paid ? ' A conta paga por ela volta a ficar em aberto.' : ''}` }))
      void save(() => (whole ? s.remove('transactions', 'installment_group', group!) : s.remove('transactions', 'id', tx!.id)), 'Excluído.', onClose)
  }
  return <Modal title={tx ? 'Editar movimentação' : v.kind === 'income' ? 'Nova receita' : 'Nova despesa'} onClose={onClose}><form onSubmit={submit(onSave)}>
    {group && <div className="mb-4 space-y-2"><p className="text-sm text-soft">Parcela {tx!.installment_number} de {tx!.installment_total}. Compra em {dateFull(tx!.purchase_date!)}.</p><Segmented label="Aplicar a" value={all ? 'all' : 'one'} options={[['all', 'Compra inteira'], ['one', 'Só esta parcela']]} onChange={(x) => setAll(x === 'all')} />{all && <p className="text-[13px] text-soft">Descrição, categoria e observação mudam em todas as parcelas. O valor muda só nesta.</p>}</div>}
    <TxFields value={v} onChange={set} editing={tx} /><FormActions busy={busy} onCancel={onClose} onDelete={tx ? () => void onDelete() : undefined} />
  </form></Modal>
}

// ------------------------------------------------------------------- metas
/** Reduz a foto no próprio aparelho para caber no plano gratuito. */
async function shrink(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image(); img.src = url
    try { await img.decode() } catch { throw new Error('Não foi possível ler essa imagem. Tente JPG ou PNG.') }
    for (const [side, q] of [[960, 0.8], [720, 0.7], [480, 0.6]] as const) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
      const out = c.toDataURL('image/jpeg', q); if (out.length < 300_000) return out
    }
    throw new Error('A imagem é grande demais.')
  } finally { URL.revokeObjectURL(url) }
}
export function GoalModal({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { confirm, fail } = useFeedback(), file = useRef<HTMLInputElement>(null)
  const [v, set] = useState({ name: goal?.name ?? '', target: goal?.target_cents ?? null as number | null, deadline: goal?.deadline ?? '', image: goal?.image ?? null as string | null, icon: goal?.icon ?? '' })
  const icon = v.icon || goalIcon(v.name)
  const onSave = () => {
    if (!v.name.trim()) return fail(new Error('Informe o nome da meta.'))
    if (!v.target || v.target < 1) return fail(new Error('Informe o valor desejado.'))
    const row = { name: v.name.trim(), target_cents: v.target, deadline: v.deadline || null, image: v.image, icon }
    void save(() => (goal ? s.update('goals', goal.id, row) : s.insert('goals', [{ id, ...row }])), goal ? 'Meta atualizada.' : 'Meta criada.', onClose)
  }
  const onDelete = async () => { const st = goalStatus(s.data, goal!, s.today); if (await confirm({ title: 'Excluir meta?', text: `“${goal!.name}” e seu histórico de aportes serão excluídos.${st.saved ? ` Os ${formatMoney(st.saved)} guardados voltam para o saldo disponível.` : ''}` })) void save(() => s.remove('goals', 'id', goal!.id), 'Meta excluída.', onClose) }
  return <Modal title={goal ? 'Editar meta' : 'Nova meta'} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4">
    <Field label="Nome">{(p) => <input {...p} className="field" maxLength={60} required autoFocus={!goal} placeholder="Ex.: Comprar uma casa" value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} />}</Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Valor desejado">{(p) => <MoneyInput {...p} cents={v.target} onChange={(target) => set((o) => ({ ...o, target }))} />}</Field><Field label="Prazo (opcional)">{(p) => <input {...p} type="date" className="field" min="2000-01-01" max="2100-12-31" value={v.deadline} onChange={(e) => set({ ...v, deadline: e.target.value })} />}</Field></div>
    <IconPicker icons={GOAL_ICONS} value={icon} onChange={(icon) => set({ ...v, icon })} />
    <div><p className="mb-1.5 text-sm font-medium">Imagem (opcional)</p>
      {v.image ? <div className="relative"><img src={v.image} alt="" className="h-40 w-full rounded-xl object-cover" /><IconButton label="Remover imagem" className="absolute top-2 right-2 bg-white!" onClick={() => set({ ...v, image: null })}><Trash2 size={18} /></IconButton></div>
        : <button type="button" onClick={() => file.current?.click()} className="flex h-24 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sage-300 bg-sage-50 text-soft hover:text-ink"><ImagePlus size={20} />Escolher foto</button>}
      <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Imagem da meta" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) shrink(f).then((image) => set((o) => ({ ...o, image }))).catch(fail) }} /></div>
    <FormActions busy={busy} onCancel={onClose} onDelete={goal ? () => void onDelete() : undefined} />
  </form></Modal>
}
export function IconPicker({ icons, value, onChange }: { icons: string[]; value: string; onChange: (v: string) => void }) {
  return <div role="radiogroup" aria-label="Ícone"><p className="mb-1.5 text-sm font-medium">Ícone</p><div className="flex flex-wrap gap-1.5">{icons.map((k) => { const I = ICONS[k]; return <button key={k} type="button" role="radio" aria-checked={k === value} aria-label={k} onClick={() => onChange(k)} className={cx('grid size-10 place-items-center rounded-xl border transition', k === value ? 'border-brand bg-sage-100 text-brand' : 'border-line text-soft hover:bg-sage-50')}><I size={18} strokeWidth={1.8} /></button> })}</div></div>
}
export function ContributionModal({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const s = useStore(), { busy, save } = useSave(), { fail, confirm } = useFeedback(), [id, setId] = useState(newId), st = goalStatus(s.data, goal, s.today)
  const [dir, setDir] = useState<'in' | 'out'>('in'), [cents, setCents] = useState<number | null>(null), [date, setDate] = useState(s.today), [note, setNote] = useState('')
  const history = s.data.goal_contributions.filter((c) => c.goal_id === goal.id).sort((a, b) => (a.date + a.created_at < b.date + b.created_at ? 1 : -1))
  const onSave = () => {
    if (!cents) return fail(new Error('Informe um valor maior que zero.'))
    if (!isValidDate(date)) return fail(new Error('Informe a data.'))
    if (dir === 'out' && cents > st.saved) return fail(new Error(`A meta tem ${formatMoney(st.saved)}. Retire até esse valor.`))
    void save(() => s.insert('goal_contributions', [{ id, goal_id: goal.id, amount_cents: dir === 'in' ? cents : -cents, date, note: note.trim() || null }]), dir === 'in' ? 'Aporte registrado.' : 'Retirada registrada.', () => { setCents(null); setNote(''); setId(newId()) })
  }
  return <Modal title={goal.name} onClose={onClose}>
    <div className="mb-5"><p className="mb-2 flex justify-between text-sm"><span><Money cents={st.saved} className="font-semibold" /> de <Money cents={goal.target_cents} /></span><b>{st.percent}%</b></p><Progress value={st.percent} label="Progresso da meta" /></div>
    <form onSubmit={submit(onSave)} className="space-y-4"><Segmented label="Operação" value={dir} options={[['in', 'Guardar'], ['out', 'Retirar']]} onChange={setDir} />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Valor">{(p) => <MoneyInput {...p} cents={cents} onChange={setCents} autoFocus />}</Field><Field label="Data">{(p) => <input {...p} type="date" className="field" value={date} max={s.today} onChange={(e) => setDate(e.target.value)} />}</Field></div>
      <Field label="Observação (opcional)">{(p) => <input {...p} className="field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <p className="text-[13px] text-soft">Aportes saem do saldo disponível, mas não contam como despesa.</p>
      <Button type="submit" busy={busy} className="w-full">{dir === 'in' ? 'Registrar aporte' : 'Registrar retirada'}</Button></form>
    <h3 className="mt-6 mb-1 font-semibold">Histórico de aportes</h3>
    {history.length ? <ul className="divide-y divide-line">{history.map((c) => <li key={c.id} className="flex items-center gap-3 py-2 text-sm"><span className="min-w-0 flex-1"><span className="block">{dayRelative(c.date, s.today)}</span>{c.note && <span className="block truncate text-soft">{c.note}</span>}</span><Money cents={c.amount_cents} signed className={cx('font-medium', c.amount_cents < 0 && 'text-coral')} />
      <IconButton label="Excluir aporte" disabled={busy} onClick={async () => { if (st.saved - c.amount_cents < 0) return fail(new Error('Exclua antes as retiradas que dependem deste aporte.')); if (await confirm({ title: 'Excluir registro?', text: `${formatMoney(c.amount_cents)} em ${dateFull(c.date)} será excluído.` })) void save(() => s.remove('goal_contributions', 'id', c.id), 'Excluído.') }}><Trash2 size={16} /></IconButton></li>)}</ul> : <p className="py-2 text-sm text-soft">Nenhum aporte ainda.</p>}
  </Modal>
}

// ------------------------------------------------------------------ contas
export function BillModal({ bill, date, onClose }: { bill?: Bill; date?: string; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { confirm, fail } = useFeedback()
  const [v, set] = useState({ description: bill?.description ?? '', cents: bill?.amount_cents ?? null as number | null, due: bill?.due_date ?? date ?? s.today, category: bill?.category_id ?? null })
  const onSave = () => {
    if (!v.description.trim()) return fail(new Error('Informe a descrição.'))
    if (!v.cents) return fail(new Error('Informe um valor maior que zero.'))
    const row = { description: v.description.trim(), amount_cents: v.cents, due_date: v.due, category_id: v.category }
    void save(() => (bill ? s.update('bills', bill.id, row) : s.insert('bills', [{ id, ...row }])), bill ? 'Conta atualizada.' : 'Conta cadastrada.', onClose)
  }
  return <Modal title={bill ? 'Editar conta' : 'Nova conta a pagar'} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4">
    <Field label="Descrição">{(p) => <input {...p} className="field" required maxLength={120} autoFocus={!bill} placeholder="Ex.: Conta de luz" value={v.description} onChange={(e) => set({ ...v, description: e.target.value })} />}</Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Valor">{(p) => <MoneyInput {...p} cents={v.cents} onChange={(cents) => set((o) => ({ ...o, cents }))} />}</Field><Field label="Vencimento">{(p) => <input {...p} type="date" required min="2000-01-01" max="2100-12-31" className="field" value={v.due} onChange={(e) => set({ ...v, due: e.target.value })} />}</Field></div>
    <Field label="Categoria">{(p) => <CategorySelect {...p} kind="expense" value={v.category} onChange={(category) => set({ ...v, category })} />}</Field>
    {bill?.recurring_id && <p className="text-[13px] text-soft">Esta mudança vale só para este mês. Para mudar os próximos, edite a despesa recorrente.</p>}
    <FormActions busy={busy} onCancel={onClose} onDelete={bill ? async () => { if (await confirm({ title: 'Excluir conta?', text: `“${bill.description}” será excluída${bill.recurring_id ? ' somente neste mês' : ''}.` })) void save(() => s.remove('bills', 'id', bill.id), 'Conta excluída.', onClose) } : undefined} />
  </form></Modal>
}
export function PayBillModal({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { fail } = useFeedback()
  const [v, set] = useState({ cents: bill.amount_cents as number | null, date: s.today, method: 'pix' as PaymentMethod, card: null as string | null })
  const onSave = () => {
    if (!v.cents) return fail(new Error('Informe um valor maior que zero.'))
    if (v.method === 'credito' && !v.card) return fail(new Error('Escolha o cartão.'))
    void save(() => s.rpc('nova_pay_bill', { p_bill: bill.id, p_tx: id, p_amount: v.cents, p_date: v.date, p_method: v.method, p_card: v.card }, ['bills', 'transactions']), 'Pagamento registrado.', onClose)
  }
  return <Modal title={`Pagar ${bill.description}`} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2">
    <Field label="Valor pago">{(p) => <MoneyInput {...p} cents={v.cents} onChange={(cents) => set((o) => ({ ...o, cents }))} />}</Field><Field label="Data">{(p) => <input {...p} type="date" required className="field" value={v.date} onChange={(e) => set({ ...v, date: e.target.value })} />}</Field>
    <PaymentFields method={v.method} card={v.card} onChange={(method, card) => set({ ...v, method, card })} /></div>
    <p className="text-[13px] text-soft">A despesa é criada automaticamente. Não lance de novo em Transações.</p><FormActions busy={busy} onCancel={onClose} label="Confirmar pagamento" /></form></Modal>
}
export function RecurringModal({ item, onClose }: { item?: Recurring; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { confirm, fail } = useFeedback()
  const [v, set] = useState({ description: item?.description ?? '', cents: item?.amount_cents ?? null as number | null, day: String(item?.day_of_month ?? Number(s.today.slice(8))), category: item?.category_id ?? null, card: item?.card_id ?? null, end: item?.end_date ?? '' })
  const onSave = () => {
    const day = Number(v.day)
    if (!v.description.trim()) return fail(new Error('Informe a descrição.'))
    if (!v.cents) return fail(new Error('Informe um valor maior que zero.'))
    if (!Number.isInteger(day) || day < 1 || day > 31) return fail(new Error('O dia deve ficar entre 1 e 31.'))
    const start = item?.start_date ?? s.today
    if (v.end && v.end < start) return fail(new Error('O término deve ser depois do início.'))
    const row = { description: v.description.trim(), amount_cents: v.cents, day_of_month: day, category_id: v.category, card_id: v.card, end_date: v.end || null }
    void save(async () => {
      if (item) return s.update('recurring', item.id, row)
      await s.insert('recurring', [{ id, start_date: start, ...row }]); await s.rpc('nova_sync_recurring', {}, ['recurring', 'bills', 'transactions'])
    }, item ? 'Recorrência atualizada.' : 'Recorrência criada.', onClose)
  }
  const cards = s.data.cards.filter((c) => !c.archived || c.id === v.card)
  return <Modal title={item ? 'Editar recorrência' : 'Nova despesa recorrente'} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4">
    <Field label="Descrição">{(p) => <input {...p} className="field" required maxLength={120} autoFocus={!item} placeholder="Ex.: Aluguel" value={v.description} onChange={(e) => set({ ...v, description: e.target.value })} />}</Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Valor mensal">{(p) => <MoneyInput {...p} cents={v.cents} onChange={(cents) => set((o) => ({ ...o, cents }))} />}</Field><Field label="Todo dia">{(p) => <input {...p} className="field" inputMode="numeric" maxLength={2} value={v.day} onChange={(e) => set({ ...v, day: e.target.value.replace(/\D/g, '') })} />}</Field>
      <Field label="Categoria">{(p) => <CategorySelect {...p} kind="expense" value={v.category} onChange={(category) => set({ ...v, category })} />}</Field><Field label="Termina em (opcional)">{(p) => <input {...p} type="date" className="field" value={v.end} onChange={(e) => set({ ...v, end: e.target.value })} />}</Field></div>
    <Field label="Cobrança" hint={v.card ? 'No dia, a compra entra sozinha na fatura do cartão.' : 'Todo mês, uma conta a pagar aparece no planejamento.'}>{(p) => <select {...p} className="field" value={v.card ?? ''} onChange={(e) => set({ ...v, card: e.target.value || null })}><option value="">Gerar conta a pagar</option>{cards.map((c) => <option key={c.id} value={c.id}>Cartão {c.name}</option>)}</select>}</Field>
    <FormActions busy={busy} onCancel={onClose} onDelete={item ? async () => { if (await confirm({ title: 'Excluir recorrência?', text: `As próximas contas de “${item.description}” deixam de ser geradas. O histórico pago é mantido.` })) void save(() => s.remove('recurring', 'id', item.id), 'Recorrência excluída.', onClose) } : undefined} />
  </form></Modal>
}

// ----------------------------------------------------------------- cartões
export function CardModal({ card, onClose }: { card?: Card; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { confirm, fail } = useFeedback()
  const [v, set] = useState({ name: card?.name ?? '', limit: card?.limit_cents ?? null as number | null, closing: String(card?.closing_day ?? ''), due: String(card?.due_day ?? '') })
  const used = !!card && (s.data.transactions.some((t) => t.card_id === card.id) || s.data.recurring.some((r) => r.card_id === card.id) || s.data.invoice_payments.some((p) => p.card_id === card.id))
  const onSave = () => {
    const closing = Number(v.closing), due = Number(v.due), ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= 31
    if (!v.name.trim()) return fail(new Error('Informe o nome do cartão.'))
    if (!v.limit) return fail(new Error('Informe o limite.'))
    if (!ok(closing) || !ok(due)) return fail(new Error('Fechamento e vencimento devem ficar entre 1 e 31.'))
    if (closing === due) return fail(new Error('Fechamento e vencimento não podem ser no mesmo dia.'))
    const row = { name: v.name.trim(), limit_cents: v.limit, closing_day: closing, due_day: due }
    void save(() => (card ? s.update('cards', card.id, row) : s.insert('cards', [{ id, ...row }])), 'Cartão salvo.', onClose)
  }
  return <Modal title={card ? 'Editar cartão' : 'Novo cartão'} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4">
    <Field label="Nome" hint="Apenas um apelido. Nunca informe o número do cartão.">{(p) => <input {...p} className="field" required maxLength={40} autoFocus={!card} placeholder="Ex.: Nubank" value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} />}</Field>
    <Field label="Limite">{(p) => <MoneyInput {...p} cents={v.limit} onChange={(limit) => set((o) => ({ ...o, limit }))} />}</Field>
    <div className="grid grid-cols-2 gap-4">{([['closing', 'Dia do fechamento'], ['due', 'Dia do vencimento']] as const).map(([k, l]) => <Field key={k} label={l}>{(p) => <input {...p} className="field" inputMode="numeric" maxLength={2} value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value.replace(/\D/g, '') })} />}</Field>)}</div>
    {card && <p className="text-[13px] text-soft">Mudar as datas vale para compras novas. As já lançadas ficam na fatura em que entraram.</p>}
    {card && used && <Button variant="soft" className="w-full" busy={busy} onClick={() => void save(() => s.update('cards', card.id, { archived: !card.archived }), card.archived ? 'Cartão reativado.' : 'Cartão arquivado.', onClose)}>{card.archived ? 'Reativar cartão' : 'Arquivar cartão'}</Button>}
    <FormActions busy={busy} onCancel={onClose} onDelete={card && !used ? async () => { if (await confirm({ title: 'Excluir cartão?', text: `“${card.name}” será excluído.` })) void save(() => s.remove('cards', 'id', card.id), 'Cartão excluído.', onClose) } : undefined} />
  </form></Modal>
}
const STATE: Record<Invoice['state'], string> = { aberta: 'bg-sage-100 text-brand-deep', fechada: 'bg-amber-50 text-amber-ink', vencida: 'bg-coral-50 text-coral', paga: 'bg-sage-50 text-soft' }
export const InvoiceTag = ({ state }: { state: Invoice['state'] }) => <span className={cx('rounded-full px-2.5 py-0.5 text-[13px] font-medium first-letter:uppercase', STATE[state])}>{state}</span>
export function InvoiceModal({ card, month, onClose }: { card: Card; month: string; onClose: () => void }) {
  const s = useStore(), [id, setId] = useState(newId), { busy, save } = useSave(), { fail, confirm } = useFeedback(), inv = calcInvoice(s.data, card, month, s.today)
  const [cents, setCents] = useState<number | null>(inv.remaining || null), [date, setDate] = useState(s.today)
  const pays = s.data.invoice_payments.filter((p) => p.card_id === card.id && p.invoice_month === month)
  const onPay = () => {
    if (!cents) return fail(new Error('Informe um valor maior que zero.'))
    if (cents > inv.remaining) return fail(new Error(`Faltam ${formatMoney(inv.remaining)} nesta fatura. O pagamento não pode passar disso.`))
    void save(() => s.insert('invoice_payments', [{ id, card_id: card.id, invoice_month: month, amount_cents: cents, date }]), 'Pagamento da fatura registrado.', () => { setId(newId()); setCents(inv.remaining - cents || null) })
  }
  return <Modal title={`${card.name} · ${monthLabel(month)}`} onClose={onClose}>
    <div className="mb-4 rounded-2xl bg-sage-50 p-4"><div className="flex items-center justify-between"><Money cents={inv.total} className="text-2xl font-bold" /><InvoiceTag state={inv.state} /></div><p className="mt-1 text-sm text-soft">Fecha em {dateFull(invoiceDates(month, card).closing)} · vence em {dateFull(inv.due)}</p>{inv.paid > 0 && <p className="mt-1 text-sm">Pago: <Money cents={inv.paid} /> · Falta: <Money cents={inv.remaining} /></p>}</div>
    {inv.remaining > 0 && <form onSubmit={submit(onPay)} className="mb-5 space-y-3"><div className="grid grid-cols-2 gap-3"><Field label="Valor">{(p) => <MoneyInput {...p} cents={cents} onChange={setCents} />}</Field><Field label="Data">{(p) => <input {...p} type="date" required className="field" value={date} onChange={(e) => setDate(e.target.value)} />}</Field></div><Button type="submit" busy={busy} className="w-full">Registrar pagamento</Button><p className="text-[13px] text-soft">O pagamento reduz o saldo, mas não conta como despesa: as compras já foram contadas.</p></form>}
    {pays.length > 0 && <><h3 className="font-semibold">Pagamentos</h3><ul className="mb-4 divide-y divide-line">{pays.map((p) => <li key={p.id} className="flex items-center gap-2 py-1.5 text-sm"><span className="flex-1">{dateFull(p.date)}</span><Money cents={p.amount_cents} className="font-medium" /><IconButton label="Excluir pagamento" disabled={busy} onClick={async () => { if (await confirm({ title: 'Excluir pagamento?', text: `${formatMoney(p.amount_cents)} volta a ficar em aberto na fatura.` })) void save(() => s.remove('invoice_payments', 'id', p.id), 'Pagamento excluído.') }}><Trash2 size={16} /></IconButton></li>)}</ul></>}
    <h3 className="font-semibold">Compras</h3>
    {inv.items.length ? <ul className="divide-y divide-line">{[...inv.items].sort((a, b) => ((a.purchase_date ?? a.date) < (b.purchase_date ?? b.date) ? 1 : -1)).map((t) => <li key={t.id} className="flex items-center gap-3 py-2 text-sm"><IconBadge icon={s.data.categories.find((c) => c.id === t.category_id)?.icon ?? 'tag'} size={34} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.description}{t.installment_total && ` ${t.installment_number}/${t.installment_total}`}</span><span className="text-soft">{dateFull(t.purchase_date ?? t.date)}</span></span><Money cents={t.amount_cents} className="font-medium" /></li>)}</ul> : <p className="py-2 text-sm text-soft">Nenhuma compra nesta fatura.</p>}
  </Modal>
}

// -------------------------------------------------------------- categorias
export function CategoryModal({ category, onClose }: { category?: Category; onClose: () => void }) {
  const s = useStore(), id = useNewId(), { busy, save } = useSave(), { confirm, fail } = useFeedback()
  const [v, set] = useState({ name: category?.name ?? '', kind: category?.kind ?? 'expense' as Kind, icon: category?.icon ?? 'tag' })
  const n = category ? s.data.transactions.filter((t) => t.category_id === category.id).length : 0
  const onSave = () => { if (!v.name.trim()) return fail(new Error('Informe o nome.')); void save(() => (category ? s.update('categories', category.id, { name: v.name.trim(), icon: v.icon }) : s.insert('categories', [{ id, name: v.name.trim(), kind: v.kind, icon: v.icon }])), 'Categoria salva.', onClose) }
  return <Modal title={category ? 'Editar categoria' : 'Nova categoria'} onClose={onClose}><form onSubmit={submit(onSave)} className="space-y-4">
    {!category && <Segmented label="Tipo" value={v.kind} options={[['expense', 'Despesa'], ['income', 'Receita']]} onChange={(kind) => set({ ...v, kind })} />}
    <Field label="Nome">{(p) => <input {...p} className="field" required maxLength={40} autoFocus value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} />}</Field><IconPicker icons={CATEGORY_ICONS} value={v.icon} onChange={(icon) => set({ ...v, icon })} />
    <FormActions busy={busy} onCancel={onClose} onDelete={category ? async () => { if (await confirm({ title: 'Excluir categoria?', text: n ? `${n} ${n === 1 ? 'movimentação ficará' : 'movimentações ficarão'} sem categoria. Nada será apagado.` : `“${category.name}” será excluída.` })) void save(() => s.remove('categories', 'id', category.id), 'Categoria excluída.', onClose) } : undefined} />
  </form></Modal>
}

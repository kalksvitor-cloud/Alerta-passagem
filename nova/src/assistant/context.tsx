import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { goalIcon } from '../ui/icons'
import { newId } from '../ui/forms'
import { messageOf } from '../ui/kit'
import type { OrbState } from '../ui/Orb'
import { formatMoney } from '../lib/money'
import { saveTransactions, type DraftWithId } from '../save'
import { usePrefs, useStore } from '../store'
import { interpret, isCancel, isConfirm, type Draft, type Pending, type Reply } from './engine'
import { useVoice } from './voice'

export const INPUT_ID = 'nova-mensagem'
export type ActiveDraft = Exclude<Draft, { type: 'transactions' }> | { type: 'transactions'; items: DraftWithId[] }
interface Assistant {
  state: OrbState; level: { current: number }; starting: boolean; keyboard: boolean; interim: string; said: string; reply: Reply | null; error: string | null; draft: ActiveDraft | null; saving: boolean
  setDraft: (d: ActiveDraft) => void; send: (t: string) => void; toggle: () => void; confirm: () => Promise<void>; reset: () => void; leave: () => void; fromSiri: (t: string) => void
}
const Ctx = createContext<Assistant>(null!)
export const useAssistant = () => useContext(Ctx)

export function AssistantProvider({ children }: { children: ReactNode }) {
  const store = useStore(), prefs = usePrefs(), ref = useRef({ store, prefs }); ref.current = { store, prefs }
  const [said, setSaid] = useState(''), [reply, setReply] = useState<Reply | null>(null), [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<ActiveDraft | null>(null), [thinking, setThinking] = useState(false), [saving, setSaving] = useState(false)
  const pending = useRef<Pending | null>(null), draftId = useRef(''), now = useRef(draft); now.current = draft
  const lock = useRef(false)

  const voice = useVoice({ onFinal: (t) => handle(t), onError: (m) => { setThinking(false); setError(m) } })
  const say = (r: Reply) => { setReply(r); if (ref.current.prefs.voice) voice.speak(r.text) }
  const clear = () => { setDraft(null); pending.current = null }
  const done = (text: string) => { clear(); say({ type: 'answer', text }) }

  const confirm = useCallback(async () => {
    const d = now.current, s = ref.current.store; if (!d || lock.current) return
    lock.current = true; setSaving(true); setError(null)
    try {
      switch (d.type) {
        case 'transactions': {
          const items = [...d.items]
          await saveTransactions(s, items)
          return done(items.length > 1 ? `${items.length} lançamentos salvos.` : `${items[0].kind === 'income' ? 'Receita' : 'Despesa'} de ${formatMoney(items[0].amount_cents!)} salva.`)
        }
        case 'goal':
          if (!d.name.trim() || !d.target_cents) throw new Error('Informe o nome e o valor da meta.')
          await s.insert('goals', [{ id: draftId.current, name: d.name.trim(), target_cents: d.target_cents, deadline: d.deadline, icon: goalIcon(d.name) }]); return done(`Meta ${d.name} criada.`)
        case 'contribution': {
          if (!d.goal_id || !d.amount_cents) throw new Error('Informe a meta e o valor.')
          await s.insert('goal_contributions', [{ id: draftId.current, goal_id: d.goal_id, amount_cents: d.withdraw ? -d.amount_cents : d.amount_cents, date: d.date }])
          return done(`${formatMoney(d.amount_cents)} ${d.withdraw ? 'retirados da' : 'guardados na'} meta ${s.data.goals.find((g) => g.id === d.goal_id)?.name}.`)
        }
        case 'bill':
          if (!d.description.trim() || !d.amount_cents || !d.due_date) throw new Error('Informe descrição, valor e vencimento.')
          await s.insert('bills', [{ id: draftId.current, description: d.description.trim(), amount_cents: d.amount_cents, due_date: d.due_date, category_id: d.category_id }]); return done(`Conta ${d.description} cadastrada.`)
        case 'pay_bill':
          if (!d.amount_cents) throw new Error('Informe o valor.')
          if (d.payment_method === 'credito' && !d.card_id) throw new Error('Escolha o cartão de crédito.')
          await s.rpc('nova_pay_bill', { p_bill: d.bill_id, p_tx: draftId.current, p_amount: d.amount_cents, p_date: d.date, p_method: d.payment_method, p_card: d.card_id }, ['bills', 'transactions']); return done('Pagamento registrado.')
        case 'pay_invoice':
          if (!d.amount_cents) throw new Error('Informe o valor.')
          await s.insert('invoice_payments', [{ id: draftId.current, card_id: d.card_id, invoice_month: d.month, amount_cents: d.amount_cents, date: d.date }]); return done('Pagamento da fatura registrado.')
      }
    } catch (e) { setError(messageOf(e)) } finally { lock.current = false; setSaving(false) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handle(text: string) {
    if (lock.current) return
    setSaid(text); setError(null)
    if (now.current && isConfirm(text)) return void confirm()
    if ((now.current || pending.current) && isCancel(text)) return done('Tudo bem, nada foi salvo.')
    setThinking(true)
    // Pequena pausa para o estado "Processando" ser percebido; a interpretação em si é instantânea e local.
    setTimeout(() => {
      setThinking(false)
      const r = interpret(text, ref.current.store.data, ref.current.store.today, pending.current)
      pending.current = r.type === 'ask' ? r.pending : null
      if (r.type === 'preview') { draftId.current = newId(); setDraft(r.draft.type === 'transactions' ? { type: 'transactions', items: r.draft.items.map((i) => ({ ...i, id: newId() })) } : r.draft) }
      else setDraft(null)
      say(r)
    }, 450)
  }
  const state: OrbState = voice.listening ? 'listening' : voice.starting || thinking || saving ? 'processing' : voice.speaking ? 'speaking' : 'idle'
  const value: Assistant = {
    state, level: voice.level, starting: voice.starting, keyboard: voice.keyboard, interim: voice.interim, said, reply, error, draft, saving, setDraft, confirm,
    send: (t) => { voice.cancel(); voice.hush(); handle(t) },
    toggle: () => { if (voice.keyboard) { setError(null); document.getElementById(INPUT_ID)?.focus() } else if (voice.starting) voice.cancel(); else if (voice.listening) voice.stop(); else { setError(null); voice.listen() } },
    reset: () => { voice.hush(); clear(); setReply(null); setSaid(''); setError(null) },
    // Começa do zero: um texto vindo de link só abre uma prévia, nunca confirma algo que já estava na tela.
    fromSiri: (t) => { voice.cancel(); voice.hush(); clear(); setReply(null); setTimeout(() => handle(t), 100) },
    leave: () => { voice.cancel(); voice.hush() },
  }
  return <Ctx.Provider value={useMemo(() => value, [state, voice.keyboard, voice.starting, voice.interim, said, reply, error, draft, saving])}>{children}</Ctx.Provider>
}

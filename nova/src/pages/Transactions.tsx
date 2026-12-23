import { Download, Plus, Search, SearchX, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { download, transactionsCsv } from '../lib/backup'
import { isValidDate, monthLabel } from '../lib/dates'
import { inPeriod, totals } from '../lib/finance'
import { fold } from '../lib/text'
import { PAYMENT_LABELS, type Transaction } from '../lib/types'
import { useStore } from '../store'
import { TransactionModal } from '../ui/forms'
import { Button, Empty, IconButton, Money, PageHeader, Panel, PeriodFilter, usePeriod } from '../ui/kit'
import { TxRow } from '../ui/TxRow'

export default function Transactions() {
  const { data, today } = useStore(), [q, setQ] = useSearchParams(), f = usePeriod('month', today), [modal, setModal] = useState<Transaction | 'new' | null>(null)
  const [text, setText] = useState(''), [kind, setKind] = useState(q.get('tipo') ?? ''), [cat, setCat] = useState(q.get('categoria') ?? ''), [pay, setPay] = useState(''), [show, setShow] = useState(100)
  useEffect(() => { const from = q.get('de'), to = q.get('ate'); if (from && to && isValidDate(from) && isValidDate(to)) { f.setCustom({ from, to }); f.setKey('custom') } if (q.size) setQ({}, { replace: true }) }, [])
  const base = useMemo(() => {
    const term = fold(text.trim())
    return data.transactions.filter((t) => inPeriod(t.date, f.period) && (!kind || t.kind === kind) && (!cat || (cat === 'nenhuma' ? !t.category_id : t.category_id === cat)) && (!pay || t.payment_method === pay || t.card_id === pay) && (!term || fold(`${t.description} ${t.notes ?? ''}`).includes(term)))
      .sort((a, b) => (a.date + a.created_at < b.date + b.created_at ? 1 : -1))
  }, [data.transactions, f.period, text, kind, cat, pay])
  useEffect(() => setShow(100), [base])
  const t = totals(base, f.period), filtered = !!(text || kind || cat || pay), months = [...new Set(base.slice(0, show).map((x) => x.date.slice(0, 7)))]
  const sel = 'field h-9! w-auto! max-w-56 rounded-lg! text-sm!'
  return <>
    <PageHeader title="Transações" subtitle="Consulte, filtre e edite suas movimentações." action={<Button onClick={() => setModal('new')}><Plus size={18} />Adicionar</Button>} />
    <div className="mb-4 space-y-2"><div className="relative"><Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-soft" /><input type="search" aria-label="Pesquisar" className="field pl-10.5" placeholder="Pesquisar por descrição ou observação" value={text} onChange={(e) => setText(e.target.value)} /></div>
      <div className="flex flex-wrap items-center gap-2"><PeriodFilter s={f} />
        <select aria-label="Tipo" className={sel} value={kind} onChange={(e) => { setKind(e.target.value); setCat('') }}><option value="">Todos os tipos</option><option value="expense">Despesas</option><option value="income">Receitas</option></select>
        <select aria-label="Categoria" className={sel} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{data.categories.filter((c) => !kind || c.kind === kind).sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="nenhuma">Sem categoria</option></select>
        <select aria-label="Pagamento" className={sel} value={pay} onChange={(e) => setPay(e.target.value)}><option value="">Todos os pagamentos</option>{Object.entries(PAYMENT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}{data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        {filtered && <Button small variant="ghost" onClick={() => { setText(''); setKind(''); setCat(''); setPay('') }}><X size={16} />Limpar</Button>}</div></div>
    <Panel><div className="mb-2 flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line pb-3 text-sm"><span className="text-soft">{base.length} {base.length === 1 ? 'lançamento' : 'lançamentos'}</span><span>Receitas <Money cents={t.income} className="font-semibold text-brand" /></span><span>Despesas <Money cents={t.expense} className="font-semibold" /></span><IconButton label="Exportar CSV" className="ml-auto" disabled={!base.length} onClick={() => download(`nova-transacoes-${today}.csv`, transactionsCsv(data, base), 'text/csv;charset=utf-8')}><Download size={18} /></IconButton></div>
      {base.length ? months.map((m) => <section key={m}>{months.length > 1 && <h2 className="pt-3 pb-1 text-sm font-semibold text-soft first-letter:uppercase">{monthLabel(m + '-01')}</h2>}{base.slice(0, show).filter((x) => x.date.startsWith(m)).map((x) => <TxRow key={x.id} tx={x} detail onClick={() => setModal(x)} />)}</section>)
        : <Empty icon={<SearchX size={22} />} title={filtered ? 'Nenhum resultado' : 'Nenhuma movimentação no período'} text={filtered ? 'Mude os filtros ou o período.' : 'Adicione uma receita ou despesa.'} />}
      {base.length > show && <Button variant="outline" className="mt-3 w-full" onClick={() => setShow(show + 200)}>Mostrar mais</Button>}</Panel>
    {modal && <TransactionModal tx={modal === 'new' ? undefined : modal} onClose={() => setModal(null)} />}
  </>
}

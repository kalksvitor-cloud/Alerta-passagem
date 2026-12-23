import { CalendarDays, Pencil, PiggyBank, Plus, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { monthShort } from '../lib/dates'
import { goalStatus } from '../lib/finance'
import type { Goal } from '../lib/types'
import { useStore } from '../store'
import { ContributionModal, GoalModal } from '../ui/forms'
import { ICONS } from '../ui/icons'
import { Button, Empty, IconButton, Money, PageHeader, Panel, Progress } from '../ui/kit'

export default function Goals() {
  const { data, today } = useStore(), [q, setQ] = useSearchParams(), [edit, setEdit] = useState<Goal | 'new' | null>(null), [open, setOpen] = useState<string | null>(null)
  useEffect(() => { if (q.get('nova')) setEdit('new'); if (q.get('meta')) setOpen(q.get('meta')); if (q.size) setQ({}, { replace: true }) }, [])
  const current = data.goals.find((g) => g.id === open)
  return <>
    <PageHeader title="Metas" subtitle="Acompanhe seus objetivos e conquistas financeiras." action={<Button onClick={() => setEdit('new')}><Plus size={18} />Nova meta</Button>} />
    {data.goals.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.goals.map((g) => {
      const s = goalStatus(data, g, today), I = ICONS[g.icon] ?? Target
      return <article key={g.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-lg hover:shadow-sage-100">
        <button type="button" onClick={() => setOpen(g.id)} aria-label={`Abrir ${g.name}`} className="block h-40 w-full overflow-hidden">{g.image ? <img src={g.image} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center bg-linear-to-br from-sage-50 to-sage-200 text-brand"><I size={52} strokeWidth={1.2} /></span>}</button>
        <div className="flex flex-1 flex-col p-4"><h2 className="mb-3 flex items-center gap-2.5 text-lg font-semibold"><I size={21} strokeWidth={1.8} className="shrink-0 text-brand" /><span className="truncate">{g.name}</span></h2>
          <p className="mb-2 flex items-baseline justify-between gap-2 text-sm"><span><Money cents={s.saved} className="font-semibold" /> <span className="text-soft">de <Money cents={g.target_cents} /></span></span><b>{s.percent}%</b></p><Progress value={s.percent} label={`Progresso de ${g.name}`} />
          <p className="mt-3 text-sm text-soft">{s.done ? <span className="font-medium text-brand">Meta alcançada!</span> : <>Faltam <Money cents={s.remaining} className="font-medium text-ink" />{s.late ? <span className="text-coral"> · prazo vencido</span> : s.perMonth !== null && <><br />Guarde <Money cents={s.perMonth} className="font-medium text-ink" /> por mês</>}</>}</p>
          <div className="mt-auto flex items-center gap-1 pt-4"><span className="mr-auto flex items-center gap-2 text-sm"><CalendarDays size={17} className="text-soft" />{g.deadline ? monthShort(g.deadline) : 'Prazo contínuo'}</span><IconButton label={`Editar ${g.name}`} onClick={() => setEdit(g)}><Pencil size={17} /></IconButton><Button small variant="soft" onClick={() => setOpen(g.id)}><PiggyBank size={17} />Aportar</Button></div></div>
      </article>
    })}</div> : <Panel><Empty icon={<Target size={24} />} title="Qual é o seu próximo sonho?" text="Uma casa, um carro, uma viagem ou sua reserva de emergência. Crie a meta e o NOVA calcula quanto guardar por mês." action={<Button onClick={() => setEdit('new')}>Criar primeira meta</Button>} /></Panel>}
    {edit && <GoalModal goal={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}{current && !edit && <ContributionModal goal={current} onClose={() => setOpen(null)} />}
  </>
}

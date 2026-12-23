import { dayRelative } from '../lib/dates'
import { PAYMENT_LABELS, type Transaction } from '../lib/types'
import { useStore } from '../store'
import { IconBadge } from './icons'
import { cx, Money } from './kit'
export function TxRow({ tx, onClick, detail }: { tx: Transaction; onClick: () => void; detail?: boolean }) {
  const { data, today } = useStore(), c = data.categories.find((x) => x.id === tx.category_id), card = data.cards.find((x) => x.id === tx.card_id)
  return <button type="button" onClick={onClick} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-sage-50">
    <IconBadge icon={c?.icon ?? 'tag'} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{tx.description}{tx.installment_total && <span className="ml-1.5 text-sm font-normal text-soft">{tx.installment_number}/{tx.installment_total}</span>}</span>
      <span className="block truncate text-sm text-soft">{c?.name ?? 'Sem categoria'} • {dayRelative(tx.date, today)}{detail && tx.payment_method !== 'nao_informado' && ` • ${card?.name ?? PAYMENT_LABELS[tx.payment_method]}`}</span></span>
    <Money cents={tx.amount_cents} signed={tx.kind === 'income'} className={cx('font-semibold tabular-nums', tx.kind === 'income' && 'text-brand')} />
  </button>
}

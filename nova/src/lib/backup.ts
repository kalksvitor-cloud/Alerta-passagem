import { z } from 'zod'
import { isValidDate } from './dates'
import { MAX_CENTS } from './money'
import { PAYMENT_LABELS, type Data, type Transaction } from './types'

const uuid = z.guid(), date = z.string().refine(isValidDate), month = date.refine((s) => s.endsWith('-01'))
const cents = z.number().int().min(1).max(MAX_CENTS), str = (n: number) => z.string().trim().min(1).max(n), day = z.number().int().min(1).max(31)
const ts = z.string().refine((s) => !Number.isNaN(Date.parse(s))), rec = { recurring_id: uuid.nullable(), recurring_month: month.nullable() }
const schema = z.object({
  app: z.literal('NOVA'), version: z.literal(1), exported_at: z.string(),
  profile: z.object({ name: z.string().max(60), opening_balance_cents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS), monthly_budget_cents: cents.nullable() }),
  categories: z.array(z.object({ id: uuid, name: str(40), kind: z.enum(['expense', 'income']), icon: z.string().max(30), monthly_limit_cents: cents.nullable(), created_at: ts })),
  cards: z.array(z.object({ id: uuid, name: str(40), limit_cents: cents, closing_day: day, due_day: day, archived: z.boolean(), created_at: ts })),
  recurring: z.array(z.object({ id: uuid, description: str(120), amount_cents: cents, category_id: uuid.nullable(), card_id: uuid.nullable(), day_of_month: day, start_date: date, end_date: date.nullable(), active: z.boolean(), generated_until: date.nullable(), created_at: ts })),
  transactions: z.array(z.object({
    id: uuid, description: str(120), amount_cents: cents, date, kind: z.enum(['expense', 'income']), category_id: uuid.nullable(),
    payment_method: z.enum(Object.keys(PAYMENT_LABELS) as [keyof typeof PAYMENT_LABELS]), notes: z.string().max(500).nullable(), card_id: uuid.nullable(),
    purchase_date: date.nullable(), invoice_month: month.nullable(), installment_group: uuid.nullable(), installment_number: z.number().int().nullable(), installment_total: z.number().int().nullable(), ...rec, created_at: ts,
  })),
  invoice_payments: z.array(z.object({ id: uuid, card_id: uuid, invoice_month: month, amount_cents: cents, date, created_at: ts })),
  bills: z.array(z.object({ id: uuid, description: str(120), amount_cents: cents, due_date: date, category_id: uuid.nullable(), paid_transaction_id: uuid.nullable(), ...rec, created_at: ts })),
  goals: z.array(z.object({ id: uuid, name: str(60), icon: z.string().max(30), image: z.string().max(400_000).regex(/^data:image\/(jpeg|png|webp);base64,/).nullable(), target_cents: cents, deadline: date.nullable(), created_at: ts })),
  goal_contributions: z.array(z.object({ id: uuid, goal_id: uuid, amount_cents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS).refine((n) => n !== 0), date, note: z.string().max(200).nullable(), created_at: ts })),
})
export type Backup = z.infer<typeof schema>

/** z.object descarta campos extras (user_id), então o arquivo não carrega identificadores da conta. */
export const exportBackup = (d: Data): string => JSON.stringify(schema.parse({ app: 'NOVA', version: 1, exported_at: new Date().toISOString(), ...d }), null, 1)

export function parseBackup(text: string): Backup {
  let json: unknown
  try { json = JSON.parse(text) } catch { throw new Error('O arquivo não é um JSON válido.') }
  const r = schema.safeParse(json)
  if (!r.success) throw new Error((json as { app?: string })?.app === 'NOVA' ? `Backup corrompido em “${r.error.issues[0].path.join('.')}”.` : 'Este arquivo não é um backup do NOVA.')
  return r.data
}

const cell = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
/** CSV no padrão brasileiro (ponto e vírgula, vírgula decimal), abre direto no Excel e no Numbers. */
export function transactionsCsv(d: Data, txs: Transaction[]): string {
  const rows = [...txs].sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => [
    t.date, cell(t.description), t.kind === 'income' ? 'Receita' : 'Despesa', cell(d.categories.find((c) => c.id === t.category_id)?.name ?? 'Sem categoria'),
    `${t.kind === 'expense' ? '-' : ''}${Math.floor(t.amount_cents / 100)},${String(t.amount_cents % 100).padStart(2, '0')}`, PAYMENT_LABELS[t.payment_method],
    cell(d.cards.find((c) => c.id === t.card_id)?.name ?? ''), t.installment_total ? `${t.installment_number}/${t.installment_total}` : '', cell(t.notes ?? ''),
  ].join(';'))
  return '\ufeff' + ['Data;Descrição;Tipo;Categoria;Valor;Forma de pagamento;Cartão;Parcela;Observação', ...rows].join('\r\n')
}
export function download(name: string, content: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}

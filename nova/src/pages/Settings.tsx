import { Copy, Download, FileJson, FileSpreadsheet, LogOut, Plus, Share, Upload } from 'lucide-react'
import { ios } from '../assistant/voice'
import { useRef, useState } from 'react'
import { download, exportBackup, parseBackup, transactionsCsv } from '../lib/backup'
import { toAppError } from '../lib/errors'
import { balanceAt } from '../lib/finance'
import { passwordProblem } from '../lib/key'
import { SIRI_PATH } from '../lib/siri'
import { supabase } from '../lib/supabase'
import type { Category } from '../lib/types'
import { useAuth, usePrefs, useStore } from '../store'
import { CategoryModal } from '../ui/forms'
import { ICONS } from '../ui/icons'
import { Button, Field, MoneyInput, PageHeader, Panel, Switch, useFeedback, useSave } from '../ui/kit'
import { Tag } from 'lucide-react'


export default function SettingsPage() {
  const s = useStore(), { data, today } = s, { email, signOut } = useAuth(), prefs = usePrefs(), { ok, fail, confirm } = useFeedback(), profile = useSave(), pass = useSave(), backup = useSave(), file = useRef<HTMLInputElement>(null)
  const now = balanceAt(data, today), [name, setName] = useState(data.profile.name), [bal, setBal] = useState<number | null>(now), [touched, setTouched] = useState(false), [cat, setCat] = useState<Category | 'new' | null>(null), [pw, setPw] = useState({ old: '', next: '' })
  const saveProfile = () => {
    if (touched && bal === null) return fail(new Error('Informe um saldo válido.'))
    void profile.save(() => s.saveProfile({ name: name.trim(), ...(touched ? { opening_balance_cents: data.profile.opening_balance_cents + bal! - now } : {}) }), 'Dados salvos.', () => setTouched(false))
  }
  const changePw = () => { const p = passwordProblem(pw.next); if (p) return fail(new Error(p)); void pass.save(async () => {
    const a = await supabase.auth.signInWithPassword({ email, password: pw.old }); if (a.error) throw a.error.message.includes('credentials') ? new Error('A senha atual está incorreta.') : toAppError(a.error)
    const b = await supabase.auth.updateUser({ password: pw.next }); if (b.error) throw toAppError(b.error)
  }, 'Senha alterada.', () => setPw({ old: '', next: '' })) }
  const restore = async (f: File) => {
    try {
      const b = parseBackup(await f.text())
      if (!(await confirm({ title: 'Restaurar backup?', text: `Todos os dados atuais serão substituídos por este backup de ${new Date(b.exported_at).toLocaleString('pt-BR')}, com ${b.transactions.length} transações e ${b.goals.length} metas. Exporte os dados atuais antes, se quiser guardá-los.`, action: 'Substituir tudo' }))) return
      await backup.save(async () => { await s.rpc('nova_import_backup', { p_data: b }); await s.reload() }, 'Backup restaurado.')
    } catch (e) { fail(e) }
  }
  const siriUrl = location.origin + SIRI_PATH
  const standalone = matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone
  return <><PageHeader title="Configurações" /><div className="grid items-start gap-4 lg:grid-cols-2">
    <Panel title="Seus dados"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveProfile() }}><Field label="Como quer ser chamado?">{(p) => <input {...p} className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="Saldo disponível hoje" hint="Some o que você tem hoje em conta e em dinheiro. O NOVA ajusta o ponto de partida sem criar movimentações.">{(p) => <MoneyInput {...p} allowNegative cents={touched ? bal : now} onChange={(c) => { setBal(c); setTouched(true) }} />}</Field><Button type="submit" busy={profile.busy}>Salvar</Button></form></Panel>
    <Panel title="Preferências">{ios ? <p className="py-2 text-sm text-soft">Respostas em voz alta ficam desligadas no iPhone, porque travam o microfone.</p> : <Switch checked={prefs.voice} onChange={(voice) => prefs.set({ voice })} label="Respostas em voz alta" hint="A assistente fala as respostas." />}<Switch checked={prefs.hidden} onChange={(hidden) => prefs.set({ hidden })} label="Ocultar valores" hint="Esconde os números nas telas. A assistente ainda responde o que você perguntar." /></Panel>
    <Panel title="Lançar pela Siri"><ol className="mb-3 list-decimal space-y-1.5 pl-5 text-sm text-soft"><li>No app Atalhos, crie um atalho chamado <b>Gasto no Nova</b>.</li><li>Adicione <b>Ditar Texto</b>.</li><li>Adicione <b>Codificar URL</b>.</li><li>Adicione <b>Texto</b>, cole o endereço abaixo e, logo depois dele, insira o resultado do passo 3.</li><li>Adicione <b>Abrir URLs</b>.</li></ol>
      <p className="mb-3 rounded-xl bg-sage-50 p-3 text-sm break-all select-all">{siriUrl}</p><Button variant="outline" onClick={() => { navigator.clipboard?.writeText(siriUrl).then(() => ok('Endereço copiado.'), () => fail(new Error('Não foi possível copiar. Selecione o endereço e copie.'))) }}><Copy size={18} />Copiar endereço</Button></Panel>
    <Panel title="Categorias" action={<Button small variant="soft" onClick={() => setCat('new')}><Plus size={16} />Nova</Button>}>{(['expense', 'income'] as const).map((k) => <div key={k} className="mb-3"><h3 className="mb-2 text-sm text-soft">{k === 'expense' ? 'Despesas' : 'Receitas'}</h3><div className="flex flex-wrap gap-2">{data.categories.filter((c) => c.kind === k).sort((a, b) => a.name.localeCompare(b.name)).map((c) => { const I = ICONS[c.icon] ?? Tag; return <button key={c.id} type="button" onClick={() => setCat(c)} className="flex min-h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm transition hover:bg-sage-50"><I size={16} className="text-brand" strokeWidth={1.8} />{c.name}</button> })}</div></div>)}</Panel>
    <Panel title="Backup"><p className="mb-3 text-sm text-soft">O plano gratuito do Supabase não guarda backups. Exporte o JSON de vez em quando.</p><div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" onClick={() => { try { download(`nova-backup-${today}.json`, exportBackup(data), 'application/json') } catch { fail(new Error('Não foi possível gerar o backup.')) } }}><FileJson size={18} />Exportar JSON</Button><Button variant="outline" onClick={() => download(`nova-transacoes-${today}.csv`, transactionsCsv(data, data.transactions), 'text/csv;charset=utf-8')}><FileSpreadsheet size={18} />Exportar CSV</Button><Button variant="soft" busy={backup.busy} className="sm:col-span-2" onClick={() => file.current?.click()}><Upload size={18} />Importar backup JSON</Button></div><input ref={file} type="file" accept="application/json,.json" aria-label="Arquivo de backup" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f) }} /></Panel>
    <Panel title="Segurança"><p className="mb-4 text-sm text-soft">Conectado como {email}</p><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); changePw() }}><input type="text" autoComplete="username" value={email} readOnly hidden /><Field label="Senha atual">{(p) => <input {...p} type="password" autoComplete="current-password" required className="field" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} />}</Field><Field label="Nova senha">{(p) => <input {...p} type="password" autoComplete="new-password" required className="field" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />}</Field><div className="flex gap-2"><Button type="submit" variant="outline" busy={pass.busy}>Alterar senha</Button><Button variant="ghost" onClick={() => void signOut()}><LogOut size={18} />Sair</Button></div></form></Panel>
    <Panel title="Privacidade e instalação"><ul className="space-y-3 text-sm"><li>Os comandos são interpretados neste aparelho, sem inteligência artificial externa.</li><li>O áudio do microfone é transcrito pelo serviço de voz do seu navegador (Google no Chrome, Apple no Safari). Para não usar esse serviço, digite os comandos.</li>{standalone ? <li className="flex gap-2"><Download size={18} className="shrink-0 text-brand" />O NOVA já está instalado neste aparelho.</li> : <li className="flex gap-2"><Share size={18} className="shrink-0 text-brand" /><span>No iPhone: abra no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</span></li>}</ul></Panel>
  </div>{cat && <CategoryModal category={cat === 'new' ? undefined : cat} onClose={() => setCat(null)} />}</>
}

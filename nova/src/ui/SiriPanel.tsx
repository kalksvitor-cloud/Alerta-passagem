import { Copy, KeyRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppError, toAppError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { Button, Panel, useFeedback, useSave } from './kit'

const recipe = (key: string, typed: boolean) => {
  const [name, ask, said] = typed ? ['Escrever gasto', 'Solicitar Entrada do tipo Texto, com a pergunta: Qual foi o gasto?', 'Entrada Fornecida'] : ['Anotar gasto', 'Ditar Texto, em português do Brasil.', 'Texto Ditado']
  return `Renomeie o atalho para ${name}. O atalho deve ter exatamente estas três ações, nesta ordem, e nenhuma outra:
1. ${ask}
2. Obter Conteúdo do URL ${location.origin}/api/siri com o método POST e corpo da solicitação JSON com dois campos de texto: o campo chave com o valor ${key} e o campo texto com a variável ${said}.
3. Mostrar Resultado com o Conteúdo do URL.
Remova qualquer outra ação, como Codificar URL, Texto e Abrir URL.`
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const setKey = async (hash: string | null) => {
  const { error } = await supabase.rpc('nova_siri_set', { p_hash: hash })
  if (error) throw error.code === 'PGRST202' ? new AppError('Falta executar o código SQL da Siri no Supabase.') : toAppError(error)
}

export function SiriPanel() {
  const { ok, fail, confirm } = useFeedback(), save = useSave(), [active, setActive] = useState(false), [key, setK] = useState<string | null>(null)
  useEffect(() => { void supabase.rpc('nova_siri_active').then(({ data }) => setActive(data === true)) }, [])
  const create = async () => {
    if (active && !(await confirm({ title: 'Gerar outra chave?', text: 'Os atalhos atuais param de funcionar até você colar os textos novos neles.', action: 'Gerar outra' }))) return
    const k = hex(crypto.getRandomValues(new Uint8Array(24)))
    void save.save(async () => { await setKey(hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k))))); setK(k); setActive(true) }, 'Chave criada.')
  }
  const off = async () => {
    if (await confirm({ title: 'Desligar os atalhos?', text: 'Eles deixam de anotar. Seus lançamentos continuam salvos.', action: 'Desligar' })) void save.save(async () => { await setKey(null); setK(null); setActive(false) }, 'Atalhos desligados.')
  }
  return <Panel title="Anotar sem abrir o app">
    <p className="mb-3 text-sm text-soft">Fale ou escreva o gasto num atalho do iPhone e ele é salvo na hora. Depois é só conferir em Transações.</p>
    {key && <><p className="mb-3 text-sm">Para cada atalho: copie o texto, abra o atalho no app Atalhos, cole em “Descreva uma alteração” e toque no ▶ para testar.</p>
      {[false, true].map((typed) => <section key={String(typed)} className="mb-4"><h3 className="mb-2 font-semibold">{typed ? 'Escrever gasto (digitando)' : 'Anotar gasto (falando)'}</h3>
        <p data-testid={typed ? 'siri-texto' : 'siri-voz'} className="mb-2 max-h-36 overflow-y-auto rounded-xl bg-sage-50 p-3 text-[13px] break-words whitespace-pre-wrap select-all">{recipe(key, typed)}</p>
        <Button variant="soft" className="w-full" onClick={() => { void navigator.clipboard?.writeText(recipe(key, typed)).then(() => ok('Texto copiado.'), () => fail(new Error('Não foi possível copiar. Selecione o texto e copie.'))) }}><Copy size={18} />{typed ? 'Copiar o de escrever' : 'Copiar o de falar'}</Button></section>)}
      <p className="mb-3 text-[13px] text-soft">A chave aparece só agora. Copie os dois textos antes de sair e não compartilhe os atalhos: quem tiver a chave pode anotar lançamentos e ver os nomes das suas categorias, cartões e contas em aberto. Saldo e transações ela não mostra.</p></>}
    <div className="flex flex-wrap gap-2"><Button variant={key ? 'outline' : 'primary'} busy={save.busy} onClick={() => void create()}><KeyRound size={18} />{active ? 'Gerar outra chave' : 'Ativar atalhos'}</Button>{active && <Button variant="ghost" disabled={save.busy} onClick={() => void off()}>Desligar</Button>}</div>
  </Panel>
}

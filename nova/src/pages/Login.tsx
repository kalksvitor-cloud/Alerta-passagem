import { useState, type ReactNode } from 'react'
import { toAppError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { useAuth, useStore } from '../store'
import { Button, Field, Modal, MoneyInput, useFeedback, useSave } from '../ui/kit'
import { Logo } from '../ui/Logo'
import { Orb } from '../ui/Orb'
import { passwordProblem } from '../lib/key'

export const Shell = ({ children, title, text }: { children: ReactNode; title: string; text?: string }) => <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-10"><div className="mb-7 flex flex-col items-center text-center"><Orb state="idle" size={104} /><div className="mt-5"><Logo size={36} /></div><h1 className="mt-5 text-2xl font-bold">{title}</h1>{text && <p className="mt-1 text-soft">{text}</p>}</div>{children}</main>

export function Login() {
  const { fail, ok } = useFeedback(), { busy, save } = useSave(), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [forgot, setForgot] = useState(false)
  const go = () => void save(async () => {
    if (!navigator.onLine) throw new Error('Você está sem internet. Conecte-se para entrar.')
    const { error } = forgot ? await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin }) : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw toAppError(error)
    if (forgot) { ok('Se este e-mail tiver uma conta, o link chega em instantes.'); setForgot(false) }
  })
  return <Shell title={forgot ? 'Recuperar senha' : 'Bem-vindo de volta'} text={forgot ? 'Enviaremos um link para criar uma nova senha.' : 'Seu espaço financeiro privado.'}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!email.includes('@')) return fail(new Error('Informe um e-mail válido.')); go() }}>
    <Field label="E-mail">{(p) => <input {...p} type="email" required autoComplete="username" autoCapitalize="none" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>{!forgot && <Field label="Senha">{(p) => <input {...p} type="password" required autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>}
    <Button type="submit" busy={busy} className="w-full">{forgot ? 'Enviar link' : 'Entrar'}</Button><Button variant="ghost" className="w-full" onClick={() => setForgot(!forgot)}>{forgot ? 'Voltar' : 'Esqueci minha senha'}</Button></form></Shell>
}
export function NewPassword() {
  const { endRecovery } = useAuth(), { busy, save } = useSave(), { fail } = useFeedback(), [pw, setPw] = useState('')
  return <Shell title="Crie uma nova senha"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const p = passwordProblem(pw); if (p) return fail(new Error(p)); void save(async () => { const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw toAppError(error) }, 'Senha alterada.', endRecovery) }}><Field label="Nova senha" hint="Pelo menos 8 caracteres, com letras e números.">{(p) => <input {...p} type="password" required autoComplete="new-password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} />}</Field><Button type="submit" busy={busy} className="w-full">Salvar senha</Button></form></Shell>
}
/** Primeiro acesso: nome e saldo de partida. */
export function Welcome() {
  const s = useStore(), { busy, save } = useSave(), { fail } = useFeedback(), [skip, setSkip] = useState(false), [name, setName] = useState(''), [bal, setBal] = useState<number | null>(null)
  if (s.data.profile.name || skip) return null
  return <Modal title="Boas-vindas ao NOVA" onClose={() => setSkip(true)}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return fail(new Error('Informe seu nome.')); void save(() => s.saveProfile({ name: name.trim(), ...(bal === null ? {} : { opening_balance_cents: bal }) }), 'Tudo pronto!') }}><Field label="Como quer ser chamado?">{(p) => <input {...p} className="field" required maxLength={60} autoFocus autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="Quanto você tem hoje?" hint="Some contas e dinheiro. É o ponto de partida do seu saldo e pode ser ajustado depois.">{(p) => <MoneyInput {...p} allowNegative cents={bal} onChange={setBal} />}</Field><Button type="submit" busy={busy} className="w-full">Começar</Button></form></Modal>
}

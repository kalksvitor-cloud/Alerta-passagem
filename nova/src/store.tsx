import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { today as calcToday } from './lib/dates'
import { AppError, toAppError } from './lib/errors'
import { clearSnapshots, readSnapshot, writeSnapshot } from './lib/snapshot'
import { AUTH_KEY, supabase } from './lib/supabase'
import type { Data, Profile, TableName, Tables } from './lib/types'

export const TABLES: TableName[] = ['categories', 'cards', 'recurring', 'transactions', 'invoice_payments', 'bills', 'goals', 'goal_contributions']
const PAGE = 1000

// ------------------------------------------------------------------- sessão
interface Auth { userId: string | null; email: string; loading: boolean; recovery: boolean; endRecovery: () => void; signOut: () => Promise<void> }
const AuthCtx = createContext<Auth>(null!)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null)
  const [loading, setLoading] = useState(true), [recovery, setRecovery] = useState(false)
  useEffect(() => {
    const apply = (s: Session | null) => setUser((u) => (s ? (u?.id === s.user.id && u.email === s.user.email ? u : { id: s.user.id, email: s.user.email ?? '' }) : null))
    const { data } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev === 'PASSWORD_RECOVERY') setRecovery(true)
      if (ev === 'INITIAL_SESSION' && !s && !navigator.onLine) {
        // Sem internet a sessão vencida não renova: libera só a consulta da cópia local.
        try { const u = JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null')?.user; if (u) { setUser({ id: u.id, email: u.email ?? '' }); setLoading(false); return } } catch { /* sem sessão salva */ }
      }
      apply(s); setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {}); localStorage.removeItem(AUTH_KEY); setUser(null)
    // Só apaga depois de a tela desmontar, senão uma cópia agendada poderia ser regravada em seguida.
    await new Promise((ok) => setTimeout(ok, 100)); await clearSnapshots()
  }, [])
  const value = useMemo(() => ({ userId: user?.id ?? null, email: user?.email ?? '', loading, recovery, endRecovery: () => setRecovery(false), signOut }), [user, loading, recovery, signOut])
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

// -------------------------------------------------------------------- dados
type Insert<K extends TableName> = Partial<Tables[K]> & { id: string }
interface Store {
  data: Data; today: string; online: boolean; syncing: boolean; syncedAt: number | null; syncError: string | null
  reload: () => Promise<void>
  /** Todas as gravações só resolvem depois da confirmação do banco; senão lançam AppError. */
  insert: <K extends TableName>(table: K, rows: Insert<K>[]) => Promise<void>
  update: <K extends TableName>(table: K, id: string, patch: Partial<Tables[K]>) => Promise<void>
  updateGroup: (group: string, patch: Partial<Tables['transactions']>) => Promise<void>
  remove: (table: TableName, column: string, value: string) => Promise<void>
  saveProfile: (patch: Partial<Profile>) => Promise<void>
  rpc: (fn: string, args: Record<string, unknown>, touched?: TableName[]) => Promise<void>
}
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

async function fetchTable<K extends TableName>(table: K): Promise<Tables[K][]> {
  const out: Tables[K][] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').order('created_at').order('id').range(from, from + PAGE - 1)
    if (error) throw toAppError(error)
    out.push(...(data as Tables[K][]))
    if (data.length < PAGE) return out
  }
}
const need = () => { if (!navigator.onLine) throw new AppError('Você está sem internet. Nada foi salvo.', 'network') }
/** Tabelas que o banco altera em cascata. */
const DEP: Partial<Record<TableName, TableName[]>> = {
  categories: ['categories', 'transactions', 'bills', 'recurring'], transactions: ['transactions', 'bills'], recurring: ['recurring', 'bills', 'transactions'], goals: ['goals', 'goal_contributions'],
}

export function StoreProvider({ userId, children, fallback }: { userId: string; children: ReactNode; fallback: (error: string | null, retry: () => void) => ReactNode }) {
  const [data, setData] = useState<Data | null>(null)
  const [today, setToday] = useState(calcToday), [online, setOnline] = useState(navigator.onLine)
  const [syncing, setSyncing] = useState(true), [syncedAt, setSyncedAt] = useState<number | null>(null), [syncError, setSyncError] = useState<string | null>(null)
  const last = useRef(0), running = useRef<Promise<void> | null>(null), version = useRef(0)

  const reload = useCallback(() => {
    if (running.current) return running.current
    const job = (async () => {
      setSyncing(true); setToday(calcToday())
      try {
        const start = version.current
        const p = await supabase.rpc('nova_ensure_profile'); if (p.error) throw toAppError(p.error)
        const s = await supabase.rpc('nova_sync_recurring'); if (s.error) throw toAppError(s.error)
        const [prof, ...lists] = await Promise.all([supabase.from('profiles').select('*').single(), ...TABLES.map((t) => fetchTable(t))])
        if (prof.error) throw toAppError(prof.error)
        const next = { profile: prof.data as Profile, ...Object.fromEntries(TABLES.map((t, i) => [t, lists[i]])) } as Data
        // Se algo foi gravado durante a leitura, esta cópia pode estar atrasada: lê de novo.
        if (version.current === start) setData(next); else setTimeout(() => void reload(), 0)
        last.current = Date.now(); setSyncedAt(Date.now()); setSyncError(null)
      } catch (e) { const x = e instanceof AppError ? e : toAppError(e as Error); setSyncError(x.code === 'network' ? 'Sem conexão com o banco de dados. Você pode consultar, mas não salvar.' : x.message) } finally { setSyncing(false); running.current = null }
    })()
    running.current = job
    return job
  }, [])

  const refresh = useCallback(async (tables: TableName[]) => {
    const start = version.current, lists = await Promise.all(tables.map((t) => fetchTable(t)))
    if (version.current !== start) return void reload()
    setData((d) => d && { ...d, ...Object.fromEntries(tables.map((t, i) => [t, lists[i]])) })
  }, [reload])

  useEffect(() => {
    let alive = true
    void readSnapshot(userId).then((s) => { if (alive && s) { setData((d) => d ?? s.data); setSyncedAt((v) => v ?? s.at) } })
    void reload()
    const wake = () => { setOnline(navigator.onLine); if (document.visibilityState === 'visible') { setToday(calcToday()); if (navigator.onLine && Date.now() - last.current > 30_000) void reload() } }
    const on = () => { setOnline(true); void reload() }, off = () => setOnline(false)
    document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake); window.addEventListener('online', on); window.addEventListener('offline', off)
    // Alterações feitas em outro aparelho.
    const dirty = new Set<string>(); let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase.channel('nova').on('postgres_changes', { event: '*', schema: 'public' }, (e) => {
      dirty.add(e.table); clearTimeout(timer)
      timer = setTimeout(() => { const ts = TABLES.filter((t) => dirty.has(t)), prof = dirty.has('profiles'); dirty.clear(); if (prof) void reload(); else if (ts.length) refresh(ts).catch(() => {}) }, 700)
    }).subscribe()
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); window.removeEventListener('online', on); window.removeEventListener('offline', off); void supabase.removeChannel(channel) }
  }, [userId, reload, refresh])

  useEffect(() => { if (!data || !last.current) return; const t = setTimeout(() => void writeSnapshot(userId, data), 500); return () => clearTimeout(t) }, [data, userId])

  const api = useMemo(() => {
    const merge = <K extends TableName>(table: K, rows: Tables[K][]) => { version.current++; setData((d) => { if (!d) return d; const ids = new Set(rows.map((r) => r.id)); return { ...d, [table]: [...d[table].filter((x) => !ids.has(x.id)), ...rows] } }) }
    // A gravação já foi confirmada; se só a releitura falhar, tenta de novo sem acusar erro.
    const settle = async (tables: TableName[]) => { version.current++; try { await refresh(tables) } catch { void reload() } }
    const insert: Store['insert'] = async (table, rows) => {
      need()
      const { data: r, error } = await supabase.from(table).insert(rows as never).select()
      if (error?.code === '23505' && /_pkey/.test(error.message)) {
        // Mesmo id já gravado: tentativa anterior chegou ao banco sem que a resposta voltasse.
        // Regrava com os valores atuais do formulário, que podem ter sido corrigidos entre as tentativas.
        const again = await supabase.from(table).upsert(rows as never).select()
        if (again.error) throw toAppError(again.error)
        if (again.data?.length !== rows.length) throw new AppError('O banco de dados não confirmou a gravação.')
        return merge(table, again.data as never)
      }
      if (error) throw toAppError(error)
      if (!r || r.length !== rows.length) throw new AppError('O banco de dados não confirmou a gravação.')
      merge(table, r as never)
    }
    const update: Store['update'] = async (table, id, patch) => {
      need()
      const { data: r, error } = await supabase.from(table).update(patch as never).eq('id', id).select()
      if (error) throw toAppError(error)
      if (!r?.length) { void reload(); throw new AppError('Este registro não existe mais. Ele pode ter sido excluído em outro aparelho.') }
      merge(table, r as never)
      if (table === 'recurring') { const s = await supabase.rpc('nova_sync_recurring'); if (s.error) void reload(); else await settle(DEP.recurring!) }
    }
    const updateGroup: Store['updateGroup'] = async (group, patch) => {
      need()
      const { data: r, error } = await supabase.from('transactions').update(patch as never).eq('installment_group', group).select()
      if (error) throw toAppError(error)
      if (!r?.length) throw new AppError('Esta compra não existe mais.')
      merge('transactions', r as never)
    }
    const remove: Store['remove'] = async (table, column, value) => {
      need()
      const { error } = await supabase.from(table).delete().eq(column, value).select('id')
      if (error) throw toAppError(error)
      await settle(DEP[table] ?? [table])
    }
    const saveProfile: Store['saveProfile'] = async (patch) => {
      need()
      const { data: r, error } = await supabase.from('profiles').update(patch as never).eq('user_id', userId).select().single()
      if (error) throw toAppError(error)
      version.current++; setData((d) => d && { ...d, profile: r as Profile })
    }
    const rpc: Store['rpc'] = async (fn, args, touched = TABLES) => {
      need()
      const { error } = await supabase.rpc(fn, args)
      if (error) throw toAppError(error)
      await settle(touched)
    }
    return { insert, update, updateGroup, remove, saveProfile, rpc }
  }, [userId, refresh, reload])

  const value = useMemo(() => data && { data, today, online, syncing, syncedAt, syncError, reload, ...api }, [data, today, online, syncing, syncedAt, syncError, reload, api])
  return value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : fallback(syncing ? null : syncError, () => void reload())
}

// ------------------------------------------------------------- preferências
interface Prefs { hidden: boolean; voice: boolean; set: (p: Partial<{ hidden: boolean; voice: boolean }>) => void }
const PrefsCtx = createContext<Prefs>(null!)
export const usePrefs = () => useContext(PrefsCtx)
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState(() => { try { return { hidden: false, voice: true, ...JSON.parse(localStorage.getItem('nova-prefs') ?? '{}') } } catch { return { hidden: false, voice: true } } })
  const set = useCallback((x: Partial<{ hidden: boolean; voice: boolean }>) => setP((o: typeof p) => { const n = { ...o, ...x }; localStorage.setItem('nova-prefs', JSON.stringify(n)); return n }), [])
  return <PrefsCtx.Provider value={useMemo(() => ({ ...p, set }), [p, set])}>{children}</PrefsCtx.Provider>
}

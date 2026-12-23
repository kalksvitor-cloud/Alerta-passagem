import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { keyProblem } from './key'

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+(rest\/v1\/?)?$/, ''), key = (import.meta.env.VITE_SUPABASE_KEY ?? '').trim()
export const configured = /^https?:\/\//.test(url) && !!key && !keyProblem(key)
export const AUTH_KEY = 'nova-auth'

/** Toda chamada tem limite de tempo: a tela nunca fica presa em "salvando". */
const timedFetch: typeof fetch = (input, init) => {
  const limit = AbortSignal.timeout(20_000)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit })
}
export const supabase: SupabaseClient = createClient(configured ? url : 'http://localhost', configured ? key : 'x', {
  auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: configured, detectSessionInUrl: true },
  global: { fetch: timedFetch },
})

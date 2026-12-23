/** Detecta chaves administrativas do Supabase (secret / service_role), que jamais podem ir para o navegador. */
export function keyProblem(key: string): string | null {
  let role = ''
  try { role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { /* chave no formato novo, não é JWT */ }
  return key.startsWith('sb_secret_') || role === 'service_role'
    ? 'VITE_SUPABASE_KEY contém uma chave SECRETA. Use a chave publicável (sb_publishable_... ou anon).' : null
}
export const passwordProblem = (p: string) => (p.length < 8 || !/[a-z]/i.test(p) || !/\d/.test(p) ? 'Use pelo menos 8 caracteres, com letras e números.' : null)

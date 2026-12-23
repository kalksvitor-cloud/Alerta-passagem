/** Texto enviado pelo atalho da Siri. Vai depois do # para nunca chegar ao servidor de hospedagem. */
export const SIRI_PATH = '/assistente#texto='
export function siriText(hash: string) {
  if (!hash.startsWith('#texto=')) return null
  let t = hash.slice(7)
  try { t = decodeURIComponent(t) } catch { /* veio sem codificar, ex.: "100%" */ }
  return t.replace(/\s+/g, ' ').trim().slice(0, 500) || null
}

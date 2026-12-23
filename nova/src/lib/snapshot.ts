import type { Data } from './types'
/** Última cópia sincronizada, para consulta sem internet. Apagada ao sair da conta. */
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('nova', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try { const db = await open(); return await new Promise<T>((ok, no) => { const r = f(db.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }).finally(() => db.close()) } catch { return undefined }
}
export interface Snapshot { data: Data; at: number }
export const readSnapshot = async (uid: string) => (await run<Snapshot>('readonly', (s) => s.get(uid) as IDBRequest<Snapshot>)) ?? null
export const writeSnapshot = (uid: string, data: Data) => run('readwrite', (s) => s.put({ data, at: Date.now() }, uid))
export const clearSnapshots = () => run('readwrite', (s) => s.clear())

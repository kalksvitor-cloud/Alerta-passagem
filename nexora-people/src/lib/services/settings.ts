import type { Queryable } from "../db";
import { DEFAULT_INTEGRATION, DEFAULT_POLICY, IntegrationRule, VtPolicy } from "../transit/policy";

export interface VtSettings {
  sundayFreeBhbus: boolean; // "Catraca Livre" — domingos e feriados gratuitos nos ônibus municipais (confirmar)
  sundayFreeSource: string;
  retentionDays: number; // retenção de dados pessoais após desligamento
}
export const DEFAULT_VT: VtSettings = {
  sundayFreeBhbus: false,
  sundayFreeSource: "Imprensa: ônibus municipais gratuitos aos domingos e feriados desde 14/12/2025 — habilitar após confirmação do cliente",
  retentionDays: 1825,
};

async function get<T>(q: Queryable, key: string, def: T): Promise<T> {
  const r = await q.query<{ value: T }>("SELECT value FROM settings WHERE key = $1", [key]);
  return r.rows[0] ? { ...def, ...r.rows[0].value } : def;
}
export async function setSetting(q: Queryable, key: string, value: unknown, userId: number | null) {
  await q.query(
    "INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1,$2,$3,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()",
    [key, JSON.stringify(value), userId]);
}
export const getPolicy = (q: Queryable) => get<VtPolicy>(q, "policy", DEFAULT_POLICY);
export const getVtSettings = (q: Queryable) => get<VtSettings>(q, "vt", DEFAULT_VT);
export async function getIntegrationRules(q: Queryable): Promise<IntegrationRule[]> {
  const r = await q.query<{ value: IntegrationRule[] }>("SELECT value FROM settings WHERE key = 'integration'");
  return r.rows[0]?.value ?? DEFAULT_INTEGRATION;
}

export async function audit(q: Queryable, userId: number | null, action: string, entity: string, entityId: number | null, details: Record<string, unknown> = {}) {
  await q.query("INSERT INTO audit_log (user_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)", [userId, action, entity, entityId, JSON.stringify(details)]);
}

export const minToHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function hhmmToMin(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}
export const shiftLabel = (a: number, b: number) => `${minToHHMM(a)}–${minToHHMM(b)}`;

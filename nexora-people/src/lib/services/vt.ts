import type { Queryable } from "../db";
import { getVtSettings } from "./settings";

export type Scale = "5x2" | "6x1" | "12x36" | "custom";

/**
 * Dias de trabalho previstos no mês para a escala, considerando contratação/desligamento no mês (proporcional).
 * 5x2: segunda a sexta. 6x1: segunda a sábado (folga semanal no domingo — ajuste manual se a folga variar).
 * 12x36: dias alternados a partir da data de início (ou do 1º dia do mês). custom: dias informados (proporcionais).
 * Retorna também quantos desses dias caem em domingo (relevante para gratuidade dominical, se habilitada).
 */
export function workdays(scale: Scale, month: string, opts: { customDays?: number | null; from?: string | null; to?: string | null } = {}) {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const first = Date.UTC(y, m - 1, 1);
  const last = Date.UTC(y, m - 1, daysInMonth);
  const from = Math.max(first, opts.from ? Date.parse(opts.from + "T00:00:00Z") : first);
  const to = Math.min(last, opts.to ? Date.parse(opts.to + "T00:00:00Z") : last);
  if (to < from) return { days: 0, sundays: 0, calendarDays: 0, daysInMonth };
  const calendarDays = Math.round((to - from) / 86400000) + 1;
  let days = 0, sundays = 0;
  const anchor = opts.from ? Date.parse(opts.from + "T00:00:00Z") : first;
  for (let t = from; t <= to; t += 86400000) {
    const dow = new Date(t).getUTCDay();
    let work = false;
    if (scale === "5x2") work = dow >= 1 && dow <= 5;
    else if (scale === "6x1") work = dow !== 0;
    else if (scale === "12x36") work = Math.round((t - anchor) / 86400000) % 2 === 0;
    if (work) { days++; if (dow === 0) sundays++; }
  }
  if (scale === "custom") {
    const c = opts.customDays ?? 0;
    days = calendarDays === daysInMonth ? c : Math.round((c * calendarDays) / daysInMonth);
    sundays = 0;
  }
  return { days, sundays, calendarDays, daysInMonth };
}

export interface VtRow {
  employeeId: number; name: string; stationId: number; stationName: string; scale: Scale; cards: string; lines: string;
  dailyCents: number | null; bhbusDailyCents: number; otimoDailyCents: number; days: number; daysOff: number; daysOverride: number | null;
  bhbusCents: number; otimoCents: number; monthlyCents: number | null; status: string; isDemo: boolean; computedAt: string | null; notes: string;
}

export async function vtTable(q: Queryable, month: string): Promise<VtRow[]> {
  const vt = await getVtSettings(q);
  const r = await q.query<{
    id: number; name: string; station_id: number; station_name: string; scale: Scale; custom_days: number | null; hired_at: string | Date; is_demo: boolean;
    cards: string | null; lines: string | null; daily_cents: number | null; bhbus_daily_cents: number | null; otimo_daily_cents: number | null; status: string | null;
    computed_at: string | null; days_override: number | null; days_off: number | null; notes: string | null;
  }>(`SELECT e.id, e.name, e.station_id, s.name AS station_name, e.scale, e.custom_days, e.hired_at, e.is_demo,
        cp.cards, cp.lines, cp.daily_cents, cp.bhbus_daily_cents, cp.otimo_daily_cents, cp.status, cp.computed_at,
        a.days_override, a.days_off, a.notes
      FROM employees e JOIN stations s ON s.id = e.station_id
      LEFT JOIN commute_plans cp ON cp.employee_id = e.id
      LEFT JOIN vt_adjustments a ON a.employee_id = e.id AND a.month = $1
      WHERE e.status = 'active' ORDER BY s.name, e.name`, [month]);
  return r.rows.map((e) => {
    const hired = typeof e.hired_at === "string" ? e.hired_at.slice(0, 10) : e.hired_at.toISOString().slice(0, 10);
    const w = workdays(e.scale, month, { customDays: e.custom_days, from: hired });
    const daysOff = e.days_off ?? 0;
    const days = Math.max(0, e.days_override ?? w.days - daysOff);
    // Domingos gratuitos (se habilitado): créditos BHBus não são necessários nesses dias.
    const paidBhDays = vt.sundayFreeBhbus && e.days_override == null ? Math.max(0, days - w.sundays) : days;
    const bh = (e.bhbus_daily_cents ?? 0) * paidBhDays;
    const ot = (e.otimo_daily_cents ?? 0) * days;
    const ok = e.status === "validated" || e.status === "exception";
    return {
      employeeId: e.id, name: e.name, stationId: e.station_id, stationName: e.station_name, scale: e.scale, cards: e.cards ?? "", lines: e.lines ?? "",
      dailyCents: e.daily_cents, bhbusDailyCents: e.bhbus_daily_cents ?? 0, otimoDailyCents: e.otimo_daily_cents ?? 0,
      days, daysOff, daysOverride: e.days_override, bhbusCents: ok ? bh : 0, otimoCents: ok ? ot : 0,
      monthlyCents: ok && e.daily_cents != null ? bh + ot : null, status: e.status ?? "manual_review", isDemo: e.is_demo,
      computedAt: e.computed_at, notes: e.notes ?? "",
    };
  });
}

export function vtTotals(rows: VtRow[]) {
  const byStation = new Map<string, number>();
  let bh = 0, ot = 0;
  for (const r of rows) {
    bh += r.bhbusCents; ot += r.otimoCents;
    byStation.set(r.stationName, (byStation.get(r.stationName) ?? 0) + r.bhbusCents + r.otimoCents);
  }
  return { bhbusCents: bh, otimoCents: ot, totalCents: bh + ot, byStation: [...byStation.entries()].map(([name, cents]) => ({ name, cents })),
    pending: rows.filter((r) => r.monthlyCents == null).length };
}

export async function setAdjustment(q: Queryable, employeeId: number, month: string, a: { daysOverride: number | null; daysOff: number; notes: string }) {
  await q.query(`INSERT INTO vt_adjustments (employee_id, month, days_override, days_off, notes) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (employee_id, month) DO UPDATE SET days_override=EXCLUDED.days_override, days_off=EXCLUDED.days_off, notes=EXCLUDED.notes`,
    [employeeId, month, a.daysOverride, a.daysOff, a.notes]);
}

export const brl = (cents: number | null | undefined) =>
  cents == null ? "—" : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

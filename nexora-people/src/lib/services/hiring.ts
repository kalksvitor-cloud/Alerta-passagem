import type { Db } from "../db";
import { haversineM, loadNetwork } from "../transit/network";
import { CommutePlan, planCommute } from "../transit/planner";
import { admit, DomainError } from "./board";
import { geocode, isValidCep, normalizeCep } from "./geocode";
import { audit, getIntegrationRules, getPolicy } from "./settings";

export type OptionGroup = "vacancy" | "reserve" | "incompatible" | "pending";
export interface StationOption {
  stationId: number;
  stationName: string;
  neighborhood: string;
  city?: string;
  /** Distância em linha reta casa → posto. Usada só para ordenar por proximidade (regra do cliente), nunca como prova de compatibilidade. */
  distanceM?: number | null;
  group: OptionGroup;
  vacancies: { id: number; role: string; shiftStart: number; shiftEnd: number; status: string }[];
  shiftStart: number;
  shiftEnd: number;
  plan: CommutePlan | null;
  reason: string;
  rank: number;
}
export interface Analysis {
  computedAt: string;
  geocode: { found: boolean; label?: string; provider: string; error?: string };
  networkAvailable: boolean;
  options: StationOption[];
  recommendation: { stationId: number; vacancyId: number | null; kind: "vacancy" | "reserve"; pendingVt?: boolean } | null;
  nearest?: { stationId: number; stationName: string; city: string; distanceM: number } | null;
  summary: string;
}

export interface CandidateInput {
  name: string; phone: string; address: string; city?: string | null; cep: string; role: string; shiftStart: number; shiftEnd: number;
  scale: string; availability: string; approvedAt: string; flexibleShift?: boolean; isDemo?: boolean;
  lat?: number | null; lon?: number | null; // permite informar coordenadas (revisão manual assistida / testes)
}

export function validateCandidate(i: CandidateInput): string[] {
  const errs: string[] = [];
  if (i.name.trim().length < 3) errs.push("Nome do candidato");
  if (i.address.trim().length < 5) errs.push("Endereço completo");
  if (i.cep && !isValidCep(i.cep)) errs.push("CEP inválido (8 dígitos)");
  if (!i.role.trim()) errs.push("Cargo");
  if (!(i.shiftStart >= 0 && i.shiftStart < 1440) || !(i.shiftEnd >= 0 && i.shiftEnd < 1440)) errs.push("Turno");
  return errs;
}

export async function createCandidate(db: Db, userId: number | null, input: CandidateInput) {
  const errs = validateCandidate(input);
  if (errs.length) throw new DomainError(`Verifique: ${errs.join(", ")}`);
  const r = await db.query<{ id: number }>(`INSERT INTO candidates (name, phone, address, cep, role, shift_start, shift_end, scale, availability, approved_at, is_demo, lat, lon, city)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11,$12,$13,$14) RETURNING id`,
    [input.name.trim(), input.phone, input.address.trim(), normalizeCep(input.cep), input.role.trim(), input.shiftStart, input.shiftEnd, input.scale,
      (input.flexibleShift ? "[turno flexível] " : "") + input.availability, input.approvedAt, input.isDemo ?? false, input.lat ?? null, input.lon ?? null, input.city?.trim() || "Belo Horizonte"]);
  const id = r.rows[0].id;
  await audit(db, userId, "candidate.create", "candidate", id);
  return id;
}

const sameRole = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Motor determinístico de encaminhamento. Nenhum candidato é rejeitado automaticamente: o RH decide. */
export async function analyzeCandidate(db: Db, userId: number | null, candidateId: number): Promise<Analysis> {
  const c = (await db.query<{ id: number; address: string; city: string; cep: string; lat: number | null; lon: number | null; role: string; shift_start: number; shift_end: number; availability: string }>(
    "SELECT id, address, city, cep, lat, lon, role, shift_start, shift_end, availability FROM candidates WHERE id=$1", [candidateId])).rows[0];
  if (!c) throw new DomainError("Candidato não encontrado");
  const flexible = c.availability.startsWith("[turno flexível]");

  let geo: Analysis["geocode"];
  let lat = c.lat, lon = c.lon;
  if (lat != null && lon != null) geo = { found: true, label: "Coordenadas informadas manualmente", provider: "manual" };
  else {
    const g = await geocode(db, c.address, c.cep, c.city);
    geo = { found: g.found, label: g.label, provider: g.provider, error: g.error };
    if (g.found) { lat = g.lat!; lon = g.lon!; await db.query("UPDATE candidates SET lat=$1, lon=$2, geocode_label=$3 WHERE id=$4", [lat, lon, g.label, candidateId]); }
  }

  const net = loadNetwork("weekday");
  const [policy, rules] = await Promise.all([getPolicy(db), getIntegrationRules(db)]);
  const stations = (await db.query<{ id: number; name: string; neighborhood: string; city: string; lat: number | null; lon: number | null }>(
    "SELECT id, name, neighborhood, city, lat, lon FROM stations WHERE active ORDER BY name")).rows;
  const vacs = (await db.query<{ id: number; station_id: number; role: string; shift_start: number; shift_end: number; status: string }>(
    "SELECT id, station_id, role, shift_start, shift_end, status FROM vacancies WHERE status = 'open'")).rows;

  const options: StationOption[] = [];
  for (const s of stations) {
    const compatibleVacs = vacs.filter((v) => v.station_id === s.id && sameRole(v.role, c.role) && (flexible || (v.shift_start === c.shift_start && v.shift_end === c.shift_end)));
    const shifts = flexible && compatibleVacs.length
      ? [...new Map(compatibleVacs.map((v) => [`${v.shift_start}-${v.shift_end}`, { a: v.shift_start, b: v.shift_end }])).values()]
      : [{ a: c.shift_start, b: c.shift_end }];
    for (const sh of shifts) {
      const vacHere = compatibleVacs.filter((v) => v.shift_start === sh.a && v.shift_end === sh.b);
      const distanceM = lat != null && lon != null && s.lat != null && s.lon != null ? Math.round(haversineM(lat, lon, s.lat, s.lon)) : null;
      const base = { stationId: s.id, stationName: s.name, neighborhood: s.neighborhood, city: s.city, distanceM, shiftStart: sh.a, shiftEnd: sh.b,
        vacancies: vacHere.map((v) => ({ id: v.id, role: v.role, shiftStart: v.shift_start, shiftEnd: v.shift_end, status: v.status })) };
      if (lat == null || lon == null) { options.push({ ...base, group: "pending", plan: null, reason: geo.error ?? "Endereço não localizado — revisão manual assistida", rank: 0 }); continue; }
      if (s.lat == null || s.lon == null) { options.push({ ...base, group: "pending", plan: null, reason: "Posto sem localização cadastrada", rank: 0 }); continue; }
      if (!net) { options.push({ ...base, group: "pending", plan: null, reason: "Rede de transporte oficial não importada", rank: 0 }); continue; }
      const plan = planCommute(net, { lat, lon, name: "Residência" }, { lat: s.lat, lon: s.lon, name: s.name }, { startMin: sh.a, endMin: sh.b }, policy, rules);
      const group: OptionGroup = plan.status === "pending" ? "pending" : plan.status === "incompatible" ? "incompatible" : vacHere.length ? "vacancy" : "reserve";
      let reason = plan.reason;
      if (group === "vacancy") reason = `${vacHere.length} vaga(s) de ${c.role} no turno. ${plan.reason}`;
      if (group === "reserve") reason = `Trajeto compatível, sem vaga aberta para o cargo/turno. ${plan.reason}`;
      if (group === "pending") reason = `Análise pendente: ${plan.reason}`;
      options.push({ ...base, group, plan, reason, rank: 0 });
    }
  }
  // Regra do cliente: o posto indicado é sempre o mais perto da casa (em qualquer cidade).
  // Ordenação: menor distância casa → posto; desempate por tempo de ida, caminhada e custo diário.
  const key = (o: StationOption) => [o.distanceM ?? 1e9, o.plan?.durationMin ?? 9999, o.plan?.outbound.journey?.walkMeters ?? 99999, o.plan?.dailyCents ?? 999999];
  options.sort((a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2] || ka[3] - kb[3] || a.stationName.localeCompare(b.stationName); });
  options.forEach((o, i) => (o.rank = i + 1));

  // Recomendação: o posto mais perto que tenha vaga e cujo trajeto não seja incompatível com a política.
  // Trajeto "pendente" (ex.: cidade sem dados oficiais de ônibus) não impede: o VT fica em revisão manual.
  const located = options.filter((o) => o.distanceM != null);
  const firstVac = located.find((o) => (o.group === "vacancy" || o.group === "pending") && o.vacancies.length > 0);
  const firstRes = located.find((o) => o.group === "reserve" || o.group === "pending");
  const recommendation = firstVac ? { stationId: firstVac.stationId, vacancyId: firstVac.vacancies[0].id, kind: "vacancy" as const, pendingVt: firstVac.group === "pending" }
    : firstRes ? { stationId: firstRes.stationId, vacancyId: null, kind: "reserve" as const, pendingVt: firstRes.group === "pending" } : null;
  const nearest = located[0] ? { stationId: located[0].stationId, stationName: located[0].stationName, city: located[0].city ?? "", distanceM: located[0].distanceM! } : null;
  const n = (g: OptionGroup) => options.filter((o) => o.group === g).length;
  const summary = !geo.found ? "Endereço não localizado: confirme o endereço/CEP ou informe a localização manualmente."
    : `${n("vacancy")} posto(s) com vaga compatível, ${n("reserve")} compatível(is) para reserva, ${n("incompatible")} incompatível(is), ${n("pending")} pendente(s).`;
  const analysis: Analysis = { computedAt: new Date().toISOString(), geocode: geo, networkAvailable: !!net, options, recommendation, nearest, summary };
  const status = !geo.found || (!firstVac && !firstRes && n("pending") > 0) ? "manual_review" : "analyzed";
  await db.query("UPDATE candidates SET analysis=$1, analyzed_at=now(), status=CASE WHEN status IN ('new','analyzed','manual_review') THEN $2 ELSE status END WHERE id=$3",
    [JSON.stringify(analysis), status, candidateId]);
  await audit(db, userId, "candidate.analyze", "candidate", candidateId, { vacancy: n("vacancy"), reserve: n("reserve"), incompatible: n("incompatible"), pending: n("pending") });
  return analysis;
}

/** Encaminha o candidato para uma vaga (um clique): a vaga passa a "em contratação" e fica reservada a ele. */
export async function referCandidate(db: Db, userId: number | null, candidateId: number, vacancyId: number, exception?: string) {
  return db.tx(async (q) => {
    const c = (await q.query<{ status: string; analysis: Analysis | null }>("SELECT status, analysis FROM candidates WHERE id=$1 FOR UPDATE", [candidateId])).rows[0];
    if (!c) throw new DomainError("Candidato não encontrado");
    if (c.status === "hired") throw new DomainError("Candidato já contratado");
    if (c.status === "referred") throw new DomainError("Candidato já encaminhado para outra vaga — cancele o encaminhamento antes");
    const v = (await q.query<{ station_id: number }>("SELECT station_id FROM vacancies WHERE id=$1", [vacancyId])).rows[0];
    const opt = c.analysis?.options.find((o) => o.vacancies.some((x) => x.id === vacancyId)) ?? c.analysis?.options.find((o) => o.stationId === v?.station_id);
    if (opt && opt.group === "incompatible" && !exception) throw new DomainError("Trajeto fora da política: registre uma justificativa de exceção para encaminhar");
    // Trajeto pendente (sem dados oficiais de ônibus): pode encaminhar; o VT fica em revisão manual.
    const upd = await q.query("UPDATE vacancies SET status='hiring', candidate_id=$1 WHERE id=$2 AND status='open' RETURNING id", [candidateId, vacancyId]);
    if (!upd.rows.length) throw new DomainError("A vaga não está mais aberta");
    await q.query("UPDATE candidates SET status='referred', referred_vacancy_id=$1, reserve_station_id=NULL WHERE id=$2", [vacancyId, candidateId]);
    await audit(q, userId, exception ? "candidate.refer.exception" : "candidate.refer", "candidate", candidateId, { vacancyId, exception: exception ?? null, pendingVt: opt?.group === "pending" });
  });
}

export async function cancelReferral(db: Db, userId: number | null, candidateId: number) {
  return db.tx(async (q) => {
    await q.query("UPDATE vacancies SET status='open', candidate_id=NULL WHERE candidate_id=$1 AND status='hiring'", [candidateId]);
    await q.query("UPDATE candidates SET status='analyzed', referred_vacancy_id=NULL WHERE id=$1 AND status='referred'", [candidateId]);
    await audit(q, userId, "candidate.refer.cancel", "candidate", candidateId);
  });
}

export async function addToReserve(db: Db, userId: number | null, candidateId: number, stationId: number) {
  return db.tx(async (q) => {
    const r = await q.query("UPDATE candidates SET status='reserve', reserve_station_id=$1 WHERE id=$2 AND status NOT IN ('hired','referred') RETURNING id", [stationId, candidateId]);
    if (!r.rows.length) throw new DomainError("Candidato já encaminhado ou contratado");
    await audit(q, userId, "candidate.reserve", "candidate", candidateId, { stationId });
  });
}

/** Confirma a admissão de um candidato encaminhado, reaproveitando endereço e trajeto já validados. */
export async function hireReferred(db: Db, userId: number | null, candidateId: number, opts: { scale?: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null; hiredAt?: string } = {}) {
  const c = (await db.query<{ name: string; phone: string; address: string; city: string; cep: string; lat: number | null; lon: number | null; scale: string; referred_vacancy_id: number | null; status: string; analysis: Analysis | null; is_demo: boolean }>(
    "SELECT name, phone, address, city, cep, lat, lon, scale, referred_vacancy_id, status, analysis, is_demo FROM candidates WHERE id=$1", [candidateId])).rows[0];
  if (!c || c.status !== "referred" || !c.referred_vacancy_id) throw new DomainError("Candidato não está encaminhado para uma vaga");
  const opt = c.analysis?.options.find((o) => o.vacancies.some((v) => v.id === c.referred_vacancy_id));
  return admit(db, userId, {
    vacancyId: c.referred_vacancy_id, name: c.name, phone: c.phone, address: c.address, city: c.city, cep: c.cep, lat: c.lat, lon: c.lon,
    scale: (opts.scale ?? c.scale) as "6x1", customDays: opts.customDays, hiredAt: opts.hiredAt, candidateId, plan: opt?.plan ?? undefined, isDemo: c.is_demo,
  });
}

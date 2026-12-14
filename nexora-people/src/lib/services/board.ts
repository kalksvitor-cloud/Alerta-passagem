import type { Db, Queryable } from "../db";
import { haversineM, loadNetwork } from "../transit/network";
import { CommutePlan, planCommute } from "../transit/planner";
import { audit, getIntegrationRules, getPolicy, getVtSettings } from "./settings";

export class DomainError extends Error {}

export interface StationRow {
  id: number; code: string | null; name: string; neighborhood: string; address: string; city: string; cep: string; lat: number | null; lon: number | null; is_demo: boolean;
  active_employees: number; open_vacancies: number; hiring_vacancies: number; reserves: number;
}

export async function listStations(q: Queryable): Promise<StationRow[]> {
  const r = await q.query<StationRow>(`
    SELECT s.id, s.code, s.name, s.neighborhood, s.address, s.city, s.cep, s.lat, s.lon, s.is_demo,
      (SELECT count(*)::int FROM employees e WHERE e.station_id = s.id AND e.status = 'active') AS active_employees,
      (SELECT count(*)::int FROM vacancies v WHERE v.station_id = s.id AND v.status = 'open') AS open_vacancies,
      (SELECT count(*)::int FROM vacancies v WHERE v.station_id = s.id AND v.status = 'hiring') AS hiring_vacancies,
      (SELECT count(*)::int FROM candidates c WHERE c.reserve_station_id = s.id AND c.status = 'reserve') AS reserves
    FROM stations s WHERE s.active ORDER BY s.name`);
  return r.rows;
}

export async function boardKpis(q: Queryable) {
  const r = await q.query<{ stations: number; employees: number; open: number; reserves: number; hiring: number }>(`
    SELECT (SELECT count(*)::int FROM stations WHERE active) AS stations,
           (SELECT count(*)::int FROM employees WHERE status = 'active') AS employees,
           (SELECT count(*)::int FROM vacancies WHERE status = 'open') AS open,
           (SELECT count(*)::int FROM vacancies WHERE status = 'hiring') AS hiring,
           (SELECT count(*)::int FROM candidates WHERE status = 'reserve') AS reserves`);
  return r.rows[0];
}

export async function stationDetail(q: Queryable, id: number) {
  const st = await q.query<StationRow>("SELECT * FROM stations WHERE id = $1", [id]);
  if (!st.rows[0]) throw new DomainError("Posto não encontrado");
  const employees = await q.query(`SELECT e.id, e.name, e.role, e.shift_start, e.shift_end, e.scale, e.hired_at, e.is_demo,
      cp.status AS vt_status, cp.daily_cents FROM employees e LEFT JOIN commute_plans cp ON cp.employee_id = e.id
      WHERE e.station_id = $1 AND e.status = 'active' ORDER BY e.name`, [id]);
  const vacancies = await q.query(`SELECT v.id, v.role, v.shift_start, v.shift_end, v.status, v.notes, v.opened_at, v.candidate_id, c.name AS candidate_name
      FROM vacancies v LEFT JOIN candidates c ON c.id = v.candidate_id
      WHERE v.station_id = $1 AND v.status IN ('open','hiring') ORDER BY v.status, v.role`, [id]);
  const reserves = await q.query(`SELECT id, name, role, shift_start, shift_end, approved_at FROM candidates
      WHERE reserve_station_id = $1 AND status = 'reserve' ORDER BY approved_at`, [id]);
  return { station: st.rows[0], employees: employees.rows, vacancies: vacancies.rows, reserves: reserves.rows };
}

export interface StationInput { name: string; code?: string | null; neighborhood: string; address: string; city?: string | null; cep: string; lat?: number | null; lon?: number | null; is_demo?: boolean }

export async function upsertStation(db: Db, userId: number | null, input: StationInput, id?: number) {
  if (!input.name.trim()) throw new DomainError("Informe o nome do posto");
  return db.tx(async (q) => {
    if (id) {
      await q.query(`UPDATE stations SET name=$1, code=$2, neighborhood=$3, address=$4, cep=$5, lat=COALESCE($6, lat), lon=COALESCE($7, lon), city=$9, updated_at=now() WHERE id=$8`,
        [input.name.trim(), input.code || null, input.neighborhood, input.address, input.cep, input.lat ?? null, input.lon ?? null, id, input.city?.trim() || "Belo Horizonte"]);
      await audit(q, userId, "station.update", "station", id, { name: input.name });
      return id;
    }
    const r = await q.query<{ id: number }>(`INSERT INTO stations (name, code, neighborhood, address, cep, lat, lon, is_demo, city) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [input.name.trim(), input.code || null, input.neighborhood, input.address, input.cep, input.lat ?? null, input.lon ?? null, input.is_demo ?? false, input.city?.trim() || "Belo Horizonte"]);
    await audit(q, userId, "station.create", "station", r.rows[0].id, { name: input.name });
    return r.rows[0].id;
  });
}

export async function openVacancy(db: Db, userId: number | null, stationId: number, role: string, shiftStart: number, shiftEnd: number, notes = "") {
  if (!role.trim()) throw new DomainError("Informe o cargo");
  return db.tx(async (q) => {
    const r = await q.query<{ id: number }>("INSERT INTO vacancies (station_id, role, shift_start, shift_end, notes) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [stationId, role.trim(), shiftStart, shiftEnd, notes]);
    await audit(q, userId, "vacancy.open", "vacancy", r.rows[0].id, { stationId, role });
    return r.rows[0].id;
  });
}

export async function closeVacancy(db: Db, userId: number | null, vacancyId: number) {
  return db.tx(async (q) => {
    const r = await q.query<{ candidate_id: number | null }>("UPDATE vacancies SET status='closed', closed_at=now(), candidate_id=NULL WHERE id=$1 AND status IN ('open','hiring') RETURNING candidate_id", [vacancyId]);
    if (!r.rows[0]) throw new DomainError("Vaga não está aberta");
    await audit(q, userId, "vacancy.close", "vacancy", vacancyId);
  });
}

// ---------- Trajeto / vale-transporte do funcionário ----------

export async function computePlanFor(q: Queryable, home: { lat: number | null; lon: number | null }, stationId: number, shiftStart: number, shiftEnd: number): Promise<CommutePlan | null> {
  const st = await q.query<{ lat: number | null; lon: number | null; name: string }>("SELECT lat, lon, name FROM stations WHERE id=$1", [stationId]);
  const s = st.rows[0];
  const net = loadNetwork("weekday");
  if (!s || s.lat == null || s.lon == null || home.lat == null || home.lon == null || !net) return null;
  const [policy, rules] = await Promise.all([getPolicy(q), getIntegrationRules(q)]);
  return planCommute(net, { lat: home.lat, lon: home.lon, name: "Residência" }, { lat: s.lat, lon: s.lon, name: s.name }, { startMin: shiftStart, endMin: shiftEnd }, policy, rules);
}

export interface NearbyStation {
  id: number; name: string; neighborhood: string; city: string; distanceM: number; openVacancies: number;
  plan: { status: CommutePlan["status"]; durationMin: number | null; lines: string[]; dailyCents: number | null; reason: string } | null;
}

/**
 * Postos mais perto da residência, em qualquer cidade (regra do cliente: lotar no posto mais perto de casa).
 * A distância em linha reta só ordena; a compatibilidade do VT vem do trajeto de ônibus calculado para os primeiros.
 */
export async function nearestStations(q: Queryable, home: { lat: number; lon: number }, opts: { role?: string; shiftStart?: number; shiftEnd?: number; limit?: number; withPlans?: number } = {}): Promise<NearbyStation[]> {
  const rows = (await q.query<{ id: number; name: string; neighborhood: string; city: string; lat: number; lon: number; open: number }>(`
    SELECT s.id, s.name, s.neighborhood, s.city, s.lat, s.lon,
      (SELECT count(*)::int FROM vacancies v WHERE v.station_id = s.id AND v.status = 'open'
         AND ($1::text IS NULL OR lower(v.role) = lower($1)) AND ($2::int IS NULL OR (v.shift_start = $2 AND v.shift_end = $3))) AS open
    FROM stations s WHERE s.active AND s.lat IS NOT NULL AND s.lon IS NOT NULL`,
    [opts.role?.trim() || null, opts.shiftStart ?? null, opts.shiftEnd ?? null])).rows;
  const ranked = rows.map((s) => ({ ...s, distanceM: Math.round(haversineM(home.lat, home.lon, s.lat, s.lon)) }))
    .sort((a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name)).slice(0, opts.limit ?? 5);
  const out: NearbyStation[] = [];
  for (const [i, s] of ranked.entries()) {
    let plan: NearbyStation["plan"] = null;
    if (i < (opts.withPlans ?? 3) && opts.shiftStart != null && opts.shiftEnd != null) {
      const p = await computePlanFor(q, home, s.id, opts.shiftStart, opts.shiftEnd);
      if (p) plan = { status: p.status, durationMin: p.durationMin, lines: p.lines, dailyCents: p.dailyCents, reason: p.reason };
    }
    out.push({ id: s.id, name: s.name, neighborhood: s.neighborhood, city: s.city, distanceM: s.distanceM, openVacancies: s.open, plan });
  }
  return out;
}

export async function savePlan(q: Queryable, employeeId: number, stationId: number, plan: CommutePlan | null) {
  const prev = await q.query<{ status: string; station_id: number; exception_reason: string | null; exception_by: number | null }>(
    "SELECT status, station_id, exception_reason, exception_by FROM commute_plans WHERE employee_id=$1", [employeeId]);
  const keepException = prev.rows[0]?.status === "exception" && prev.rows[0].station_id === stationId;
  const status = keepException ? "exception" : !plan ? "manual_review" : plan.status === "compatible" ? "validated" : plan.status === "pending" ? "manual_review" : "incompatible";
  const fareOf = (card: "BHBUS" | "OTIMO") => (plan ? (plan.outbound.fare?.byCard[card] ?? 0) + (plan.inbound.fare?.byCard[card] ?? 0) : 0);
  await q.query(`INSERT INTO commute_plans (employee_id, station_id, status, daily_cents, bhbus_daily_cents, otimo_daily_cents, cards, lines, plan, exception_reason, exception_by, computed_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
    ON CONFLICT (employee_id) DO UPDATE SET station_id=EXCLUDED.station_id, status=EXCLUDED.status, daily_cents=EXCLUDED.daily_cents,
      bhbus_daily_cents=EXCLUDED.bhbus_daily_cents, otimo_daily_cents=EXCLUDED.otimo_daily_cents, cards=EXCLUDED.cards, lines=EXCLUDED.lines,
      plan=EXCLUDED.plan, exception_reason=EXCLUDED.exception_reason, exception_by=EXCLUDED.exception_by, computed_at=now()`,
    [employeeId, stationId, status, plan?.dailyCents ?? null, fareOf("BHBUS"), fareOf("OTIMO"), plan?.cards.join(",") ?? "", plan?.lines.join(", ") ?? "",
      JSON.stringify(plan ?? { status: "pending", reason: "Dados insuficientes (endereço sem coordenadas, posto sem localização ou rede de transporte não importada)" }),
      keepException ? prev.rows[0].exception_reason : null, keepException ? prev.rows[0].exception_by : null]);
  return status;
}

export async function recomputeEmployee(q: Queryable, employeeId: number) {
  const e = await q.query<{ lat: number | null; lon: number | null; station_id: number; shift_start: number; shift_end: number; status: string }>(
    "SELECT lat, lon, station_id, shift_start, shift_end, status FROM employees WHERE id=$1", [employeeId]);
  const emp = e.rows[0];
  if (!emp || emp.status !== "active" || !emp.station_id) return null;
  const plan = await computePlanFor(q, emp, emp.station_id, emp.shift_start, emp.shift_end);
  return savePlan(q, employeeId, emp.station_id, plan);
}

// ---------- Admissão, desligamento, transferência ----------

export interface AdmitInput {
  vacancyId: number; name: string; phone: string; address: string; city?: string | null; cep: string; lat: number | null; lon: number | null;
  scale: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null; hiredAt?: string; candidateId?: number | null; plan?: CommutePlan | null; isDemo?: boolean;
}

/** Admite um funcionário em uma vaga. A vaga é preenchida de forma atômica: duas admissões concorrentes não ocupam a mesma vaga. */
export async function admit(db: Db, userId: number | null, input: AdmitInput) {
  return db.tx(async (q) => {
    const v = await q.query<{ id: number; station_id: number; role: string; shift_start: number; shift_end: number; status: string; candidate_id: number | null }>(
      "SELECT id, station_id, role, shift_start, shift_end, status, candidate_id FROM vacancies WHERE id=$1 FOR UPDATE", [input.vacancyId]);
    const vac = v.rows[0];
    if (!vac) throw new DomainError("Vaga não encontrada");
    if (vac.status !== "open" && vac.status !== "hiring") throw new DomainError("Esta vaga já foi preenchida ou fechada");
    if (vac.status === "hiring" && vac.candidate_id && input.candidateId !== vac.candidate_id) throw new DomainError("Vaga reservada para outro candidato em contratação");
    const e = await q.query<{ id: number }>(`INSERT INTO employees (name, phone, address, cep, lat, lon, role, shift_start, shift_end, scale, custom_days, station_id, hired_at, candidate_id, is_demo, city)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13::date, CURRENT_DATE),$14,$15,$16) RETURNING id`,
      [input.name.trim(), input.phone, input.address, input.cep, input.lat, input.lon, vac.role, vac.shift_start, vac.shift_end, input.scale, input.customDays ?? null,
        vac.station_id, input.hiredAt ?? null, input.candidateId ?? null, input.isDemo ?? false, input.city?.trim() || "Belo Horizonte"]);
    const empId = e.rows[0].id;
    const upd = await q.query("UPDATE vacancies SET status='filled', employee_id=$1, candidate_id=NULL, closed_at=now() WHERE id=$2 AND status IN ('open','hiring') AND employee_id IS NULL RETURNING id", [empId, vac.id]);
    if (!upd.rows.length) throw new DomainError("Vaga preenchida por outra operação simultânea");
    if (input.candidateId) await q.query("UPDATE candidates SET status='hired', reserve_station_id=NULL WHERE id=$1", [input.candidateId]);
    const plan = input.plan !== undefined ? input.plan : await computePlanFor(q, input, vac.station_id, vac.shift_start, vac.shift_end);
    await savePlan(q, empId, vac.station_id, plan);
    await audit(q, userId, "employee.admit", "employee", empId, { vacancyId: vac.id, stationId: vac.station_id, candidateId: input.candidateId ?? null });
    return empId;
  });
}

export async function dismiss(db: Db, userId: number | null, employeeId: number, opts: { date?: string; reason?: string; reopenVacancy: boolean }) {
  return db.tx(async (q) => {
    const e = await q.query<{ station_id: number; role: string; shift_start: number; shift_end: number; status: string }>(
      "SELECT station_id, role, shift_start, shift_end, status FROM employees WHERE id=$1 FOR UPDATE", [employeeId]);
    const emp = e.rows[0];
    if (!emp || emp.status !== "active") throw new DomainError("Funcionário não está ativo");
    const vt = await getVtSettings(q);
    await q.query(`UPDATE employees SET status='dismissed', dismissed_at=COALESCE($2::date, CURRENT_DATE), dismissal_reason=$3,
        retention_until=COALESCE($2::date, CURRENT_DATE) + $4::int, updated_at=now() WHERE id=$1`, [employeeId, opts.date ?? null, opts.reason ?? null, vt.retentionDays]);
    // Libera a vaga ocupada (mantém o histórico do vínculo via audit_log)
    await q.query("UPDATE vacancies SET status='closed', employee_id=NULL, closed_at=now() WHERE employee_id=$1", [employeeId]);
    await q.query("DELETE FROM commute_plans WHERE employee_id=$1", [employeeId]);
    let newVacancyId: number | null = null;
    if (opts.reopenVacancy) {
      const r = await q.query<{ id: number }>("INSERT INTO vacancies (station_id, role, shift_start, shift_end, notes) VALUES ($1,$2,$3,$4,$5) RETURNING id",
        [emp.station_id, emp.role, emp.shift_start, emp.shift_end, "Reaberta por desligamento"]);
      newVacancyId = r.rows[0].id;
    }
    await audit(q, userId, "employee.dismiss", "employee", employeeId, { stationId: emp.station_id, reopenedVacancyId: newVacancyId });
    const suggestions = newVacancyId ? await reserveSuggestions(q, emp.station_id, emp.role, emp.shift_start, emp.shift_end) : [];
    return { newVacancyId, suggestions };
  });
}

/** Reservas compatíveis com o cargo/turno: primeiro as do próprio posto, depois as que têm o posto como opção compatível na análise. */
export async function reserveSuggestions(q: Queryable, stationId: number, role: string, shiftStart: number, shiftEnd: number) {
  const r = await q.query<{ id: number; name: string; role: string; reserve_station_id: number | null; analysis: { options?: { stationId: number; group: string; plan?: { durationMin: number | null } }[] } | null; approved_at: string }>(
    `SELECT id, name, role, reserve_station_id, analysis, approved_at FROM candidates
     WHERE status IN ('reserve','analyzed') AND lower(role) = lower($1) AND shift_start = $2 AND shift_end = $3 ORDER BY approved_at`, [role, shiftStart, shiftEnd]);
  return r.rows
    .map((c) => {
      const opt = c.analysis?.options?.find((o) => o.stationId === stationId && o.group !== "incompatible" && o.group !== "pending");
      return { id: c.id, name: c.name, sameStation: c.reserve_station_id === stationId, compatible: !!opt, durationMin: opt?.plan?.durationMin ?? null, approvedAt: c.approved_at };
    })
    .filter((c) => c.sameStation || c.compatible)
    .sort((a, b) => Number(b.sameStation) - Number(a.sameStation) || (a.durationMin ?? 999) - (b.durationMin ?? 999));
}

/** Transfere para uma vaga aberta de outro posto (ou do mesmo posto com outro turno). Atualiza as duas unidades e recalcula o transporte. */
export async function transfer(db: Db, userId: number | null, employeeId: number, targetVacancyId: number, reopenOrigin: boolean) {
  return db.tx(async (q) => {
    const e = await q.query<{ station_id: number; role: string; shift_start: number; shift_end: number; status: string; lat: number | null; lon: number | null }>(
      "SELECT station_id, role, shift_start, shift_end, status, lat, lon FROM employees WHERE id=$1 FOR UPDATE", [employeeId]);
    const emp = e.rows[0];
    if (!emp || emp.status !== "active") throw new DomainError("Funcionário não está ativo");
    const v = await q.query<{ station_id: number; role: string; shift_start: number; shift_end: number; status: string }>(
      "SELECT station_id, role, shift_start, shift_end, status FROM vacancies WHERE id=$1 FOR UPDATE", [targetVacancyId]);
    const vac = v.rows[0];
    if (!vac || vac.status !== "open") throw new DomainError("A vaga de destino não está aberta");
    await q.query("UPDATE vacancies SET status='closed', employee_id=NULL, closed_at=now() WHERE employee_id=$1", [employeeId]);
    const upd = await q.query("UPDATE vacancies SET status='filled', employee_id=$1, closed_at=now() WHERE id=$2 AND status='open' AND employee_id IS NULL RETURNING id", [employeeId, targetVacancyId]);
    if (!upd.rows.length) throw new DomainError("Vaga de destino preenchida por outra operação");
    await q.query("UPDATE employees SET station_id=$1, role=$2, shift_start=$3, shift_end=$4, updated_at=now() WHERE id=$5",
      [vac.station_id, vac.role, vac.shift_start, vac.shift_end, employeeId]);
    let reopened: number | null = null;
    if (reopenOrigin) {
      const r = await q.query<{ id: number }>("INSERT INTO vacancies (station_id, role, shift_start, shift_end, notes) VALUES ($1,$2,$3,$4,'Reaberta por transferência') RETURNING id",
        [emp.station_id, emp.role, emp.shift_start, emp.shift_end]);
      reopened = r.rows[0].id;
    }
    const plan = await computePlanFor(q, emp, vac.station_id, vac.shift_start, vac.shift_end);
    const vtStatus = await savePlan(q, employeeId, vac.station_id, plan);
    await audit(q, userId, "employee.transfer", "employee", employeeId, { from: emp.station_id, to: vac.station_id, reopened });
    return { reopened, vtStatus };
  });
}

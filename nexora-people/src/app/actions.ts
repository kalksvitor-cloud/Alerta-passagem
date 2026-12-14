"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AuthError, can, createUser, login, logout, requireUser, Role, setSessionCookie, validatePasswordStrength } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { admit, closeVacancy, DomainError, dismiss, nearestStations, openVacancy, recomputeEmployee, reserveSuggestions, stationDetail, transfer, upsertStation, StationInput } from "@/lib/services/board";
import { geocode, normalizeCep } from "@/lib/services/geocode";
import { addToReserve, analyzeCandidate, cancelReferral, CandidateInput, createCandidate, hireReferred, referCandidate } from "@/lib/services/hiring";
import { commitImport, ImportMode, parseUpload } from "@/lib/services/importer";
import { audit, setSetting } from "@/lib/services/settings";
import { setAdjustment } from "@/lib/services/vt";
import type { IntegrationRule, VtPolicy } from "@/lib/transit/policy";
import type { VtSettings } from "@/lib/services/settings";

export type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

async function act<T>(fn: () => Promise<T>, paths: string[] = []): Promise<Result<T>> {
  try {
    const data = await fn();
    paths.forEach((p) => revalidatePath(p));
    return { ok: true, data };
  } catch (e) {
    if (e instanceof DomainError || e instanceof AuthError) return { ok: false, error: e.message };
    const msg = e instanceof Error ? e.message : "";
    if (/duplicate key|unique/i.test(msg)) return { ok: false, error: "Registro duplicado: já existe um item com esses dados" };
    if (/serializ|could not serialize/i.test(msg)) return { ok: false, error: "Outra operação alterou estes dados ao mesmo tempo. Tente novamente." };
    console.error("[acao] falha:", e instanceof Error ? e.name : "erro"); // sem dados pessoais nos logs
    return { ok: false, error: "Não foi possível concluir a operação" };
  }
}

// ---------- Autenticação ----------
export async function loginAction(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const r = await login(String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
  if (!r.ok) return { error: r.error };
  await setSessionCookie(r.token);
  redirect("/vagas");
}
export async function logoutAction() {
  await logout();
  redirect("/login");
}

// ---------- Quadro de vagas ----------
export async function stationDetailAction(id: number) {
  return act(async () => {
    await requireUser();
    return stationDetail(await getDb(), id);
  });
}

export async function saveStationAction(input: StationInput & { lat?: number | null; lon?: number | null }, id?: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    let { lat, lon } = input;
    let located = lat != null && lon != null;
    if (!located && input.address) {
      const g = await geocode(db, input.address, input.cep, input.city);
      if (g.found) { lat = g.lat; lon = g.lon; located = true; }
    }
    const sid = await upsertStation(db, u.id, { ...input, cep: normalizeCep(input.cep), lat, lon }, id);
    return { id: sid, located };
  }, ["/vagas"]);
}

export async function openVacancyAction(stationId: number, role: string, shiftStart: number, shiftEnd: number, quantity = 1, notes = "") {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    const n = Math.min(Math.max(1, Math.floor(quantity)), 20);
    for (let i = 0; i < n; i++) await openVacancy(db, u.id, stationId, role, shiftStart, shiftEnd, notes);
    return n;
  }, ["/vagas", "/contratacao"]);
}

export async function closeVacancyAction(vacancyId: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    await closeVacancy(await getDb(), u.id, vacancyId);
  }, ["/vagas"]);
}

export async function admitAction(input: { vacancyId: number; name: string; phone: string; address: string; city?: string; cep: string; scale: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null; hiredAt?: string }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    if (input.name.trim().length < 3) throw new DomainError("Informe o nome do funcionário");
    const db = await getDb();
    const g: { found: boolean; lat?: number; lon?: number } = input.address ? await geocode(db, input.address, input.cep, input.city) : { found: false };
    const id = await admit(db, u.id, { ...input, cep: normalizeCep(input.cep), lat: g.found ? g.lat! : null, lon: g.found ? g.lon! : null });
    return { id, located: g.found };
  }, ["/vagas", "/vale-transporte"]);
}

/** Cadastro normal de funcionário pelo RH: usa uma vaga aberta compatível ou registra a posição no quadro. */
export async function registerEmployeeAction(input: { stationId: number; role: string; shiftStart: number; shiftEnd: number; name: string; phone: string; address: string; city?: string; cep: string; scale: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null; hiredAt?: string }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    if (input.name.trim().length < 3) throw new DomainError("Informe o nome completo do funcionário");
    if (input.address.trim().length < 5) throw new DomainError("Informe o endereço residencial (rua, número e bairro)");
    if (!input.role.trim()) throw new DomainError("Informe o cargo");
    const db = await getDb();
    const open = await db.query<{ id: number }>(
      "SELECT id FROM vacancies WHERE station_id=$1 AND status='open' AND lower(role)=lower($2) AND shift_start=$3 AND shift_end=$4 ORDER BY opened_at LIMIT 1",
      [input.stationId, input.role.trim(), input.shiftStart, input.shiftEnd]);
    const created = !open.rows[0];
    const vacancyId = open.rows[0]?.id ?? await openVacancy(db, u.id, input.stationId, input.role, input.shiftStart, input.shiftEnd, "Criada no cadastro de funcionário");
    const g: { found: boolean; lat?: number; lon?: number } = await geocode(db, input.address, input.cep, input.city);
    try {
      const id = await admit(db, u.id, { vacancyId, name: input.name, phone: input.phone, address: input.address.trim(), city: input.city, cep: normalizeCep(input.cep),
        lat: g.found ? g.lat! : null, lon: g.found ? g.lon! : null, scale: input.scale, customDays: input.customDays, hiredAt: input.hiredAt });
      return { id, located: g.found, usedOpenVacancy: !created };
    } catch (e) {
      if (created) await db.query("UPDATE vacancies SET status='closed', closed_at=now() WHERE id=$1 AND status='open'", [vacancyId]);
      throw e;
    }
  }, ["/vagas", "/vale-transporte"]);
}

/** Localiza a residência e devolve os postos mais perto (qualquer cidade), com o trajeto de ônibus dos primeiros. */
export async function nearestStationsAction(input: { address: string; cep: string; city?: string; role?: string; shiftStart?: number; shiftEnd?: number; lat?: number | null; lon?: number | null }) {
  return act(async () => {
    await requireUser(can.operate);
    const db = await getDb();
    let lat = input.lat ?? null, lon = input.lon ?? null;
    if (lat == null || lon == null) {
      if (input.address.trim().length < 5) throw new DomainError("Informe o endereço residencial (rua, número e bairro)");
      const g = await geocode(db, input.address, input.cep, input.city);
      if (!g.found) return { found: false as const, error: g.error ?? null, stations: [] };
      lat = g.lat!; lon = g.lon!;
    }
    const stations = await nearestStations(db, { lat, lon }, { role: input.role, shiftStart: input.shiftStart, shiftEnd: input.shiftEnd });
    return { found: true as const, error: null, stations };
  });
}

/** Localização manual da residência quando o endereço não é encontrado no mapa. */
export async function setEmployeeLocationAction(employeeId: number, lat: number, lon: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    if (!(lat < -19 && lat > -21 && lon < -43 && lon > -45)) throw new DomainError("Coordenadas fora da região de BH e entorno");
    const db = await getDb();
    await db.query("UPDATE employees SET lat=$1, lon=$2, updated_at=now() WHERE id=$3", [lat, lon, employeeId]);
    const status = await recomputeEmployee(db, employeeId);
    await audit(db, u.id, "employee.manual_location", "employee", employeeId);
    return status;
  }, ["/vale-transporte", "/vagas"]);
}

export async function dismissAction(employeeId: number, opts: { date?: string; reason?: string; reopenVacancy: boolean }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    return dismiss(await getDb(), u.id, employeeId, opts);
  }, ["/vagas", "/vale-transporte", "/contratacao"]);
}

export async function transferAction(employeeId: number, targetVacancyId: number, reopenOrigin: boolean) {
  return act(async () => {
    const u = await requireUser(can.operate);
    return transfer(await getDb(), u.id, employeeId, targetVacancyId, reopenOrigin);
  }, ["/vagas", "/vale-transporte"]);
}

export async function openVacanciesAction() {
  return act(async () => {
    await requireUser();
    const r = await (await getDb()).query<{ id: number; station_id: number; station_name: string; role: string; shift_start: number; shift_end: number }>(
      "SELECT v.id, v.station_id, s.name AS station_name, v.role, v.shift_start, v.shift_end FROM vacancies v JOIN stations s ON s.id = v.station_id WHERE v.status='open' ORDER BY s.name, v.role");
    return r.rows;
  });
}

export async function suggestionsAction(stationId: number, role: string, shiftStart: number, shiftEnd: number) {
  return act(async () => {
    await requireUser();
    return reserveSuggestions(await getDb(), stationId, role, shiftStart, shiftEnd);
  });
}

// ---------- Importação ----------
export async function previewImportAction(fd: FormData) {
  return act(async () => {
    await requireUser(can.operate);
    const file = fd.get("file");
    if (!(file instanceof File)) throw new DomainError("Selecione um arquivo");
    if (file.size > 10 * 1024 * 1024) throw new DomainError("Arquivo acima de 10 MB");
    return parseUpload(file.name, Buffer.from(await file.arrayBuffer()));
  });
}
export async function commitImportAction(mode: ImportMode, rows: Record<string, string>[], mapping: Record<string, string>, dryRun: boolean) {
  return act(async () => {
    const u = await requireUser(can.operate);
    return commitImport(await getDb(), u.id, mode, rows, mapping, dryRun);
  }, dryRun ? [] : ["/vagas", "/vale-transporte"]);
}

// ---------- Contratação inteligente ----------
export async function createCandidateAction(input: CandidateInput) {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    const id = await createCandidate(db, u.id, input);
    const analysis = await analyzeCandidate(db, u.id, id);
    return { id, analysis };
  }, ["/contratacao"]);
}
export async function analyzeAction(candidateId: number, coords?: { lat: number; lon: number }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    if (coords) {
      await db.query("UPDATE candidates SET lat=$1, lon=$2, geocode_label='Localização informada manualmente pelo RH' WHERE id=$3", [coords.lat, coords.lon, candidateId]);
      await audit(db, u.id, "candidate.manual_location", "candidate", candidateId);
    }
    return analyzeCandidate(db, u.id, candidateId);
  }, ["/contratacao"]);
}
export async function candidateAction(id: number) {
  return act(async () => {
    const u = await requireUser();
    const r = await (await getDb()).query("SELECT id, name, phone, address, city, cep, role, shift_start, shift_end, scale, availability, approved_at, status, reserve_station_id, referred_vacancy_id, analysis, analyzed_at, is_demo, geocode_label FROM candidates WHERE id=$1", [id]);
    const c = r.rows[0] as Record<string, unknown> | undefined;
    if (!c) throw new DomainError("Candidato não encontrado");
    if (!can.viewPersonalData(u.role)) { c.phone = "•••"; c.address = "Restrito ao RH"; c.cep = ""; c.city = ""; }
    return c;
  });
}
export async function referAction(candidateId: number, vacancyId: number, exception?: string) {
  return act(async () => {
    const u = await requireUser(can.operate);
    await referCandidate(await getDb(), u.id, candidateId, vacancyId, exception?.trim() || undefined);
  }, ["/contratacao", "/vagas"]);
}
export async function cancelReferralAction(candidateId: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    await cancelReferral(await getDb(), u.id, candidateId);
  }, ["/contratacao", "/vagas"]);
}
export async function reserveAction(candidateId: number, stationId: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    await addToReserve(await getDb(), u.id, candidateId, stationId);
  }, ["/contratacao", "/vagas"]);
}
export async function hireReferredAction(candidateId: number, opts: { scale?: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null; hiredAt?: string }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    return hireReferred(await getDb(), u.id, candidateId, opts);
  }, ["/contratacao", "/vagas", "/vale-transporte"]);
}
export async function archiveCandidateAction(candidateId: number) {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    await db.query("UPDATE candidates SET status='archived', reserve_station_id=NULL WHERE id=$1 AND status NOT IN ('hired','referred')", [candidateId]);
    await audit(db, u.id, "candidate.archive", "candidate", candidateId);
  }, ["/contratacao", "/vagas"]);
}

// ---------- Vale-transporte ----------
export async function vtDetailAction(employeeId: number) {
  return act(async () => {
    const u = await requireUser();
    const r = await (await getDb()).query<Record<string, unknown> & { plan: Record<string, unknown> }>(
      `SELECT e.id, e.name, e.role, e.shift_start, e.shift_end, e.scale, e.custom_days, e.hired_at, e.address, e.city, e.cep, e.phone, e.is_demo, s.name AS station_name, s.address AS station_address,
        cp.status, cp.daily_cents, cp.plan, cp.exception_reason, cp.computed_at
       FROM employees e JOIN stations s ON s.id=e.station_id LEFT JOIN commute_plans cp ON cp.employee_id=e.id WHERE e.id=$1`, [employeeId]);
    const d = r.rows[0];
    if (!d) throw new DomainError("Funcionário não encontrado");
    if (!can.viewPersonalData(u.role)) {
      d.address = "Restrito ao RH"; d.phone = "•••"; d.cep = ""; d.city = "";
      // remove a coordenada exata da residência do mapa para perfis de consulta
      const strip = (dir: { journey?: { legs?: { fromName: string; fromLat: number; fromLon: number; toName: string; toLat: number; toLon: number }[] } }) =>
        dir?.journey?.legs?.forEach((l) => {
          if (l.fromName === "Residência") { l.fromLat = Math.round(l.fromLat * 100) / 100; l.fromLon = Math.round(l.fromLon * 100) / 100; }
          if (l.toName === "Residência") { l.toLat = Math.round(l.toLat * 100) / 100; l.toLon = Math.round(l.toLon * 100) / 100; }
        });
      strip(d.plan?.outbound as never); strip(d.plan?.inbound as never);
    }
    return d;
  });
}
export async function setAdjustmentAction(employeeId: number, month: string, a: { daysOverride: number | null; daysOff: number; notes: string }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    if (!/^\d{4}-\d{2}$/.test(month)) throw new DomainError("Mês inválido");
    if (a.daysOff < 0 || a.daysOff > 31 || (a.daysOverride != null && (a.daysOverride < 0 || a.daysOverride > 31))) throw new DomainError("Quantidade de dias inválida");
    const db = await getDb();
    await setAdjustment(db, employeeId, month, a);
    await audit(db, u.id, "vt.adjust", "employee", employeeId, { month, daysOverride: a.daysOverride, daysOff: a.daysOff });
  }, ["/vale-transporte"]);
}
export async function setExceptionAction(employeeId: number, reason: string) {
  return act(async () => {
    const u = await requireUser(can.operate);
    if (reason.trim().length < 10) throw new DomainError("Descreva a justificativa da exceção (mín. 10 caracteres)");
    const db = await getDb();
    const r = await db.query("UPDATE commute_plans SET status='exception', exception_reason=$1, exception_by=$2 WHERE employee_id=$3 RETURNING id", [reason.trim(), u.id, employeeId]);
    if (!r.rows.length) throw new DomainError("Funcionário sem trajeto calculado");
    await audit(db, u.id, "vt.exception", "employee", employeeId, { reason: reason.trim() });
  }, ["/vale-transporte"]);
}
export async function updateEmployeeAction(employeeId: number, input: { address?: string; city?: string; cep?: string; scale?: "5x2" | "6x1" | "12x36" | "custom"; customDays?: number | null }) {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    if (input.address !== undefined) {
      const g = await geocode(db, input.address, input.cep ?? "", input.city);
      await db.query("UPDATE employees SET address=$1, cep=$2, lat=$3, lon=$4, city=$6, updated_at=now() WHERE id=$5",
        [input.address, normalizeCep(input.cep ?? ""), g.found ? g.lat : null, g.found ? g.lon : null, employeeId, input.city?.trim() || "Belo Horizonte"]);
      await db.query("UPDATE commute_plans SET status='manual_review' WHERE employee_id=$1 AND status='exception'", [employeeId]);
    }
    if (input.scale) await db.query("UPDATE employees SET scale=$1, custom_days=$2, updated_at=now() WHERE id=$3", [input.scale, input.customDays ?? null, employeeId]);
    const status = await recomputeEmployee(db, employeeId);
    await audit(db, u.id, "employee.update", "employee", employeeId, { addressChanged: input.address !== undefined, scale: input.scale ?? null });
    return status;
  }, ["/vale-transporte", "/vagas"]);
}
export async function recomputeAllAction() {
  return act(async () => {
    const u = await requireUser(can.operate);
    const db = await getDb();
    const ids = (await db.query<{ id: number; lat: number | null; address: string; city: string; cep: string }>("SELECT id, lat, address, city, cep FROM employees WHERE status='active'")).rows;
    for (const e of ids) {
      if (e.lat == null && e.address) {
        const g = await geocode(db, e.address, e.cep, e.city);
        if (g.found) await db.query("UPDATE employees SET lat=$1, lon=$2 WHERE id=$3", [g.lat, g.lon, e.id]);
      }
      await recomputeEmployee(db, e.id);
    }
    await audit(db, u.id, "vt.recompute_all", "employee", null, { count: ids.length });
    return ids.length;
  }, ["/vale-transporte"]);
}

// ---------- Configurações (admin) ----------
export async function saveSettingsAction(key: "policy" | "integration" | "vt", value: VtPolicy | IntegrationRule[] | VtSettings) {
  return act(async () => {
    const u = await requireUser(can.admin);
    const db = await getDb();
    await setSetting(db, key, value, u.id);
    await audit(db, u.id, "settings.update", "settings", null, { key });
  }, ["/configuracoes", "/vale-transporte"]);
}
export async function createUserAction(input: { email: string; name: string; role: Role; password: string }) {
  return act(async () => {
    const u = await requireUser(can.admin);
    if (!validatePasswordStrength(input.password)) throw new DomainError("Senha fraca: mínimo 10 caracteres, com letras e números");
    if (!["admin", "rh", "financeiro"].includes(input.role)) throw new DomainError("Perfil inválido");
    const db = await getDb();
    const id = await createUser(db, input.email, input.name, input.role, input.password);
    await audit(db, u.id, "user.create", "user", id, { role: input.role });
  }, ["/configuracoes"]);
}
export async function toggleUserAction(userId: number, active: boolean) {
  return act(async () => {
    const u = await requireUser(can.admin);
    if (userId === u.id) throw new DomainError("Você não pode desativar o próprio usuário");
    const db = await getDb();
    await db.query("UPDATE users SET active=$1 WHERE id=$2", [active, userId]);
    if (!active) await db.query("DELETE FROM sessions WHERE user_id=$1", [userId]);
    await audit(db, u.id, active ? "user.activate" : "user.deactivate", "user", userId);
  }, ["/configuracoes"]);
}

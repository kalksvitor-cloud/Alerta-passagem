import { beforeEach, describe, expect, it } from "vitest";
import { Db, openDb } from "../../src/lib/db";
import { admit, boardKpis, dismiss, DomainError, openVacancy, transfer, upsertStation } from "../../src/lib/services/board";
import { addToReserve, analyzeCandidate, createCandidate, hireReferred, referCandidate } from "../../src/lib/services/hiring";
import { vtTable, workdays } from "../../src/lib/services/vt";

let db: Db;
const base = { phone: "", address: "Rua Fictícia de Teste, 100", cep: "", lat: null, lon: null, scale: "6x1" as const, isDemo: true };

beforeEach(async () => {
  db = await openDb({ memory: true });
});

async function station(name: string) {
  return upsertStation(db, null, { name, neighborhood: "Teste", address: "", cep: "", lat: null, lon: null, is_demo: true });
}

describe("quadro de vagas", () => {
  it("contratação preenche a vaga; impede preenchimento duplicado", async () => {
    const s = await station("Posto Teste 1");
    const v = await openVacancy(db, null, s, "Frentista", 360, 840);
    await admit(db, null, { ...base, vacancyId: v, name: "Funcionário Teste A" });
    await expect(admit(db, null, { ...base, vacancyId: v, name: "Funcionário Teste B" })).rejects.toThrow(DomainError);
    const k = await boardKpis(db);
    expect(k.employees).toBe(1);
    expect(k.open).toBe(0);
  });

  it("preenchimento concorrente: só uma admissão vence", async () => {
    const s = await station("Posto Teste 2");
    const v = await openVacancy(db, null, s, "Frentista", 360, 840);
    const r = await Promise.allSettled([1, 2, 3].map((i) => admit(db, null, { ...base, vacancyId: v, name: `Concorrente ${i}` })));
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(1);
    expect((await boardKpis(db)).employees).toBe(1);
  });

  it("desligamento: remove dos ativos, reabre vaga, sugere reserva compatível e preserva histórico", async () => {
    const s = await station("Posto Teste 3");
    const v = await openVacancy(db, null, s, "Frentista", 360, 840);
    const e = await admit(db, null, { ...base, vacancyId: v, name: "Funcionário Teste C" });
    const c = await createCandidate(db, null, { name: "Reserva Teste", phone: "", address: "Rua Teste 1", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01", isDemo: true });
    await addToReserve(db, null, c, s);
    const r = await dismiss(db, null, e, { reopenVacancy: true, reason: "teste" });
    expect(r.newVacancyId).toBeTruthy();
    expect(r.suggestions.map((x) => x.id)).toContain(c);
    const k = await boardKpis(db);
    expect(k.employees).toBe(0);
    expect(k.open).toBe(1);
    const hist = await db.query<{ status: string; retention_until: string }>("SELECT status, retention_until FROM employees WHERE id=$1", [e]);
    expect(hist.rows[0].status).toBe("dismissed");
    expect(hist.rows[0].retention_until).toBeTruthy();
    expect((await vtTable(db, "2026-12")).length).toBe(0);
  });

  it("transferência atualiza as duas unidades", async () => {
    const s1 = await station("Posto Origem");
    const s2 = await station("Posto Destino");
    const v1 = await openVacancy(db, null, s1, "Frentista", 360, 840);
    const v2 = await openVacancy(db, null, s2, "Frentista", 840, 1320);
    const e = await admit(db, null, { ...base, vacancyId: v1, name: "Funcionário Transferido" });
    const r = await transfer(db, null, e, v2, true);
    expect(r.reopened).toBeTruthy();
    const emp = await db.query<{ station_id: number; shift_start: number }>("SELECT station_id, shift_start FROM employees WHERE id=$1", [e]);
    expect(emp.rows[0].station_id).toBe(s2);
    expect(emp.rows[0].shift_start).toBe(840);
    const open = await db.query<{ station_id: number }>("SELECT station_id FROM vacancies WHERE status='open'");
    expect(open.rows.map((x) => x.station_id)).toEqual([s1]);
  });

  it("nomes de posto duplicados são recusados", async () => {
    await station("Posto Duplicado");
    await expect(station("posto duplicado")).rejects.toThrow();
  });
});

describe("contratação inteligente", () => {
  it("endereço não localizado: revisão manual assistida, sem rejeitar", async () => {
    await station("Posto Teste 4");
    const c = await createCandidate(db, null, { name: "Candidato Sem Endereço", phone: "", address: "Endereço inexistente 0", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01", isDemo: true });
    const a = await analyzeCandidate(db, null, c);
    expect(a.geocode.found).toBe(false);
    expect(a.options.every((o) => o.group === "pending")).toBe(true);
    const st = await db.query<{ status: string }>("SELECT status FROM candidates WHERE id=$1", [c]);
    expect(st.rows[0].status).toBe("manual_review");
  });

  it("regra do posto mais perto de casa, em qualquer cidade (sem dados de ônibus: VT em revisão manual)", async () => {
    const mk = (name: string, city: string, lat: number, lon: number) => upsertStation(db, null, { name, neighborhood: "Teste", address: "", city, cep: "", lat, lon, is_demo: true });
    const bh = await mk("Posto BH Centro", "Belo Horizonte", -19.9191, -43.9386);
    const itaLonge = await mk("Posto Itaúna Longe", "Itaúna", -20.11, -44.62);
    const itaPerto = await mk("Posto Itaúna Perto", "Itaúna", -20.0755, -44.578);
    for (const s of [bh, itaLonge, itaPerto]) await openVacancy(db, null, s, "Frentista", 360, 840);
    const cand = (name: string, city: string, lat: number, lon: number) => createCandidate(db, null, { name, phone: "", address: "Rua Fictícia, 10", city, cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01", isDemo: true, lat, lon });

    const ita = await analyzeCandidate(db, null, await cand("Morador Itaúna", "Itaúna", -20.0720, -44.5750));
    expect(ita.options.map((o) => o.stationName)).toEqual(["Posto Itaúna Perto", "Posto Itaúna Longe", "Posto BH Centro"]);
    expect(ita.nearest?.stationId).toBe(itaPerto);
    expect(ita.recommendation).toMatchObject({ stationId: itaPerto, kind: "vacancy", pendingVt: true });
    const bhA = await analyzeCandidate(db, null, await cand("Morador BH", "Belo Horizonte", -19.925, -43.94));
    expect(bhA.recommendation?.stationId).toBe(bh);

    // trajeto pendente (sem dados oficiais) não exige exceção para encaminhar; o VT fica em revisão manual na admissão
    const c = (await db.query<{ id: number }>("SELECT id FROM candidates WHERE name='Morador Itaúna'")).rows[0].id;
    await referCandidate(db, null, c, ita.recommendation!.vacancyId!);
    const e = await hireReferred(db, null, c);
    const plan = await db.query<{ status: string; city: string }>("SELECT cp.status, e.city FROM commute_plans cp JOIN employees e ON e.id=cp.employee_id WHERE e.id=$1", [e]);
    expect(plan.rows[0]).toEqual({ status: "manual_review", city: "Itaúna" });
  });

  it("CEP inválido é recusado no cadastro", async () => {
    await expect(createCandidate(db, null, { name: "Cand Teste", phone: "", address: "Rua Teste 1", cep: "123", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01" })).rejects.toThrow(/CEP/);
  });

  it("encaminhamento fora da política exige justificativa; contratação reaproveita dados", async () => {
    const s = await station("Posto Teste 5");
    const v = await openVacancy(db, null, s, "Frentista", 360, 840);
    const c = await createCandidate(db, null, { name: "Candidato Encaminhado", phone: "31999999999", address: "Rua Teste 2", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "5x2", availability: "", approvedAt: "2026-12-01", isDemo: true });
    await analyzeCandidate(db, null, c); // sem rede/sem localização → pendente
    await referCandidate(db, null, c, v, "Exceção registrada pelo RH: teste");
    await expect(referCandidate(db, null, c, v)).rejects.toThrow();
    const e = await hireReferred(db, null, c);
    const emp = await db.query<{ phone: string; scale: string }>("SELECT phone, scale FROM employees WHERE id=$1", [e]);
    expect(emp.rows[0].phone).toBe("31999999999");
    expect(emp.rows[0].scale).toBe("5x2");
    const vt = await vtTable(db, "2026-12");
    expect(vt[0].status).toBe("manual_review");
    expect(vt[0].monthlyCents).toBeNull();
  });
});

describe("escalas e dias de trabalho", () => {
  it("5x2, 6x1, 12x36 e personalizada", () => {
    expect(workdays("5x2", "2026-12").days).toBe(23);
    expect(workdays("6x1", "2026-12").days).toBe(27);
    expect(workdays("12x36", "2026-12").days).toBe(16);
    expect(workdays("custom", "2026-12", { customDays: 20 }).days).toBe(20);
  });
  it("contratação proporcional no mês", () => {
    expect(workdays("5x2", "2026-12", { from: "2026-12-14" }).days).toBe(14);
    expect(workdays("custom", "2026-12", { customDays: 31, from: "2026-12-17" }).days).toBe(15);
  });
});

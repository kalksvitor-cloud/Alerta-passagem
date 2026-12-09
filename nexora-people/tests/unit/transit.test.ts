import { describe, expect, it } from "vitest";
import { planCommute } from "../../src/lib/transit/planner";
import { DEFAULT_INTEGRATION, DEFAULT_POLICY, fareForJourney } from "../../src/lib/transit/policy";
import { P, synthNet, LineSpec } from "../helpers";

const L = -19.9;
const A = -43.9, B = -43.88, C = -43.86, D = -43.84, E = -43.82;
const bh = (name: string, ...lons: number[]): LineSpec => ({ name, card: "BHBUS", stops: lons.map((x) => [L, x] as [number, number]) });
const ot = (name: string, ...lons: number[]): LineSpec => ({ name, card: "OTIMO", stops: lons.map((x) => [L, x] as [number, number]) });
const shift = { startMin: 8 * 60, endMin: 16 * 60 };

describe("política de vale-transporte por sentido", () => {
  it("1 BHBus: compatível", () => {
    const net = synthNet([bh("1", A, B), bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(B), shift);
    expect(p.status).toBe("compatible");
    expect(p.outbound.journey!.boardings).toBe(1);
    expect(p.dailyCents).toBe(1200);
  });

  it("2 BHBus: compatível; integração sem complemento confirmado cobra teto e sinaliza pendência", () => {
    const net = synthNet([bh("1", A, B), bh("2", B, C), bh("2v", C, B), bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(C), shift);
    expect(p.status).toBe("compatible");
    expect(p.outbound.journey!.boardings).toBe(2);
    expect(p.outbound.fare!.boardings).toBe(2);
    expect(p.dailyCents).toBe(2400);
    expect(p.pending.length).toBeGreaterThan(0);
  });

  it("integração configurada: distingue embarques de tarifas cobradas", () => {
    const net = synthNet([bh("1", A, B), bh("2", B, C), bh("2v", C, B), bh("1v", B, A)]);
    const rules = DEFAULT_INTEGRATION.map((r) => (r.card === "BHBUS" ? { ...r, complementCents: 0 } : r));
    const p = planCommute(net, P(A), P(C), shift, DEFAULT_POLICY, rules);
    expect(p.outbound.fare!.boardings).toBe(2);
    expect(p.outbound.fare!.chargedFares).toBe(1);
    expect(p.dailyCents).toBe(1200);
    expect(p.pending).toEqual([]);
  });

  it("3 BHBus: incompatível, com explicação do melhor trajeto existente", () => {
    const net = synthNet([bh("1", A, B), bh("2", B, C), bh("3", C, D), bh("3v", D, C), bh("2v", C, B), bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(D), shift);
    expect(p.status).toBe("incompatible");
    expect(p.outbound.status).toBe("incompatible");
    expect(p.outbound.bestOutsidePolicy!.journey.boardings).toBe(3);
    expect(p.outbound.check.reason).toMatch(/3 ônibus BHBus/);
    expect(p.dailyCents).toBeNull();
  });

  it("1 ÓTIMO: compatível; 2 ÓTIMO: incompatível", () => {
    const one = synthNet([ot("M1", A, B), ot("M1v", B, A)]);
    expect(planCommute(one, P(A), P(B), shift).status).toBe("compatible");
    const two = synthNet([ot("M1", A, B), ot("M2", B, C), ot("M2v", C, B), ot("M1v", B, A)]);
    const p = planCommute(two, P(A), P(C), shift);
    expect(p.status).toBe("incompatible");
    expect(p.outbound.check.reason).toMatch(/ÓTIMO/);
  });

  it("rota mista BHBus + ÓTIMO: incompatível", () => {
    const net = synthNet([bh("1", A, B), ot("M2", B, C), ot("M2v", C, B), bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(C), shift);
    expect(p.status).toBe("incompatible");
    expect(p.outbound.check.reason).toMatch(/combinado/);
  });

  it("ida compatível e volta incompatível", () => {
    // Ida direta; volta só existe com 3 embarques (C→D→E→A)
    const net = synthNet([bh("1", A, C), bh("r1", C, D), bh("r2", D, E), bh("r3", E, A)]);
    const p = planCommute(net, P(A), P(C), shift);
    expect(p.outbound.status).toBe("ok");
    expect(p.inbound.status).toBe("incompatible");
    expect(p.status).toBe("incompatible");
  });

  it("ausência de dados de transporte: análise pendente, sem inventar rota", () => {
    const net = synthNet([bh("1", A, B)]);
    const p = planCommute(net, P(D), P(E), shift);
    expect(p.status).toBe("pending");
    expect(p.outbound.journey).toBeNull();
    expect(p.outbound.status).toBe("no_route");
  });

  it("trajeto a pé curto é aceito sem cartão", () => {
    const net = synthNet([bh("1", A, B)]);
    const p = planCommute(net, P(A), P(A + 0.005), shift);
    expect(p.status).toBe("compatible");
    expect(p.dailyCents).toBe(0);
  });

  it("turno noturno 22h–06h: ida antes das 22h e volta após 06h", () => {
    const net = synthNet([bh("1", A, B), bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(B), { startMin: 22 * 60, endMin: 6 * 60 });
    expect(p.status).toBe("compatible");
    expect(p.outbound.journey!.arr).toBeLessThanOrEqual(22 * 3600 - 600);
    expect(p.inbound.journey!.dep % 86400).toBeGreaterThanOrEqual(6 * 3600);
  });

  it("sem ônibus no horário do turno: não valida", () => {
    const net = synthNet([{ ...bh("1", A, B), from: 9, to: 12 }, { ...bh("1v", B, A), from: 9, to: 12 }]);
    const p = planCommute(net, P(A), P(B), { startMin: 6 * 60, endMin: 14 * 60 });
    expect(p.status).not.toBe("compatible");
  });

  it("linha sem tarifa no GTFS: custo não é inventado", () => {
    const net = synthNet([{ ...bh("1", A, B), fareCents: null }, bh("1v", B, A)]);
    const p = planCommute(net, P(A), P(B), shift);
    expect(p.status).toBe("compatible");
    expect(p.dailyCents).toBeNull();
    expect(fareForJourney(p.outbound.journey!).pending.join()).toMatch(/sem tarifa/);
  });
});

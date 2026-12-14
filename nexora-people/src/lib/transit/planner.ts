import { CardType, DayType, Network, nearbyStops, walkMeters } from "./network";
import { Journey, Point, raptor, walkOnly } from "./raptor";
import { checkDirection, DEFAULT_INTEGRATION, DEFAULT_POLICY, fareForJourney, FareResult, IntegrationRule, PolicyCheck, VtPolicy } from "./policy";

export type DirectionStatus = "ok" | "incompatible" | "no_route";
export interface DirectionResult {
  status: DirectionStatus;
  journey: Journey | null;
  check: PolicyCheck;
  fare: FareResult | null;
  /** Melhor trajeto existente quando só há opções fora da política (informativo). */
  bestOutsidePolicy: { journey: Journey; check: PolicyCheck } | null;
}
export interface CommutePlan {
  status: "compatible" | "incompatible" | "pending";
  outbound: DirectionResult;
  inbound: DirectionResult;
  dailyCents: number | null;
  durationMin: number | null; // ida (porta a porta)
  distanceKm: number; // distância de caminhada estimada / referência, nunca prova de compatibilidade
  cards: CardType[];
  lines: string[];
  reason: string;
  pending: string[];
  source: { feeds: { feedId: string; version: string | null; builtAt: string }[]; day: DayType; computedAt: string };
}

export interface Shift { startMin: number; endMin: number } // minutos desde 00:00; endMin < startMin => vira o dia

const DAY = 86400;

function bestOf(list: (Journey | null)[]): Journey | null {
  let b: Journey | null = null;
  for (const j of list) if (j && (!b || j.arr < b.arr || (j.arr === b.arr && j.boardings < b.boardings))) b = j;
  return b;
}

function shiftJ(j: Journey, d: number): Journey {
  if (!d) return j;
  return { ...j, dep: j.dep - d, arr: j.arr - d, legs: j.legs.map((l) => ({ ...l, dep: l.dep - d, arr: l.arr - d })) };
}

/** Executa a consulta no horário t e também em t+24h (viagens noturnas codificadas após 24:00 no GTFS). */
function query(net: Network, a: Point, b: Point, t: number, rounds: number, cards: CardType[] | undefined, p: VtPolicy) {
  const out: (Journey | null)[] = [];
  for (const off of t < 6 * 3600 ? [0, DAY] : [0]) {
    const r = raptor(net, a, b, t + off, { maxRounds: rounds, cards, maxAccessWalkM: p.maxAccessWalkM });
    out.push(...r.map((j) => (j ? shiftJ(j, off) : null)));
  }
  return out;
}

function compliantModes(p: VtPolicy): { rounds: number; cards?: CardType[] }[] {
  if (p.allowMixedCards) return [{ rounds: Math.max(p.maxBhbusPerDirection, p.maxOtimoPerDirection) }];
  return [
    { rounds: p.maxBhbusPerDirection, cards: ["BHBUS"] as CardType[] },
    { rounds: p.maxOtimoPerDirection, cards: ["OTIMO"] as CardType[] },
  ].filter((m) => m.rounds > 0);
}

function direction(
  net: Network, a: Point, b: Point, mode: "arriveBy" | "departAt", t: number, p: VtPolicy, rules: IntegrationRule[],
): DirectionResult {
  const candidatesT: number[] = [];
  if (mode === "arriveBy") {
    for (let m = p.maxSearchWindowMin; m >= 0; m -= 10) candidatesT.push(t - m * 60);
  } else candidatesT.push(t);

  const accept = (j: Journey | null) => !!j && (mode === "departAt" ? j.arr - t <= p.maxSearchWindowMin * 60 : j.arr <= t);
  const pick = (cands: Journey[]) =>
    cands.sort((x, y) => (mode === "arriveBy" ? y.dep - x.dep || x.boardings - y.boardings : x.arr - y.arr || x.boardings - y.boardings))[0] ?? null;

  const ok: Journey[] = [];
  const dist = walkMeters(a.lat, a.lon, b.lat, b.lon);
  if (dist <= p.maxWalkOnlyM) {
    const w = walkOnly(a, b, 0);
    const dur = w.arr;
    ok.push(mode === "arriveBy" ? shiftJ(w, -(t - dur)) : shiftJ(w, -t));
  }
  for (const ct of candidatesT)
    for (const m of compliantModes(p)) {
      const j = bestOf(query(net, a, b, ct, m.rounds, m.cards, p));
      if (accept(j) && checkDirection(j!, p).ok) ok.push(j!);
    }
  const chosen = pick(ok);
  if (chosen) {
    return { status: "ok", journey: chosen, check: checkDirection(chosen, p), fare: fareForJourney(chosen, rules), bestOutsidePolicy: null };
  }
  // Sem opção dentro da política: busca qualquer trajeto (até 3 embarques, todos os cartões) para explicar o bloqueio.
  const any: Journey[] = [];
  for (const ct of candidatesT) {
    const j = bestOf(query(net, a, b, ct, 3, undefined, p));
    if (accept(j)) any.push(j!);
  }
  const alt = pick(any);
  if (alt) {
    const check = checkDirection(alt, p);
    return { status: "incompatible", journey: null, check, fare: null, bestOutsidePolicy: { journey: alt, check } };
  }
  const noStopsA = nearbyStops(net, a.lat, a.lon, p.maxAccessWalkM).length === 0;
  const noStopsB = nearbyStops(net, b.lat, b.lon, p.maxAccessWalkM).length === 0;
  const reason = noStopsA || noStopsB
    ? `Nenhuma parada das linhas importadas a até ${p.maxAccessWalkM} m ${noStopsA ? "da origem" : "do destino"} — fora da cobertura das linhas importadas (hoje só o BHBus municipal de Belo Horizonte). Linhas metropolitanas (ÓTIMO) e ônibus de outros municípios não têm dados oficiais abertos: revisão manual`
    : "Nenhum trajeto encontrado nos dados oficiais para este horário — requer revisão manual";
  return {
    status: "no_route",
    journey: null,
    check: { ok: false, reason },
    fare: null,
    bestOutsidePolicy: null,
  };
}

export function planCommute(
  net: Network, home: Point, work: Point, shift: Shift,
  policy: VtPolicy = DEFAULT_POLICY, rules: IntegrationRule[] = DEFAULT_INTEGRATION,
): CommutePlan {
  const start = shift.startMin * 60;
  let end = shift.endMin * 60;
  if (end <= start) end += DAY;
  const deadline = start - policy.arriveBeforeShiftMin * 60;
  const outbound = direction(net, home, work, "arriveBy", deadline < 0 ? deadline + DAY : deadline, policy, rules);
  const inbound = direction(net, work, home, "departAt", end % DAY, policy, rules);

  const pending = [...(outbound.fare?.pending ?? []), ...(inbound.fare?.pending ?? [])];
  const both = outbound.status === "ok" && inbound.status === "ok";
  const anyNoRoute = outbound.status === "no_route" || inbound.status === "no_route";
  const status = both ? "compatible" : anyNoRoute && outbound.status !== "incompatible" && inbound.status !== "incompatible" ? "pending" : "incompatible";
  const dailyCents = both && outbound.fare!.cents !== null && inbound.fare!.cents !== null ? outbound.fare!.cents + inbound.fare!.cents : null;
  const js = [outbound.journey, inbound.journey].filter(Boolean) as Journey[];
  const rides = js.flatMap((j) => j.legs).filter((l) => l.kind === "ride");
  const reason = both
    ? `Ida: ${outbound.check.reason}. Volta: ${inbound.check.reason}.`
    : [outbound.status !== "ok" && `Ida: ${outbound.check.reason}`, inbound.status !== "ok" && `Volta: ${inbound.check.reason}`].filter(Boolean).join(". ") + ".";
  return {
    status,
    outbound,
    inbound,
    dailyCents,
    durationMin: outbound.journey ? Math.round((outbound.journey.arr - outbound.journey.dep) / 60) : null,
    distanceKm: Math.round(walkMeters(home.lat, home.lon, work.lat, work.lon) / 100) / 10,
    cards: [...new Set(rides.map((r) => (r.kind === "ride" ? r.card : "BHBUS")))] as CardType[],
    lines: [...new Set(rides.map((r) => (r.kind === "ride" ? r.route : "")))],
    reason,
    pending: [...new Set(pending)],
    source: {
      feeds: net.sources.map((s) => ({ feedId: s.feedId, version: s.feedVersion, builtAt: s.builtAt })),
      day: net.day,
      computedAt: new Date().toISOString(),
    },
  };
}

export const fmtTime = (sec: number) => {
  const s = ((sec % DAY) + DAY) % DAY;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};

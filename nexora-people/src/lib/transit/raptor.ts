import { CardType, Network, nearbyStops, walkMeters, walkSeconds } from "./network";

export interface WalkLeg { kind: "walk"; fromName: string; toName: string; meters: number; seconds: number; dep: number; arr: number; fromLat: number; fromLon: number; toLat: number; toLon: number }
export interface RideLeg {
  kind: "ride"; route: string; routeLong: string; headsign: string; agency: string; card: CardType; fareCents: number | null; feedId: string; color: string;
  fromStop: string; fromName: string; toStop: string; toName: string; dep: number; arr: number; stopsCount: number;
  fromLat: number; fromLon: number; toLat: number; toLon: number; path: [number, number][];
}
export type Leg = WalkLeg | RideLeg;
export interface Journey { dep: number; arr: number; legs: Leg[]; boardings: number; walkMeters: number }

interface Label { kind: "access" | "ride" | "walk"; from: number; fromRound?: number; p?: number; trip?: number; bi?: number; ai?: number; m?: number; sec?: number }

const INF = 0x3fffffff;

export interface Point { lat: number; lon: number; name: string }
export interface QueryOptions {
  maxRounds: number;
  cards?: CardType[]; // restringe linhas usadas
  maxAccessWalkM: number;
  minTransferSec?: number;
}

/**
 * RAPTOR (Delling et al.) — retorna, para cada número de embarques k (1..maxRounds), a jornada de chegada mais cedo.
 * Determinístico: em empates mantém o primeiro rótulo encontrado.
 */
export function raptor(net: Network, from: Point, to: Point, depSec: number, opt: QueryOptions): (Journey | null)[] {
  const N = net.stopId.length;
  const K = opt.maxRounds;
  const minTr = opt.minTransferSec ?? 60;
  const allowed = opt.cards ? new Set(opt.cards) : null;
  const tau: Int32Array[] = Array.from({ length: K + 1 }, () => new Int32Array(N).fill(INF));
  const lab: (Label | undefined)[][] = Array.from({ length: K + 1 }, () => new Array(N));
  const best = new Int32Array(N).fill(INF);
  // melhor chegada até a rodada anterior (e em qual rodada), usada para embarcar
  const prevTau = new Int32Array(N).fill(INF);
  const prevRound = new Int8Array(N);

  const access = nearbyStops(net, from.lat, from.lon, opt.maxAccessWalkM);
  const egress = nearbyStops(net, to.lat, to.lon, opt.maxAccessWalkM);
  const egressMap = new Map(egress.map((e) => [e.stop, e]));
  let marked = new Set<number>();
  for (const a of access) {
    const t = depSec + a.sec;
    if (t < tau[0][a.stop]) {
      tau[0][a.stop] = t; best[a.stop] = t;
      lab[0][a.stop] = { kind: "access", from: -1, m: a.m, sec: a.sec };
      marked.add(a.stop);
    }
  }
  let bestTarget = INF;
  const targetAt = (k: number) => {
    let b = INF;
    for (const e of egress) if (tau[k][e.stop] < INF) b = Math.min(b, tau[k][e.stop] + e.sec);
    return b;
  };

  for (let k = 1; k <= K; k++) {
    for (const s of marked) if (tau[k - 1][s] < prevTau[s]) { prevTau[s] = tau[k - 1][s]; prevRound[s] = k - 1; }
    // coleta padrões a percorrer
    const q = new Map<number, number>();
    for (const s of marked)
      for (const { p, i } of net.stopPatterns[s]) {
        if (allowed && !allowed.has(net.routes[net.patterns[p].route].card)) continue;
        const cur = q.get(p);
        if (cur === undefined || i < cur) q.set(p, i);
      }
    const next = new Set<number>();
    for (const [pi, start] of q) {
      const p = net.patterns[pi];
      const L = p.stops.length;
      let trip = -1;
      let bi = -1;
      let boardRound = 0;
      for (let i = start; i < L; i++) {
        const s = p.stops[i];
        if (trip >= 0) {
          const arr = p.times[trip * L + i];
          if (arr < Math.min(best[s], bestTarget)) {
            tau[k][s] = arr; best[s] = arr;
            lab[k][s] = { kind: "ride", from: p.stops[bi], fromRound: boardRound, p: pi, trip, bi, ai: i };
            next.add(s);
          }
        }
        // pode embarcar mais cedo nesta parada?
        const prev = prevTau[s];
        const extra = prev < INF && lab[prevRound[s]][s]?.kind === "ride" ? minTr : 0;
        if (prev < INF && (trip < 0 || prev + extra <= p.times[trip * L + i])) {
          const ready = prev + extra;
          // busca a primeira viagem que parte após "ready"
          let lo = 0, hi = p.nTrips - 1, found = -1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (p.times[mid * L + i] >= ready) { found = mid; hi = mid - 1; } else lo = mid + 1;
          }
          // FIFO não é garantido em feeds reais: procura linearmente a partir de found a viagem com chegada mais cedo adiante
          if (found >= 0 && (trip < 0 || found < trip)) { trip = found; bi = i; boardRound = prevRound[s]; }
        }
      }
    }
    // caminhadas de transferência
    for (const s of [...next]) {
      for (const f of net.footpaths[s]) {
        const t = tau[k][s] + f.sec;
        if (t < Math.min(best[f.to], bestTarget) && t < tau[k][f.to]) {
          tau[k][f.to] = t; best[f.to] = t;
          lab[k][f.to] = { kind: "walk", from: s, m: f.m, sec: f.sec };
          next.add(f.to);
        }
      }
    }
    bestTarget = Math.min(bestTarget, targetAt(k));
    marked = next;
    if (!marked.size) break;
  }

  const results: (Journey | null)[] = [];
  for (let k = 1; k <= K; k++) {
    let bestE: { stop: number; sec: number; m: number } | null = null;
    let bestArr = INF;
    for (const e of egress) {
      const t = tau[k][e.stop];
      if (t < INF && t + e.sec < bestArr) { bestArr = t + e.sec; bestE = e; }
    }
    if (!bestE) { results.push(null); continue; }
    results.push(reconstruct(net, lab, tau, k, bestE, from, to, depSec, egressMap));
  }
  return results;
}

function reconstruct(
  net: Network, lab: (Label | undefined)[][], tau: Int32Array[], k: number,
  e: { stop: number; sec: number; m: number }, from: Point, to: Point, depSec: number,
  _egress: Map<number, unknown>,
): Journey | null {
  const legs: Leg[] = [];
  let s = e.stop;
  let r = k;
  const stopPt = (x: number) => ({ lat: net.lat[x], lon: net.lon[x], name: net.stopName[x] });
  legs.push(walk(stopPt(s), to, e.m, e.sec, tau[k][s]));
  let guard = 0;
  while (guard++ < 50) {
    const l = lab[r][s];
    if (!l) return null;
    if (l.kind === "access") {
      legs.push(walk(from, stopPt(s), l.m!, l.sec!, depSec));
      break;
    }
    if (l.kind === "walk") {
      legs.push(walk(stopPt(l.from), stopPt(s), l.m!, l.sec!, tau[r][l.from]));
      s = l.from;
      continue;
    }
    const p = net.patterns[l.p!];
    const L = p.stops.length;
    const route = net.routes[p.route];
    const fs = p.stops[l.bi!];
    legs.push({
      kind: "ride", route: route.short, routeLong: route.long, headsign: p.headsign, agency: route.agency, card: route.card,
      fareCents: route.fareCents, feedId: route.feedId, color: route.color,
      fromStop: net.stopId[fs], fromName: net.stopName[fs], toStop: net.stopId[s], toName: net.stopName[s],
      dep: p.times[l.trip! * L + l.bi!], arr: p.times[l.trip! * L + l.ai!], stopsCount: l.ai! - l.bi!,
      fromLat: net.lat[fs], fromLon: net.lon[fs], toLat: net.lat[s], toLon: net.lon[s],
      path: Array.from(p.stops.subarray(l.bi!, l.ai! + 1), (x) => [Math.round(net.lat[x] * 1e5) / 1e5, Math.round(net.lon[x] * 1e5) / 1e5] as [number, number]),
    });
    s = fs;
    r = l.fromRound!;
  }
  legs.reverse();
  // ajusta horários da caminhada de acesso para "sair de casa no último momento"
  const firstRide = legs.find((x) => x.kind === "ride") as RideLeg | undefined;
  if (firstRide && legs[0].kind === "walk") {
    legs[0].arr = firstRide.dep;
    legs[0].dep = firstRide.dep - legs[0].seconds;
  }
  const merged = legs.filter((x) => !(x.kind === "walk" && x.meters === 0));
  return {
    dep: merged[0].dep,
    arr: merged[merged.length - 1].arr,
    legs: merged,
    boardings: merged.filter((x) => x.kind === "ride").length,
    walkMeters: merged.reduce((a, x) => a + (x.kind === "walk" ? x.meters : 0), 0),
  };
}

function walk(a: Point, b: Point, m: number, sec: number, dep: number): WalkLeg {
  return { kind: "walk", fromName: a.name, toName: b.name, meters: m, seconds: sec, dep, arr: dep + sec, fromLat: a.lat, fromLon: a.lon, toLat: b.lat, toLon: b.lon };
}

export function walkOnly(from: Point, to: Point, dep: number): Journey {
  const m = walkMeters(from.lat, from.lon, to.lat, to.lon);
  const sec = walkSeconds(m);
  return { dep, arr: dep + sec, legs: [walk(from, to, m, sec, dep)], boardings: 0, walkMeters: m };
}

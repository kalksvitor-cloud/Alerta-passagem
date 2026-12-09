import fs from "node:fs";
import path from "node:path";

export type CardType = "BHBUS" | "OTIMO";
export type DayType = "weekday" | "saturday" | "sunday";

export interface RouteMeta {
  id: string;
  short: string;
  long: string;
  agency: string;
  fareCents: number | null;
  color: string;
  card: CardType;
  feedId: string;
}
export interface Pattern {
  route: number;
  headsign: string;
  stops: Int32Array;
  times: Int32Array; // times[trip * len + i]
  nTrips: number;
}
export interface FeedSource {
  feedId: string;
  cardType: CardType;
  sourceUrl: string | null;
  feedVersion: string | null;
  feedPublisher: string | null;
  builtAt: string;
}
export interface Network {
  day: DayType;
  stopId: string[];
  stopName: string[];
  lat: Float64Array;
  lon: Float64Array;
  routes: RouteMeta[];
  patterns: Pattern[];
  stopPatterns: { p: number; i: number }[][];
  footpaths: { to: number; sec: number; m: number }[][];
  grid: Map<string, number[]>;
  sources: FeedSource[];
}

export const WALK_SPEED_MS = 1.2; // ~4,3 km/h
export const WALK_DETOUR = 1.3; // fator de sinuosidade aplicado à distância geodésica (estimativa declarada)
const TRANSFER_RADIUS_M = 300;
const GRID = 0.005; // ~550 m

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR;
  const dLon = (lon2 - lon1) * toR;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export const walkMeters = (lat1: number, lon1: number, lat2: number, lon2: number) =>
  Math.round(haversineM(lat1, lon1, lat2, lon2) * WALK_DETOUR);
export const walkSeconds = (m: number) => Math.round(m / WALK_SPEED_MS);

const gkey = (lat: number, lon: number) => `${Math.floor(lat / GRID)}:${Math.floor(lon / GRID)}`;

export function nearbyStops(net: Network, lat: number, lon: number, maxWalkM: number) {
  const out: { stop: number; m: number; sec: number }[] = [];
  const r = Math.ceil(maxWalkM / WALK_DETOUR / 550) + 1;
  const gy = Math.floor(lat / GRID);
  const gx = Math.floor(lon / GRID);
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const cell = net.grid.get(`${gy + dy}:${gx + dx}`);
      if (!cell) continue;
      for (const s of cell) {
        const m = walkMeters(lat, lon, net.lat[s], net.lon[s]);
        if (m <= maxWalkM) out.push({ stop: s, m, sec: walkSeconds(m) });
      }
    }
  return out.sort((a, b) => a.m - b.m);
}

export function dataDir() {
  return process.env.TRANSIT_DATA_DIR ?? path.join(process.cwd(), "data", "transit");
}

/** Monta a rede a partir de objetos já carregados (usado também pelos testes com redes sintéticas). */
export function buildNetwork(
  day: DayType,
  feeds: { meta: FeedSource & { stops: { id: string; name: string; lat: number; lon: number }[]; routes: Omit<RouteMeta, "card" | "feedId">[] }; patterns: { r: number; h: string; s: number[]; t: number[]; n: number }[] }[],
): Network {
  const net: Network = {
    day, stopId: [], stopName: [], lat: new Float64Array(0), lon: new Float64Array(0),
    routes: [], patterns: [], stopPatterns: [], footpaths: [], grid: new Map(), sources: [],
  };
  const lats: number[] = [];
  const lons: number[] = [];
  for (const f of feeds) {
    const so = net.stopId.length;
    const ro = net.routes.length;
    const { stops, routes, ...src } = f.meta;
    net.sources.push(src);
    for (const s of stops) {
      net.stopId.push(`${f.meta.feedId}:${s.id}`);
      net.stopName.push(s.name);
      lats.push(s.lat);
      lons.push(s.lon);
    }
    for (const r of routes) net.routes.push({ ...r, card: f.meta.cardType, feedId: f.meta.feedId });
    for (const p of f.patterns) {
      net.patterns.push({
        route: p.r + ro, headsign: p.h,
        stops: Int32Array.from(p.s.map((x) => x + so)),
        times: Int32Array.from(p.t), nTrips: p.n,
      });
    }
  }
  net.lat = Float64Array.from(lats);
  net.lon = Float64Array.from(lons);
  const N = net.stopId.length;
  net.stopPatterns = Array.from({ length: N }, () => []);
  net.patterns.forEach((p, pi) => p.stops.forEach((s, i) => net.stopPatterns[s].push({ p: pi, i })));
  for (let s = 0; s < N; s++) {
    const k = gkey(net.lat[s], net.lon[s]);
    let c = net.grid.get(k);
    if (!c) net.grid.set(k, (c = []));
    c.push(s);
  }
  net.footpaths = Array.from({ length: N }, (_, s) =>
    nearbyStops(net, net.lat[s], net.lon[s], TRANSFER_RADIUS_M)
      .filter((x) => x.stop !== s)
      .map((x) => ({ to: x.stop, sec: x.sec, m: x.m })),
  );
  return net;
}

const cache = new Map<DayType, Network>();

export function listFeeds(): string[] {
  const dir = dataDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "meta.json")));
}

/** Carrega (e mantém em memória) a rede de um tipo de dia a partir de todos os feeds importados. */
export function loadNetwork(day: DayType): Network | null {
  const hit = cache.get(day);
  if (hit) return hit;
  const feeds = listFeeds().flatMap((id) => {
    const dir = path.join(dataDir(), id);
    const file = path.join(dir, `${day}.json`);
    if (!fs.existsSync(file)) return [];
    return [{
      meta: JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")),
      patterns: JSON.parse(fs.readFileSync(file, "utf8")).patterns,
    }];
  });
  if (!feeds.length) return null;
  const net = buildNetwork(day, feeds);
  cache.set(day, net);
  return net;
}

export function clearNetworkCache() {
  cache.clear();
}

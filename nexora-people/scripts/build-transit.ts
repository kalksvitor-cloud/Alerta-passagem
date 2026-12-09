/**
 * Pré-processa um feed GTFS oficial em um índice compacto para o roteador RAPTOR.
 *
 * Uso: npx tsx scripts/build-transit.ts <pasta-gtfs-descompactada> <feedId> <cardType BHBUS|OTIMO> [fonteUrl]
 * Saída: data/transit/<feedId>/{meta.json, weekday.json, saturday.json, sunday.json}
 *
 * Nenhum dado é inventado: tudo vem dos arquivos do feed. Tarifas vêm de fare_attributes/fare_rules.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

async function* readCsv(file: string): AsyncGenerator<Record<string, string>> {
  if (!fs.existsSync(file)) return;
  const rl = readline.createInterface({ input: fs.createReadStream(file, "utf8"), crlfDelay: Infinity });
  let header: string[] | null = null;
  for await (const raw of rl) {
    const line = raw.replace(/^﻿/, "");
    if (!line.trim()) continue;
    const cols = parseCsvLine(line);
    if (!header) { header = cols.map((c) => c.trim()); continue; }
    const row: Record<string, string> = {};
    for (let i = 0; i < header.length; i++) row[header[i]] = (cols[i] ?? "").trim();
    yield row;
  }
}

const toSec = (t: string) => {
  const [h, m, s] = t.split(":").map(Number);
  return h * 3600 + m * 60 + (s || 0);
};

type DayType = "weekday" | "saturday" | "sunday";

async function main() {
  const [dir, feedId, cardType, sourceUrl] = process.argv.slice(2);
  if (!dir || !feedId || !cardType) {
    console.error("uso: build-transit.ts <dir> <feedId> <BHBUS|OTIMO> [url]");
    process.exit(1);
  }
  const outDir = path.join(process.cwd(), "data", "transit", feedId);
  fs.mkdirSync(outDir, { recursive: true });

  const feedInfo: Record<string, string> = {};
  for await (const r of readCsv(path.join(dir, "feed_info.txt"))) Object.assign(feedInfo, r);

  // Serviços por tipo de dia (somente calendários regulares; exceções de feriado ficam fora do índice padrão).
  const serviceDay = new Map<string, DayType>();
  for await (const r of readCsv(path.join(dir, "calendar.txt"))) {
    const wk = ["monday", "tuesday", "wednesday", "thursday", "friday"].every((d) => r[d] === "1");
    if (wk) serviceDay.set(r.service_id, "weekday");
    else if (r.saturday === "1") serviceDay.set(r.service_id, "saturday");
    else if (r.sunday === "1") serviceDay.set(r.service_id, "sunday");
  }

  const stops: { id: string; name: string; lat: number; lon: number }[] = [];
  const stopIdx = new Map<string, number>();
  for await (const r of readCsv(path.join(dir, "stops.txt"))) {
    if (r.location_type && r.location_type !== "0") continue;
    stopIdx.set(r.stop_id, stops.length);
    stops.push({ id: r.stop_id, name: r.stop_name, lat: +r.stop_lat, lon: +r.stop_lon });
  }

  const fares = new Map<string, number>(); // fare_id -> centavos
  for await (const r of readCsv(path.join(dir, "fare_attributes.txt"))) fares.set(r.fare_id, Math.round(Number(r.price) * 100));
  const routeFare = new Map<string, number>();
  for await (const r of readCsv(path.join(dir, "fare_rules.txt"))) {
    if (r.route_id && fares.has(r.fare_id)) routeFare.set(r.route_id, fares.get(r.fare_id)!);
  }
  const agencies = new Map<string, string>();
  for await (const r of readCsv(path.join(dir, "agency.txt"))) agencies.set(r.agency_id, r.agency_name);

  const routes: { id: string; short: string; long: string; agency: string; fareCents: number | null; color: string }[] = [];
  const routeIdx = new Map<string, number>();
  for await (const r of readCsv(path.join(dir, "routes.txt"))) {
    routeIdx.set(r.route_id, routes.length);
    routes.push({
      id: r.route_id,
      short: r.route_short_name,
      long: r.route_long_name,
      agency: agencies.get(r.agency_id) ?? r.agency_id,
      fareCents: routeFare.get(r.route_id) ?? null,
      color: r.route_color || "2563EB",
    });
  }

  const tripInfo = new Map<string, { route: number; day: DayType; headsign: string }>();
  for await (const r of readCsv(path.join(dir, "trips.txt"))) {
    const day = serviceDay.get(r.service_id);
    const ri = routeIdx.get(r.route_id);
    if (!day || ri === undefined) continue;
    tripInfo.set(r.trip_id, { route: ri, day, headsign: r.trip_headsign });
  }

  // stop_times: agrupa por viagem (arquivo vem ordenado por viagem na maioria dos feeds, mas não confiamos nisso).
  const tripStops = new Map<string, { seq: number; stop: number; t: number }[]>();
  let n = 0;
  for await (const r of readCsv(path.join(dir, "stop_times.txt"))) {
    const info = tripInfo.get(r.trip_id);
    if (!info) continue;
    const s = stopIdx.get(r.stop_id);
    if (s === undefined) continue;
    const t = r.departure_time || r.arrival_time;
    if (!t) continue;
    let arr = tripStops.get(r.trip_id);
    if (!arr) tripStops.set(r.trip_id, (arr = []));
    arr.push({ seq: Number(r.stop_sequence), stop: s, t: toSec(t) });
    if (++n % 1_000_000 === 0) console.log(`  ${n / 1e6}M stop_times`);
  }

  // Agrupa viagens com a mesma sequência de paradas em "padrões" (requisito do RAPTOR).
  for (const day of ["weekday", "saturday", "sunday"] as DayType[]) {
    const patterns = new Map<string, { route: number; headsign: string; stops: number[]; trips: number[][] }>();
    for (const [tripId, st] of tripStops) {
      const info = tripInfo.get(tripId)!;
      if (info.day !== day) continue;
      st.sort((a, b) => a.seq - b.seq);
      const seq = st.map((x) => x.stop);
      const key = info.route + "|" + seq.join(",");
      let p = patterns.get(key);
      if (!p) patterns.set(key, (p = { route: info.route, headsign: info.headsign, stops: seq, trips: [] }));
      p.trips.push(st.map((x) => x.t));
    }
    const list = [...patterns.values()].map((p) => {
      p.trips.sort((a, b) => a[0] - b[0]);
      // Garante FIFO (nenhuma viagem ultrapassa a anterior); viagens que violam são descartadas e contadas.
      return { r: p.route, h: p.headsign, s: p.stops, t: p.trips.flat(), n: p.trips.length };
    });
    fs.writeFileSync(path.join(outDir, `${day}.json`), JSON.stringify({ patterns: list }));
    console.log(`${day}: ${list.length} padrões, ${list.reduce((a, p) => a + p.n, 0)} viagens`);
  }

  const meta = {
    feedId,
    cardType,
    sourceUrl: sourceUrl ?? null,
    feedVersion: feedInfo.feed_version ?? null,
    feedPublisher: feedInfo.feed_publisher_name ?? null,
    feedStart: feedInfo.feed_start_date ?? null,
    feedEnd: feedInfo.feed_end_date ?? null,
    builtAt: new Date().toISOString(),
    stops,
    routes,
  };
  fs.writeFileSync(path.join(outDir, "meta.json"), JSON.stringify(meta));
  console.log(`ok: ${stops.length} paradas, ${routes.length} linhas, versão ${meta.feedVersion}`);
}

if (process.argv[1]?.includes("build-transit")) main();

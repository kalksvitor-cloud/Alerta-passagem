import { buildNetwork, CardType, Network } from "../src/lib/transit/network";

/** Rede sintética e identificada para testes — não representa linhas reais. */
export const P = (lon: number, lat = -19.9) => ({ lat, lon, name: `pt${lon}` });

export interface LineSpec { name: string; card: CardType; stops: [number, number][]; fareCents?: number | null; from?: number; to?: number; every?: number; rideMin?: number }

export function synthNet(lines: LineSpec[]): Network {
  const feeds = (["BHBUS", "OTIMO"] as CardType[]).map((card) => {
    const ls = lines.filter((l) => l.card === card);
    const stops: { id: string; name: string; lat: number; lon: number }[] = [];
    const sid = (lat: number, lon: number) => {
      const id = `${lat},${lon}`;
      let i = stops.findIndex((s) => s.id === id);
      if (i < 0) { i = stops.length; stops.push({ id, name: `Parada ${lon}`, lat, lon }); }
      return i;
    };
    const routes = ls.map((l) => ({ id: l.name, short: l.name, long: `Teste ${l.name}`, agency: "TESTE", fareCents: l.fareCents === undefined ? 600 : l.fareCents, color: "2563EB" }));
    const patterns = ls.map((l, ri) => {
      const s = l.stops.map(([lat, lon]) => sid(lat, lon));
      const t: number[] = [];
      let n = 0;
      for (let d = (l.from ?? 4) * 3600; d <= (l.to ?? 23) * 3600; d += (l.every ?? 10) * 60) {
        s.forEach((_, i) => t.push(d + i * (l.rideMin ?? 10) * 60));
        n++;
      }
      return { r: ri, h: l.name, s, t, n };
    });
    return { meta: { feedId: `test-${card}`, cardType: card, sourceUrl: null, feedVersion: "TESTE", feedPublisher: "teste", builtAt: "2026-12-09", stops, routes }, patterns };
  });
  return buildNetwork("weekday", feeds);
}

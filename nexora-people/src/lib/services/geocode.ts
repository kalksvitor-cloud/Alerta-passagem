import crypto from "node:crypto";
import type { Queryable } from "../db";

export interface GeoResult { found: boolean; lat?: number; lon?: number; label?: string; provider: string; error?: string }

// Caixa aproximada da Região Metropolitana de BH e entorno (inclui Itaúna e Juatuba); limita resultados ambíguos.
const VIEWBOX = "-44.75,-19.45,-43.55,-20.35";
let lastCall = 0;

export const normalizeCep = (cep: string) => cep.replace(/\D/g, "").slice(0, 8);
export const isValidCep = (cep: string) => /^\d{8}$/.test(normalizeCep(cep));

/**
 * Geocodificação via Nominatim (OpenStreetMap), respeitando a política de uso (1 req/s, cache, identificação).
 * O endereço é usado apenas na consulta e não é registrado em logs.
 */
export async function geocode(q: Queryable, address: string, cep: string, cityIn?: string | null): Promise<GeoResult> {
  const city = cityIn?.trim() || "Belo Horizonte";
  const query = [address.trim(), normalizeCep(cep) && `${normalizeCep(cep).slice(0, 5)}-${normalizeCep(cep).slice(5)}`, city, "MG", "Brasil"].filter(Boolean).join(", ");
  const key = crypto.createHash("sha256").update(query.toLowerCase()).digest("hex");
  const hit = await q.query<{ lat: number; lon: number; label: string; found: boolean; provider: string }>(
    "SELECT lat, lon, label, found, provider FROM geocode_cache WHERE query_key = $1", [key]);
  if (hit.rows[0]) {
    const h = hit.rows[0];
    return h.found ? { found: true, lat: h.lat, lon: h.lon, label: h.label, provider: h.provider } : { found: false, provider: h.provider };
  }
  if (process.env.GEOCODER === "off") return { found: false, provider: "off", error: "Geocodificação desativada neste ambiente" };

  const wait = 1100 - (Date.now() - lastCall);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&viewbox=${VIEWBOX}&bounded=1&q=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "NexoraPeople/0.1 (RH - roteamento de transporte publico)", "Accept-Language": "pt-BR" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return { found: false, provider: "nominatim", error: `Serviço de geocodificação indisponível (HTTP ${res.status})` };
    const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    const r = data[0];
    const out: GeoResult = r ? { found: true, lat: +r.lat, lon: +r.lon, label: r.display_name, provider: "nominatim" } : { found: false, provider: "nominatim" };
    await q.query(
      "INSERT INTO geocode_cache (query_key, lat, lon, label, provider, found) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (query_key) DO NOTHING",
      [key, out.lat ?? null, out.lon ?? null, out.label ?? null, out.provider, out.found]);
    return out;
  } catch {
    return { found: false, provider: "nominatim", error: "Falha de rede ao consultar a geocodificação" };
  }
}

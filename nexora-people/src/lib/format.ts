/** Distância de referência (linha reta) para exibição. */
export const kmLabel = (m: number) => (m < 100 ? "menos de 100 m" : `≈ ${(m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`);
export const brl = (cents: number | null | undefined) =>
  cents == null ? "—" : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const shiftLabel = (a: number, b: number) => `${hhmm(a)}–${hhmm(b)}`;
export const toMin = (s: string) => { const [h, m] = s.split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN; };
export const secTime = (sec: number) => { const s = ((sec % 86400) + 86400) % 86400; return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`; };
export const dateBR = (d: string | Date | null | undefined) => (d ? new Date(typeof d === "string" && d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("pt-BR") : "—");
export const SHIFT_PRESETS = [
  { label: "Manhã 06:00–14:00", a: 360, b: 840 },
  { label: "Tarde 14:00–22:00", a: 840, b: 1320 },
  { label: "Noite 22:00–06:00", a: 1320, b: 360 },
  { label: "Comercial 08:00–17:00", a: 480, b: 1020 },
  { label: "12x36 diurno 07:00–19:00", a: 420, b: 1140 },
  { label: "12x36 noturno 19:00–07:00", a: 1140, b: 420 },
];
export const ROLES = ["Frentista", "Caixa", "Atendente de conveniência", "Gerente", "Subgerente", "Trocador de óleo", "Lavador", "Auxiliar de serviços gerais"];
export const SCALES = [{ v: "6x1", l: "6x1" }, { v: "5x2", l: "5x2" }, { v: "12x36", l: "12x36" }, { v: "custom", l: "Personalizada" }] as const;

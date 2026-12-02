const nf = (min: number, max: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });

const n2 = nf(2, 2);

export function money(v: number | null | undefined, currency = "USD", signed = false): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const s = new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(Math.abs(v));
  if (v < 0) return "−" + s;
  return signed && v > 0 ? "+" + s : s;
}

export function num(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf(digits, digits).format(v);
}

export function price(v: number | null | undefined, symbol?: string): string {
  if (v === null || v === undefined) return "—";
  const d = symbol?.includes("JPY") ? 3 : symbol === "XAUUSD" ? 2 : 5;
  return nf(d, d).format(v);
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf(digits, digits).format(v) + "%";
}

export function lot(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : n2.format(v);
}

export function dt(v: string | null | undefined, withSeconds = false): string {
  if (!v) return "—";
  const d = new Date(v);
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
  });
}

export function ago(v: string | null | undefined): string {
  if (!v) return "nunca";
  const s = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 1000));
  if (s < 60) return `há ${s}s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} d`;
}

export const tone = (v: number | null | undefined) =>
  v === null || v === undefined || v === 0 ? "" : v > 0 ? "pos" : "neg";

export const sideLabel = (s: string | null | undefined) => (s === "buy" ? "Compra" : s === "sell" ? "Venda" : "—");

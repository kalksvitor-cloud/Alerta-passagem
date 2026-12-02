"use client";

import { useMemo, useRef, useState } from "react";
import { money } from "@/lib/format";

type Pt = { t: string; balance: number; equity: number };

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= 1; max += 1; }
  const step0 = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  let v = Math.floor(min / step) * step;
  out.push(+v.toFixed(10));
  while (v < max - step * 1e-9) { v += step; out.push(+v.toFixed(10)); }
  return out;
}

const compact = (v: number) =>
  new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v);

/** Curva de patrimônio: equity (série 1) e saldo (série 2), um único eixo, crosshair + tooltip. */
export function EquityChart({ points, currency, height = 260 }: { points: Pt[]; currency: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 800, H = height, padL = 52, padR = 64, padT = 12, padB = 26;

  const g = useMemo(() => {
    if (points.length < 2) return null;
    const ts = points.map((p) => new Date(p.t).getTime());
    const vals = points.flatMap((p) => [p.equity, p.balance]);
    const ticks = niceTicks(Math.min(...vals), Math.max(...vals));
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const x = (i: number) => padL + ((ts[i] - ts[0]) / (ts[ts.length - 1] - ts[0] || 1)) * (W - padL - padR);
    const y = (v: number) => padT + (1 - (v - y0) / (y1 - y0 || 1)) * (H - padT - padB);
    const path = (k: "equity" | "balance") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
    const area = `${path("equity")}L${x(points.length - 1)},${H - padB}L${x(0)},${H - padB}Z`;
    const span = ts[ts.length - 1] - ts[0];
    const fmt = (d: Date) => span > 3 * 86400e3
      ? d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
      : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const xt = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (points.length - 1)));
    return { x, y, ticks, eq: path("equity"), bal: path("balance"), area, xt, fmt, ts };
  }, [points, H]);

  if (!g) return <div className="empty">Sem dados de patrimônio no período.</div>;
  const last = points[points.length - 1];

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    points.forEach((_, i) => { const d = Math.abs(g.x(i) - px); if (d < bd) { bd = d; best = i; } });
    setHover(best);
  };
  const hp = hover !== null ? points[hover] : null;
  const leftPct = hover !== null ? (g.x(hover) / W) * 100 : 0;

  return (
    <div className="chart" ref={ref}>
      <div className="legend" style={{ marginBottom: 8 }}>
        <span><i style={{ background: "var(--series-1)" }} />Equity</span>
        <span><i style={{ background: "var(--series-2)" }} />Saldo</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolução do patrimônio"
        onPointerMove={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: "pan-y" }}>
        <defs>
          <linearGradient id="eqfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#338ced" stopOpacity=".20" />
            <stop offset="1" stopColor="#338ced" stopOpacity="0" />
          </linearGradient>
        </defs>
        {g.ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={padL} x2={W - padR} y1={g.y(t)} y2={g.y(t)} />
            <text className="axis-text" x={padL - 8} y={g.y(t) + 4} textAnchor="end">{compact(t)}</text>
          </g>
        ))}
        {g.xt.map((i) => (
          <text key={i} className="axis-text" x={g.x(i)} y={H - 6} textAnchor="middle">{g.fmt(new Date(points[i].t))}</text>
        ))}
        <path d={g.area} fill="url(#eqfill)" />
        <path d={g.bal} fill="none" stroke="var(--series-2)" strokeWidth={2} strokeLinejoin="round" />
        <path d={g.eq} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
        {/* rótulos diretos no fim das linhas */}
        <text className="axis-text" x={W - padR + 8} y={g.y(last.equity) + 4} style={{ fill: "var(--text-primary)" }}>Equity</text>
        {Math.abs(g.y(last.balance) - g.y(last.equity)) > 12 && (
          <text className="axis-text" x={W - padR + 8} y={g.y(last.balance) + 4}>Saldo</text>
        )}
        {hp && hover !== null && (
          <g>
            <line x1={g.x(hover)} x2={g.x(hover)} y1={padT} y2={H - padB} stroke="#4a4e55" strokeDasharray="3 3" />
            <circle cx={g.x(hover)} cy={g.y(hp.balance)} r={4.5} fill="var(--series-2)" stroke="var(--surface-1)" strokeWidth={2} />
            <circle cx={g.x(hover)} cy={g.y(hp.equity)} r={4.5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hp && (
        <div className="tooltip" style={{ top: 30, left: `clamp(0px, calc(${leftPct}% - 80px), calc(100% - 170px))` }}>
          <div className="t">{new Date(hp.t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>
          <div className="r"><span><i className="dot" style={{ background: "var(--series-1)", display: "inline-block", marginRight: 6 }} />Equity</span><b>{money(hp.equity, currency)}</b></div>
          <div className="r"><span><i className="dot" style={{ background: "var(--series-2)", display: "inline-block", marginRight: 6 }} />Saldo</span><b>{money(hp.balance, currency)}</b></div>
          <div className="r faint"><span>Flutuante</span><span>{money(hp.equity - hp.balance, currency, true)}</span></div>
        </div>
      )}
    </div>
  );
}

/** Resultado líquido diário: barras divergentes a partir do zero, tooltip por barra. */
export function DailyBars({ days, currency, height = 240 }: {
  days: { date: string; net: number; trades: number }[]; currency: string; height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!days.length) return <div className="empty">Nenhuma operação encerrada nos últimos 30 dias.</div>;
  const W = 1100, H = height, padL = 52, padR = 8, padT = 10, padB = 24;
  const ticks = niceTicks(Math.min(0, ...days.map((d) => d.net)), Math.max(0, ...days.map((d) => d.net)), 4);
  const lo = Math.min(ticks[0], 0), hi = Math.max(ticks[ticks.length - 1], 0);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const slot = (W - padL - padR) / days.length;
  const bw = Math.max(3, Math.min(26, slot - 2));
  const hd = hover !== null ? days[hover] : null;
  const label = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const every = Math.ceil(days.length / 8);

  return (
    <div className="chart">
      <div className="legend" style={{ marginBottom: 8 }}>
        <span><i style={{ background: "var(--div-pos)" }} />Dia positivo</span>
        <span><i style={{ background: "var(--div-neg)" }} />Dia negativo</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Resultado líquido por dia" onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} style={t === 0 ? { stroke: "#3a3e45" } : undefined} />
            <text className="axis-text" x={padL - 8} y={y(t) + 4} textAnchor="end">{compact(t)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const cx = padL + slot * i + slot / 2;
          const top = y(Math.max(d.net, 0)), bot = y(Math.min(d.net, 0));
          const h = Math.max(1, bot - top);
          const r = Math.min(4, bw / 2, h);
          const pos = d.net >= 0;
          // cantos arredondados só na ponta do dado; base reta no zero
          const x0 = cx - bw / 2, x1 = cx + bw / 2;
          const p = pos
            ? `M${x0},${bot}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x1 - r}Q${x1},${top} ${x1},${top + r}V${bot}Z`
            : `M${x0},${top}V${bot - r}Q${x0},${bot} ${x0 + r},${bot}H${x1 - r}Q${x1},${bot} ${x1},${bot - r}V${top}Z`;
          return (
            <g key={d.date} onPointerEnter={() => setHover(i)}>
              <rect x={padL + slot * i} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
              <path d={p} fill={pos ? "var(--div-pos)" : "var(--div-neg)"} opacity={hover === null || hover === i ? 1 : 0.45} />
              {i % every === 0 && <text className="axis-text" x={cx} y={H - 6} textAnchor="middle">{label(d.date)}</text>}
            </g>
          );
        })}
      </svg>
      {hd && hover !== null && (
        <div className="tooltip" style={{ top: 34, left: `clamp(0px, calc(${((padL + slot * hover + slot / 2) / W) * 100}% - 80px), calc(100% - 170px))` }}>
          <div className="t">{label(hd.date)}</div>
          <div className="r"><span>Resultado líquido</span><b>{money(hd.net, currency, true)}</b></div>
          <div className="r faint"><span>Operações</span><span>{hd.trades}</span></div>
        </div>
      )}
    </div>
  );
}

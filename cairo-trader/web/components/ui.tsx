"use client";

import { Account } from "@/lib/api";

const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const Icon = {
  dash: () => (<svg viewBox="0 0 24 24" {...P}><path d="M4 13h6V4H4zM14 20h6v-9h-6zM14 4h6v4h-6zM4 20h6v-3H4z" /></svg>),
  live: () => (<svg viewBox="0 0 24 24" {...P}><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>),
  hist: () => (<svg viewBox="0 0 24 24" {...P}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>),
  brain: () => (<svg viewBox="0 0 24 24" {...P}><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h0a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3z" /><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3 3 3 0 0 1-3-3" /></svg>),
  ctrl: () => (<svg viewBox="0 0 24 24" {...P}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>),
};

export const ENV_LABEL: Record<Account["environment"], string> = {
  real: "Conta real",
  demo: "Conta demo",
  simulacao: "Simulação",
};

export function EnvBadge({ env }: { env: Account["environment"] }) {
  return (
    <span className={`env ${env}`} title="Ambiente dos dados exibidos">
      <span className="dot" style={{ background: "currentColor" }} />
      {ENV_LABEL[env]}
    </span>
  );
}

export function Kpi({ label, value, sub, className = "", hero = false }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string; hero?: boolean;
}) {
  return (
    <div className={`card kpi ${hero ? "hero" : ""}`}>
      <span className="label">{label}</span>
      <span className={`value ${className}`}>{value}</span>
      {sub !== undefined && <span className="sub">{sub}</span>}
    </div>
  );
}

export function StatusDot({ state }: { state: "good" | "warning" | "serious" | "critical" | "off" }) {
  return <span className={`dot ${state === "off" ? "" : state}`} aria-hidden />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

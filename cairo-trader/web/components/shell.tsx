"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { post } from "@/lib/api";
import { ago } from "@/lib/format";
import { useLive, useResource } from "@/lib/live";
import { EnvBadge, ENV_LABEL, Icon, StatusDot } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", short: "Painel", icon: Icon.dash },
  { href: "/operacoes", label: "Operações", short: "Ao vivo", icon: Icon.live },
  { href: "/historico", label: "Histórico", short: "Histórico", icon: Icon.hist },
  { href: "/inteligencia", label: "Inteligência", short: "Decisões", icon: Icon.brain },
  { href: "/controle", label: "Controle", short: "Controle", icon: Icon.ctrl },
];

export function useStatus() {
  return useResource<any>((id) => `/api/accounts/${id}/status`, ["status", "alerts", "risk"]);
}

export function robotHealth(st: any): { state: "good" | "warning" | "critical" | "off"; label: string } {
  if (!st?.executor) return { state: "off", label: "Executor sem contato" };
  if (!st.executor_online) return { state: "critical", label: "Executor offline" };
  if (!st.executor.mt5_connected) return { state: "critical", label: "MT5 desconectado" };
  if (st.risk?.new_entries_blocked) return { state: "warning", label: "Entradas bloqueadas" };
  if (st.executor.entries_paused) return { state: "warning", label: "Entradas pausadas" };
  if (st.executor.robot_state === "ativo") return { state: "good", label: "Operando" };
  return { state: "warning", label: st.executor.robot_state };
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { accounts, account, setAccountId, connected, user } = useLive();
  const { data: st } = useStatus();
  const h = robotHealth(st);
  const title = NAV.find((n) => n.href === path)?.label ?? "";

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <div className="brand-mark">C</div>
          <div><b>CAIRO</b><small>AI TRADER</small></div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={path === n.href ? "on" : ""}><n.icon />{n.label}</Link>
          ))}
        </nav>
        <div className="side-foot">
          <span className="pill"><StatusDot state={connected ? "good" : "warning"} />
            {connected ? "Tempo real" : "Atualização periódica"}</span>
          {user && <span className="faint" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</span>}
          <button className="btn sm" onClick={() => post("/api/auth/logout").finally(() => (location.href = "/login"))}>
            Sair
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <h1>{title}</h1>
          {accounts.length > 1 && (
            <select className="input" aria-label="Conta" value={account?.id ?? ""}
              onChange={(e) => setAccountId(Number(e.target.value))}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} · {ENV_LABEL[a.environment]}</option>
              ))}
            </select>
          )}
          {account && <EnvBadge env={account.environment} />}
          <Link href="/controle" className="pill" title={st?.executor?.last_heartbeat_at ? `Último sinal ${ago(st.executor.last_heartbeat_at)}` : ""}>
            <StatusDot state={h.state} />{h.label}
          </Link>
          {st?.open_alerts > 0 && (
            <Link href="/controle" className="pill"><StatusDot state="critical" />{st.open_alerts} alerta(s)</Link>
          )}
        </header>
        {account?.environment === "simulacao" && (
          <p className="env-banner">
            Dados de <b>simulação</b>. Não representam operações nem resultados da conta real.
          </p>
        )}
        {account?.environment === "demo" && (
          <p className="env-banner" style={{ background: "#0d1a2b", borderColor: "#1d3c63", color: "#bcd8ff" }}>
            Conta <b>demo</b> da corretora. Resultados não são dinheiro real.
          </p>
        )}
        <div className="content">{account ? children : <div className="empty">Carregando contas…</div>}</div>
      </div>

      <nav className="mobile-nav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={path === n.href ? "on" : ""}><n.icon />{n.short}</Link>
        ))}
      </nav>
    </div>
  );
}

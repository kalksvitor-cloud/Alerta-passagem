"use client";

import { Fragment, useState } from "react";
import { robotHealth, useStatus } from "@/components/shell";
import { Empty, StatusDot } from "@/components/ui";
import { ago, dt, lot, money, num, pct } from "@/lib/format";
import { post } from "@/lib/api";
import { useLive } from "@/lib/live";

const CMD_LABEL: Record<string, string> = { pausar_entradas: "Pausar novas entradas", retomar_entradas: "Retomar operações" };

function Meter({ used, limit }: { used: number | null; limit: number | null }) {
  if (used == null || limit == null || !limit) return null;
  const r = Math.min(1, Math.abs(used) / Math.abs(limit));
  return <div className={`meter ${r >= 1 ? "crit" : r >= 0.7 ? "warn" : ""}`}><div style={{ width: `${r * 100}%` }} /></div>;
}

export default function Controle() {
  const { account, user } = useLive();
  const cur = account?.currency ?? "USD";
  const { data: st, reload } = useStatus();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const h = robotHealth(st);
  const ex = st?.executor;
  const risk = st?.risk;
  const isAdmin = user?.role === "admin";
  const pending = (st?.commands ?? []).find((c: any) => c.status === "pendente" || c.status === "entregue");

  async function send(command: string) {
    const reason = command === "pausar_entradas" ? prompt("Motivo da pausa (opcional):") ?? undefined : undefined;
    if (command === "retomar_entradas" && !confirm(
      "Retomar novas entradas? O motor continuará respeitando todos os limites de risco e pode recusar o pedido.")) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await post(`/api/accounts/${account!.id}/commands`, { command, reason: reason || null });
      setMsg(r.status === "ja_pendente" ? "Já existe um pedido igual aguardando o executor." :
        "Pedido enviado. Aguardando confirmação do executor.");
      reload();
    } catch (e: any) {
      setMsg(`Falha: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function ack(id: number) {
    await post(`/api/accounts/${account!.id}/alerts/${id}/ack`);
    reload();
  }

  return (
    <>
      <div className="grid cols-even">
        <section className="card">
          <div className="card-h"><h2>Estado operacional</h2></div>
          <dl className="kv" style={{ fontSize: 14, gap: "10px 12px" }}>
            <dt>Robô</dt><dd><span className="pill"><StatusDot state={h.state} />{h.label}</span></dd>
            <dt>Executor</dt><dd><span className="pill"><StatusDot state={st?.executor_online ? "good" : "critical"} />
              {st?.executor_online ? "Online" : "Offline"}</span></dd>
            <dt>Conexão MT5</dt><dd><span className="pill"><StatusDot state={!st?.executor_online ? "off" : ex?.mt5_connected ? "good" : "critical"} />
              {!st?.executor_online ? "Sem dados recentes" : ex?.mt5_connected ? "Conectado" : "Desconectado"}</span></dd>
            <dt>Negociação permitida</dt><dd>{ex ? (ex.trade_allowed ? "sim" : "não") : "—"}</dd>
            <dt>Novas entradas</dt><dd>{ex?.entries_paused ? "pausadas pelo painel" : risk?.new_entries_blocked ? "bloqueadas pelo risco" : "liberadas"}</dd>
            <dt>Último sinal</dt><dd>{ago(ex?.last_heartbeat_at)}</dd>
            <dt>Latência</dt><dd>{ex?.latency_ms != null ? `${ex.latency_ms} ms` : "—"}</dd>
            <dt>Versão / instância</dt><dd className="mono">{ex?.version || "—"} · {ex?.instance_id || "—"}</dd>
            <dt>Reconciliação MT5</dt><dd>{st?.last_reconciliation
              ? <>{st.last_reconciliation.status === "ok" ? "ok" : "divergente"} · {ago(st.last_reconciliation.ran_at)}</> : "nunca"}</dd>
          </dl>
          {ex?.message && <p className="muted" style={{ marginBottom: 0 }}>{ex.message}</p>}

          <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
            <button className="btn danger" disabled={!isAdmin || busy || ex?.entries_paused}
              onClick={() => send("pausar_entradas")}>Pausar novas entradas</button>
            <button className="btn" disabled={!isAdmin || busy || !ex?.entries_paused}
              onClick={() => send("retomar_entradas")}>Retomar operações</button>
          </div>
          <p className="faint" style={{ fontSize: 12, marginBottom: 0 }}>
            A pausa impede novas entradas; posições abertas continuam sob gestão do motor (stop e alvo).
            O painel não altera lote, stop, estratégia ou limites.
            {!isAdmin && " Seu perfil é somente leitura."}
          </p>
          {!st?.executor_online && <p className="sev aviso" style={{ textTransform: "none", letterSpacing: 0 }}>
            Executor sem contato: pedidos ficam na fila e expiram em alguns minutos se não forem entregues.</p>}
          {msg && <p className="muted" role="status">{msg}</p>}
          {pending && <p className="muted"><StatusDot state="warning" /> {CMD_LABEL[pending.command]}: {pending.status}…</p>}
        </section>

        <section className="card">
          <div className="card-h"><h2>Limites de risco (definidos no motor)</h2>
            <span className="faint" style={{ fontSize: 12 }}>{risk ? `atualizado ${ago(risk.updated_at)}` : ""}</span></div>
          {!risk ? <Empty>O executor ainda não informou os limites de risco.</Empty> : (
            <>
              <div className="kpi" style={{ marginBottom: 14 }}>
                <span className="label">Lote máximo configurado</span>
                <span className="value">{lot(risk.max_lot)}</span>
                <span className="sub">Teto absoluto. O lote efetivo é calculado por operação e pode ser menor.</span>
              </div>
              <dl className="kv" style={{ fontSize: 14, gap: "10px 12px" }}>
                <dt>Risco por operação</dt><dd>{pct(risk.risk_per_trade_pct, 2)}</dd>
                <dt>Perda diária</dt><dd>{money(risk.daily_loss_used, cur)} / {money(risk.daily_loss_limit, cur)}</dd>
              </dl>
              <Meter used={risk.daily_loss_used} limit={risk.daily_loss_limit} />
              <dl className="kv" style={{ fontSize: 14, gap: "10px 12px", marginTop: 14 }}>
                <dt>Exposição</dt><dd>{pct(risk.current_exposure_pct, 2)} / {pct(risk.max_exposure_pct, 2)}</dd>
              </dl>
              <Meter used={risk.current_exposure_pct} limit={risk.max_exposure_pct} />
              <dl className="kv" style={{ fontSize: 14, gap: "10px 12px", marginTop: 14 }}>
                <dt>Posições</dt><dd>{risk.open_positions ?? "—"} / {risk.max_open_positions ?? "—"}</dd>
                {Object.entries(risk.extra ?? {}).map(([k, v]) => (
                  <Fragment key={k}><dt>{k.replace(/_/g, " ")}</dt><dd>{typeof v === "number" ? num(v) : String(v)}</dd></Fragment>
                ))}
              </dl>
              {risk.new_entries_blocked && (
                <p className="sev critico" style={{ marginBottom: 0 }}>Novas entradas bloqueadas: {risk.block_reason || "limite atingido"}</p>
              )}
            </>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-h"><h2>Alertas</h2><span className="muted">{st?.open_alerts ?? 0} em aberto</span></div>
        {!st?.alerts?.length ? <Empty>Nenhum alerta.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Horário</th><th>Severidade</th><th>Origem</th><th>Mensagem</th><th /></tr></thead>
              <tbody>
                {st.alerts.map((a: any) => (
                  <tr key={a.id} style={a.acknowledged_at ? { opacity: 0.5 } : undefined}>
                    <td>{dt(a.ts, true)}</td>
                    <td><span className={`sev ${a.severity}`}>
                      <StatusDot state={a.severity === "critico" ? "critical" : a.severity === "aviso" ? "warning" : "off"} />
                      {a.severity}</span></td>
                    <td className="muted">{a.source}</td>
                    <td style={{ whiteSpace: "normal", minWidth: 280 }}>{a.message}</td>
                    <td className="n">{!a.acknowledged_at && <button className="btn sm" onClick={() => ack(a.id)}>Reconhecer</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-h"><h2>Pedidos de controle</h2></div>
        {!st?.commands?.length ? <Empty>Nenhum pedido enviado.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Pedido</th><th>Comando</th><th>Por</th><th>Estado</th><th>Resposta do motor</th></tr></thead>
              <tbody>
                {st.commands.map((c: any) => (
                  <tr key={c.id}>
                    <td>{dt(c.requested_at, true)}</td><td>{CMD_LABEL[c.command]}</td><td className="muted">{c.email}</td>
                    <td><span className="tag">{c.status}</span></td>
                    <td className="muted" style={{ whiteSpace: "normal" }}>{c.ack_message || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

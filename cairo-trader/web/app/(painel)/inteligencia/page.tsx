"use client";

import { Fragment, useState } from "react";
import { Empty } from "@/components/ui";
import { dt, lot, num, sideLabel } from "@/lib/format";
import { useResource } from "@/lib/live";

const OUTCOMES = [["", "Todas"], ["executada", "Executadas"], ["rejeitada", "Rejeitadas"], ["falhou", "Falhas"]] as const;
const METHODS: [string, string][] = [["elliott", "Elliott"], ["wyckoff", "Wyckoff"], ["price_action", "Price Action"], ["smc", "SMC"]];
const SIZING_LABEL: Record<string, string> = {
  max_lot: "Lote máximo (limite)", effective_lot: "Lote efetivo", risk_pct: "Risco (%)", risk_amount: "Risco (valor)",
  stop_loss: "Stop loss", take_profit: "Take profit", stop_distance_pips: "Distância do stop (pips)",
  atr: "ATR", volatility: "Volatilidade", correlation_penalty: "Ajuste por correlação", exposure_pct: "Exposição (%)",
  margin_required: "Margem requerida", spread_pips: "Spread (pips)", reward_risk: "Retorno / risco",
};

function Value({ v }: { v: any }) {
  if (v === null || v === undefined) return <>—</>;
  if (typeof v === "boolean") return <>{v ? "sim" : "não"}</>;
  if (typeof v === "number") return <>{num(v, Math.abs(v) < 10 ? 4 : 2).replace(/0+$/, "").replace(/,$/, "")}</>;
  if (Array.isArray(v)) return <>{v.join(", ")}</>;
  if (typeof v === "object") return <>{JSON.stringify(v)}</>;
  return <>{String(v)}</>;
}

function Box({ title, data }: { title: string; data: any }) {
  if (data === undefined || data === null) return null;
  return (
    <div className="box">
      <h4>{title}</h4>
      {typeof data === "object" && !Array.isArray(data) ? (
        <dl className="kv">
          {Object.entries(data).map(([k, v]) => (
            <Fragment key={k}><dt>{SIZING_LABEL[k] ?? k.replace(/_/g, " ")}</dt><dd><Value v={v} /></dd></Fragment>
          ))}
        </dl>
      ) : <span><Value v={data} /></span>}
    </div>
  );
}

export default function Inteligencia() {
  const [outcome, setOutcome] = useState("");
  const [limit, setLimit] = useState(25);
  const [evLimit, setEvLimit] = useState(25);
  const { data } = useResource<any>((id) => `/api/accounts/${id}/decisions?limit=${limit}${outcome ? `&outcome=${outcome}` : ""}`,
    ["decisions"]);
  const { data: events } = useResource<any[]>((id) => `/api/accounts/${id}/events?limit=${evLimit}`, ["events"]);
  const reasons: any[] = data?.top_rejections_7d ?? [];
  const maxR = Math.max(1, ...reasons.map((r) => r.n));
  const s = data?.stats_7d ?? {};
  const total7 = Object.values(s).reduce((a: number, b: any) => a + b, 0) as number;

  return (
    <>
      <div className="grid cols-2">
        <section className="card">
          <div className="card-h">
            <h2>Decisões do motor</h2>
            <div className="seg">
              {OUTCOMES.map(([k, l]) => (
                <button key={k} className={outcome === k ? "on" : ""} onClick={() => { setOutcome(k); setLimit(25); }}>{l}</button>
              ))}
            </div>
          </div>
          {!data?.rows?.length ? <Empty>Nenhuma decisão registrada.</Empty> : data.rows.map((d: any) => (
            <details className="decision" key={d.id}>
              <summary>
                <span className={`tag ${d.outcome}`}>{d.outcome}</span>
                <b>{d.symbol}</b>
                {d.direction && <span className={`tag ${d.direction}`}>{sideLabel(d.direction)}</span>}
                {d.score != null && <span className="muted">score {num(d.score, 0)}</span>}
                {d.sizing?.effective_lot != null && (
                  <span className="muted">lote {lot(d.sizing.effective_lot)} / máx. {lot(d.sizing.max_lot)}</span>
                )}
                <span className="faint" style={{ marginLeft: "auto" }}>{dt(d.ts, true)}</span>
              </summary>
              <div style={{ marginTop: 10 }}>
                {d.rationale && <p style={{ margin: "0 0 8px" }}>{d.rationale}</p>}
                {d.rejection_reasons?.length > 0 && (
                  <div style={{ marginBottom: 6 }}>
                    <span className="muted" style={{ marginRight: 6 }}>Motivos da rejeição:</span>
                    {d.rejection_reasons.map((r: string) => <span className="tag" key={r}>{r}</span>)}
                  </div>
                )}
                {d.timeframes?.length > 0 && (
                  <div><span className="muted" style={{ marginRight: 6 }}>Timeframes:</span>
                    {d.timeframes.map((t: string) => <span className="tag" key={t}>{t}</span>)}</div>
                )}
                <div className="analysis">
                  {METHODS.map(([k, l]) => <Box key={k} title={l} data={d.analysis?.[k]} />)}
                  {Object.keys(d.sizing ?? {}).length > 0 && <Box title="Dimensionamento e risco" data={d.sizing} />}
                </div>
                {d.mt5_position_id && <p className="faint mono" style={{ marginBottom: 0 }}>Posição MT5 #{d.mt5_position_id}</p>}
              </div>
            </details>
          ))}
          {data?.rows?.length >= limit && (
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 25)}>Mostrar mais</button>
          )}
        </section>

        <div className="grid" style={{ alignContent: "start" }}>
          <section className="card">
            <div className="card-h"><h2>Últimos 7 dias</h2></div>
            <dl className="kv" style={{ fontSize: 14, gap: "8px 12px" }}>
              <dt>Oportunidades avaliadas</dt><dd>{total7}</dd>
              <dt>Executadas</dt><dd>{s.executada ?? 0}</dd>
              <dt>Rejeitadas</dt><dd>{s.rejeitada ?? 0}</dd>
              <dt>Taxa de seleção</dt><dd>{total7 ? num(((s.executada ?? 0) / total7) * 100, 1) + "%" : "—"}</dd>
            </dl>
          </section>
          <section className="card">
            <div className="card-h"><h2>Principais motivos de rejeição</h2></div>
            {!reasons.length ? <Empty>Sem rejeições no período.</Empty> : reasons.map((r) => (
              <div className="bar-row" key={r.reason}>
                <span>{r.reason}</span><span className="num" style={{ textAlign: "right" }}>{r.n}</span>
                <div className="track"><div className="fill" style={{ width: `${(r.n / maxR) * 100}%` }} /></div>
              </div>
            ))}
          </section>
        </div>
      </div>

      <section className="card">
        <div className="card-h"><h2>Registro de eventos (auditável)</h2>
          <span className="faint" style={{ fontSize: 12 }}>Append-only · cadeia de hash SHA-256</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Horário</th><th>Origem</th><th>Tipo</th><th>Resumo</th><th>Hash</th></tr></thead>
            <tbody>
              {(events ?? []).map((e) => (
                <tr key={e.id}>
                  <td>{dt(e.ts_source, true)}</td>
                  <td className="muted">{e.source}{e.actor ? ` · ${e.actor}` : ""}</td>
                  <td><span className="tag">{e.type}</span></td>
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>{summarize(e)}</td>
                  <td className="mono faint">{e.hash.slice(0, 10)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(events?.length ?? 0) >= evLimit && (
          <button className="btn sm" style={{ marginTop: 12 }} onClick={() => setEvLimit(evLimit + 50)}>Mostrar mais</button>
        )}
      </section>
    </>
  );
}

function summarize(e: any): string {
  const p = e.payload ?? {};
  switch (e.type) {
    case "decision": return `${p.symbol} · ${p.outcome}${p.rejection_reasons?.length ? " — " + p.rejection_reasons.join("; ") : ""}`;
    case "deal": return `Deal #${p.mt5_deal_id} ${p.symbol} ${p.side} ${p.entry} ${p.volume} @ ${p.price}`;
    case "position_opened": return `Posição #${p.mt5_position_id} ${p.symbol} ${p.side} ${p.volume} (SL ${p.sl ?? "—"})`;
    case "position_closed": return `Posição #${p.mt5_position_id} encerrada`;
    case "risk_state": return `Lote máx. ${p.max_lot} · perda diária ${p.daily_loss_used ?? "—"}/${p.daily_loss_limit ?? "—"}${p.new_entries_blocked ? " · BLOQUEADO" : ""}`;
    case "alert": return `[${p.severity}] ${p.message}`;
    case "command_ack": return `Comando #${p.command_id}: ${p.status}${p.message ? " — " + p.message : ""}`;
    case "comando_solicitado": return `${p.command}${p.reason ? " — " + p.reason : ""}`;
    case "log": return p.message;
    default: return JSON.stringify(p).slice(0, 140);
  }
}

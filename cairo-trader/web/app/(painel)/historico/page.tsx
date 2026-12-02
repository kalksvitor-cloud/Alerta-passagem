"use client";

import { useMemo, useState } from "react";
import { Empty } from "@/components/ui";
import { dt, lot, money, price, sideLabel, tone } from "@/lib/format";
import { useLive, useResource } from "@/lib/live";

const SYMBOLS = ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "XAUUSD"];
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function Historico() {
  const { account } = useLive();
  const cur = account?.currency ?? "USD";
  const [start, setStart] = useState(iso(new Date(Date.now() - 30 * 86400e3)));
  const [end, setEnd] = useState(iso(new Date()));
  const [symbol, setSymbol] = useState("");
  const [side, setSide] = useState("");
  const [page, setPage] = useState(1);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (start) p.set("start", start);
    if (end) p.set("end", end);
    if (symbol) p.set("symbol", symbol);
    if (side) p.set("side", side);
    return p.toString();
  }, [start, end, symbol, side]);

  const { data } = useResource<any>((id) => `/api/accounts/${id}/history?${qs}&page=${page}&page_size=50`, ["history"]);
  const t = data?.totals;
  const pages = t ? Math.max(1, Math.ceil(t.n / 50)) : 1;
  const exportUrl = (fmt: string) => `/api/accounts/${account?.id}/history/export?format=${fmt}&${qs}`;
  const f = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    set(e.target.value);
    setPage(1);
  };

  return (
    <>
      <section className="card">
        <div className="filters">
          <label>De<input className="input" type="date" value={start} onChange={f(setStart)} /></label>
          <label>Até<input className="input" type="date" value={end} onChange={f(setEnd)} /></label>
          <label>Ativo
            <select className="input" value={symbol} onChange={f(setSymbol)}>
              <option value="">Todos</option>
              {SYMBOLS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Direção
            <select className="input" value={side} onChange={f(setSide)}>
              <option value="">Ambas</option><option value="buy">Compra</option><option value="sell">Venda</option>
            </select>
          </label>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <a className="btn" href={exportUrl("csv")}>Exportar CSV</a>
            <a className="btn" href={exportUrl("xlsx")}>Exportar Excel</a>
          </span>
        </div>
      </section>

      <div className="grid kpis">
        <div className="card kpi"><span className="label">Operações</span><span className="value">{t?.n ?? "—"}</span></div>
        <div className="card kpi"><span className="label">Resultado bruto</span>
          <span className={`value ${tone(t?.gross)}`}>{money(t?.gross, cur, true)}</span></div>
        <div className="card kpi"><span className="label">Comissão</span><span className="value">{money(t?.commission, cur)}</span></div>
        <div className="card kpi"><span className="label">Swap + taxas</span>
          <span className="value">{t ? money(t.swap + t.fee, cur) : "—"}</span></div>
        <div className="card kpi"><span className="label">Resultado líquido</span>
          <span className={`value ${tone(t?.net)}`}>{money(t?.net, cur, true)}</span></div>
      </div>

      <section className="card">
        <div className="card-h">
          <h2>Operações encerradas</h2>
          <span className="faint" style={{ fontSize: 12 }}>Fonte: deals do MT5 · reconciliado periodicamente</span>
        </div>
        {!data?.rows?.length ? <Empty>Nenhuma operação encerrada com esses filtros.</Empty> : (
          <>
            <div className="table-wrap collapse">
              <table>
                <thead><tr>
                  <th>Fechamento</th><th>Ativo</th><th>Direção</th><th className="n">Lote</th>
                  <th className="n">Entrada</th><th className="n">Saída</th><th className="n">Bruto</th>
                  <th className="n">Comissão</th><th className="n">Swap</th><th className="n">Taxas</th><th className="n">Líquido</th>
                </tr></thead>
                <tbody>
                  {data.rows.map((r: any) => (
                    <tr key={r.mt5_position_id}>
                      <td>{dt(r.closed_at)}</td>
                      <td><b>{r.symbol}</b> <span className="faint mono">#{r.mt5_position_id}</span></td>
                      <td><span className={`tag ${r.side}`}>{sideLabel(r.side)}</span></td>
                      <td className="n">{lot(r.volume)}</td>
                      <td className="n">{price(r.open_price, r.symbol)}</td>
                      <td className="n">{price(r.close_price, r.symbol)}</td>
                      <td className="n">{money(r.gross_profit, cur, true)}</td>
                      <td className="n muted">{money(r.commission, cur)}</td>
                      <td className="n muted">{money(r.swap, cur)}</td>
                      <td className="n muted">{money(r.fee, cur)}</td>
                      <td className={`n ${tone(r.net_profit)}`}><b>{money(r.net_profit, cur, true)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mcards">
              {data.rows.map((r: any) => (
                <div className="mcard" key={r.mt5_position_id}>
                  <div className="row" style={{ marginTop: 0, fontSize: 14 }}>
                    <span><b>{r.symbol}</b> <span className={`tag ${r.side}`}>{sideLabel(r.side)}</span> {lot(r.volume)}</span>
                    <b className={tone(r.net_profit)}>{money(r.net_profit, cur, true)}</b>
                  </div>
                  <div className="row"><span className="muted">Entrada → saída</span>
                    <span className="num">{price(r.open_price, r.symbol)} → {price(r.close_price, r.symbol)}</span></div>
                  <div className="row"><span className="muted">Custos</span>
                    <span className="num">{money(r.commission + r.swap + r.fee, cur)}</span></div>
                  <div className="row faint"><span>{dt(r.closed_at)}</span><span>#{r.mt5_position_id}</span></div>
                </div>
              ))}
            </div>
            {pages > 1 && (
              <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 14, alignItems: "center" }}>
                <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
                <span className="muted">{page} / {pages}</span>
                <button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Próxima</button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}

"use client";

import { Empty } from "@/components/ui";
import { ago, dt, lot, money, price, sideLabel, tone } from "@/lib/format";
import { useLive, useResource } from "@/lib/live";

export default function Operacoes() {
  const { account } = useLive();
  const cur = account?.currency ?? "USD";
  const { data: rows, loading } = useResource<any[]>((id) => `/api/accounts/${id}/positions`, ["positions"]);
  const total = (rows ?? []).reduce((a, r) => a + (r.floating_pnl ?? 0), 0);

  return (
    <section className="card">
      <div className="card-h">
        <h2>Posições abertas no MT5</h2>
        <span className="muted">{rows?.length ?? 0} aberta(s) · flutuante{" "}
          <b className={tone(total)}>{money(total, cur, true)}</b></span>
      </div>
      {!rows?.length ? (
        <Empty>{loading ? "Carregando…" : "Nenhuma posição aberta. O robô só opera quando há oportunidade de qualidade."}</Empty>
      ) : (
        <>
          <div className="table-wrap collapse">
            <table>
              <thead>
                <tr>
                  <th>Ativo</th><th>Direção</th><th className="n">Lote</th><th className="n">Entrada</th>
                  <th className="n">Stop loss</th><th className="n">Take profit</th><th className="n">Atual</th>
                  <th>Abertura</th><th className="n">Flutuante</th><th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.mt5_position_id}>
                    <td><b>{r.symbol}</b> <span className="faint mono">#{r.mt5_position_id}</span></td>
                    <td><span className={`tag ${r.side}`}>{sideLabel(r.side)}</span></td>
                    <td className="n">{lot(r.volume)}</td>
                    <td className="n">{price(r.open_price, r.symbol)}</td>
                    <td className="n">{r.sl ? price(r.sl, r.symbol) : <span className="sev critico">sem stop</span>}</td>
                    <td className="n">{price(r.tp, r.symbol)}</td>
                    <td className="n">{price(r.current_price, r.symbol)}</td>
                    <td>{dt(r.opened_at)}</td>
                    <td className={`n ${tone(r.floating_pnl)}`}><b>{money(r.floating_pnl, cur, true)}</b></td>
                    <td><span className="pill" title={`Atualizado ${ago(r.updated_at)}`}>
                      <span className="dot good" />Aberta · {ago(r.updated_at)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mcards">
            {rows.map((r) => (
              <div className="mcard" key={r.mt5_position_id}>
                <div className="row" style={{ marginTop: 0, fontSize: 14 }}>
                  <span><b>{r.symbol}</b> <span className={`tag ${r.side}`}>{sideLabel(r.side)}</span> {lot(r.volume)} lote</span>
                  <b className={tone(r.floating_pnl)}>{money(r.floating_pnl, cur, true)}</b>
                </div>
                <div className="row"><span className="muted">Entrada</span><span className="num">{price(r.open_price, r.symbol)}</span></div>
                <div className="row"><span className="muted">Atual</span><span className="num">{price(r.current_price, r.symbol)}</span></div>
                <div className="row"><span className="muted">SL / TP</span>
                  <span className="num">{r.sl ? price(r.sl, r.symbol) : "sem stop"} / {price(r.tp, r.symbol)}</span></div>
                <div className="row faint"><span>{dt(r.opened_at)}</span><span>#{r.mt5_position_id} · {ago(r.updated_at)}</span></div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

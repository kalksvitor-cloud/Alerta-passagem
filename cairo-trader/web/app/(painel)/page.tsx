"use client";

import { useState } from "react";
import { DailyBars, EquityChart } from "@/components/charts";
import { Kpi } from "@/components/ui";
import { money, num, pct, tone } from "@/lib/format";
import { useLive, useResource } from "@/lib/live";

const RANGES = [["1d", "Dia"], ["1w", "Semana"], ["1m", "Mês"], ["3m", "3M"], ["all", "Tudo"]] as const;

export default function Dashboard() {
  const { account } = useLive();
  const [range, setRange] = useState<string>("1m");
  const { data: s } = useResource<any>((id) => `/api/accounts/${id}/summary`, ["metrics", "account", "positions"]);
  const { data: eq } = useResource<any>((id) => `/api/accounts/${id}/equity?range=${range}`, ["account", "metrics"]);
  const m = s?.metrics;
  const cur = account?.currency ?? "USD";

  return (
    <>
      <div className="grid kpis">
        <Kpi hero label="Equity" value={money(m?.account?.equity, cur)}
          sub={m?.account ? <>Saldo {money(m.account.balance, cur)}</> : "Sem snapshot da conta"} />
        <Kpi label="Resultado flutuante" value={money(m?.floating_pnl, cur, true)} className={tone(m?.floating_pnl)}
          sub={`${m?.open_positions ?? 0} posição(ões) aberta(s)`} />
        <Kpi label="Hoje" value={money(m?.pnl.day, cur, true)} className={tone(m?.pnl.day)}
          sub={`${m?.trades_day ?? 0} operação(ões) encerrada(s)`} />
        <Kpi label="Semana" value={money(m?.pnl.week, cur, true)} className={tone(m?.pnl.week)} />
        <Kpi label="Mês" value={money(m?.pnl.month, cur, true)} className={tone(m?.pnl.month)} />
        <Kpi label="Acumulado" value={money(m?.pnl.total, cur, true)} className={tone(m?.pnl.total)}
          sub="Líquido de comissão, swap e taxas" />
      </div>

      <div className="grid kpis">
        <Kpi label="Operações" value={m?.trades ?? "—"} sub={m ? `${m.wins} ganhos · ${m.losses} perdas` : undefined} />
        <Kpi label="Taxa de acerto" value={pct(m?.win_rate)} />
        <Kpi label="Profit Factor" value={m?.profit_factor != null ? num(m.profit_factor) : m?.wins ? "sem perdas" : "—"} />
        <Kpi label="Expectativa / operação" value={money(m?.expectancy, cur, true)} className={tone(m?.expectancy)} />
        <Kpi label="Drawdown máximo" value={pct(m?.drawdown.max_pct, 2)}
          sub={m?.drawdown.max_abs != null ? money(-m.drawdown.max_abs, cur) : undefined} />
        <Kpi label="Drawdown atual" value={pct(m?.drawdown.current_pct, 2)} />
      </div>

      <div className="grid cols-2">
        <section className="card">
          <div className="card-h">
            <h2>Evolução do patrimônio</h2>
            <div className="seg" role="tablist">
              {RANGES.map(([k, l]) => (
                <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>
              ))}
            </div>
          </div>
          {eq ? <EquityChart points={eq.points} currency={cur} /> : <div className="empty">Carregando…</div>}
        </section>
        <section className="card">
          <div className="card-h"><h2>Custos acumulados</h2></div>
          <dl className="kv" style={{ fontSize: 14, gap: "10px 12px" }}>
            <dt>Comissões</dt><dd>{money(m?.costs.commission, cur)}</dd>
            <dt>Swap</dt><dd>{money(m?.costs.swap, cur)}</dd>
            <dt>Taxas</dt><dd>{money(m?.costs.fee, cur)}</dd>
            <dt>Ganho médio</dt><dd className="pos">{money(m?.avg_win, cur, true)}</dd>
            <dt>Perda média</dt><dd className="neg">{money(m?.avg_loss, cur)}</dd>
            <dt>Margem livre</dt><dd>{money(m?.account?.free_margin, cur)}</dd>
            <dt>Nível de margem</dt><dd>{m?.account?.margin_level ? pct(m.account.margin_level, 0) : "—"}</dd>
          </dl>
          <p className="faint" style={{ fontSize: 12, marginTop: 16, marginBottom: 0 }}>
            Resultados derivados exclusivamente de deals confirmados pelo MT5.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card-h"><h2>Resultado líquido diário · 30 dias</h2></div>
        {eq ? <DailyBars days={eq.daily} currency={cur} /> : <div className="empty">Carregando…</div>}
      </section>
    </>
  );
}

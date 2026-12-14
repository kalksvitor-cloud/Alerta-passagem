"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bus, Download, FileText, RefreshCw, Search, ShieldCheck } from "lucide-react";
import type { VtRow } from "@/lib/services/vt";
import type { CommutePlan } from "@/lib/transit/planner";
import { brl, dateBR, shiftLabel } from "@/lib/format";
import { recomputeAllAction, setAdjustmentAction, setEmployeeLocationAction, setExceptionAction, updateEmployeeAction, vtDetailAction } from "@/app/actions";
import { CityInput } from "./forms";
import { PageHeader } from "./shell";
import { Badge, cx, EmptyState, Field, Kpi, Modal, Notice, Sheet, Spinner, useAction } from "./ui";
import { PlanDetail } from "./journey";
import { VT_STATUS } from "./board";

interface Totals { bhbusCents: number; otimoCents: number; totalCents: number; byStation: { name: string; cents: number }[]; pending: number }

export function VtClient({ month, rows, totals, canOperate, settings }: { month: string; rows: VtRow[]; totals: Totals; canOperate: boolean; settings: { sundayFreeBhbus: boolean } }) {
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const [view, setView] = useState<"func" | "posto">("func");
  const { run, pending } = useAction();
  const list = useMemo(() => rows.filter((r) => (!q || `${r.name} ${r.stationName} ${r.lines}`.toLowerCase().includes(q.toLowerCase())) && (status === "all" || r.status === status)), [rows, q, status]);
  const pendingCount = rows.filter((r) => r.status === "manual_review" || r.status === "incompatible").length;

  return (
    <>
      <PageHeader title="Vale-transporte" subtitle="Previsão de créditos a partir dos trajetos validados — não representa saldo real dos cartões"
        actions={<>
          <input type="month" className="input h-9 w-[150px]" value={month} onChange={(e) => router.push(`${path}?mes=${e.target.value}`)} aria-label="Mês de referência" />
          {canOperate && <button className="btn-secondary" disabled={pending} onClick={async () => { const r = await run(() => recomputeAllAction()); if (r) router.refresh(); }}>{pending ? <Spinner /> : <RefreshCw className="size-4" />}Recalcular todos</button>}
          <a className="btn-primary" href={`/api/export/vt?mes=${month}`}><Download className="size-4" />Exportar Excel</a>
        </>} />
      <div className="card mb-5 grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x max-md:[&>*:nth-child(-n+2)]:border-b max-md:[&>*:nth-child(odd)]:border-r [&>*]:border-line">
        <Kpi label="Créditos BHBus" value={brl(totals.bhbusCents)} hint={settings.sundayFreeBhbus ? "domingos gratuitos descontados" : undefined} />
        <Kpi label="Créditos ÓTIMO" value={brl(totals.otimoCents)} />
        <Kpi label="Total geral" value={brl(totals.totalCents)} tone="primary" hint={`${rows.length} funcionários ativos`} />
        <Kpi label="Pendências" value={pendingCount} tone={pendingCount ? "warn" : undefined} hint="revisão manual ou fora da política" />
      </div>
      {pendingCount > 0 && <div className="mb-4"><Notice tone="warn">Funcionários em revisão manual ou fora da política não entram no total até serem validados ou receberem exceção justificada pelo RH.</Notice></div>}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <div className="flex rounded-lg border border-line p-0.5 text-[12.5px]">
            {([["func", "Por funcionário"], ["posto", "Por posto"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setView(k)} className={cx("rounded-md px-2.5 py-1 font-medium", view === k ? "bg-navy text-white" : "text-ink-2 hover:bg-canvas")}>{l}</button>
            ))}
          </div>
          {view === "func" && <>
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
              <input className="input h-8 pl-8" placeholder="Funcionário, posto ou linha" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="input h-8 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="all">Todos os status</option>{Object.entries(VT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </>}
        </div>
        {!rows.length ? <EmptyState icon={<Bus className="size-5" />} title="Nenhum funcionário ativo" text="Os trajetos aparecem aqui automaticamente após a admissão." /> : view === "posto" ? (
          <div className="overflow-x-auto"><table className="dtable">
            <thead><tr><th>Posto</th><th className="text-right">Funcionários</th><th className="text-right">Total do mês</th></tr></thead>
            <tbody>{totals.byStation.map((s) => (
              <tr key={s.name}><td className="font-medium">{s.name}</td><td className="num text-right">{rows.filter((r) => r.stationName === s.name).length}</td><td className="num text-right font-medium">{brl(s.cents)}</td></tr>
            ))}</tbody>
            <tfoot><tr><td className="px-3 py-3 font-semibold">Total geral</td><td /><td className="num px-3 text-right font-semibold">{brl(totals.totalCents)}</td></tr></tfoot>
          </table></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="dtable">
              <thead><tr><th>Funcionário</th><th>Posto</th><th>Cartão</th><th>Linhas</th><th className="text-right">Custo diário</th><th className="text-right">Dias</th><th className="text-right">Créditos do mês</th><th>Validação</th></tr></thead>
              <tbody>{list.map((r) => (
                <tr key={r.employeeId} className="clickable" onClick={() => setOpen(r.employeeId)}>
                  <td className="font-medium">{r.name} {r.isDemo && <Badge>DEMO</Badge>}<div className="text-[11.5px] font-normal text-ink-3">Escala {r.scale}</div></td>
                  <td className="text-ink-2">{r.stationName}</td>
                  <td>{r.cards ? r.cards.split(",").map((c) => <Badge key={c} tone={c === "OTIMO" ? "warn" : "primary"} className="mr-1">{c === "OTIMO" ? "ÓTIMO" : "BHBus"}</Badge>) : <span className="text-ink-3">{r.status === "validated" && r.dailyCents === 0 ? "A pé" : "—"}</span>}</td>
                  <td className="max-w-[180px] truncate text-ink-2" title={r.lines}>{r.lines || "—"}</td>
                  <td className="num text-right">{brl(r.dailyCents)}</td>
                  <td className="num text-right">{r.days}{(r.daysOff > 0 || r.daysOverride != null) && <span className="ml-1 text-warn" title="Ajustado manualmente">*</span>}</td>
                  <td className="num text-right font-medium">{brl(r.monthlyCents)}</td>
                  <td><Badge tone={VT_STATUS[r.status]?.tone}>{VT_STATUS[r.status]?.label ?? r.status}</Badge></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={8} className="py-10 text-center text-ink-3">Nenhum resultado.</td></tr>}</tbody>
            </table>
          </div>
        )}
      </div>
      {open != null && <VtSheet id={open} month={month} row={rows.find((r) => r.employeeId === open)!} canOperate={canOperate} onClose={() => setOpen(null)} />}
    </>
  );
}

type Detail = { id: number; name: string; role: string; shift_start: number; shift_end: number; scale: string; custom_days: number | null; hired_at: string; address: string; city: string; cep: string; is_demo: boolean; station_name: string; status: string | null; daily_cents: number | null; plan: CommutePlan & { reason?: string }; exception_reason: string | null; computed_at: string | null };

function VtSheet({ id, month, row, canOperate, onClose }: { id: number; month: string; row: VtRow; canOperate: boolean; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [modal, setModal] = useState<null | "adjust" | "exception" | "edit" | "locate">(null);
  const load = useCallback(async () => { const r = await vtDetailAction(id); if (r.ok) setD(r.data as unknown as Detail); }, [id]);
  useEffect(() => { load(); }, [load]);
  const after = () => { load(); router.refresh(); };
  const hasPlan = d?.plan && "outbound" in d.plan;
  return (
    <Sheet open onClose={onClose} width="max-w-[900px]" title={d ? <span className="flex items-center gap-2">{d.name}{d.is_demo && <Badge>DEMO</Badge>}{d.status && <Badge tone={VT_STATUS[d.status]?.tone}>{VT_STATUS[d.status]?.label}</Badge>}</span> : "Carregando…"}
      subtitle={d && `${d.station_name} · ${d.role} · ${shiftLabel(d.shift_start, d.shift_end)} · escala ${d.scale} · admitido em ${dateBR(d.hired_at)}`}
      footer={d && <>
        <a className="btn-ghost mr-auto" href={`/api/export/instrucoes/${d.id}`} target="_blank" rel="noreferrer"><FileText className="size-4" />Instruções de deslocamento</a>
        {canOperate && d.status === "manual_review" && <button className="btn-secondary" onClick={() => setModal("locate")}>Informar localização</button>}
        {canOperate && <button className="btn-secondary" onClick={() => setModal("edit")}>Endereço / escala</button>}
        {canOperate && <button className="btn-secondary" onClick={() => setModal("adjust")}>Ajustar dias do mês</button>}
        {canOperate && d.status !== "validated" && d.status !== "exception" && <button className="btn-primary" onClick={() => setModal("exception")}><ShieldCheck className="size-4" />Registrar exceção</button>}
      </>}>
      {!d ? <div className="flex justify-center py-16"><Spinner className="size-5 text-ink-3" /></div> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 divide-line rounded-lg border border-line sm:grid-cols-4 sm:divide-x">
            {[["Total diário", brl(d.daily_cents)], ["Dias no mês", `${row.days}${row.daysOff ? ` (−${row.daysOff} aus.)` : ""}`], ["BHBus no mês", brl(row.bhbusCents)], ["Total mensal", brl(row.monthlyCents)]].map(([l, v]) => (
              <div key={l} className="px-4 py-3"><div className="kicker">{l}</div><div className="num mt-1 text-[17px] font-semibold">{v}</div></div>
            ))}
          </div>
          {d.status === "exception" && <Notice tone="info" title="Exceção registrada pelo RH">{d.exception_reason}</Notice>}
          {row.notes && <Notice tone="info" title={`Ajuste de ${month}`}>{row.notes}</Notice>}
          {hasPlan ? <PlanDetail plan={d.plan} /> : <Notice tone="warn" title="Trajeto não validado">{d.plan?.reason ?? "Sem dados suficientes."} Verifique o endereço ou registre uma exceção justificada.</Notice>}
          <p className="text-[11.5px] text-ink-3">Valores previstos a partir das tarifas oficiais do GTFS — não correspondem ao saldo real do cartão. Endereço: {d.address}{d.city && d.city !== "Belo Horizonte" && ` · ${d.city}`}{d.cep && ` · CEP ${d.cep}`}.</p>
        </div>
      )}
      {d && modal === "adjust" && <AdjustModal id={id} month={month} row={row} onClose={() => setModal(null)} onDone={after} />}
      {d && modal === "exception" && <ExceptionModal id={id} onClose={() => setModal(null)} onDone={after} />}
      {d && modal === "edit" && <EditModal d={d} onClose={() => setModal(null)} onDone={after} />}
      {d && modal === "locate" && <LocateModal id={id} onClose={() => setModal(null)} onDone={after} />}
    </Sheet>
  );
}

function AdjustModal({ id, month, row, onClose, onDone }: { id: number; month: string; row: VtRow; onClose: () => void; onDone: () => void }) {
  const [daysOff, setDaysOff] = useState(row.daysOff);
  const [override, setOverride] = useState(row.daysOverride?.toString() ?? "");
  const [notes, setNotes] = useState(row.notes);
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title={`Ajustar dias — ${month}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending} onClick={async () => { if (await run(() => setAdjustmentAction(id, month, { daysOff, daysOverride: override === "" ? null : Number(override), notes }), "Ajuste salvo")) { onDone(); onClose(); } }}>Salvar</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dias de ausência" hint="Férias, afastamentos e faltas previstas."><input className="input" type="number" min={0} max={31} value={daysOff} onChange={(e) => setDaysOff(Number(e.target.value))} /></Field>
        <Field label="Dias trabalhados (definir manualmente)" hint="Deixe vazio para usar a escala."><input className="input" type="number" min={0} max={31} value={override} onChange={(e) => setOverride(e.target.value)} /></Field>
        <Field label="Observação" className="col-span-2"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: férias de 10 a 24" /></Field>
        <p className="col-span-2 text-[12px] text-ink-3">Contratação no meio do mês já é proporcional automaticamente pela data de admissão.</p>
      </div>
    </Modal>
  );
}

function ExceptionModal({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title="Registrar exceção justificada" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending || reason.trim().length < 10} onClick={async () => { if (await run(() => setExceptionAction(id, reason), "Exceção registrada")) { onDone(); onClose(); } }}>Registrar</button></>}>
      <div className="space-y-3">
        <Field label="Justificativa" hint="Ficará no histórico com seu usuário e data."><textarea className="input h-24 py-2" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="text-[12px] text-ink-3">A exceção aceita o trajeto calculado para fins de previsão. Se não houver trajeto calculado, o custo permanece pendente até ser validado.</p>
      </div>
    </Modal>
  );
}

function EditModal({ d, onClose, onDone }: { d: Detail; onClose: () => void; onDone: () => void }) {
  const [address, setAddress] = useState(d.address);
  const [cep, setCep] = useState(d.cep);
  const [city, setCity] = useState(d.city || "Belo Horizonte");
  const [scale, setScale] = useState(d.scale as "6x1" | "5x2" | "12x36" | "custom");
  const [custom, setCustom] = useState(d.custom_days ?? 22);
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title="Mudança de endereço ou escala" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending} onClick={async () => {
        const changedAddr = address !== d.address || cep !== d.cep || city !== (d.city || "Belo Horizonte");
        if (await run(() => updateEmployeeAction(d.id, { ...(changedAddr ? { address, cep, city } : {}), scale, customDays: scale === "custom" ? custom : null }), "Dados atualizados e trajeto recalculado")) { onDone(); onClose(); }
      }}>{pending && <Spinner />}Salvar e recalcular</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Endereço residencial" className="col-span-2"><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <Field label="CEP"><input className="input" value={cep} onChange={(e) => setCep(e.target.value)} /></Field>
        <CityInput value={city} onChange={setCity} />
        <Field label="Escala"><select className="input" value={scale} onChange={(e) => setScale(e.target.value as "custom")}><option>6x1</option><option>5x2</option><option>12x36</option><option value="custom">Personalizada</option></select></Field>
        {scale === "custom" && <Field label="Dias por mês"><input className="input" type="number" min={1} max={31} value={custom} onChange={(e) => setCustom(Number(e.target.value))} /></Field>}
      </div>
    </Modal>
  );
}

function LocateModal({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState("");
  const p = v.split(/[,;\s]+/).map(Number).filter((x) => Number.isFinite(x));
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title="Informar localização da residência" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={p.length !== 2 || pending} onClick={async () => { if (await run(() => setEmployeeLocationAction(id, p[0], p[1]), "Localização salva e trajeto recalculado")) { onDone(); onClose(); } }}>{pending && <Spinner />}Salvar e recalcular</button></>}>
      <Field label="Latitude, longitude" hint="Use quando o endereço não é encontrado no mapa. No Google Maps, clique com o botão direito sobre a casa e copie as coordenadas."><input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder="-19.9191, -43.9386" autoFocus /></Field>
    </Modal>
  );
}

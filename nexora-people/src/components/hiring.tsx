"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bookmark, CheckCircle2, ChevronDown, CircleHelp, MapPin, RefreshCw, Send, UserRoundPlus, XCircle } from "lucide-react";
import type { Analysis, StationOption } from "@/lib/services/hiring";
import { brl, dateBR, kmLabel, shiftLabel } from "@/lib/format";
import { analyzeAction, archiveCandidateAction, cancelReferralAction, candidateAction, createCandidateAction, hireReferredAction, referAction, reserveAction } from "@/app/actions";
import { PageHeader } from "./shell";
import { Badge, cx, EmptyState, Field, Modal, Notice, Sheet, Spinner, useAction } from "./ui";
import { CityInput, RoleInput, ShiftPicker } from "./forms";
import { CardBadge, PlanDetail } from "./journey";

export interface CandidateRow { id: number; name: string; role: string; shift_start: number; shift_end: number; status: string; approved_at: string; is_demo: boolean; station_name: string | null }

export const CAND_STATUS: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "primary" | "neutral" }> = {
  new: { label: "Novo", tone: "neutral" },
  analyzed: { label: "Analisado", tone: "primary" },
  manual_review: { label: "Revisão manual", tone: "warn" },
  referred: { label: "Encaminhado", tone: "primary" },
  reserve: { label: "Reserva", tone: "neutral" },
  hired: { label: "Contratado", tone: "ok" },
  archived: { label: "Arquivado", tone: "neutral" },
};

export function HiringClient({ candidates, canOperate }: { candidates: CandidateRow[]; canOperate: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState("active");
  const rows = useMemo(() => candidates.filter((c) => filter === "all" || (filter === "active" ? !["hired", "archived"].includes(c.status) : c.status === filter)), [candidates, filter]);
  return (
    <>
      <PageHeader title="Contratação inteligente" subtitle="Cadastre o candidato aprovado e receba as opções de encaminhamento por trajeto real de transporte público" />
      <div className="grid items-start gap-5 xl:grid-cols-[400px_1fr]">
        {canOperate ? <CandidateForm onCreated={(id) => setOpen(id)} /> : <Notice>Seu perfil é de consulta: o cadastro de candidatos é restrito ao RH.</Notice>}
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
            <span className="text-[13px] font-semibold">Candidatos</span>
            <select className="input ml-auto h-8 w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar">
              <option value="active">Em andamento</option><option value="referred">Encaminhados</option><option value="reserve">Reservas</option>
              <option value="manual_review">Revisão manual</option><option value="hired">Contratados</option><option value="all">Todos</option>
            </select>
          </div>
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="dtable">
                <thead><tr><th>Candidato</th><th>Cargo / turno</th><th>Aprovação</th><th>Situação</th></tr></thead>
                <tbody>{rows.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => setOpen(c.id)}>
                    <td className="font-medium">{c.name} {c.is_demo && <Badge>DEMO</Badge>}</td>
                    <td className="text-ink-2">{c.role}<div className="text-[11.5px] text-ink-3">{shiftLabel(c.shift_start, c.shift_end)}</div></td>
                    <td className="num text-ink-2">{dateBR(c.approved_at)}</td>
                    <td><Badge tone={CAND_STATUS[c.status]?.tone}>{CAND_STATUS[c.status]?.label}</Badge>{c.station_name && <div className="mt-0.5 text-[11.5px] text-ink-3">{c.station_name}</div>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <EmptyState icon={<UserRoundPlus className="size-5" />} title="Nenhum candidato neste filtro" text="Cadastre um candidato aprovado para iniciar a análise automática." />}
        </div>
      </div>
      {open != null && <AnalysisSheet id={open} onClose={() => setOpen(null)} canOperate={canOperate} />}
    </>
  );
}

function CandidateForm({ onCreated }: { onCreated: (id: number) => void }) {
  const router = useRouter();
  const blank = { name: "", phone: "", address: "", city: "Belo Horizonte", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: new Date().toISOString().slice(0, 10), flexibleShift: false };
  const [f, setF] = useState(blank);
  const { run, pending } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run(() => createCandidateAction(f), "Candidato cadastrado e analisado");
    if (r && r !== true) { setF(blank); router.refresh(); onCreated((r as { id: number }).id); }
  };
  return (
    <form onSubmit={submit} className="card p-5 xl:sticky xl:top-6">
      <h2 className="text-[15px] font-semibold">Candidato aprovado</h2>
      <p className="mb-4 mt-0.5 text-[12.5px] text-ink-3">A análise roda automaticamente ao salvar.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome do candidato" className="col-span-2"><input className="input" value={f.name} onChange={set("name")} required minLength={3} /></Field>
        <Field label="Telefone"><input className="input" value={f.phone} onChange={set("phone")} inputMode="tel" /></Field>
        <Field label="CEP"><input className="input" value={f.cep} onChange={set("cep")} inputMode="numeric" placeholder="00000-000" /></Field>
        <Field label="Endereço completo" className="col-span-2" hint="Rua, número e bairro."><input className="input" value={f.address} onChange={set("address")} required minLength={5} /></Field>
        <CityInput value={f.city} onChange={(city) => setF({ ...f, city })} className="col-span-2" />
        <div className="col-span-2"><RoleInput value={f.role} onChange={(role) => setF({ ...f, role })} /></div>
        <div className="col-span-2"><ShiftPicker start={f.shiftStart} end={f.shiftEnd} onChange={(a, b) => setF({ ...f, shiftStart: a, shiftEnd: b })} /></div>
        <label className="col-span-2 flex items-center gap-2 text-[12.5px] text-ink-2"><input type="checkbox" className="size-4 accent-primary" checked={f.flexibleShift} onChange={(e) => setF({ ...f, flexibleShift: e.target.checked })} />Disponível para qualquer turno do cargo</label>
        <Field label="Escala"><select className="input" value={f.scale} onChange={set("scale")}><option>6x1</option><option>5x2</option><option>12x36</option></select></Field>
        <Field label="Data de aprovação"><input className="input" type="date" value={f.approvedAt} onChange={set("approvedAt")} required /></Field>
        <Field label="Observações de disponibilidade" className="col-span-2"><input className="input" value={f.availability} onChange={set("availability")} placeholder="Opcional" /></Field>
      </div>
      <button className="btn-primary mt-4 h-10 w-full" disabled={pending}>{pending ? <><Spinner />Analisando 40 postos…</> : "Cadastrar e analisar"}</button>
    </form>
  );
}

type Cand = { id: number; name: string; phone: string; address: string; cep: string; role: string; shift_start: number; shift_end: number; scale: string; status: string; reserve_station_id: number | null; referred_vacancy_id: number | null; analysis: Analysis | null; analyzed_at: string | null; is_demo: boolean; geocode_label: string | null };

const GROUPS: { key: StationOption["group"]; title: string; icon: React.ReactNode; empty: string }[] = [
  { key: "vacancy", title: "Postos com vagas compatíveis", icon: <CheckCircle2 className="size-4 text-ok" />, empty: "Nenhuma vaga aberta compatível com cargo, turno e política de transporte." },
  { key: "reserve", title: "Postos compatíveis para reserva", icon: <Bookmark className="size-4 text-primary" />, empty: "Nenhum posto adicional com trajeto compatível." },
  { key: "incompatible", title: "Incompatíveis com a política de transporte", icon: <XCircle className="size-4 text-bad" />, empty: "Nenhum." },
  { key: "pending", title: "Análise pendente — revisão manual", icon: <CircleHelp className="size-4 text-warn" />, empty: "Nenhum." },
];

function AnalysisSheet({ id, onClose, canOperate }: { id: number; onClose: () => void; canOperate: boolean }) {
  const router = useRouter();
  const [c, setC] = useState<Cand | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [exception, setException] = useState<{ vacancyId: number; station: string } | null>(null);
  const [hire, setHire] = useState(false);
  const [manualLoc, setManualLoc] = useState(false);
  const { run, pending } = useAction();
  const load = useCallback(async () => { const r = await candidateAction(id); if (r.ok) setC(r.data as Cand); else setErr(r.error); }, [id]);
  useEffect(() => { load(); }, [load]);
  const after = () => { load(); router.refresh(); };
  const a = c?.analysis;
  const referred = c?.status === "referred";

  return (
    <Sheet open onClose={onClose} width="max-w-[980px]" title={c ? <span className="flex items-center gap-2">{c.name}{c.is_demo && <Badge>DEMO</Badge>}{c && <Badge tone={CAND_STATUS[c.status]?.tone}>{CAND_STATUS[c.status]?.label}</Badge>}</span> : "Carregando…"}
      subtitle={c && <span>{c.role} · {shiftLabel(c.shift_start, c.shift_end)} · escala {c.scale} · <MapPin className="inline size-3.5" /> {c.address}{c.cep && ` · CEP ${c.cep}`}</span>}
      footer={c && canOperate && <>
        {!["hired", "referred", "archived"].includes(c.status) && <button className="btn-ghost mr-auto" onClick={async () => { if (await run(() => archiveCandidateAction(c.id), "Candidato arquivado")) { router.refresh(); onClose(); } }}>Arquivar</button>}
        {!["hired", "archived"].includes(c.status) && <button className="btn-secondary" disabled={pending} onClick={async () => { if (await run(() => analyzeAction(c.id), "Análise atualizada")) after(); }}><RefreshCw className="size-4" />Reanalisar</button>}
        {referred && <button className="btn-secondary" disabled={pending} onClick={async () => { if (await run(() => cancelReferralAction(c.id), "Encaminhamento cancelado")) after(); }}>Cancelar encaminhamento</button>}
        {referred && <button className="btn-primary" onClick={() => setHire(true)}><CheckCircle2 className="size-4" />Confirmar admissão</button>}
      </>}>
      {err && <Notice tone="bad">{err}</Notice>}
      {!c && !err && <div className="flex justify-center py-16"><Spinner className="size-5 text-ink-3" /></div>}
      {c && !a && <EmptyState icon={<RefreshCw className="size-5" />} title="Análise ainda não executada" action={canOperate && <button className="btn-primary" onClick={async () => { if (await run(() => analyzeAction(c.id))) after(); }}>Analisar agora</button>} />}
      {c && a && (
        <div className="space-y-5">
          <div className="space-y-2">
            {referred && <Notice tone="ok" title="Encaminhado">Vaga reservada para este candidato. Confirme a admissão quando a contratação for concluída: endereço e trajeto serão reaproveitados.</Notice>}
            {c.status === "hired" && <Notice tone="ok">Candidato contratado. O trajeto validado foi enviado ao Vale-transporte.</Notice>}
            {!a.geocode.found && (
              <Notice tone="warn" title="Endereço não localizado">
                {a.geocode.error ?? "Não foi possível localizar o endereço informado."} Nenhuma opção foi descartada: confirme o endereço ou informe a localização manualmente.
                {canOperate && <button className="btn-secondary btn-sm ml-2 mt-1" onClick={() => setManualLoc(true)}>Informar localização</button>}
              </Notice>
            )}
            {!a.networkAvailable && <Notice tone="bad" title="Rede de transporte não importada">Importe o GTFS oficial (npm run transit:update) para habilitar a validação de trajetos.</Notice>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-2">
              <span className="font-medium text-ink">{a.summary}</span>
              {a.geocode.found && <span className="text-ink-3">Localização: {a.geocode.provider === "manual" ? "informada manualmente" : "OpenStreetMap"}</span>}
              <span className="text-ink-3">Análise de {new Date(a.computedAt).toLocaleString("pt-BR")}</span>
            </div>
          </div>
          {a.recommendation && !referred && c.status !== "hired" && (() => {
            const o = a.options.find((x) => x.stationId === a.recommendation!.stationId && (a.recommendation!.kind === "reserve" || x.vacancies.length))!;
            return (
              <div className="rounded-lg border border-primary/30 bg-primary-50/60 p-4">
                <div className="kicker text-primary">Recomendação</div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">{o.stationName}</div>
                    <div className="text-[12.5px] text-ink-2">{a.recommendation.kind === "vacancy" ? "Posto com vaga mais perto da residência" : "Sem vaga no cargo/turno: posto mais perto para reserva"}
                      {[o.city, o.distanceM != null && `${kmLabel(o.distanceM)} em linha reta`].filter(Boolean).map((t) => ` · ${t}`).join("")}
                      {o.plan?.durationMin != null && o.group !== "pending" ? ` · ${o.plan.durationMin} min de ônibus · ${brl(o.plan.dailyCents)}/dia` : ""}</div>
                    {a.recommendation.pendingVt && <div className="mt-1 text-[12px] text-warn">Trajeto de ônibus sem dados oficiais para este local: o vale-transporte ficará em revisão manual do RH.</div>}
                  </div>
                  {canOperate && (a.recommendation.kind === "vacancy"
                    ? <button className="btn-primary" disabled={pending} onClick={async () => { if (await run(() => referAction(c.id, a.recommendation!.vacancyId!), "Candidato encaminhado")) after(); }}><Send className="size-4" />Encaminhar</button>
                    : <button className="btn-primary" disabled={pending} onClick={async () => { if (await run(() => reserveAction(c.id, o.stationId), "Incluído como reserva")) after(); }}><Bookmark className="size-4" />Incluir como reserva</button>)}
                </div>
              </div>
            );
          })()}
          {GROUPS.map((g) => {
            const list = a.options.filter((o) => o.group === g.key);
            const limit = g.key === "vacancy" ? 99 : showAll[g.key] ? 99 : 5;
            return (
              <section key={g.key}>
                <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold">{g.icon}{g.title}<span className="font-normal text-ink-3">({list.length})</span></h3>
                {!list.length ? <p className="rounded-lg border border-dashed border-line px-3 py-3 text-[12.5px] text-ink-3">{g.empty}</p> : (
                  <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                    {list.slice(0, limit).map((o) => {
                      const key = `${o.stationId}-${o.shiftStart}`;
                      const isOpen = expanded === key;
                      return (
                        <div key={key}>
                          <div className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2.5 hover:bg-canvas/70" onClick={() => setExpanded(isOpen ? null : key)}>
                            <ChevronDown className={cx("size-4 text-ink-3 transition-transform", isOpen && "rotate-180")} />
                            <div className="min-w-[180px] flex-1">
                              <div className="text-[13px] font-medium">{o.stationName}</div>
                              <div className="text-[11.5px] text-ink-3">{[o.neighborhood, o.city !== "Belo Horizonte" && o.city, o.distanceM != null && kmLabel(o.distanceM)].filter(Boolean).join(" · ")}{o.vacancies.length > 0 && ` · ${o.vacancies.length} vaga(s) · ${shiftLabel(o.shiftStart, o.shiftEnd)}`}</div>
                            </div>
                            {o.plan && (o.plan.outbound.journey || o.plan.outbound.bestOutsidePolicy) ? <>
                              <Metric label="Tempo ida" value={o.plan.durationMin != null ? `${o.plan.durationMin} min` : "—"} />
                              <Metric label="Distância" value={`${o.plan.distanceKm.toLocaleString("pt-BR")} km`} />
                              <Metric label="Linhas" value={o.plan.lines.join(", ") || (o.plan.status === "compatible" ? "A pé" : "—")} />
                              <div className="w-[72px]">{o.plan.cards.map((cd) => <CardBadge key={cd} card={cd} />)}</div>
                              <Metric label="Por dia" value={brl(o.plan.dailyCents)} />
                              <Metric label="Mês (estim.)" value={o.plan.dailyCents != null ? brl(o.plan.dailyCents * (c.scale === "5x2" ? 22 : c.scale === "12x36" ? 15 : 26)) : "—"} />
                            </> : <span className="text-[12px] text-ink-3">—</span>}
                            {canOperate && !referred && c.status !== "hired" && (
                              <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                                {o.group === "vacancy" && <button className="btn-primary btn-sm" disabled={pending} onClick={async () => { if (await run(() => referAction(c.id, o.vacancies[0].id), "Candidato encaminhado")) after(); }}><Send className="size-3.5" />Encaminhar</button>}
                                {o.group === "reserve" && c.reserve_station_id !== o.stationId && <button className="btn-secondary btn-sm" disabled={pending} onClick={async () => { if (await run(() => reserveAction(c.id, o.stationId), "Incluído como reserva")) after(); }}><Bookmark className="size-3.5" />Reserva</button>}
                                {o.group === "reserve" && c.reserve_station_id === o.stationId && <Badge tone="primary">Reserva atual</Badge>}
                                {o.group === "pending" && o.vacancies.length > 0 && <button className="btn-secondary btn-sm" disabled={pending} title="VT ficará em revisão manual" onClick={async () => { if (await run(() => referAction(c.id, o.vacancies[0].id), "Encaminhado — VT em revisão manual")) after(); }}><Send className="size-3.5" />Encaminhar</button>}
                                {o.group === "incompatible" && o.vacancies.length > 0 && <button className="btn-ghost btn-sm" onClick={() => setException({ vacancyId: o.vacancies[0].id, station: o.stationName })}>Exceção RH</button>}
                              </div>
                            )}
                          </div>
                          <div className="px-3 pb-2 pl-10 text-[12px] text-ink-2">{o.group === "incompatible" ? <span className="text-bad">{o.reason}</span> : o.reason}</div>
                          {isOpen && o.plan && <div className="border-t border-line bg-[#fbfcfe] px-3 py-3"><PlanDetail plan={o.plan} /></div>}
                        </div>
                      );
                    })}
                    {list.length > limit && <button className="w-full py-2 text-[12.5px] font-medium text-primary hover:bg-canvas" onClick={() => setShowAll({ ...showAll, [g.key]: true })}>Mostrar todos ({list.length})</button>}
                  </div>
                )}
              </section>
            );
          })}
          <p className="text-[11.5px] text-ink-3">Classificação por menor tempo de deslocamento (ida), com caminhada e custo como desempate. O motor não rejeita candidatos: a decisão final é do RH.</p>
        </div>
      )}
      {exception && c && <ExceptionModal station={exception.station} onClose={() => setException(null)} onConfirm={async (reason) => {
        if (await run(() => referAction(c.id, exception.vacancyId, reason), "Encaminhado com exceção registrada")) { setException(null); after(); }
      }} pending={pending} />}
      {hire && c && <HireModal c={c} onClose={() => setHire(false)} onDone={() => { setHire(false); after(); }} />}
      {manualLoc && c && <ManualLocationModal onClose={() => setManualLoc(false)} onConfirm={async (lat, lon) => { if (await run(() => analyzeAction(c.id, { lat, lon }), "Localização registrada e análise refeita")) { setManualLoc(false); after(); } }} />}
    </Sheet>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-[64px]"><div className="text-[10.5px] uppercase tracking-[0.05em] text-ink-3">{label}</div><div className="num text-[12.5px] font-medium">{value}</div></div>;
}

function ExceptionModal({ station, onClose, onConfirm, pending }: { station: string; onClose: () => void; onConfirm: (r: string) => void; pending: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} title={`Encaminhar com exceção — ${station}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className="btn-primary" disabled={pending || reason.trim().length < 10} onClick={() => onConfirm(reason)}>Registrar e encaminhar</button></>}>
      <div className="space-y-3">
        <Notice tone="warn"><AlertTriangle className="mr-1 inline size-3.5" />Trajeto fora da política interna ou não validado. A exceção ficará registrada no histórico com seu usuário.</Notice>
        <Field label="Justificativa"><textarea className="input h-24 py-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: candidato possui transporte próprio; rota validada manualmente com a operadora." /></Field>
        <p className="text-[12px] text-ink-3">A política interna de encaminhamento não limita direitos legais do funcionário ao vale-transporte.</p>
      </div>
    </Modal>
  );
}

function HireModal({ c, onClose, onDone }: { c: Cand; onClose: () => void; onDone: () => void }) {
  const [scale, setScale] = useState(c.scale as "5x2" | "6x1" | "12x36" | "custom");
  const [customDays, setCustomDays] = useState(22);
  const [hiredAt, setHiredAt] = useState(new Date().toISOString().slice(0, 10));
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title={`Confirmar admissão — ${c.name}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending} onClick={async () => { if (await run(() => hireReferredAction(c.id, { scale, customDays: scale === "custom" ? customDays : null, hiredAt }), "Admissão confirmada — vaga preenchida e VT calculado")) onDone(); }}>{pending && <Spinner />}Confirmar</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data de admissão"><input className="input" type="date" value={hiredAt} onChange={(e) => setHiredAt(e.target.value)} /></Field>
        <Field label="Escala"><select className="input" value={scale} onChange={(e) => setScale(e.target.value as "custom")}><option>6x1</option><option>5x2</option><option>12x36</option><option value="custom">Personalizada</option></select></Field>
        {scale === "custom" && <Field label="Dias de trabalho por mês"><input className="input" type="number" min={1} max={31} value={customDays} onChange={(e) => setCustomDays(Number(e.target.value))} /></Field>}
        <p className="col-span-2 text-[12px] text-ink-3">Endereço, telefone e trajeto validado são reaproveitados — não é necessário informá-los novamente.</p>
      </div>
    </Modal>
  );
}

function ManualLocationModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: (lat: number, lon: number) => void }) {
  const [v, setV] = useState("");
  const parsed = v.split(/[,;\s]+/).map((x) => Number(x)).filter((x) => Number.isFinite(x));
  const ok = parsed.length === 2 && parsed[0] < -19 && parsed[0] > -21 && parsed[1] < -43 && parsed[1] > -45;
  return (
    <Modal open onClose={onClose} title="Informar localização manualmente" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className="btn-primary" disabled={!ok} onClick={() => onConfirm(parsed[0], parsed[1])}>Usar e reanalisar</button></>}>
      <Field label="Latitude, longitude" hint="Copie do mapa (ex.: clique com o botão direito no OpenStreetMap ou Google Maps). Somente região de BH."><input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder="-19.9191, -43.9386" autoFocus /></Field>
    </Modal>
  );
}

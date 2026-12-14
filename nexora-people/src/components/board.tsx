"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Building2, Download, MapPin, MoreHorizontal, Pencil, Plus, Search, Upload, UserMinus, UserPlus, Users, X } from "lucide-react";
import type { StationRow } from "@/lib/services/board";
import { brl, dateBR, shiftLabel } from "@/lib/format";
import {
  admitAction, closeVacancyAction, dismissAction, openVacanciesAction, openVacancyAction, saveStationAction, stationDetailAction, transferAction,
} from "@/app/actions";
import { PageHeader } from "./shell";
import { Badge, cx, EmptyState, Field, Kpi, Modal, Notice, Sheet, Spinner, useAction } from "./ui";
import { CityInput, RoleInput, ShiftPicker } from "./forms";
import { ImportWizard } from "./importer";
import { EmployeeForm } from "./employee-form";

type Detail = {
  station: StationRow;
  employees: { id: number; name: string; role: string; shift_start: number; shift_end: number; scale: string; hired_at: string; vt_status: string | null; daily_cents: number | null; is_demo: boolean }[];
  vacancies: { id: number; role: string; shift_start: number; shift_end: number; status: string; notes: string; opened_at: string; candidate_id: number | null; candidate_name: string | null }[];
  reserves: { id: number; name: string; role: string; shift_start: number; shift_end: number; approved_at: string }[];
};

export const VT_STATUS: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "primary" }> = {
  validated: { label: "Validado", tone: "ok" },
  exception: { label: "Exceção RH", tone: "primary" },
  manual_review: { label: "Revisão manual", tone: "warn" },
  incompatible: { label: "Fora da política", tone: "bad" },
};

export function BoardClient({ kpis, stations, canOperate }: { kpis: { stations: number; employees: number; open: number; reserves: number; hiring: number }; stations: StationRow[]; canOperate: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "hiring">("all");
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<StationRow | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [registering, setRegistering] = useState(false);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return stations.filter((s) => (!t || `${s.name} ${s.neighborhood} ${s.city} ${s.code ?? ""}`.toLowerCase().includes(t))
      && (filter === "all" || (filter === "open" ? s.open_vacancies > 0 : s.hiring_vacancies > 0)));
  }, [stations, q, filter]);
  const demo = stations.some((s) => s.is_demo);

  return (
    <>
      <PageHeader title="Quadro de vagas" subtitle="Funcionários, vagas e reservas de todas as unidades"
        actions={<>
          <a className="btn-secondary" href="/api/export/quadro"><Download className="size-4" /> Exportar</a>
          {canOperate && <button className="btn-secondary" onClick={() => setImporting(true)}><Upload className="size-4" /> Importar planilha</button>}
          {canOperate && <button className="btn-secondary" onClick={() => setEditing("new")}><Plus className="size-4" /> Novo posto</button>}
          {canOperate && stations.length > 0 && <button className="btn-primary" onClick={() => setRegistering(true)}><UserPlus className="size-4" /> Cadastrar funcionário</button>}
        </>} />
      {demo && <div className="mb-4"><Notice tone="warn" title="Ambiente com dados fictícios de demonstração">Postos, funcionários e candidatos marcados como DEMO não representam dados reais do cliente.</Notice></div>}

      <div className="card mb-5 grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x max-md:[&>*:nth-child(-n+2)]:border-b max-md:[&>*:nth-child(odd)]:border-r [&>*]:border-line">
        <Kpi label="Total de postos" value={kpis.stations} />
        <Kpi label="Funcionários ativos" value={kpis.employees} />
        <Kpi label="Vagas abertas" value={kpis.open} tone={kpis.open ? "warn" : undefined} hint={kpis.hiring ? `+${kpis.hiring} em contratação` : "nenhuma em contratação"} />
        <Kpi label="Candidatos reservas" value={kpis.reserves} tone="primary" />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <input className="input h-8 pl-8" placeholder="Buscar posto, bairro ou cidade" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          </div>
          <div className="flex rounded-lg border border-line p-0.5 text-[12.5px]">
            {([["all", "Todos"], ["open", "Com vagas"], ["hiring", "Em contratação"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={cx("rounded-md px-2.5 py-1 font-medium", filter === k ? "bg-navy text-white" : "text-ink-2 hover:bg-canvas")}>{l}</button>
            ))}
          </div>
          <span className="ml-auto text-[12px] text-ink-3">{rows.length} de {stations.length} postos</span>
        </div>
        {stations.length === 0 ? (
          <EmptyState icon={<Building2 className="size-5" />} title="Nenhum posto cadastrado" text="Importe a planilha atual do cliente ou cadastre os postos manualmente."
            action={canOperate && <div className="flex gap-2"><button className="btn-secondary" onClick={() => setImporting(true)}><Upload className="size-4" />Importar planilha</button><button className="btn-primary" onClick={() => setEditing("new")}><Plus className="size-4" />Novo posto</button></div>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="dtable">
              <thead><tr>
                <th>Posto</th><th>Bairro / cidade</th><th className="text-right">Ativos</th><th className="text-right">Vagas abertas</th><th className="text-right">Em contratação</th><th className="text-right">Reservas</th><th className="w-10" aria-label="Ações" />
              </tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="clickable" onClick={() => setSelected(s.id)}>
                    <td>
                      <div className="flex items-center gap-2 font-medium">
                        {s.name}
                        {s.is_demo && <Badge>DEMO</Badge>}
                        {(s.lat == null) && <span title="Sem localização: o roteamento deste posto fica pendente"><MapPin className="size-3.5 text-warn" /></span>}
                      </div>
                      {s.code && <div className="text-[11.5px] text-ink-3">Código {s.code}</div>}
                    </td>
                    <td className="text-ink-2">{[s.neighborhood, s.city !== "Belo Horizonte" && s.city].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="num text-right">{s.active_employees}</td>
                    <td className="num text-right">{s.open_vacancies ? <Badge tone="warn">{s.open_vacancies}</Badge> : <span className="text-ink-3">0</span>}</td>
                    <td className="num text-right">{s.hiring_vacancies ? <Badge tone="primary">{s.hiring_vacancies}</Badge> : <span className="text-ink-3">0</span>}</td>
                    <td className="num text-right">{s.reserves || <span className="text-ink-3">0</span>}</td>
                    <td className="text-right"><button className="btn-ghost btn-sm" aria-label={`Abrir ${s.name}`}><MoreHorizontal className="size-4" /></button></td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="py-10 text-center text-ink-3">Nenhum posto encontrado para este filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected != null && <StationSheet id={selected} onClose={() => setSelected(null)} canOperate={canOperate} onEdit={(s) => setEditing(s)} />}
      {editing && <StationForm station={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {importing && <ImportWizard onClose={() => setImporting(false)} />}
      {registering && <EmployeeForm stations={stations} onClose={() => setRegistering(false)} />}
    </>
  );
}

function StationForm({ station, onClose }: { station: StationRow | null; onClose: () => void }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [f, setF] = useState({ name: station?.name ?? "", code: station?.code ?? "", neighborhood: station?.neighborhood ?? "", address: station?.address ?? "", city: station?.city ?? "Belo Horizonte", cep: station?.cep ?? "", lat: station?.lat?.toString() ?? "", lon: station?.lon?.toString() ?? "" });
  const save = async () => {
    const lat = f.lat ? Number(f.lat.replace(",", ".")) : null, lon = f.lon ? Number(f.lon.replace(",", ".")) : null;
    const r = await run(() => saveStationAction({ ...f, lat, lon }, station?.id), station ? "Posto atualizado" : "Posto cadastrado");
    if (r) { router.refresh(); onClose(); }
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} title={station ? "Editar posto" : "Novo posto"} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className="btn-primary" disabled={pending || !f.name.trim()} onClick={save}>{pending && <Spinner />}Salvar</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome do posto" className="col-span-2"><input className="input" value={f.name} onChange={set("name")} autoFocus /></Field>
        <Field label="Código interno"><input className="input" value={f.code} onChange={set("code")} /></Field>
        <Field label="Bairro"><input className="input" value={f.neighborhood} onChange={set("neighborhood")} /></Field>
        <Field label="Endereço" className="col-span-2" hint="Usado para localizar o posto no mapa (OpenStreetMap)."><input className="input" value={f.address} onChange={set("address")} placeholder="Av. Exemplo, 1000" /></Field>
        <Field label="CEP"><input className="input" value={f.cep} onChange={set("cep")} inputMode="numeric" /></Field>
        <CityInput value={f.city} onChange={(city) => setF({ ...f, city })} />
        <Field label="Latitude (opcional)" hint="Preencha se o endereço não for localizado."><input className="input" value={f.lat} onChange={set("lat")} placeholder="-19.9191" /></Field>
        <Field label="Longitude (opcional)"><input className="input" value={f.lon} onChange={set("lon")} placeholder="-43.9386" /></Field>
      </div>
    </Modal>
  );
}

function StationSheet({ id, onClose, canOperate, onEdit }: { id: number; onClose: () => void; canOperate: boolean; onEdit: (s: StationRow) => void }) {
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"vagas" | "funcionarios" | "reservas">("vagas");
  const [registerHere, setRegisterHere] = useState(false);
  const [modal, setModal] = useState<null | { kind: "open" } | { kind: "admit"; vacancy: Detail["vacancies"][number] } | { kind: "dismiss"; emp: Detail["employees"][number] } | { kind: "transfer"; emp: Detail["employees"][number] }>(null);
  const { run } = useAction();
  const load = useCallback(async () => {
    const r = await stationDetailAction(id);
    if (r.ok) setD(r.data as Detail); else setErr(r.error);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const refresh = () => { load(); router.refresh(); };

  const roles = d ? [...new Set([...d.employees.map((e) => e.role), ...d.vacancies.map((v) => v.role)])] : [];
  const shifts = d ? [...new Set([...d.employees, ...d.vacancies].map((x) => shiftLabel(x.shift_start, x.shift_end)))] : [];

  return (
    <Sheet open onClose={onClose} title={d?.station.name ?? "Carregando…"}
      subtitle={d && <span className="flex items-center gap-1.5"><MapPin className="size-3.5" />{[d.station.address, d.station.neighborhood, d.station.city !== "Belo Horizonte" && d.station.city].filter(Boolean).join(" · ") || "Endereço não cadastrado"}</span>}>
      {err && <Notice tone="bad">{err}</Notice>}
      {!d && !err && <div className="flex justify-center py-16"><Spinner className="size-5 text-ink-3" /></div>}
      {d && (
        <div className="space-y-5">
          <div className="grid grid-cols-4 divide-x divide-line rounded-lg border border-line text-center">
            {[["Ativos", d.employees.length], ["Vagas", d.vacancies.filter((v) => v.status === "open").length], ["Contratando", d.vacancies.filter((v) => v.status === "hiring").length], ["Reservas", d.reserves.length]].map(([l, v]) => (
              <div key={l} className="py-2.5"><div className="num text-[18px] font-semibold">{v}</div><div className="text-[11px] text-ink-3">{l}</div></div>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12.5px] text-ink-2">
            <span><span className="text-ink-3">Cargos:</span> {roles.join(", ") || "—"}</span>
            <span><span className="text-ink-3">Turnos:</span> {shifts.join(", ") || "—"}</span>
            {d.station.lat == null && <span className="text-warn">Sem localização — análises de trajeto deste posto ficam pendentes</span>}
          </div>
          {canOperate && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary btn-sm" onClick={() => setRegisterHere(true)}><UserPlus className="size-4" />Cadastrar funcionário</button>
              <button className="btn-secondary btn-sm" onClick={() => setModal({ kind: "open" })}><Plus className="size-4" />Abrir vaga</button>
              <button className="btn-secondary btn-sm" onClick={() => onEdit(d.station)}><Pencil className="size-3.5" />Editar posto</button>
            </div>
          )}
          <div className="flex gap-4 border-b border-line text-[13px]">
            {([["vagas", `Vagas (${d.vacancies.length})`], ["funcionarios", `Funcionários (${d.employees.length})`], ["reservas", `Reservas (${d.reserves.length})`]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={cx("-mb-px border-b-2 pb-2 font-medium", tab === k ? "border-primary text-ink" : "border-transparent text-ink-3 hover:text-ink")}>{l}</button>
            ))}
          </div>

          {tab === "vagas" && (d.vacancies.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {d.vacancies.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">{v.role} <span className="font-normal text-ink-3">· {shiftLabel(v.shift_start, v.shift_end)}</span></div>
                    <div className="text-[11.5px] text-ink-3">{v.status === "hiring" ? `Em contratação: ${v.candidate_name}` : `Aberta em ${dateBR(v.opened_at)}`}{v.notes && ` · ${v.notes}`}</div>
                  </div>
                  <Badge tone={v.status === "open" ? "warn" : "primary"}>{v.status === "open" ? "Aberta" : "Em contratação"}</Badge>
                  {canOperate && v.status === "open" && <>
                    <button className="btn-secondary btn-sm" onClick={() => setModal({ kind: "admit", vacancy: v })}><UserPlus className="size-3.5" />Admitir</button>
                    <button className="btn-ghost btn-sm" title="Fechar vaga" onClick={async () => { if (await run(() => closeVacancyAction(v.id), "Vaga fechada")) refresh(); }}><X className="size-4" /></button>
                  </>}
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<Plus className="size-5" />} title="Nenhuma vaga aberta" text="Abra uma vaga para que o motor de contratação passe a considerá-la." />)}

          {tab === "funcionarios" && (d.employees.length ? (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="dtable">
                <thead><tr><th>Funcionário</th><th>Cargo / turno</th><th>VT</th>{canOperate && <th aria-label="Ações" />}</tr></thead>
                <tbody>{d.employees.map((e) => (
                  <tr key={e.id}>
                    <td><div className="font-medium">{e.name} {e.is_demo && <Badge>DEMO</Badge>}</div><div className="text-[11.5px] text-ink-3">Desde {dateBR(e.hired_at)} · {e.scale}</div></td>
                    <td className="text-ink-2">{e.role}<div className="text-[11.5px] text-ink-3">{shiftLabel(e.shift_start, e.shift_end)}</div></td>
                    <td>{e.vt_status ? <Badge tone={VT_STATUS[e.vt_status]?.tone}>{VT_STATUS[e.vt_status]?.label}</Badge> : "—"}<div className="num text-[11.5px] text-ink-3">{e.daily_cents != null ? `${brl(e.daily_cents)}/dia` : ""}</div></td>
                    {canOperate && <td className="whitespace-nowrap text-right">
                      <button className="btn-ghost btn-sm" title="Transferir" onClick={() => setModal({ kind: "transfer", emp: e })}><ArrowRightLeft className="size-4" /></button>
                      <button className="btn-ghost btn-sm text-bad" title="Registrar desligamento" onClick={() => setModal({ kind: "dismiss", emp: e })}><UserMinus className="size-4" /></button>
                    </td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <EmptyState icon={<Users className="size-5" />} title="Nenhum funcionário ativo" />)}

          {tab === "reservas" && (d.reserves.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {d.reserves.map((r) => (
                <li key={r.id} className="flex items-center justify-between px-3 py-2.5">
                  <div><div className="text-[13px] font-medium">{r.name}</div><div className="text-[11.5px] text-ink-3">{r.role} · {shiftLabel(r.shift_start, r.shift_end)}</div></div>
                  <span className="text-[11.5px] text-ink-3">Aprovado em {dateBR(r.approved_at)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<Users className="size-5" />} title="Sem reservas para este posto" text="Candidatos com trajeto compatível e sem vaga disponível podem ser incluídos como reserva na Contratação inteligente." />)}
        </div>
      )}
      {d && registerHere && <EmployeeForm stations={[d.station]} stationId={d.station.id} onClose={() => setRegisterHere(false)} onDone={refresh} />}
      {d && modal?.kind === "open" && <OpenVacancyModal stationId={id} onClose={() => setModal(null)} onDone={refresh} />}
      {d && modal?.kind === "admit" && <AdmitModal vacancy={modal.vacancy} onClose={() => setModal(null)} onDone={refresh} />}
      {d && modal?.kind === "dismiss" && <DismissModal emp={modal.emp} stationId={id} onClose={() => setModal(null)} onDone={refresh} />}
      {d && modal?.kind === "transfer" && <TransferModal emp={modal.emp} stationId={id} onClose={() => setModal(null)} onDone={refresh} />}
    </Sheet>
  );
}

function OpenVacancyModal({ stationId, onClose, onDone }: { stationId: number; onClose: () => void; onDone: () => void }) {
  const [role, setRole] = useState("Frentista");
  const [sh, setSh] = useState({ a: 360, b: 840 });
  const [qty, setQty] = useState(1);
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title="Abrir vaga" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending || !role.trim()} onClick={async () => { if (await run(() => openVacancyAction(stationId, role, sh.a, sh.b, qty), qty > 1 ? `${qty} vagas abertas` : "Vaga aberta")) { onDone(); onClose(); } }}>{pending && <Spinner />}Abrir</button></>}>
      <div className="space-y-3">
        <RoleInput value={role} onChange={setRole} />
        <ShiftPicker start={sh.a} end={sh.b} onChange={(a, b) => setSh({ a, b })} />
        <Field label="Quantidade"><input className="input w-24" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(Number(e.target.value))} /></Field>
      </div>
    </Modal>
  );
}

function AdmitModal({ vacancy, onClose, onDone }: { vacancy: Detail["vacancies"][number]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: "", phone: "", address: "", city: "Belo Horizonte", cep: "", scale: "6x1" as "5x2" | "6x1" | "12x36" | "custom", hiredAt: new Date().toISOString().slice(0, 10) });
  const { run, pending } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} title={`Admitir — ${vacancy.role} · ${shiftLabel(vacancy.shift_start, vacancy.shift_end)}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className="btn-primary" disabled={pending || f.name.trim().length < 3} onClick={async () => {
        const r = await run(() => admitAction({ vacancyId: vacancy.id, ...f }));
        if (r) { onDone(); onClose(); }
      }}>{pending && <Spinner />}Admitir e calcular VT</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Notice tone="info">Para candidatos aprovados, prefira a Contratação inteligente: o trajeto já validado é reaproveitado.</Notice></div>
        <Field label="Nome completo" className="col-span-2"><input className="input" value={f.name} onChange={set("name")} autoFocus /></Field>
        <Field label="Telefone"><input className="input" value={f.phone} onChange={set("phone")} inputMode="tel" /></Field>
        <Field label="Data de admissão"><input className="input" type="date" value={f.hiredAt} onChange={set("hiredAt")} /></Field>
        <Field label="Endereço residencial" className="col-span-2"><input className="input" value={f.address} onChange={set("address")} /></Field>
        <Field label="CEP"><input className="input" value={f.cep} onChange={set("cep")} inputMode="numeric" /></Field>
        <CityInput value={f.city} onChange={(city) => setF({ ...f, city })} />
        <Field label="Escala"><select className="input" value={f.scale} onChange={set("scale")}><option>6x1</option><option>5x2</option><option>12x36</option></select></Field>
      </div>
    </Modal>
  );
}

function DismissModal({ emp, stationId, onClose, onDone }: { emp: Detail["employees"][number]; stationId: number; onClose: () => void; onDone: () => void }) {
  const [reopen, setReopen] = useState(true);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [result, setResult] = useState<null | { newVacancyId: number | null; suggestions: { id: number; name: string; sameStation: boolean; durationMin: number | null }[] }>(null);
  const { run, pending } = useAction();
  if (result) return (
    <Modal open onClose={() => { onDone(); onClose(); }} title="Desligamento registrado" footer={<button className="btn-primary" onClick={() => { onDone(); onClose(); }}>Concluir</button>}>
      <div className="space-y-3 text-[13px]">
        <Notice tone="ok">{emp.name} foi removido do quadro de ativos. A previsão de vale-transporte foi atualizada{result.newVacancyId ? " e a vaga foi reaberta" : ""}.</Notice>
        {result.newVacancyId && (result.suggestions.length ? <>
          <div className="kicker">Reservas compatíveis sugeridas</div>
          <ul className="divide-y divide-line rounded-lg border border-line">{result.suggestions.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3 py-2"><span className="font-medium">{s.name}</span>
              <span className="text-[12px] text-ink-3">{s.sameStation ? "Reserva deste posto" : "Trajeto compatível"}{s.durationMin != null && ` · ${s.durationMin} min`}</span></li>
          ))}</ul>
          <p className="text-[12px] text-ink-3">Encaminhe pela Contratação inteligente para manter o registro.</p>
        </> : <p className="text-ink-3">Nenhuma reserva compatível com o cargo e o turno no momento.</p>)}
      </div>
    </Modal>
  );
  return (
    <Modal open onClose={onClose} title={`Registrar desligamento — ${emp.name}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-danger" disabled={pending} onClick={async () => {
        const r = await run(() => dismissAction(emp.id, { date, reason, reopenVacancy: reopen }));
        if (r && r !== true) setResult(r as never);
      }}>{pending && <Spinner />}Confirmar desligamento</button></>}>
      <div className="space-y-3">
        <Field label="Data do desligamento"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Motivo (opcional)" hint="Evite incluir informações sensíveis."><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={reopen} onChange={(e) => setReopen(e.target.checked)} className="size-4 accent-primary" />Reabrir a vaga ({emp.role} · {shiftLabel(emp.shift_start, emp.shift_end)}) e sugerir reservas</label>
        <p className="text-[12px] text-ink-3">O histórico é preservado conforme a política de retenção configurada. Posto #{stationId}.</p>
      </div>
    </Modal>
  );
}

function TransferModal({ emp, stationId, onClose, onDone }: { emp: Detail["employees"][number]; stationId: number; onClose: () => void; onDone: () => void }) {
  const [vacs, setVacs] = useState<{ id: number; station_id: number; station_name: string; role: string; shift_start: number; shift_end: number }[] | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [reopen, setReopen] = useState(true);
  const { run, pending } = useAction();
  useEffect(() => { openVacanciesAction().then((r) => setVacs(r.ok ? (r.data as never) : [])); }, []);
  return (
    <Modal open onClose={onClose} title={`Transferir — ${emp.name}`} footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending || !target} onClick={async () => {
        const r = await run(() => transferAction(emp.id, target!, reopen), "Transferência concluída e transporte recalculado");
        if (r) { onDone(); onClose(); }
      }}>{pending && <Spinner />}Transferir</button></>}>
      {!vacs ? <div className="flex justify-center py-6"><Spinner /></div> : !vacs.length ? <p className="text-[13px] text-ink-3">Não há vagas abertas. Abra uma vaga no posto de destino primeiro.</p> : (
        <div className="space-y-3">
          <Field label="Vaga de destino">
            <select className="input" value={target ?? ""} onChange={(e) => setTarget(Number(e.target.value))}>
              <option value="" disabled>Selecione…</option>
              {vacs.map((v) => <option key={v.id} value={v.id}>{v.station_name} — {v.role} · {shiftLabel(v.shift_start, v.shift_end)}{v.station_id === stationId ? " (mesmo posto)" : ""}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={reopen} onChange={(e) => setReopen(e.target.checked)} className="size-4 accent-primary" />Reabrir a vaga de origem</label>
          <p className="text-[12px] text-ink-3">O trajeto e a previsão de vale-transporte serão recalculados para o novo posto/turno.</p>
        </div>
      )}
    </Modal>
  );
}

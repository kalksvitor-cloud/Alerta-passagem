"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bus, CheckCircle2, LocateFixed, MapPin } from "lucide-react";
import { nearestStationsAction, registerEmployeeAction, setEmployeeLocationAction } from "@/app/actions";
import { brl, kmLabel } from "@/lib/format";
import type { NearbyStation } from "@/lib/services/board";
import { Badge, Field, Modal, Notice, Spinner, useAction } from "./ui";
import { CityInput, RoleInput, ShiftPicker } from "./forms";

type Scale = "5x2" | "6x1" | "12x36" | "custom";

/** Cadastro normal de funcionário, feito pelo RH. O endereço digitado aqui alimenta o cálculo do vale-transporte. */
export function EmployeeForm({ stations, stationId, onClose, onDone }: { stations: { id: number; name: string }[]; stationId?: number; onClose: () => void; onDone?: () => void }) {
  const router = useRouter();
  const blank = { stationId: stationId ?? stations[0]?.id ?? 0, name: "", phone: "", address: "", city: "Belo Horizonte", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1" as Scale, customDays: 22, hiredAt: new Date().toISOString().slice(0, 10) };
  const [f, setF] = useState(blank);
  const [saved, setSaved] = useState<null | { id: number; located: boolean; name: string }>(null);
  const [coords, setCoords] = useState("");
  const { run, pending } = useAction();
  const search = useAction();
  const [near, setNear] = useState<null | { found: boolean; stations: NearbyStation[]; key: string }>(null);
  const searchKey = `${f.address.trim()}|${f.cep}|${f.city}|${f.role}|${f.shiftStart}|${f.shiftEnd}`;
  const findNearest = async () => {
    if (f.address.trim().length < 5) return;
    const r = await search.run(() => nearestStationsAction({ address: f.address, cep: f.cep, city: f.city, role: f.role, shiftStart: f.shiftStart, shiftEnd: f.shiftEnd }));
    if (!r || r === true) return;
    const res = r as { found: boolean; stations: NearbyStation[] };
    setNear({ ...res, key: searchKey });
    if (res.found && res.stations[0]) setF((cur) => ({ ...cur, stationId: res.stations[0].id }));
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: k === "stationId" ? Number(e.target.value) : e.target.value });
  const finish = () => { router.refresh(); onDone?.(); };

  const submit = async (another: boolean) => {
    const r = await run(() => registerEmployeeAction({ ...f, customDays: f.scale === "custom" ? f.customDays : null }));
    if (!r || r === true) return;
    const res = r as { id: number; located: boolean };
    router.refresh();
    if (res.located && another) { setF({ ...blank, stationId: f.stationId, role: f.role, shiftStart: f.shiftStart, shiftEnd: f.shiftEnd }); setNear(null); setSaved({ ...res, name: f.name }); return; }
    setSaved({ ...res, name: f.name });
    if (!another) { if (res.located) { finish(); onClose(); } }
  };

  const parsed = coords.split(/[,;\s]+/).map(Number).filter((x) => Number.isFinite(x));
  const coordsOk = parsed.length === 2;

  if (saved && !saved.located) return (
    <Modal open onClose={() => { finish(); onClose(); }} title="Funcionário cadastrado"
      footer={<><button className="btn-secondary" onClick={() => { finish(); onClose(); }}>Fazer depois</button>
        <button className="btn-primary" disabled={!coordsOk || pending} onClick={async () => { if (await run(() => setEmployeeLocationAction(saved.id, parsed[0], parsed[1]), "Localização salva e vale-transporte calculado")) { finish(); onClose(); } }}>{pending && <Spinner />}Salvar localização</button></>}>
      <div className="space-y-3">
        <Notice tone="warn" title="Endereço não encontrado no mapa">{saved.name} já está no quadro, mas o vale-transporte fica em revisão manual até a residência ser localizada. Confira o endereço ou informe a localização abaixo.</Notice>
        <Field label="Latitude, longitude" hint="No Google Maps ou OpenStreetMap, clique com o botão direito sobre a casa e copie as coordenadas."><input className="input" value={coords} onChange={(e) => setCoords(e.target.value)} placeholder="-19.9191, -43.9386" /></Field>
      </div>
    </Modal>
  );

  return (
    <Modal open onClose={onClose} size="max-w-[600px]" title="Cadastrar funcionário"
      footer={<><button className="btn-secondary" onClick={onClose}>Fechar</button>
        <button className="btn-secondary" disabled={pending} onClick={() => submit(true)}>Salvar e cadastrar outro</button>
        <button className="btn-primary" disabled={pending} onClick={() => submit(false)}>{pending && <Spinner />}Salvar</button></>}>
      <div className="grid grid-cols-2 gap-3">
        {saved?.located && <div className="col-span-2"><Notice tone="ok"><CheckCircle2 className="mr-1 inline size-3.5" />{saved.name} cadastrado(a) e vale-transporte calculado.</Notice></div>}
        <Field label="Nome completo" className="col-span-2"><input className="input" value={f.name} onChange={set("name")} autoFocus /></Field>
        <Field label="Telefone"><input className="input" value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="(31) 9…" /></Field>
        <Field label="Data de admissão"><input className="input" type="date" value={f.hiredAt} onChange={set("hiredAt")} /></Field>
        <Field label="Endereço residencial" className="col-span-2" hint="Rua, número e bairro — usado para calcular o trajeto e o vale-transporte."><input className="input" value={f.address} onChange={set("address")} onBlur={() => { if (!near || near.key !== searchKey) findNearest(); }} placeholder="Rua Exemplo, 123 - Bairro" /></Field>
        <Field label="CEP"><input className="input" value={f.cep} onChange={set("cep")} inputMode="numeric" placeholder="00000-000" /></Field>
        <CityInput value={f.city} onChange={(city) => setF({ ...f, city })} />
        <div className="col-span-2 mt-1 border-t border-line pt-3 kicker flex items-center gap-1.5"><MapPin className="size-3.5" />Lotação</div>
        <div className="col-span-2"><RoleInput value={f.role} onChange={(role) => setF({ ...f, role })} /></div>
        <div className="col-span-2"><ShiftPicker start={f.shiftStart} end={f.shiftEnd} onChange={(a, b) => setF({ ...f, shiftStart: a, shiftEnd: b })} /></div>
        <div className="col-span-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="label !mb-0">Posto mais perto da residência</span>
            <button type="button" className="btn-secondary btn-sm" disabled={search.pending || f.address.trim().length < 5} onClick={findNearest}>
              {search.pending ? <Spinner /> : <LocateFixed className="size-3.5" />}{near && near.key !== searchKey ? "Atualizar" : "Encontrar"}
            </button>
          </div>
          {!near && <p className="text-[12px] text-ink-3">Preencha o endereço e a cidade: o sistema sugere o posto mais perto de casa, em qualquer cidade, e o ônibus até ele.</p>}
          {near && !near.found && <Notice tone="warn">Endereço não encontrado no mapa. Escolha o posto abaixo; depois de salvar você pode informar a localização da casa.</Notice>}
          {near?.found && <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {near.stations.map((s, i) => (
              <label key={s.id} className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 ${f.stationId === s.id ? "bg-primary-50/60" : "hover:bg-canvas"}`}>
                <input type="radio" name="nearest" className="mt-1 accent-primary" checked={f.stationId === s.id} onChange={() => setF({ ...f, stationId: s.id })} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">{s.name}{i === 0 && <Badge tone="primary">Mais perto</Badge>}{s.openVacancies > 0 && <Badge tone="ok">{s.openVacancies} vaga(s) no cargo/turno</Badge>}</div>
                  <div className="text-[11.5px] text-ink-3">{[s.neighborhood, s.city].filter(Boolean).join(" · ")} · {kmLabel(s.distanceM)} em linha reta</div>
                  {s.plan && <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-2"><Bus className="size-3.5" />
                    {s.plan.status === "compatible" ? <>{s.plan.lines.length ? s.plan.lines.join(" + ") : "A pé"} · {s.plan.durationMin} min · {brl(s.plan.dailyCents)}/dia</>
                      : s.plan.status === "incompatible" ? <span className="text-bad">Fora da política de VT: {s.plan.reason}</span>
                      : <span className="text-warn">VT em revisão manual: {s.plan.reason}</span>}</div>}
                </div>
              </label>
            ))}
          </div>}
          <Field label={near?.found ? "Ou escolha outro posto" : "Posto"}>
            <select className="input" value={f.stationId} onChange={set("stationId")}>
              {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Escala"><select className="input" value={f.scale} onChange={set("scale")}><option>6x1</option><option>5x2</option><option>12x36</option><option value="custom">Personalizada</option></select></Field>
        {f.scale === "custom" && <Field label="Dias de trabalho por mês"><input className="input" type="number" min={1} max={31} value={f.customDays} onChange={(e) => setF({ ...f, customDays: Number(e.target.value) })} /></Field>}
        <p className="col-span-2 text-[12px] text-ink-3">Se houver vaga aberta do mesmo cargo e turno no posto, ela é preenchida automaticamente.</p>
      </div>
    </Modal>
  );
}

"use client";
import { hhmm, SHIFT_PRESETS, toMin } from "@/lib/format";
import { Field } from "./ui";

export function ShiftPicker({ start, end, onChange }: { start: number; end: number; onChange: (a: number, b: number) => void }) {
  const preset = SHIFT_PRESETS.find((p) => p.a === start && p.b === end);
  return (
    <div className="grid grid-cols-[1fr_auto_auto] gap-2">
      <Field label="Turno">
        <select className="input" value={preset ? `${preset.a}-${preset.b}` : "custom"}
          onChange={(e) => { if (e.target.value !== "custom") { const [a, b] = e.target.value.split("-").map(Number); onChange(a, b); } }}>
          {SHIFT_PRESETS.map((p) => <option key={p.label} value={`${p.a}-${p.b}`}>{p.label}</option>)}
          <option value="custom">Personalizado</option>
        </select>
      </Field>
      <Field label="Entrada"><input className="input w-[96px]" type="time" value={hhmm(start)} onChange={(e) => { const m = toMin(e.target.value); if (!isNaN(m)) onChange(m, end); }} /></Field>
      <Field label="Saída"><input className="input w-[96px]" type="time" value={hhmm(end)} onChange={(e) => { const m = toMin(e.target.value); if (!isNaN(m)) onChange(start, m); }} /></Field>
    </div>
  );
}

export function RoleInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Cargo">
      <input className="input" list="roles" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Ex.: Frentista" />
      <datalist id="roles">{["Frentista", "Caixa", "Atendente de conveniência", "Gerente", "Subgerente", "Trocador de óleo", "Lavador", "Auxiliar de serviços gerais"].map((r) => <option key={r} value={r} />)}</datalist>
    </Field>
  );
}

/** Cidades da região de atuação. Texto livre: a lista é apenas sugestão. */
export const CITIES = ["Belo Horizonte", "Contagem", "Betim", "Nova Lima", "Ibirité", "Sabará", "Santa Luzia", "Ribeirão das Neves", "Vespasiano", "Lagoa Santa",
  "Sarzedo", "Igarapé", "Juatuba", "Mateus Leme", "Itaúna", "Raposos", "Brumadinho", "Pedro Leopoldo", "Confins", "São Joaquim de Bicas", "Mário Campos"];

export function CityInput({ value, onChange, className, hint }: { value: string; onChange: (v: string) => void; className?: string; hint?: string }) {
  return (
    <Field label="Cidade" className={className} hint={hint}>
      <input className="input" list="cities" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Belo Horizonte" />
      <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </Field>
  );
}

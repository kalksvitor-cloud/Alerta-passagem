"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { commitImportAction, previewImportAction } from "@/app/actions";
import type { ImportReport } from "@/lib/services/importer";
import { cx, Field, Modal, Notice, Spinner, useAction } from "./ui";

const FIELDS = {
  postos: [["name", "Nome do posto", true], ["code", "Código"], ["neighborhood", "Bairro"], ["address", "Endereço"], ["cep", "CEP"], ["lat", "Latitude"], ["lon", "Longitude"], ["role", "Cargo da vaga"], ["shift", "Turno (06:00-14:00)"], ["open", "Vagas abertas"]],
  funcionarios: [["name", "Nome do funcionário", true], ["station", "Posto", true], ["role", "Cargo", true], ["shift", "Turno (06:00-14:00)", true], ["scale", "Escala"], ["address", "Endereço"], ["cep", "CEP"], ["phone", "Telefone"], ["hiredAt", "Data de admissão"]],
} as const;
type Mode = keyof typeof FIELDS;

export function ImportWizard({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("postos");
  const [data, setData] = useState<{ headers: string[]; rows: Record<string, string>[]; guess: Record<Mode, Record<string, string>> } | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [report, setReport] = useState<ImportReport | null>(null);
  const [done, setDone] = useState<ImportReport | null>(null);
  const { run, pending } = useAction();

  const upload = async (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    const r = await run(() => previewImportAction(fd));
    if (r && r !== true) { const d = r as NonNullable<typeof data>; setData(d); setMapping(d.guess[mode]); setReport(null); }
  };
  const validate = async () => {
    const r = await run(() => commitImportAction(mode, data!.rows, mapping, true));
    if (r && r !== true) setReport(r as ImportReport);
  };
  const commit = async () => {
    const r = await run(() => commitImportAction(mode, data!.rows, mapping, false), "Importação concluída");
    if (r && r !== true) { setDone(r as ImportReport); router.refresh(); }
  };

  return (
    <Modal open onClose={onClose} size="max-w-[760px]" title="Importar planilha (XLSX ou CSV)"
      footer={done ? <button className="btn-primary" onClick={onClose}>Concluir</button> : <>
        <button className="btn-secondary" onClick={onClose}>Cancelar</button>
        {data && !report && <button className="btn-primary" disabled={pending} onClick={validate}>{pending && <Spinner />}Validar</button>}
        {report && <button className="btn-primary" disabled={pending || report.errors.length > 0} onClick={commit}>{pending && <Spinner />}Confirmar importação</button>}
      </>}>
      {done ? (
        <Notice tone="ok" title="Importação concluída">{done.created} registro(s) criado(s), {done.updated} atualizado(s), {done.vacanciesCreated} vaga(s) aberta(s). O banco de dados passa a ser a fonte principal; use Exportar para gerar a planilha atualizada.</Notice>
      ) : (
        <div className="space-y-4">
          <div className="flex rounded-lg border border-line p-0.5 text-[12.5px] w-fit">
            {(["postos", "funcionarios"] as Mode[]).map((m) => (
              <button key={m} onClick={() => { setMode(m); if (data) setMapping(data.guess[m]); setReport(null); }} className={cx("rounded-md px-3 py-1 font-medium", mode === m ? "bg-navy text-white" : "text-ink-2")}>{m === "postos" ? "Postos e vagas" : "Funcionários"}</button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong px-4 py-4 hover:bg-canvas">
            <FileSpreadsheet className="size-6 text-primary" />
            <div className="flex-1 text-[13px]"><div className="font-medium">{data ? `${data.rows.length} linhas carregadas` : "Selecione o arquivo"}</div><div className="text-ink-3">A primeira linha deve conter os cabeçalhos. Máx. 10 MB.</div></div>
            <span className="btn-secondary btn-sm"><Upload className="size-3.5" />Escolher</span>
            <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {data && <>
            <div>
              <div className="kicker mb-2">Mapeamento de colunas</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {FIELDS[mode].map(([k, l, req]) => (
                  <Field key={k} label={`${l}${req ? " *" : ""}`}>
                    <select className={cx("input", req && !mapping[k] && "border-warn")} value={mapping[k] ?? ""} onChange={(e) => { setMapping({ ...mapping, [k]: e.target.value }); setReport(null); }}>
                      <option value="">— não importar —</option>
                      {data.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </Field>
                ))}
              </div>
            </div>
            <div>
              <div className="kicker mb-2">Pré-visualização (5 primeiras linhas)</div>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="dtable"><thead><tr>{data.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>{data.rows.slice(0, 5).map((r, i) => <tr key={i}>{data.headers.map((h) => <td key={h} className="max-w-[180px] truncate">{r[h]}</td>)}</tr>)}</tbody></table>
              </div>
            </div>
          </>}
          {report && (
            <div className="space-y-2">
              <Notice tone={report.errors.length ? "bad" : "ok"} title={report.errors.length ? `${report.errors.length} linha(s) com erro — corrija antes de confirmar` : "Validação concluída"}>
                {report.created} novo(s), {report.updated} existente(s) atualizado(s), {report.vacanciesCreated} vaga(s) a abrir, {report.duplicates.length} duplicidade(s).
              </Notice>
              {[...report.errors.map((e) => ({ ...e, bad: true })), ...report.duplicates.map((e) => ({ ...e, bad: false }))].slice(0, 30).map((e, i) => (
                <div key={i} className="flex items-start gap-2 text-[12.5px]">
                  {e.bad ? <AlertTriangle className="mt-0.5 size-3.5 text-bad" /> : <CheckCircle2 className="mt-0.5 size-3.5 text-warn" />}
                  <span><span className="num font-medium">Linha {e.row}:</span> {e.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

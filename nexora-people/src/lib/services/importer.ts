import ExcelJS from "exceljs";
import Papa from "papaparse";
import type { Db } from "../db";
import { DomainError } from "./board";
import { normalizeCep } from "./geocode";
import { audit, hhmmToMin } from "./settings";

export type ImportMode = "postos" | "funcionarios";

export const IMPORT_FIELDS: Record<ImportMode, { key: string; label: string; required?: boolean; synonyms: string[] }[]> = {
  postos: [
    { key: "name", label: "Nome do posto", required: true, synonyms: ["posto", "nome", "unidade", "nome do posto", "loja"] },
    { key: "code", label: "Código", synonyms: ["codigo", "código", "cod", "id"] },
    { key: "neighborhood", label: "Bairro", synonyms: ["bairro"] },
    { key: "address", label: "Endereço", synonyms: ["endereço", "endereco", "logradouro"] },
    { key: "city", label: "Cidade (padrão: Belo Horizonte)", synonyms: ["cidade", "município", "municipio"] },
    { key: "cep", label: "CEP", synonyms: ["cep"] },
    { key: "lat", label: "Latitude", synonyms: ["lat", "latitude"] },
    { key: "lon", label: "Longitude", synonyms: ["lon", "lng", "longitude"] },
    { key: "role", label: "Cargo da vaga", synonyms: ["cargo", "função", "funcao"] },
    { key: "shift", label: "Turno (06:00-14:00)", synonyms: ["turno", "horário", "horario", "escala horário"] },
    { key: "open", label: "Vagas abertas", synonyms: ["vagas", "vagas abertas", "qtd vagas", "quantidade"] },
  ],
  funcionarios: [
    { key: "name", label: "Nome do funcionário", required: true, synonyms: ["nome", "funcionário", "funcionario", "colaborador"] },
    { key: "station", label: "Posto", required: true, synonyms: ["posto", "unidade", "loja"] },
    { key: "role", label: "Cargo", required: true, synonyms: ["cargo", "função", "funcao"] },
    { key: "shift", label: "Turno (06:00-14:00)", required: true, synonyms: ["turno", "horário", "horario"] },
    { key: "scale", label: "Escala (5x2, 6x1, 12x36)", synonyms: ["escala"] },
    { key: "address", label: "Endereço", synonyms: ["endereço", "endereco"] },
    { key: "city", label: "Cidade (padrão: Belo Horizonte)", synonyms: ["cidade", "município", "municipio"] },
    { key: "cep", label: "CEP", synonyms: ["cep"] },
    { key: "phone", label: "Telefone", synonyms: ["telefone", "celular", "fone"] },
    { key: "hiredAt", label: "Data de admissão", synonyms: ["admissão", "admissao", "data admissão", "data de admissão"] },
  ],
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export async function parseUpload(fileName: string, buf: Buffer) {
  let headers: string[] = [];
  let rows: Record<string, string>[] = [];
  if (/\.xlsx$/i.test(fileName)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new DomainError("Planilha vazia");
    const cell = (v: ExcelJS.CellValue): string => {
      if (v == null) return "";
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      if (typeof v === "object" && "result" in v) return String(v.result ?? "");
      if (typeof v === "object" && "text" in v) return String(v.text);
      if (typeof v === "object" && "richText" in v) return v.richText.map((t) => t.text).join("");
      return String(v);
    };
    ws.eachRow((row, i) => {
      const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(cell);
      if (i === 1) headers = vals.map((h, j) => h.trim() || `Coluna ${j + 1}`);
      else if (vals.some((v) => v.trim())) rows.push(Object.fromEntries(headers.map((h, j) => [h, (vals[j] ?? "").trim()])));
    });
  } else if (/\.(csv|txt)$/i.test(fileName)) {
    let text = buf.toString("utf8");
    if (text.includes("�")) text = buf.toString("latin1");
    const p = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
    headers = p.meta.fields ?? [];
    rows = p.data.map((r) => Object.fromEntries(headers.map((h) => [h, String(r[h] ?? "").trim()])));
  } else throw new DomainError("Formato não suportado. Envie .xlsx ou .csv");
  if (!headers.length) throw new DomainError("Não encontramos cabeçalhos na primeira linha");
  if (rows.length > 5000) throw new DomainError("Arquivo com mais de 5.000 linhas");
  const guess: Record<ImportMode, Record<string, string>> = { postos: {}, funcionarios: {} };
  for (const mode of ["postos", "funcionarios"] as ImportMode[])
    for (const f of IMPORT_FIELDS[mode]) {
      const h = headers.find((x) => f.synonyms.includes(norm(x))) ?? headers.find((x) => f.synonyms.some((s) => norm(x).includes(norm(s))));
      if (h) guess[mode][f.key] = h;
    }
  return { headers, rows, guess };
}

function parseShift(s: string): [number, number] | null {
  const m = s.replace(/h/gi, ":00").replace(/\s/g, "").match(/^(\d{1,2}:\d{2})(?::00)?[-–às]+(\d{1,2}:\d{2})(?::00)?$/i);
  if (!m) return null;
  const a = hhmmToMin(m[1]), b = hhmmToMin(m[2]);
  return a == null || b == null ? null : [a, b];
}
function parseDate(s: string): string | null {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}
const num = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() && Number.isFinite(n) ? n : null; };

export interface ImportReport {
  dryRun: boolean; total: number; created: number; updated: number; vacanciesCreated: number; duplicates: { row: number; message: string }[]; errors: { row: number; message: string }[];
}

/** Valida e (se dryRun = false) grava em uma única transação: ou tudo entra, ou nada entra. */
export async function commitImport(db: Db, userId: number | null, mode: ImportMode, rows: Record<string, string>[], mapping: Record<string, string>, dryRun: boolean): Promise<ImportReport> {
  for (const f of IMPORT_FIELDS[mode]) if (f.required && !mapping[f.key]) throw new DomainError(`Mapeie a coluna obrigatória: ${f.label}`);
  const get = (r: Record<string, string>, k: string) => (mapping[k] ? (r[mapping[k]] ?? "").trim() : "");
  const rep: ImportReport = { dryRun, total: rows.length, created: 0, updated: 0, vacanciesCreated: 0, duplicates: [], errors: [] };

  const work = async (q: Db | Parameters<Parameters<Db["tx"]>[0]>[0]) => {
    const existing = new Map((await q.query<{ id: number; name: string }>("SELECT id, name FROM stations")).rows.map((s) => [norm(s.name), s.id]));
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], line = i + 2;
      if (mode === "postos") {
        const name = get(r, "name");
        if (!name) { rep.errors.push({ row: line, message: "Nome do posto vazio" }); continue; }
        const shift = get(r, "shift") ? parseShift(get(r, "shift")) : null;
        if (get(r, "shift") && !shift) { rep.errors.push({ row: line, message: `Turno inválido: "${get(r, "shift")}" (use 06:00-14:00)` }); continue; }
        const open = get(r, "open") ? num(get(r, "open")) : 0;
        if (open == null || open < 0 || open > 50) { rep.errors.push({ row: line, message: "Quantidade de vagas inválida" }); continue; }
        if (open > 0 && (!get(r, "role") || !shift)) { rep.errors.push({ row: line, message: "Vagas abertas exigem cargo e turno" }); continue; }
        const lat = num(get(r, "lat")), lon = num(get(r, "lon"));
        if ((lat != null && (lat < -21 || lat > -19)) || (lon != null && (lon < -45 || lon > -43))) { rep.errors.push({ row: line, message: "Coordenadas fora da região de BH e entorno" }); continue; }
        const key = norm(name);
        let id = existing.get(key);
        const dupInFile = seen.has(key);
        seen.add(key);
        if (id) {
          if (!dupInFile) {
            rep.updated++;
            rep.duplicates.push({ row: line, message: `"${name}" já existe — dados preenchidos serão atualizados` });
            if (!dryRun) await q.query(`UPDATE stations SET code=COALESCE(NULLIF($2,''),code), neighborhood=COALESCE(NULLIF($3,''),neighborhood), address=COALESCE(NULLIF($4,''),address),
              cep=COALESCE(NULLIF($5,''),cep), lat=COALESCE($6,lat), lon=COALESCE($7,lon), city=COALESCE(NULLIF($8,''),city), updated_at=now() WHERE id=$1`,
              [id, get(r, "code"), get(r, "neighborhood"), get(r, "address"), normalizeCep(get(r, "cep")), lat, lon, get(r, "city")]);
          }
        } else {
          rep.created++;
          if (!dryRun) {
            id = (await q.query<{ id: number }>("INSERT INTO stations (name, code, neighborhood, address, cep, lat, lon, city) VALUES ($1,NULLIF($2,''),$3,$4,$5,$6,$7,COALESCE(NULLIF($8,''),'Belo Horizonte')) RETURNING id",
              [name, get(r, "code"), get(r, "neighborhood"), get(r, "address"), normalizeCep(get(r, "cep")), lat, lon, get(r, "city")])).rows[0].id;
            existing.set(key, id);
          } else existing.set(key, -1);
        }
        if (open > 0 && shift) {
          rep.vacanciesCreated += open;
          if (!dryRun) for (let k = 0; k < open; k++)
            await q.query("INSERT INTO vacancies (station_id, role, shift_start, shift_end, notes) VALUES ($1,$2,$3,$4,'Importada da planilha')", [id, get(r, "role"), shift[0], shift[1]]);
        }
      } else {
        const name = get(r, "name"), st = get(r, "station"), role = get(r, "role");
        const shift = parseShift(get(r, "shift"));
        if (!name || !st || !role) { rep.errors.push({ row: line, message: "Nome, posto e cargo são obrigatórios" }); continue; }
        if (!shift) { rep.errors.push({ row: line, message: `Turno inválido: "${get(r, "shift")}"` }); continue; }
        const sid = existing.get(norm(st));
        if (!sid) { rep.errors.push({ row: line, message: `Posto "${st}" não cadastrado — importe os postos primeiro` }); continue; }
        const scaleRaw = get(r, "scale").toLowerCase().replace(/\s/g, "") || "6x1";
        const scale = ["5x2", "6x1", "12x36"].includes(scaleRaw) ? scaleRaw : null;
        if (!scale) { rep.errors.push({ row: line, message: `Escala inválida: "${get(r, "scale")}"` }); continue; }
        const hired = get(r, "hiredAt") ? parseDate(get(r, "hiredAt")) : null;
        if (get(r, "hiredAt") && !hired) { rep.errors.push({ row: line, message: "Data de admissão inválida (use dd/mm/aaaa)" }); continue; }
        const key = `${norm(name)}|${sid}`;
        const dup = seen.has(key) || (sid > 0 && (await q.query("SELECT 1 FROM employees WHERE lower(name)=lower($1) AND station_id=$2 AND status='active'", [name, sid])).rows.length > 0);
        seen.add(key);
        if (dup) { rep.duplicates.push({ row: line, message: `"${name}" já está ativo neste posto — ignorado` }); continue; }
        rep.created++;
        if (!dryRun) {
          const e = (await q.query<{ id: number }>(`INSERT INTO employees (name, phone, address, cep, role, shift_start, shift_end, scale, station_id, hired_at, city)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,COALESCE($10::date, CURRENT_DATE),COALESCE(NULLIF($11,''),'Belo Horizonte')) RETURNING id`,
            [name, get(r, "phone"), get(r, "address"), normalizeCep(get(r, "cep")), role, shift[0], shift[1], scale, sid, hired, get(r, "city")])).rows[0].id;
          await q.query("INSERT INTO vacancies (station_id, role, shift_start, shift_end, status, employee_id, closed_at, notes) VALUES ($1,$2,$3,$4,'filled',$5,now(),'Importada da planilha')", [sid, role, shift[0], shift[1], e]);
          await q.query("INSERT INTO commute_plans (employee_id, station_id, status, plan) VALUES ($1,$2,'manual_review',$3)",
            [e, sid, JSON.stringify({ status: "pending", reason: "Importado — aguardando localização do endereço e cálculo do trajeto" })]);
        }
      }
    }
    if (!dryRun) await audit(q, userId, `import.${mode}`, "import", null, { created: rep.created, updated: rep.updated, vacancies: rep.vacanciesCreated, errors: rep.errors.length });
  };
  if (dryRun) await work(db);
  else {
    await db.tx(async (q) => {
      await work(q as Db);
      if (rep.errors.length) throw new DomainError(`Importação cancelada: ${rep.errors.length} linha(s) com erro. Corrija e tente novamente.`);
    });
  }
  return rep;
}

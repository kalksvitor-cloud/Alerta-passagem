import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listStations } from "@/lib/services/board";
import { audit } from "@/lib/services/settings";
import { shiftLabel } from "@/lib/format";
import { addSheet, xlsxResponse } from "@/lib/xlsx";

export async function GET() {
  const u = await currentUser();
  if (!u) return new Response("Não autenticado", { status: 401 });
  const db = await getDb();
  const stations = await listStations(db);
  const vac = await db.query<{ station: string; role: string; shift_start: number; shift_end: number; status: string; opened_at: string }>(
    "SELECT s.name AS station, v.role, v.shift_start, v.shift_end, v.status, v.opened_at FROM vacancies v JOIN stations s ON s.id=v.station_id WHERE v.status IN ('open','hiring') ORDER BY s.name");
  const emp = await db.query<{ name: string; station: string; role: string; shift_start: number; shift_end: number; scale: string; hired_at: string }>(
    "SELECT e.name, s.name AS station, e.role, e.shift_start, e.shift_end, e.scale, e.hired_at FROM employees e JOIN stations s ON s.id=e.station_id WHERE e.status='active' ORDER BY s.name, e.name");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Nexora People";
  addSheet(wb, "Quadro de vagas", [
    { header: "Código", key: "code", width: 10 }, { header: "Posto", key: "name", width: 34 }, { header: "Bairro", key: "neighborhood", width: 20 },
    { header: "Endereço", key: "address", width: 34 }, { header: "CEP", key: "cep", width: 11 }, { header: "Latitude", key: "lat", width: 11 }, { header: "Longitude", key: "lon", width: 11 },
    { header: "Funcionários ativos", key: "active_employees" }, { header: "Vagas abertas", key: "open_vacancies" },
    { header: "Vagas em contratação", key: "hiring_vacancies" }, { header: "Candidatos reservas", key: "reserves" },
  ], stations as never);
  addSheet(wb, "Vagas", [{ header: "Posto", key: "station", width: 34 }, { header: "Cargo", key: "role", width: 22 }, { header: "Turno", key: "turno", width: 14 }, { header: "Situação", key: "status", width: 16 }, { header: "Aberta em", key: "opened_at", width: 14 }],
    vac.rows.map((v) => ({ ...v, turno: shiftLabel(v.shift_start, v.shift_end), status: v.status === "open" ? "Aberta" : "Em contratação", opened_at: new Date(v.opened_at) })));
  addSheet(wb, "Funcionários", [{ header: "Funcionário", key: "name", width: 30 }, { header: "Posto", key: "station", width: 34 }, { header: "Cargo", key: "role", width: 22 }, { header: "Turno", key: "turno", width: 14 }, { header: "Escala", key: "scale", width: 10 }, { header: "Admissão", key: "hired_at", width: 12 }],
    emp.rows.map((e) => ({ ...e, turno: shiftLabel(e.shift_start, e.shift_end), hired_at: new Date(e.hired_at) })));
  await audit(db, u.id, "export.quadro", "export", null);
  return xlsxResponse(wb, `quadro-de-vagas-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

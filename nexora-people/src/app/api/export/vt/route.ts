import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { audit } from "@/lib/services/settings";
import { vtTable, vtTotals } from "@/lib/services/vt";
import { addSheet, xlsxResponse } from "@/lib/xlsx";

const STATUS: Record<string, string> = { validated: "Validado", exception: "Exceção RH", manual_review: "Revisão manual", incompatible: "Fora da política" };

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return new Response("Não autenticado", { status: 401 });
  const mes = new URL(req.url).searchParams.get("mes") ?? "";
  if (!/^\d{4}-\d{2}$/.test(mes)) return new Response("Mês inválido", { status: 400 });
  const db = await getDb();
  const rows = await vtTable(db, mes);
  const t = vtTotals(rows);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Nexora People";
  addSheet(wb, "Créditos por funcionário", [
    { header: "Funcionário", key: "name", width: 30 }, { header: "Posto", key: "stationName", width: 32 }, { header: "Escala", key: "scale", width: 9 },
    { header: "Cartão", key: "cards", width: 13 }, { header: "Linhas", key: "lines", width: 26 }, { header: "Custo diário", key: "dailyCents", money: true, width: 13 },
    { header: "Dias de trabalho", key: "days", width: 10 }, { header: "Créditos BHBus", key: "bhbusCents", money: true, width: 15 },
    { header: "Créditos ÓTIMO", key: "otimoCents", money: true, width: 15 }, { header: "Total do mês", key: "monthlyCents", money: true, width: 14 },
    { header: "Validação", key: "statusLabel", width: 16 }, { header: "Observação", key: "notes", width: 26 },
  ], rows.map((r) => ({ ...r, cards: r.cards.replace("OTIMO", "ÓTIMO").replace("BHBUS", "BHBus"), statusLabel: STATUS[r.status] ?? r.status })));
  addSheet(wb, "Total por posto", [{ header: "Posto", key: "name", width: 34 }, { header: "Total do mês", key: "cents", money: true }], t.byStation);
  const res = addSheet(wb, "Resumo", [{ header: "Item", key: "k", width: 40 }, { header: "Valor", key: "v", money: true }], [
    { k: "Créditos BHBus", v: t.bhbusCents }, { k: "Créditos ÓTIMO", v: t.otimoCents }, { k: "Total geral", v: t.totalCents },
  ]);
  res.addRow([]);
  res.addRow([`Referência: ${mes}. Previsão calculada a partir de trajetos validados e tarifas do GTFS oficial; não representa saldo real dos cartões.`]);
  res.addRow([`Funcionários pendentes (fora do total): ${t.pending}`]);
  await audit(db, u.id, "export.vt", "export", null, { mes });
  return xlsxResponse(wb, `vale-transporte-${mes}.xlsx`);
}

import ExcelJS from "exceljs";

/** Planilha com cabeçalho estilizado; valores monetários em centavos são convertidos para reais (formato R$). */
export function addSheet(wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width?: number; money?: boolean }[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18, style: c.money ? { numFmt: '"R$" #,##0.00' } : {} }));
  for (const r of rows) ws.addRow(Object.fromEntries(cols.map((c) => [c.key, c.money ? (r[c.key] == null ? null : Number(r[c.key]) / 100) : r[c.key]])));
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101E33" } };
  h.height = 20;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}
export async function xlsxResponse(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store",
  } });
}

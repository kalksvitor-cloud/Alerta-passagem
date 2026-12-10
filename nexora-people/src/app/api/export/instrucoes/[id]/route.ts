import { currentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { brl, secTime, shiftLabel } from "@/lib/format";
import type { CommutePlan, DirectionResult } from "@/lib/transit/planner";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function dir(title: string, d: DirectionResult) {
  if (!d.journey) return `<h2>${title}</h2><p class="warn">${esc(d.check.reason)}</p>`;
  const steps = d.journey.legs.map((l) => l.kind === "walk"
    ? `<li><b>${secTime(l.dep)}</b> — Caminhe cerca de ${l.meters} m até <b>${esc(l.toName)}</b>.</li>`
    : `<li><b>${secTime(l.dep)}</b> — Embarque na linha <b>${esc(l.route)}</b> (${esc(l.routeLong)}, sentido ${esc(l.headsign)}) no ponto <b>${esc(l.fromName)}</b>. Cartão: ${l.card === "OTIMO" ? "ÓTIMO" : "BHBus"}. Desça em <b>${esc(l.toName)}</b> por volta de ${secTime(l.arr)} (${l.stopsCount} paradas).</li>`).join("");
  return `<h2>${title} <span>${secTime(d.journey.dep)} → ${secTime(d.journey.arr)} · ${brl(d.fare?.cents)}</span></h2><ol>${steps}</ol>`;
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Não autenticado", { status: 401 });
  const id = Number((await params).id);
  const r = await (await getDb()).query<{ name: string; role: string; shift_start: number; shift_end: number; station_name: string; station_address: string; plan: CommutePlan; status: string }>(
    `SELECT e.name, e.role, e.shift_start, e.shift_end, s.name AS station_name, s.address AS station_address, cp.plan, cp.status
     FROM employees e JOIN stations s ON s.id=e.station_id JOIN commute_plans cp ON cp.employee_id=e.id WHERE e.id=$1`, [id]);
  const d = r.rows[0];
  if (!d) return new Response("Não encontrado", { status: 404 });
  const ok = d.plan && "outbound" in d.plan;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Instruções de deslocamento — ${esc(d.name)}</title>
<style>body{font:14px/1.55 Inter,system-ui,sans-serif;color:#101E33;max-width:720px;margin:32px auto;padding:0 20px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:24px 0 8px;border-bottom:1px solid #E5E9F0;padding-bottom:6px}h2 span{font-weight:400;color:#6B778C;font-size:13px}.meta{color:#44516A;margin:4px 0 16px}ol{padding-left:20px}li{margin:6px 0}.warn{color:#B25E09}.foot{margin-top:28px;font-size:12px;color:#6B778C}button{font:inherit;padding:6px 12px;border:1px solid #D3D9E3;border-radius:8px;background:#fff;cursor:pointer}@media print{button{display:none}}</style></head>
<body><button onclick="print()">Imprimir</button>
<h1>Instruções de deslocamento</h1>
<p class="meta"><b>${esc(d.name)}</b> — ${esc(d.role)} · ${esc(d.station_name)}${d.station_address ? ` (${esc(d.station_address)})` : ""} · Turno ${shiftLabel(d.shift_start, d.shift_end)}</p>
${ok ? dir("Ida (casa → posto)", d.plan.outbound) + dir("Volta (posto → casa)", d.plan.inbound) + `<p><b>Custo diário previsto:</b> ${brl(d.plan.dailyCents)}</p>` : `<p class="warn">Trajeto ainda não validado. Procure o RH.</p>`}
<p class="foot">Horários baseados na programação oficial (GTFS BHTRANS/SUMOB) para dias úteis e sujeitos a alterações da operação. Em caso de mudança de linha ou horário, informe o RH.</p>
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

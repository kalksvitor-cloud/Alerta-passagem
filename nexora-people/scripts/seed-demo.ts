/**
 * Popula o banco com dados FICTÍCIOS de demonstração (marcados is_demo = true).
 * Postos usam coordenadas aproximadas de bairros de BH apenas para exercitar o roteamento real.
 * Uso: npx tsx scripts/seed-demo.ts   (defina DEMO_PASSWORD para fixar a senha dos usuários demo)
 */
import crypto from "node:crypto";
import { openDb } from "../src/lib/db";
import { createUser } from "../src/lib/auth-core";
import { admit, openVacancy, upsertStation } from "../src/lib/services/board";
import { addToReserve, analyzeCandidate, createCandidate } from "../src/lib/services/hiring";

const BAIRROS: [string, number, number][] = [
  ["Centro", -19.9191, -43.9386], ["Savassi", -19.9389, -43.9339], ["Funcionários", -19.934, -43.93], ["Lourdes", -19.934, -43.944],
  ["Barro Preto", -19.923, -43.953], ["Santa Efigênia", -19.922, -43.922], ["Floresta", -19.914, -43.93], ["Santa Tereza", -19.915, -43.916],
  ["Sagrada Família", -19.903, -43.917], ["Cidade Nova", -19.889, -43.929], ["Pampulha", -19.8512, -43.968], ["Ouro Preto", -19.865, -43.994],
  ["Castelo", -19.882, -44.001], ["Venda Nova", -19.8153, -43.9554], ["Barreiro", -19.9766, -44.0142], ["Betânia", -19.966, -43.993],
  ["Buritis", -19.975, -43.969], ["Gutierrez", -19.938, -43.96], ["Prado", -19.93, -43.962], ["Calafate", -19.918, -43.968],
  ["Padre Eustáquio", -19.907, -43.969], ["Carlos Prates", -19.913, -43.955], ["Caiçara", -19.894, -43.97], ["Alípio de Melo", -19.881, -43.995],
  ["Glória", -19.888, -44.015], ["Jardim América", -19.945, -43.976], ["Nova Suíça", -19.93, -43.974], ["Sion", -19.952, -43.932],
  ["Anchieta", -19.945, -43.928], ["Serra", -19.937, -43.918], ["Belvedere", -19.975, -43.945], ["Santo Antônio", -19.944, -43.947],
  ["Horto", -19.903, -43.904], ["Santa Inês", -19.892, -43.902], ["São Paulo", -19.87, -43.925], ["Planalto", -19.834, -43.952],
  ["Itapoã", -19.842, -43.962], ["Heliópolis", -19.827, -43.939], ["Ipiranga", -19.882, -43.923], ["Concórdia", -19.893, -43.937],
];
const NOMES = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Fábio", "Gabriela", "Henrique", "Isabela", "João", "Karina", "Lucas", "Marina", "Natan", "Olívia", "Paulo", "Renata", "Samuel", "Tatiane", "Vítor"];
const SOBRENOMES = ["Teste", "Exemplo", "Fictício", "Demo", "Modelo", "Simulado"];
const SHIFTS: [number, number][] = [[360, 840], [840, 1320], [1320, 360]];

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const near = (lat: number, lon: number, km: number) => [lat + (rnd() - 0.5) * (km / 111) * 2, lon + (rnd() - 0.5) * (km / 105) * 2] as const;

async function main() {
  const db = await openDb();
  const n = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM stations");
  if (n.rows[0].n > 0) { console.log("Banco já possui postos — seed ignorado."); return; }
  const pw = process.env.DEMO_PASSWORD ?? crypto.randomBytes(9).toString("base64url") + "7a";
  for (const [email, name, role] of [["admin@demo.nexora", "Admin Demo", "admin"], ["rh@demo.nexora", "RH Demo", "rh"], ["financeiro@demo.nexora", "Financeiro Demo", "financeiro"]] as const) {
    const exists = await db.query("SELECT 1 FROM users WHERE email=$1", [email]);
    if (!exists.rows.length) await createUser(db, email, name, role, pw);
  }
  console.log(`Usuários demo: admin@demo.nexora / rh@demo.nexora / financeiro@demo.nexora — senha: ${pw}`);

  let empCount = 0;
  for (let i = 0; i < BAIRROS.length; i++) {
    const [bairro, lat, lon] = BAIRROS[i];
    const sid = await upsertStation(db, null, { name: `Posto Demo ${String(i + 1).padStart(2, "0")} — ${bairro}`, code: `D${String(i + 1).padStart(2, "0")}`, neighborhood: bairro, address: `Endereço fictício ${i + 1}`, cep: "", lat, lon, is_demo: true });
    const staff = 6 + Math.floor(rnd() * 6);
    for (let k = 0; k < staff; k++) {
      const [a, b] = pick(SHIFTS);
      const role = k === 0 ? "Gerente" : k < 3 ? "Caixa" : "Frentista";
      const v = await openVacancy(db, null, sid, role, k === 0 ? 480 : a, k === 0 ? 1020 : b);
      const [hl, ho] = near(lat, lon, 2 + rnd() * 6);
      await admit(db, null, { vacancyId: v, name: `${pick(NOMES)} ${pick(SOBRENOMES)} ${empCount + 1}`, phone: "", address: "Endereço fictício", cep: "", lat: hl, lon: ho, scale: pick(["6x1", "6x1", "5x2", "12x36"]) as "6x1", hiredAt: "2026-06-01", isDemo: true });
      empCount++;
    }
    const openN = Math.floor(rnd() * 3);
    for (let k = 0; k < openN; k++) { const [a, b] = pick(SHIFTS); await openVacancy(db, null, sid, "Frentista", a, b, "Vaga demo"); }
    process.stdout.write(".");
  }
  // Candidatos reservas fictícios
  for (let k = 0; k < 6; k++) {
    const [, lat, lon] = pick(BAIRROS);
    const [hl, ho] = near(lat, lon, 3);
    const c = await createCandidate(db, null, { name: `Candidato Demo ${k + 1}`, phone: "", address: "Endereço fictício", cep: "", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01", isDemo: true, lat: hl, lon: ho });
    const a = await analyzeCandidate(db, null, c);
    const res = a.options.find((o) => o.group === "reserve" || o.group === "vacancy");
    if (res && k < 4) await addToReserve(db, null, c, res.stationId);
  }
  console.log(`\nOK: ${BAIRROS.length} postos, ${empCount} funcionários fictícios.`);
}
main();

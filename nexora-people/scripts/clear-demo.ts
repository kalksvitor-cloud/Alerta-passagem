/**
 * Remove do banco todos os dados FICTÍCIOS de demonstração (is_demo = true): postos, funcionários, candidatos e vagas.
 * Usuários demo (@demo.nexora) são desativados. Dados reais não são tocados.
 * Uso: npm run demo:clear -- --sim   (confirma a remoção; sem --sim apenas mostra o que seria removido)
 */
import { openDb } from "../src/lib/db";

async function main() {
  const db = await openDb();
  const count = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0].n;
  const n = {
    postos: await count("SELECT count(*)::int AS n FROM stations WHERE is_demo"),
    funcionarios: await count("SELECT count(*)::int AS n FROM employees WHERE is_demo"),
    candidatos: await count("SELECT count(*)::int AS n FROM candidates WHERE is_demo"),
    postosReaisAfetados: await count("SELECT count(*)::int AS n FROM stations s WHERE s.is_demo AND (EXISTS (SELECT 1 FROM employees e WHERE e.station_id=s.id AND NOT e.is_demo) OR EXISTS (SELECT 1 FROM candidates c WHERE c.reserve_station_id=s.id AND NOT c.is_demo))"),
  };
  console.log("Dados de demonstração encontrados:", n);
  if (n.postosReaisAfetados) { console.error("Há funcionários/candidatos reais ligados a postos demo. Transfira-os antes de limpar."); process.exit(1); }
  if (!process.argv.includes("--sim")) { console.log("Nada foi removido. Rode com --sim para confirmar."); process.exit(0); }
  await db.tx(async (q) => {
    await q.query("UPDATE candidates SET referred_vacancy_id=NULL WHERE referred_vacancy_id IN (SELECT v.id FROM vacancies v JOIN stations s ON s.id=v.station_id WHERE s.is_demo)");
    await q.query("UPDATE candidates SET reserve_station_id=NULL WHERE reserve_station_id IN (SELECT id FROM stations WHERE is_demo)");
    await q.query("DELETE FROM vacancies WHERE station_id IN (SELECT id FROM stations WHERE is_demo) OR employee_id IN (SELECT id FROM employees WHERE is_demo)");
    await q.query("DELETE FROM commute_plans WHERE employee_id IN (SELECT id FROM employees WHERE is_demo) OR station_id IN (SELECT id FROM stations WHERE is_demo)");
    await q.query("DELETE FROM employees WHERE is_demo");
    await q.query("DELETE FROM candidates WHERE is_demo");
    await q.query("DELETE FROM stations WHERE is_demo");
    await q.query("UPDATE users SET active=false WHERE email LIKE '%@demo.nexora'");
    await q.query("INSERT INTO audit_log (action, entity, details) VALUES ('demo.clear', 'system', $1)", [JSON.stringify(n)]);
  });
  console.log("Dados de demonstração removidos.");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });

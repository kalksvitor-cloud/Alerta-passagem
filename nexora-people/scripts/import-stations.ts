/**
 * Importa postos de uma planilha (CSV ou XLSX) pela linha de comando, com as mesmas validações da tela de importação.
 * Uso: npm run postos:import -- data/postos-rede-flex.csv          (simulação: só valida)
 *      npm run postos:import -- data/postos-rede-flex.csv --sim    (grava)
 */
import fs from "node:fs";
import path from "node:path";
import { openDb } from "../src/lib/db";
import { commitImport, parseUpload } from "../src/lib/services/importer";

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) { console.error("Informe o arquivo: npm run postos:import -- caminho/planilha.csv"); process.exit(1); }
  const { rows, guess } = await parseUpload(path.basename(file), fs.readFileSync(file));
  console.log("Colunas reconhecidas:", guess.postos);
  const db = await openDb();
  const dryRun = !process.argv.includes("--sim");
  const rep = await commitImport(db, null, "postos", rows, guess.postos, dryRun);
  console.log(JSON.stringify({ simulacao: rep.dryRun, linhas: rep.total, novos: rep.created, atualizados: rep.updated, erros: rep.errors, avisos: rep.duplicates.length }, null, 1));
  if (dryRun) console.log("Simulação concluída — nada foi gravado. Rode com --sim para gravar.");
  process.exit(rep.errors.length ? 1 : 0);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });

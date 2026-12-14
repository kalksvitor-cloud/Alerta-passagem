import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { openDb } from "../../src/lib/db";
import { commitImport, parseUpload } from "../../src/lib/services/importer";
import { hashPassword, validatePasswordStrength, verifyPassword } from "../../src/lib/auth-core";
import { addSheet } from "../../src/lib/xlsx";

const csv = `Posto;Bairro;Cargo;Turno;Vagas
Posto Import Teste A;Centro;Frentista;06:00-14:00;2
Posto Import Teste B;Savassi;;;0
posto import teste a;Centro;Caixa;14:00-22:00;1
Posto Import Teste C;Prado;Frentista;turno errado;1
`;

describe("importação de planilha", () => {
  it("CSV com ; — mapeamento automático, validação, duplicidade e erros", async () => {
    const db = await openDb({ memory: true });
    const p = await parseUpload("quadro.csv", Buffer.from(csv));
    expect(p.headers).toContain("Posto");
    expect(p.guess.postos.name).toBe("Posto");
    expect(p.guess.postos.open).toBe("Vagas");
    const dry = await commitImport(db, null, "postos", p.rows, p.guess.postos, true);
    expect(dry.created).toBe(2); // A e B; a linha 4 repete A (mesmo posto) e a linha 5 tem erro
    expect(dry.errors).toHaveLength(1);
    expect(dry.errors[0].row).toBe(5);
    // com erro, nada é gravado (transação)
    await expect(commitImport(db, null, "postos", p.rows, p.guess.postos, false)).rejects.toThrow(/cancelada/);
    expect((await db.query("SELECT 1 FROM stations")).rows).toHaveLength(0);
    // sem a linha inválida: grava; reimportar o mesmo arquivo não duplica postos
    const ok = p.rows.filter((r) => r.Turno !== "turno errado");
    const r1 = await commitImport(db, null, "postos", ok, p.guess.postos, false);
    expect(r1.vacanciesCreated).toBe(3);
    const r2 = await commitImport(db, null, "postos", ok, p.guess.postos, true);
    expect(r2.created).toBe(0);
    expect(r2.updated).toBe(2);
    expect((await db.query("SELECT 1 FROM stations")).rows).toHaveLength(2);
  });

  it("planilha real de postos (data/postos-rede-flex.csv): 41 postos, cidade e coordenadas", async () => {
    const fs = await import("node:fs");
    const db = await openDb({ memory: true });
    const p = await parseUpload("postos-rede-flex.csv", fs.readFileSync("data/postos-rede-flex.csv"));
    expect(p.guess.postos.city).toBe("Cidade");
    const rep = await commitImport(db, null, "postos", p.rows, p.guess.postos, false);
    expect(rep.errors).toEqual([]);
    expect(rep.created).toBe(41);
    const byCity = (await db.query<{ city: string; n: number }>("SELECT city, count(*)::int AS n FROM stations GROUP BY city ORDER BY city")).rows;
    expect(Object.fromEntries(byCity.map((r) => [r.city, r.n]))).toEqual({ "Belo Horizonte": 26, Betim: 2, Contagem: 5, "Itaúna": 5, Juatuba: 1, "Nova Lima": 2 });
    // sem localização confiável fica sem coordenadas (nunca um ponto inventado)
    expect((await db.query("SELECT 1 FROM stations WHERE lat IS NULL")).rows).toHaveLength(4);
    expect((await db.query("SELECT 1 FROM stations WHERE is_demo")).rows).toHaveLength(0);
  });

  it("XLSX de funcionários: posto inexistente e duplicados detectados", async () => {
    const db = await openDb({ memory: true });
    await db.query("INSERT INTO stations (name) VALUES ('Posto X Teste')");
    const wb = new ExcelJS.Workbook();
    addSheet(wb, "F", [{ header: "Nome", key: "n" }, { header: "Posto", key: "p" }, { header: "Cargo", key: "c" }, { header: "Turno", key: "t" }, { header: "Escala", key: "e" }], [
      { n: "Pessoa Teste 1", p: "Posto X Teste", c: "Frentista", t: "06:00-14:00", e: "6x1" },
      { n: "Pessoa Teste 1", p: "Posto X Teste", c: "Frentista", t: "06:00-14:00", e: "6x1" },
      { n: "Pessoa Teste 2", p: "Posto Inexistente", c: "Caixa", t: "14:00-22:00", e: "5x2" },
    ]);
    const p = await parseUpload("f.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
    const rep = await commitImport(db, null, "funcionarios", p.rows, p.guess.funcionarios, true);
    expect(rep.created).toBe(1);
    expect(rep.duplicates).toHaveLength(1);
    expect(rep.errors[0].message).toMatch(/não cadastrado/);
  });
});

describe("segurança", () => {
  it("senha com hash scrypt e política mínima", () => {
    const h = hashPassword("SenhaForte123");
    expect(h).not.toContain("SenhaForte123");
    expect(verifyPassword("SenhaForte123", h)).toBe(true);
    expect(verifyPassword("errada", h)).toBe(false);
    expect(validatePasswordStrength("curta1")).toBe(false);
    expect(validatePasswordStrength("somenteletras")).toBe(false);
  });
  it("histórico de alterações não grava endereço/telefone", async () => {
    const db = await openDb({ memory: true });
    const { createCandidate } = await import("../../src/lib/services/hiring");
    await createCandidate(db, null, { name: "Pessoa Privada", phone: "31988887777", address: "Rua Secreta 123", cep: "30130000", role: "Frentista", shiftStart: 360, shiftEnd: 840, scale: "6x1", availability: "", approvedAt: "2026-12-01" });
    const log = JSON.stringify((await db.query("SELECT * FROM audit_log")).rows);
    expect(log).not.toMatch(/Secreta|31988887777|30130000/);
  });
});

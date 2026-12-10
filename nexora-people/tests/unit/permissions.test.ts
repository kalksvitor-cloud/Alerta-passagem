import { describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
import { can, requireUser } from "../../src/lib/auth";

describe("controle de acesso (servidor)", () => {
  it("matriz de permissões por perfil", () => {
    expect(can.operate("admin")).toBe(true);
    expect(can.operate("rh")).toBe(true);
    expect(can.operate("financeiro")).toBe(false);
    expect(can.admin("rh")).toBe(false);
    expect(can.viewPersonalData("financeiro")).toBe(false);
    expect(can.export("financeiro")).toBe(true);
  });
  it("ação sem sessão é recusada", async () => {
    await expect(requireUser()).rejects.toThrow(/Sessão/);
  });
});

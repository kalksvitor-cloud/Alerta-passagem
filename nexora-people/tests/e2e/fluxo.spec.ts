import { expect, Page, test } from "@playwright/test";

// Dados fictícios de teste. Coordenadas: posto no Centro, candidato no Barreiro (rede real BHTRANS).
async function login(page: Page, email: string, pw: string) {
  await page.goto("/login");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", pw);
  await page.click('button:has-text("Entrar")');
  await page.waitForURL("**/vagas");
}

test("fluxo crítico: posto → vaga → candidato → encaminhamento → admissão → VT → desligamento", async ({ page }) => {
  await login(page, "admin@e2e.test", "SenhaE2E12345");
  await expect(page.getByText("Nenhum posto cadastrado")).toBeVisible();

  // Cadastrar posto
  await page.getByRole("button", { name: "Novo posto" }).first().click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Nome do posto").fill("Posto E2E Centro");
  await modal.getByLabel("Bairro").fill("Centro");
  await modal.getByLabel("Latitude (opcional)").fill("-19.9191");
  await modal.getByLabel("Longitude (opcional)").fill("-43.9386");
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Posto cadastrado")).toBeVisible();

  // Abrir vaga
  await page.getByText("Posto E2E Centro").click();
  await page.getByRole("button", { name: "Abrir vaga" }).click();
  await page.getByRole("dialog").last().getByRole("button", { name: "Abrir", exact: true }).click();
  await expect(page.getByText("Vaga aberta", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  // Candidato aprovado (geocodificação desativada → revisão manual assistida)
  await page.goto("/contratacao");
  await page.getByLabel("Nome do candidato").fill("Candidato E2E");
  await page.getByLabel("Endereço completo").fill("Endereço fictício de teste 100");
  await page.getByRole("button", { name: "Cadastrar e analisar" }).click();
  await expect(page.getByText("Endereço não localizado", { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Informar localização" }).click();
  await page.getByLabel("Latitude, longitude").fill("-19.9766, -44.0142");
  await page.getByRole("button", { name: "Usar e reanalisar" }).click();
  await expect(page.getByText("Recomendação", { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/1 posto\(s\) com vaga compatível/)).toBeVisible();

  // Encaminhar com um clique e confirmar admissão
  await page.locator("div.rounded-lg.border-primary\\/30").getByRole("button", { name: "Encaminhar" }).click();
  await expect(page.getByText("Candidato encaminhado")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar admissão" }).click();
  await page.getByRole("dialog").last().getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText(/Admissão confirmada/)).toBeVisible();

  // Vale-transporte reaproveita o trajeto
  await page.goto("/vale-transporte");
  const row = page.locator("tr", { hasText: "Candidato E2E" });
  await expect(row).toBeVisible();
  await expect(row.getByText("Validado")).toBeVisible();
  const xlsx = await page.request.get(`/api/export/vt?mes=${new Date().toISOString().slice(0, 7)}`);
  expect(xlsx.status()).toBe(200);

  // Desligamento: vaga reaberta e VT atualizado
  await page.goto("/vagas");
  await page.getByText("Posto E2E Centro").click();
  await page.getByRole("button", { name: /Funcionários \(1\)/ }).click();
  await page.getByTitle("Registrar desligamento").click();
  await page.getByRole("button", { name: "Confirmar desligamento" }).click();
  await expect(page.getByText("Desligamento registrado")).toBeVisible();
  await page.getByRole("button", { name: "Concluir" }).click();
  await page.goto("/vale-transporte");
  await expect(page.getByText("Nenhum funcionário ativo")).toBeVisible();
});

test("controle de acesso: perfil financeiro não opera nem vê dados pessoais", async ({ page }) => {
  await login(page, "admin@e2e.test", "SenhaE2E12345");
  await page.goto("/configuracoes");
  await page.getByRole("button", { name: "Novo usuário" }).click();
  const m = page.getByRole("dialog");
  await m.getByLabel("Nome").fill("Financeiro E2E");
  await m.getByLabel("E-mail").fill("fin@e2e.test");
  await m.getByLabel("Perfil").selectOption("financeiro");
  await m.getByLabel("Senha inicial").fill("SenhaFin12345");
  await m.getByRole("button", { name: "Criar" }).click();
  await expect(page.getByText("Usuário criado")).toBeVisible();
  await page.context().clearCookies();
  await login(page, "fin@e2e.test", "SenhaFin12345");
  await expect(page.getByRole("button", { name: "Novo posto" })).toHaveCount(0);
  await page.goto("/contratacao");
  await expect(page.getByText(/perfil é de consulta/)).toBeVisible();
  await page.goto("/configuracoes");
  await page.waitForURL("**/vagas");
});

test("cadastro normal de funcionário pelo RH: endereço → vale-transporte", async ({ page }) => {
  await login(page, "admin@e2e.test", "SenhaE2E12345");
  if (await page.getByText("Nenhum posto cadastrado").isVisible()) {
    await page.getByRole("button", { name: "Novo posto" }).first().click();
    const m = page.getByRole("dialog");
    await m.getByLabel("Nome do posto").fill("Posto E2E Centro");
    await m.getByLabel("Latitude (opcional)").fill("-19.9191");
    await m.getByLabel("Longitude (opcional)").fill("-43.9386");
    await m.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Posto cadastrado")).toBeVisible();
  }
  await page.getByRole("button", { name: "Cadastrar funcionário" }).click();
  const m = page.getByRole("dialog");
  await m.getByLabel("Nome completo").fill("Funcionária Cadastro E2E");
  await m.getByLabel("Endereço residencial").fill("Endereço fictício de teste 200");
  await m.getByRole("button", { name: "Salvar", exact: true }).click();
  // geocodificação desativada no teste → pede localização manual
  await expect(page.getByText("Endereço não encontrado no mapa")).toBeVisible();
  await page.getByLabel("Latitude, longitude").fill("-19.9766, -44.0142");
  await page.getByRole("button", { name: "Salvar localização" }).click();
  await expect(page.getByText(/Localização salva/)).toBeVisible();
  await page.goto("/vale-transporte");
  const row = page.locator("tr", { hasText: "Funcionária Cadastro E2E" });
  await expect(row.getByText("Validado")).toBeVisible();
});

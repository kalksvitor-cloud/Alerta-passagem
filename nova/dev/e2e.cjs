// Teste ponta a ponta no navegador contra dev/stack.sh. Uso: node dev/e2e.cjs <dist> <pasta-de-imagens> [desktop-a|desktop-b|iphone-a|iphone-b|pwa]
const { execFileSync } = require('node:child_process'), { readFileSync } = require('node:fs'), assert = require('node:assert/strict'), { chromium, devices } = require('playwright')
const [dist, shots, filter] = process.argv.slice(2), APP = 'http://127.0.0.1:4173', API = 'http://127.0.0.1:54321'
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54329', '-U', 'postgres', '-Atqc', q], { encoding: 'utf8' }).trim()

// Reconhecimento de voz simulado: o teste decide o que foi "dito". O microfone real precisa de um aparelho.
const fakeVoice = () => { window.__say = null; window.__spoken = 0; const sp = window.speechSynthesis?.speak; if (sp) window.speechSynthesis.speak = (u) => { window.__spoken++; sp.call(window.speechSynthesis, u) }; class R extends EventTarget { start() { setTimeout(() => this.onstart?.(), 20); window.__say = (t) => { this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: true })] }); this.onend?.() }; window.__partial = (t) => this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: false })] }); window.__fail = (error) => { this.onerror?.({ error }); this.onend?.() } } stop() { this.onend?.() } abort() {} } window.SpeechRecognition = window.webkitSpeechRecognition = R }

async function flow(browser, name, opts, mobile, only) {
  const ctx = await browser.newContext({ ...opts, locale: 'pt-BR', acceptDownloads: true, permissions: ['microphone'] }), page = await ctx.newPage(), problems = []
  page.on('pageerror', (e) => problems.push('erro: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|Failed to load resource|ERR_/.test(m.text())) problems.push('console: ' + m.text()) })
  await page.addInitScript(fakeVoice); page.setDefaultTimeout(8000)
  const step = async (n, f) => { try { await f(); console.log(`✓ ${name}: ${n}`) } catch (e) { await page.screenshot({ path: `${shots}/falha-${name}.png` }); throw new Error(`✗ ${name}: ${n}\n${e.message}`) } }
  const see = (t, o) => page.getByText(t, o).first().waitFor(), btn = (n, exact = true) => page.getByRole('button', { name: n, exact }), dlg = () => page.getByRole('dialog').last()
  const nav = async (l) => { const n = page.getByRole('navigation', { name: 'Principal' }); if (!mobile || /Início|Transações|Metas/.test(l)) return n.locator('visible=true').getByRole('link', { name: l, exact: true }).click(); await btn('Mais').click(); await dlg().getByRole('link', { name: l }).click() }
  const noOverflow = async (w) => { const [s, c] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); assert(s <= c, `rolagem lateral em ${w}: ${s} > ${c}`) }
  const say = async (t) => { await page.getByRole('button', { name: 'Falar com a NOVA' }).click(); await see('Ouvindo: microfone ativo'); await page.evaluate((x) => window.__say(x), t) }
  const type = async (t) => { await page.getByLabel('Mensagem para a assistente').fill(t); await page.getByRole('button', { name: 'Enviar' }).click() }
  const email = `${name}@teste.local`

  await step('rota protegida e login', async () => {
    await page.goto(APP + '/transacoes'); await see('Bem-vindo de volta'); assert.equal(await page.getByText(/criar conta|cadastr/i).count(), 0)
    await page.getByLabel('E-mail').fill(email); await page.getByLabel('Senha').fill('errada123'); await btn('Entrar').click(); await see('E-mail ou senha incorretos.')
    await page.getByLabel('Senha').fill('senha1234'); await btn('Entrar').click()
    await page.getByLabel('Como quer ser chamado?').fill('Vitor'); await page.getByLabel('Quanto você tem hoje?').fill('1000'); await btn('Começar').click(); await see('Tudo pronto!')
  })
  if (only === 'pwa') {
  await step('PWA: instalável e abre sem internet', async () => {
    const m = await page.evaluate(async () => { await navigator.serviceWorker.ready; const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json(); return { m, icons: await Promise.all(m.icons.map(async (i) => (await fetch(i.src)).ok)), caches: (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat() } })
    assert.equal(m.m.display, 'standalone'); assert(m.icons.every(Boolean)); assert(!m.caches.some((u) => u.includes('54321')), 'dados no cache do service worker')
    const cdp = await ctx.newCDPSession(page), inst = await cdp.send('Page.getInstallabilityErrors').catch(() => ({ installabilityErrors: [] })); assert.deepEqual(inst.installabilityErrors.filter((e) => !/incognito/.test(e.errorId)), [])
    await page.goto(APP); await see('Olá, Vitor'); await page.waitForTimeout(700); await ctx.setOffline(true); await page.reload(); await see('Olá, Vitor'); await see(/Sem (internet|conexão com o banco)/); await ctx.setOffline(false)
  })
    await ctx.close(); return assert.deepEqual(problems, [], name)
  }
  if (only === 'lancamentos') {
  await step('receita e despesa atualizam o painel', async () => {
    await nav('Transações')
    for (const [k, v, d] of [['Receita', '5.000,00', 'Salário teste'], ['Despesa', '120,50', 'Mercado teste']]) {
      await btn('Adicionar').click(); await dlg().getByRole('radio', { name: k }).click(); await dlg().getByLabel('Valor').fill(v); await dlg().getByLabel('Descrição').fill(d); await dlg().getByLabel('Categoria').selectOption({ index: 1 }); await btn('Salvar').click(); await dlg().waitFor({ state: 'detached' }); await see(d)
    }
    await nav('Início'); await see('R$ 5.879,50'); await see('R$ 120,50'); await noOverflow('início')
  })
  await step('editar, pesquisar e excluir', async () => {
    await nav('Transações'); await page.getByText('Mercado teste').click(); await dlg().getByLabel('Valor').fill('100'); await btn('Salvar').click(); await see('Movimentação atualizada.')
    await page.getByLabel('Pesquisar').fill('salario'); await page.getByText('Mercado teste').waitFor({ state: 'detached' }); await see('Salário teste'); await page.getByLabel('Pesquisar').fill('')
    await page.getByText('Mercado teste').click(); await btn('Excluir').click(); await page.getByRole('dialog', { name: 'Excluir movimentação?' }).getByRole('button', { name: 'Excluir' }).click(); await page.getByText('Mercado teste').waitFor({ state: 'detached' })
  })
  await step('falha do banco nunca aparece como salvo', async () => {
    const n = () => Number(sql(`select count(*) from transactions t join auth.users u on u.id=t.user_id where email='${email}'`)), before = n()
    await btn('Adicionar').click(); await dlg().getByLabel('Valor').fill('77'); await dlg().getByLabel('Descrição').fill('Fantasma')
    await page.route('**/rest/v1/transactions**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue())); await btn('Salvar').click(); await see(/Nada foi confirmado/)
    assert.equal(await page.getByText('Movimentação salva.').count(), 0); assert(await dlg().isVisible()); assert.equal(n(), before)
    // O banco grava, mas a resposta se perde: tentar de novo não pode duplicar.
    await page.unroute('**/rest/v1/transactions**'); await page.route('**/rest/v1/transactions**', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort() }); await btn('Salvar').click()
    await page.waitForTimeout(500); await page.unroute('**/rest/v1/transactions**'); await dlg().getByLabel('Valor').fill('88'); await btn('Salvar').click(); await dlg().waitFor({ state: 'detached' }); assert.equal(n(), before + 1); await see('R$ 88,00')
    await ctx.setOffline(true); await see(/Sem internet/); await btn('Adicionar').click(); await dlg().getByLabel('Valor').fill('5'); await dlg().getByLabel('Descrição').fill('Offline'); await btn('Salvar').click(); await see('Você está sem internet. Nada foi salvo.'); assert.equal(n(), before + 1)
    await btn('Cancelar').click(); await ctx.setOffline(false)
  })
  await step('assistente por voz: prévia, edição e gravação', async () => {
    if (mobile) { await page.getByRole('button', { name: 'Falar com a assistente' }).click(); await see('Ouvindo: microfone ativo'); await page.evaluate(() => window.__say('Hoje gastei 30 reais no almoço e 100 no supermercado')) } else { await nav('Assistente'); await say('Hoje gastei 30 reais no almoço e 100 no supermercado') }
    await see('Entendi 2 lançamentos'); assert.equal(sql(`select count(*) from transactions where description='Almoço' and user_id=(select id from auth.users where email='${email}')`), '0')
    await see('Almoço • R$ 30,00'); await btn('Editar').click(); await page.getByLabel('Valor', { exact: true }).fill('35'); await see('Almoço • R$ 35,00'); await noOverflow('prévia'); await btn('Confirmar lançamento').click(); await see('2 lançamentos salvos.')
    assert.equal(sql(`select string_agg(t.amount_cents||c.name,',' order by t.amount_cents) from transactions t join categories c on c.id=t.category_id join auth.users u on u.id=t.user_id where u.email='${email}' and t.description in ('Almoço','Supermercado')`), '3500Alimentação,10000Alimentação')
    await say('gastei 120 com gasolina'); await see('Gasolina • R$ 120,00'); await say('sim'); await see('Despesa de R$ 120,00 salva.')
    // iPhone: a frase chega, mas o sistema nunca avisa que terminou.
    await page.getByRole('button', { name: 'Falar com a NOVA' }).click(); await see('Ouvindo: microfone ativo'); await page.evaluate(() => { const S = window.SpeechRecognition.prototype; S.stop = () => {}; window.__partial('gastei 70 com livro') }); await see('Livro • R$ 70,00'); await btn('Cancelar').click()
    await say('gastei 60 com cinema'); await see('Cinema • R$ 60,00'); await btn('Cancelar').click(); await page.getByText('Cinema • R$ 60,00').waitFor({ state: 'detached' })
  })
  await step('atalho da Siri: abre a prévia e nunca confirma sozinho', async () => {
    const n = () => sql(`select count(*) from transactions where user_id=(select id from auth.users where email='${email}')`), antes = n()
    await page.goto('about:blank'); await page.goto(APP + '/assistente#texto=' + encodeURIComponent('80 reais na farmácia')); await see('Farmácia • R$ 80,00'); assert.equal(new URL(page.url()).hash, '')
    await page.evaluate(() => { location.hash = '#texto=sim' }); await page.getByText('Farmácia • R$ 80,00').waitFor({ state: 'detached' }); await page.waitForTimeout(900); assert.equal(n(), antes)
  })
  await step('assistente por texto: perguntas, dados faltantes e metas', async () => {
    await type('Quanto gastei com alimentação?'); await see('Você gastou R$ 135,00 com Alimentação neste mês'); await type('Gastei com farmácia'); await see('Qual foi o valor de “Farmácia”?'); await type('45,90'); await see('Farmácia • R$ 45,90'); await btn('Confirmar lançamento').click(); await see('Despesa de R$ 45,90 salva.')
    await type('Crie uma meta de 20 mil reais para comprar um carro'); await btn('Criar meta').click(); await see('Meta Carro criada.'); await type('Adicione 500 reais à minha meta do carro'); await see('Confira o aporte'); await btn('Confirmar').click(); await see('R$ 500,00 guardados na meta Carro.')
    await page.getByRole('button', { name: 'Falar com a NOVA' }).click(); await see('Ouvindo: microfone ativo'); await page.evaluate(() => window.__fail('not-allowed')); await see(/microfone está bloqueado/)
    await page.getByRole('button', { name: 'Falar com a NOVA' }).click(); await see('Ouvindo: microfone ativo'); await page.evaluate(() => window.__fail('aborted')); await see('(código: aborted)')
    if (mobile) { // iOS 27 trava a voz: nenhum som pode ser tocado e o microfone passa a abrir o teclado.
      assert.equal(await page.evaluate(() => window.__spoken), 0)
      const focused = () => page.waitForFunction(() => document.activeElement?.id === 'nova-mensagem')
      await page.getByRole('button', { name: 'Falar com a NOVA' }).click(); await focused(); await nav('Início'); await page.getByRole('button', { name: 'Falar com a assistente' }).click(); await focused()
      await type('gastei 15 com café'); await see('Café • R$ 15,00'); await btn('Cancelar').click()
    }
  })
  }
  if (only === 'planejamento') {
  await step('metas: imagem, prazo e aporte', async () => {
    await nav('Metas'); await see('Faltam R$ 19.500,00'); await btn('Nova meta').click(); await dlg().getByLabel('Nome').fill('Viagem'); await dlg().getByLabel('Valor desejado').fill('6000'); await dlg().getByLabel('Prazo (opcional)').fill(`${new Date().getFullYear() + 1}-12-20`)
    await dlg().getByLabel('Imagem da meta').setInputFiles(`${dist}/icon-512.png`); await dlg().locator('img').waitFor(); await btn('Salvar').click(); await see('Meta criada.'); await see('R$ 500,00 por mês'); await noOverflow('metas')
  })
  await step('cartão, parcelas, fatura e conta', async () => {
    await nav('Planejamento'); const tab = (t) => page.getByRole('tab', { name: t }).click()
    await tab('Cartões'); await btn('Novo cartão').click(); await dlg().getByLabel('Nome').fill('Roxinho'); await dlg().getByLabel('Limite').fill('5000'); await dlg().getByLabel('Dia do fechamento').fill('3'); await dlg().getByLabel('Dia do vencimento').fill('10'); await btn('Salvar').click(); await see('Cartão salvo.')
    await nav('Transações'); await btn('Adicionar').click(); await dlg().getByLabel('Valor').fill('1000'); await dlg().getByLabel('Descrição').fill('Fone'); await dlg().getByLabel('Forma de pagamento').selectOption('credito'); await dlg().getByLabel('Parcelas').selectOption('3'); await btn('Salvar').click(); await see('Compra em 3x registrada.'); await see('R$ 333,34')
    await nav('Início'); const saldo = await page.getByText('Saldo disponível').locator('..').innerText()
    await nav('Planejamento'); await tab('Cartões'); await see('R$ 4.000,00'); await see('Compras parceladas'); await page.getByRole('button', { name: /R\$ 333,34/ }).first().click(); await btn('Registrar pagamento').click(); await see('Pagamento da fatura registrado.'); await btn('Fechar').click(); await noOverflow('cartões')
    await nav('Início'); const depois = await page.getByText('Saldo disponível').locator('..').innerText(), cents = (s) => { const [, sign, v] = s.match(/(-?)R\$ ([\d.]+,\d\d)/); return Number(sign + v.replace(/\D/g, '')) }; assert.equal(cents(saldo) - cents(depois), 33334)
    await nav('Planejamento'); await tab('Recorrentes'); await btn('Nova recorrência').click(); await dlg().getByLabel('Descrição').fill('Aluguel'); await dlg().getByLabel('Valor mensal').fill('800'); await btn('Salvar').click(); await see('Recorrência criada.')
    await tab('Contas'); await btn('Pagar').first().click(); if (await btn('Registrar pagamento').count()) await btn('Fechar').click(); await page.getByRole('listitem').filter({ hasText: 'Aluguel' }).first().getByRole('button', { name: 'Pagar', exact: true }).click().catch(() => {}); await btn('Confirmar pagamento').click(); await see('Pagamento registrado.'); await see('Pagas recentemente'); await noOverflow('contas')
    await tab('Orçamento'); await btn('Definir').click(); await dlg().getByRole('textbox').fill('3000'); await btn('Salvar').click(); await see('Limite salvo.'); await noOverflow('orçamento'); await tab('Calendário'); await see('Vencimento'); await noOverflow('calendário')
  })
  await step('relatórios e ocultar valores', async () => {
    await nav('Relatórios'); await see('Histórico anual'); await page.locator('.recharts-area-curve').first().waitFor(); assert(await page.locator('.recharts-bar-rectangle').count()); await noOverflow('relatórios')
    await btn('Ocultar valores').click(); assert.equal(await page.locator('main').getByText(/R\$ \d/).count(), 0, 'valor visível com ocultar ligado'); await nav('Início'); assert.equal(await page.locator('main').getByText(/R\$ -?\d/).count(), 0); await btn('Mostrar valores').click()
  })
  await step('exportar e restaurar backup', async () => {
    await nav('Configurações').catch(async () => { await page.getByRole('link', { name: 'Configurações' }).first().click() }); const get = async (b) => { const [d] = await Promise.all([page.waitForEvent('download'), btn(b).click()]); return d.path() }
    const json = await get('Exportar JSON'), csv = readFileSync(await get('Exportar CSV'), 'utf8'); assert.match(csv, /Gasolina;Despesa;Transporte;-120,00/); const n = JSON.parse(readFileSync(json)).transactions.length; assert(n > 8)
    await page.getByLabel('Arquivo de backup').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await see('Este arquivo não é um backup do NOVA.')
    await page.getByLabel('Arquivo de backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(json) }); await btn('Substituir tudo').click(); await see('Backup restaurado.'); assert.equal(Number(sql(`select count(*) from transactions where user_id=(select id from auth.users where email='${email}')`)), n); await noOverflow('configurações')
  })
  await step('Siri: ativa e desliga a chave', async () => {
    await btn('Ativar atalhos').click(); const t = await page.getByTestId('siri-voz').innerText(), key = t.match(/[0-9a-f]{48}/)[0]; for (const k of ['texto', 'applepay']) assert((await page.getByTestId('siri-' + k).innerText()).includes(key)); await noOverflow('siri')
    const ctx = async () => (await fetch(API + '/rest/v1/rpc/nova_siri_context', { method: 'POST', headers: { apikey: 'sb_publishable_teste', 'content-type': 'application/json' }, body: JSON.stringify({ p_key: key }) })).status
    assert.equal(await ctx(), 200); await page.getByTestId('siri-voz').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/siri-${name}.png` }); await btn('Desligar').first().click(); await dlg().getByRole('button', { name: 'Desligar' }).click(); await see('Atalhos desligados.'); assert.notEqual(await ctx(), 200)
  })
  await step('sincroniza com outro aparelho', async () => {
    const other = await browser.newContext({ locale: 'pt-BR' }), p2 = await other.newPage(); await p2.goto(APP); await p2.getByLabel('E-mail').fill(email); await p2.getByLabel('Senha').fill('senha1234'); await p2.getByRole('button', { name: 'Entrar' }).click(); await p2.getByText('Olá, Vitor').waitFor(); await p2.goto(APP + '/transacoes'); await p2.getByText('Gasolina').first().waitFor(); await other.close()
  })
  await step('sair apaga a cópia local', async () => {
    await btn('Conta').click(); await page.getByRole('banner').getByRole('button', { name: 'Sair' }).click(); await see('Bem-vindo de volta'); await page.waitForTimeout(800); assert.equal(await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('nova', 1); r.onsuccess = () => { r.result.transaction('kv').objectStore('kv').count().onsuccess = (e) => ok(e.target.result) } })), 0)
  })
  }
  await ctx.close(); assert.deepEqual(problems, [], name)
}
(async () => {
  const { serve } = await import('./serve.mjs'), server = await serve(dist, 4173, `${API} ${API.replace('http', 'ws')}`)
  sql('delete from auth.users'); sql('alter table auth.users disable trigger nova_single_owner')
  for (const u of ['desktop-a', 'desktop-b', 'iphone-a', 'iphone-b', 'pwa']) { const r = await fetch(API + '/auth/v1/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${u}@teste.local`, password: 'senha1234' }) }); assert(r.ok, await r.text()) }
  sql('alter table auth.users enable trigger nova_single_owner')
  // A segunda parte parte de lançamentos já existentes.
  for (const u of ['desktop-b', 'iphone-b']) sql(`do $$ declare u uuid := (select id from auth.users where email='${u}@teste.local'); begin perform set_config('request.jwt.claim.sub', u::text, true); perform set_config('request.jwt.claims', json_build_object('sub', u)::text, true); perform public.nova_ensure_profile();
    insert into public.transactions (user_id, description, amount_cents, date, kind, category_id) select u, 'Gasolina', 12000, public.nova_today(), 'expense', id from public.categories, generate_series(1, 8) where user_id = u and name = 'Transporte';
    with g as (insert into public.goals (user_id, name, icon, target_cents) values (u, 'Carro', 'car', 2000000) returning id) insert into public.goal_contributions (user_id, goal_id, amount_cents, date) select u, id, 50000, public.nova_today() from g; end $$`)
  const browser = await chromium.launch()
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 15']
  const pc = { viewport: { width: 1440, height: 900 } }
  const runs = {
    'desktop-a': () => flow(browser, 'desktop-a', pc, false, 'lancamentos'), 'desktop-b': () => flow(browser, 'desktop-b', pc, false, 'planejamento'),
    'iphone-a': () => flow(browser, 'iphone-a', iphone, true, 'lancamentos'), 'iphone-b': () => flow(browser, 'iphone-b', iphone, true, 'planejamento'), pwa: () => flow(browser, 'pwa', iphone, true, 'pwa'),
  }
  const r = await Promise.allSettled(Object.entries(runs).filter(([k]) => !filter || k === filter).map(([, f]) => f()))
  await browser.close(); server.close(); for (const x of r) if (x.status === 'rejected') console.error(x.reason.message)
  process.exit(r.some((x) => x.status === 'rejected') ? 1 : 0)
})()

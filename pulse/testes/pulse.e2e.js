// Testes de ponta a ponta do PULSE, sem rede externa e com dados de exemplo.
//   NODE_PATH=/opt/node-tools/node_modules SO=treino node pulse.e2e.js
//   Grupos: treino, sessao, fichas, corpo, evolucao, cardio, garmin, conta, antigos, offline, telas, telas2. Sem SO, roda todos.
const A = require('./pulse.apoio.cjs');
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { AGORA, abrir, pausa, exemplo, painel, claudeFalso, conferir, dados } = A;
const casos = [];
const teste = (grupo, nome, fn) => casos.push({ grupo, nome, fn });
const a = (p, acao, v) => p.locator(v === undefined ? `[data-a="${acao}"]` : `[data-a="${acao}"][data-v="${v}"]`);
const ver = (p, t) => p.getByText(t, { exact: false }).first().waitFor({ timeout: 6000 });
const aba = (p, v) => a(p, 'aba', v).last().click();
const campo = (p, i) => p.locator(`[data-i="${i}"]`);
const salvos = async (p, f, tentativas = 40) => { for (let i = 0; ; i++) { const d = await dados(p); try { f(d); return d; } catch (e) { if (i >= tentativas) throw e; await p.waitForTimeout(100); } } };
const semErro = (p) => assert.deepEqual(p.erros, []);
const digitar = async (p, n) => { for (const c of String(n)) await a(p, 'tecla', c).click(); await a(p, 'usarTeclado').click(); await pausa(p); };
const desfazer = async (p) => { await a(p, 'desfazerAviso').click(); await pausa(p, 200); };

// ---------- treino ----------
teste('treino', 'treino completo: um toque por série, descanso sozinho, recorde e resumo', async () => {
  const p = await abrir({ local: await exemplo() });
  const antes = (await dados(p)).sessoes.length;
  await a(p, 'comecar').first().click(); await pausa(p);
  await conferir(p, 'sessao-1-inicio');
  const total = (await dados(p)).sessoes.find((s) => s.fim === null).exercicios.reduce((t, e) => t + e.series, 0);
  for (let i = 0; i < total; i++) {
    if (await a(p, 'aceitarCarga').count()) await a(p, 'aceitarCarga').click();
    if (await a(p, 'comecarTempo').count()) { await a(p, 'comecarTempo').click(); await p.clock.runFor(50000); await pausa(p); } else await a(p, 'concluir').click();
    await pausa(p);
    if (i === 1) { await conferir(p, 'sessao-2-descanso'); assert.match(await p.locator('.serie-faixa .relogio').innerText(), /^0?[12]:\d\d$/); }
    if (await a(p, 'folha', 'descanso').count()) { await a(p, 'folha', 'descanso').click(); await a(p, 'pularDescanso').click(); await pausa(p); }
    if (i < total - 1 && await a(p, 'irPara').count() && await a(p, 'extra').count()) { await a(p, 'irPara').last().click(); await pausa(p); }
  }
  await salvos(p, (d) => assert.equal(d.sessoes.find((s) => s.fim === null).series.length, total));
  await conferir(p, 'sessao-3-tudo-feito');
  await a(p, 'finalizar').last().click(); await pausa(p);
  if (await a(p, 'finalizarJa').count()) { await a(p, 'finalizarJa').click(); await pausa(p); }
  await ver(p, 'Volume'); await p.clock.runFor(3000); await conferir(p, 'resumo', { inteira: true });
  await p.locator('textarea').fill('Boa energia hoje'); await p.locator('textarea').blur();
  const d = await salvos(p, (x) => assert.equal(x.sessoes.filter((s) => s.fim)[0] && x.sessoes.some((s) => s.nota === 'Boa energia hoje'), true));
  assert.equal(d.sessoes.length, antes + 1); assert.ok(d.sessoes.every((s) => s.fim));
  await a(p, 'fecharResumo').last().click(); await p.locator('.heroi').waitFor(); semErro(p);
});
teste('treino', 'recarregar no meio volta ao mesmo ponto, com valores e descanso', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 2 }) });
  await a(p, 'abrirSessao').first().click(); await pausa(p);
  await a(p, 'passo', 'sessao:carga:1').click(); await a(p, 'passo', 'sessao:reps:-1').click();
  const v = await p.locator('[data-campo=carga]').innerText(), nome = await p.locator('h1').innerText();
  await p.reload(); await p.waitForSelector('.sessao');
  assert.equal(await p.locator('h1').innerText(), nome); assert.equal(await p.locator('[data-campo=carga]').innerText(), v);
  await a(p, 'concluir').click(); await pausa(p);
  await p.reload(); await p.waitForSelector('.descansando');
  const n = (await dados(p)).sessoes.find((s) => !s.fim).series.length; assert.equal(n, 3);
  await a(p, 'sairSessao').click(); await p.reload(); await p.waitForSelector('.heroi'); await ver(p, 'Continuar'); await aba(p, 'evolucao'); await a(p, 'abrirSessao').click(); await p.waitForSelector('.descansando'); semErro(p);
});
teste('treino', 'descanso acaba no horário certo, pausa, soma e pula', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 1 }) });
  await a(p, 'abrirSessao').first().click(); await pausa(p); await a(p, 'concluir').click(); await pausa(p);
  await a(p, 'pausarDescanso').click(); const t = await p.locator('.relogio').innerText(); await p.clock.runFor(20000); assert.equal(await p.locator('.relogio').innerText(), t);
  await a(p, 'pausarDescanso').click(); await a(p, 'folha', 'descanso').click(); await a(p, 'somarDescanso', '30').click(); await conferir(p, 'folha-descanso'); await a(p, 'fecharFolha').first().click();
  await p.clock.runFor(200000); await ver(p, 'Descanso terminado'); await conferir(p, 'sessao-descanso-acabou');
  assert.equal(await a(p, 'pausarDescanso').count(), 0); semErro(p);
});
teste('treino', 'toque duplo não registra duas séries; desfazer devolve', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 0 }) });
  await a(p, 'abrirSessao').first().click(); await pausa(p);
  await a(p, 'concluir').dblclick(); await pausa(p); assert.equal((await dados(p)).sessoes.find((s) => !s.fim).series.length, 1);
  await a(p, 'desfazer').click(); await pausa(p); assert.equal((await dados(p)).sessoes.find((s) => !s.fim).series.length, 0); assert.equal(await p.locator('.descansando').count(), 0); semErro(p);
});
teste('treino', 'segurar + repete e o toque simples soma uma vez', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 0 }) });
  await a(p, 'abrirSessao').first().click(); await pausa(p);
  const val = async () => parseFloat((await p.locator('[data-campo=reps]').innerText())), n0 = await val(), m = a(p, 'passo', 'sessao:reps:1'); await m.click(); assert.equal(await val(), n0 + 1);
  const c = await m.boundingBox(); await p.mouse.move(c.x + 20, c.y + 20); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); assert.ok(await val() > n0 + 4, String(await val())); semErro(p);
});

// ---------- opções da sessão ----------
teste('sessao', 'série extra, adiar, pular, voltar atrás, trocar, ajuste e editar série', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 1 }) }), ativa = async () => (await dados(p)).sessoes.find((s) => !s.fim), op = async (acao, v) => { await a(p, 'folha', 'opcoes').click(); if (acao) { await a(p, acao, v).last().click(); await pausa(p); } };
  await a(p, 'abrirSessao').first().click(); await pausa(p);
  await op(); await conferir(p, 'folha-opcoes'); await a(p, 'fecharFolha').first().click();
  const s0 = (await ativa()).exercicios[0].series; await op('extra'); assert.equal((await ativa()).exercicios[0].series, s0 + 1);
  await op('folha', 'como'); await conferir(p, 'folha-como'); await a(p, 'fecharFolha').first().click();
  await op('folha', 'ajuste'); await campo(p, 'folha.texto').fill('Banco no 4'); await conferir(p, 'folha-ajuste'); await a(p, 'salvarAjusteMaquina').click(); await pausa(p); await ver(p, 'Banco no 4');
  await a(p, 'editarSerie').first().click(); await conferir(p, 'folha-serie'); await a(p, 'passo', 'serie:reps:1').click(); await a(p, 'salvarSerie').click(); await pausa(p);
  const r0 = (await ativa()).series[0].reps; assert.ok(r0 > 0);
  await a(p, 'editarSerie').first().click(); await a(p, 'removerSerie').click(); await pausa(p); assert.equal((await ativa()).series.length, 0); await a(p, 'desfazer').click(); await pausa(p); assert.equal((await ativa()).series[0].reps, r0);
  const h1 = await p.locator('h1').innerText(); await op('adiar'); assert.notEqual(await p.locator('h1').innerText(), h1); await a(p, 'desfazer').click(); await pausa(p); assert.equal(await p.locator('h1').innerText(), h1);
  await op('pular'); assert.equal((await ativa()).exercicios[0].pulado, true); await a(p, 'desfazer').click(); await pausa(p); assert.ok(!(await ativa()).exercicios[0].pulado);
  await a(p, 'folha', 'lista').click(); await conferir(p, 'folha-lista'); await a(p, 'irPara').nth(2).click(); await pausa(p);
  await op('folha', 'trocar'); await conferir(p, 'folha-trocar'); await campo(p, 'folha.texto').fill('mergulho'); await p.locator('.folha [data-a=trocarPor]').first().click(); await pausa(p);
  await ver(p, 'Trocado por'); assert.match((await ativa()).exercicios[2].nome, /mergulho/i); await a(p, 'desfazer').click(); await pausa(p); semErro(p);
});
teste('sessao', 'teclado, montagem da barra, sair e descartar', async () => {
  const p = await abrir({ local: await exemplo({ ativa: 0 }) });
  await a(p, 'abrirSessao').first().click(); await pausa(p);
  await p.locator('[data-campo=carga]').click(); await conferir(p, 'folha-teclado'); await digitar(p, '62,5'); assert.match(await p.locator('[data-campo=carga]').innerText(), /62,5/);
  await a(p, 'folha', 'carga').click(); await conferir(p, 'folha-carga'); await ver(p, 'anilha'); await p.keyboard.press('Escape');
  await a(p, 'folha', 'opcoes').click(); await a(p, 'folha', 'descartar').click(); await conferir(p, 'folha-descartar'); await a(p, 'descartar').last().click(); await pausa(p);
  await p.locator('.heroi').waitFor(); assert.ok((await dados(p)).sessoes.every((s) => s.fim)); semErro(p);
});
teste('sessao', 'RPE opcional, exercício por tempo, cardio e combinados', async () => {
  const D = await import('./dados.js'), local = A.memoria(), l = D.criarLoja({ local, agora: () => AGORA - 36e5 });
  l.salvarAjustes({ usarRpe: true });
  l.salvarFicha({ id: 'mista', letra: 'M', nome: 'Misto', dias: [], confirmar: false, exercicios: [
    { id: 'm1', nome: 'Rosca Direta com Barra', series: 2, reps: 10, repsMin: 8, carga: 30, descanso: 60, tipo: 'barra', grupo: 'g1', alvoRir: 2, obs: 'Cotovelo parado' }, { id: 'm2', nome: 'Rosca Martelo', series: 2, reps: 10, repsMin: null, carga: 12, descanso: 60, tipo: 'halter', grupo: 'g1' },
    { id: 'm3', nome: 'Prancha', series: 1, reps: 30, carga: null, descanso: 30, tipo: 'tempo', grupo: null }, { id: 'm4', nome: 'Esteira', series: 1, reps: 600, carga: null, descanso: 0, tipo: 'cardio', grupo: null }, { id: 'm5', nome: 'Rotação Externa Inventada', series: 1, reps: 12, carga: 5, descanso: 60, tipo: 'maquina', grupo: null, primarios: ['ombros'] }] });
  l.comecar('mista');
  const p = await abrir({ local: local.tudo() }); await a(p, 'abrirSessao').first().click(); await pausa(p);
  await conferir(p, 'sessao-combinado'); await a(p, 'concluir').click(); await pausa(p); assert.match(await p.locator('h1').innerText(), /Martelo/); assert.equal(await p.locator('.descansando').count(), 0);
  await conferir(p, 'sessao-rpe'); await a(p, 'rpe', '8').click(); await pausa(p); assert.equal((await dados(p)).sessoes.find((s) => !s.fim).series[0].rpe, 8);
  await a(p, 'concluir').click(); await pausa(p); await p.locator('.descansando').waitFor(); await a(p, 'semRpe').click();
  await a(p, 'folha', 'lista').click(); await a(p, 'irPara', 'm3').click(); await pausa(p); await conferir(p, 'sessao-tempo'); await a(p, 'comecarTempo').click(); await pausa(p); await p.clock.runFor(8000); await conferir(p, 'sessao-tempo-correndo'); await a(p, 'pausarTempo').click(); await p.clock.runFor(60000); assert.ok(await a(p, 'pausarTempo').count()); await a(p, 'pausarTempo').click(); await p.clock.runFor(32000); await pausa(p);
  await salvos(p, (d) => assert.equal(d.sessoes.find((s) => !s.fim).series.find((x) => x.exId === 'm3')?.reps, 30));
  await a(p, 'folha', 'lista').click(); await a(p, 'irPara', 'm4').click(); await pausa(p); await a(p, 'comecarTempo').click(); await pausa(p); await p.clock.runFor(605000); await conferir(p, 'sessao-cardio'); await a(p, 'terminarTempo').click(); await pausa(p); await conferir(p, 'sessao-cardio-fim'); if (await a(p, 'concluir').count()) { await a(p, 'concluir').click(); await pausa(p); }
  await a(p, 'folha', 'lista').click(); await a(p, 'irPara', 'm5').click(); await pausa(p); await p.locator('.palco-mapa svg, .palco-mapa img').first().waitFor(); await conferir(p, 'sessao-mapa');
  await a(p, 'folha', 'opcoes').click(); await a(p, 'finalizar').click(); await conferir(p, 'folha-finalizar'); await a(p, 'finalizarJa').click(); await ver(p, 'Volume'); semErro(p);
});
teste('sessao', '"Exercícios combinados" da ficha inicial: definir entra no treino e na ficha', async () => {
  const p = await abrir({ hash: '#treinos', local: [] });
  if (await a(p, 'semConta').count()) await a(p, 'semConta').click(); if (!await a(p, 'comecar').count()) await aba(p, 'treinos');
  const d0 = await p.evaluate(async () => (await import('./estado.js')).E.fichas.map((f) => [f.id, f.exercicios.findIndex((e) => /combinados/i.test(e.nome))])), alvo = d0.find(([, i]) => i >= 0); assert.ok(alvo);
  await a(p, 'comecar', alvo[0]).click(); await pausa(p); await a(p, 'folha', 'lista').click(); await a(p, 'irPara').nth(alvo[1]).click(); await pausa(p); await conferir(p, 'sessao-provisorio');
  await a(p, 'definir').click(); await pausa(p); await conferir(p, 'definir-combinados', { inteira: true });
  await campo(p, 'ex.nome').fill('Rosca Scott'); await a(p, 'salvarExercicio').click(); await pausa(p); await a(p, 'abrirSessao').first().click(); await pausa(p);
  const d = await dados(p); assert.ok(d.sessoes[0].exercicios.some((e) => e.nome === 'Rosca Scott')); assert.ok(d.fichas.some((f) => f.exercicios.some((e) => e.nome === 'Rosca Scott'))); semErro(p);
});

// ---------- fichas ----------
teste('fichas', 'criar, nomear, dias, adicionar da biblioteca, combinar, reordenar, duplicar, excluir e desfazer', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#treinos' }); const n0 = (await dados(p)).fichas.length;
  await a(p, 'novaFicha').first().click().catch(() => {}); if (await p.locator('.folha').count()) { await conferir(p, 'folha-nova-ficha'); await p.locator('.folha [data-a=novaFicha]').click(); } else if (!await campo(p, 'ficha.nome').count()) { await a(p, 'folha', 'novaFicha').click(); await conferir(p, 'folha-nova-ficha'); await p.locator('.folha [data-a=novaFicha]').click(); }
  await conferir(p, 'ficha-nova'); await campo(p, 'ficha.nome').fill('Braço completo'); await a(p, 'dia', '2').click(); await a(p, 'adicionar').click();
  await campo(p, 'rasc.addTexto').fill('rosca'); await p.locator('[data-a=marcar]').nth(0).click(); await p.locator('[data-a=marcar]').nth(1).click(); await a(p, 'addGrupo', 'triceps').click(); await campo(p, 'rasc.addTexto').fill(''); await p.locator('[data-a=marcar]').nth(0).click(); await conferir(p, 'adicionar'); await a(p, 'adicionarMarcados').click(); await pausa(p, 300);
  let d = await salvos(p, (x) => assert.equal(x.fichas.find((f) => f.nome === 'Braço completo')?.exercicios.length, 3)), f = d.fichas.find((x) => x.nome === 'Braço completo'); assert.deepEqual(f.dias, [2]); assert.equal(d.fichas.length, n0 + 1);
  await a(p, 'folhaExercicio', f.exercicios[0].id).click(); await conferir(p, 'folha-exercicio'); await a(p, 'elo').click(); await pausa(p, 200); await conferir(p, 'ficha-editor', { inteira: true });
  d = await dados(p); f = d.fichas.find((x) => x.id === f.id); assert.ok(f.exercicios[0].grupo && f.exercicios[0].grupo === f.exercicios[1].grupo);
  // arrastar o último para o começo
  const ult = f.exercicios[2].id, al = await p.locator('.arrasta').nth(2).boundingBox(), pr = await p.locator('.arrasta').nth(0).boundingBox(); await p.mouse.move(al.x + 15, al.y + 25); await p.mouse.down(); await p.mouse.move(al.x + 15, pr.y + 60, { steps: 6 }); await p.mouse.move(al.x + 15, pr.y - 12, { steps: 4 }); await p.mouse.up(); await pausa(p, 200);
  f = (await dados(p)).fichas.find((x) => x.id === f.id); assert.equal(f.exercicios[0].id, ult); assert.equal(f.exercicios[1].grupo, f.exercicios[2].grupo);
  await a(p, 'folhaExercicio', ult).click(); await a(p, 'moverExercicio').first().click(); await pausa(p, 200); f = (await dados(p)).fichas.find((x) => x.id === f.id); assert.equal(f.exercicios[2].id, ult);
  await a(p, 'editarExercicio', ult).click(); await conferir(p, 'exercicio-editor', { inteira: true });
  for (const [c, v] of [['ex.series', '4'], ['ex.repsMin', '6'], ['ex.reps', '9'], ['ex.descanso', '1:45'], ['ex.carga', '22,5'], ['ex.alvoRir', '2'], ['ex.ajuste', 'Polia alta'], ['ex.obs', 'Devagar na volta']]) await campo(p, c).fill(v);
  await campo(p, 'ex.equipamento').selectOption('polia'); await a(p, 'exMusculoS', 'peito').click(); await a(p, 'contar', 'ex.series:1').click(); await a(p, 'salvarExercicio').click(); await pausa(p, 300);
  let e = (await dados(p)).fichas.find((x) => x.id === f.id).exercicios[2]; assert.deepEqual([e.series, e.repsMin, e.reps, e.descanso, e.carga, e.alvoRir, e.ajuste, e.obs, e.equipamento, e.secundarios.includes('peito')], [5, 6, 9, 105, 22.5, 2, 'Polia alta', 'Devagar na volta', 'polia', true]);
  await a(p, 'editarExercicio', ult).click(); await campo(p, 'ex.nome').fill(''); await a(p, 'salvarExercicio').click(); await ver(p, 'Dê um nome'); await a(p, 'voltar').click(); await conferir(p, 'folha-sair-form'); await a(p, 'sairMesmo').click(); await pausa(p, 200);
  await a(p, 'folhaExercicio', ult).click(); await a(p, 'removerExercicio').click(); await pausa(p, 200); assert.equal((await dados(p)).fichas.find((x) => x.id === f.id).exercicios.length, 2); await desfazer(p); assert.equal((await dados(p)).fichas.find((x) => x.id === f.id).exercicios.length, 3);
  await a(p, 'salvarFichaBotao').click(); await pausa(p, 200); await conferir(p, 'treinos');
  await a(p, 'folhaFicha', f.id).first().click(); await conferir(p, 'folha-ficha'); await a(p, 'duplicarFicha').click(); await pausa(p, 200); d = await dados(p); assert.equal(d.fichas.length, n0 + 2);
  const cop = d.fichas.find((x) => x.id !== f.id && x.exercicios.length === 3 && x.exercicios[2].obs === 'Devagar na volta'); assert.ok(cop);
  await a(p, 'folhaFicha', cop.id).first().click(); await a(p, 'excluirFicha').click(); await pausa(p, 200); assert.equal((await dados(p)).fichas.length, n0 + 1); await desfazer(p); assert.equal((await dados(p)).fichas.length, n0 + 2);
  await a(p, 'folha', 'ordem').click(); await conferir(p, 'folha-ordem'); const ant = await p.locator('.folha .linha strong').allInnerTexts(); await a(p, 'moverFicha', '0:1').click(); await pausa(p, 200); const dep = await p.locator('.folha .linha strong').allInnerTexts(); assert.equal(dep[1], ant[0]); semErro(p);
});
teste('fichas', 'todos os modelos criam fichas e o desfazer remove', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#treinos' }), n0 = (await dados(p)).fichas.length;
  for (const m of ['abc', 'abcd', 'ppl', 'upper-lower', 'full-body']) { await a(p, 'folha', 'novaFicha').click(); await a(p, 'verModelo', m).last().click(); if (m === 'abc') await conferir(p, 'folha-modelo'); await a(p, 'criarModelo').click(); await pausa(p, 150); assert.ok((await dados(p)).fichas.length > n0, m); await desfazer(p); assert.equal((await dados(p)).fichas.length, n0, m); }
  semErro(p);
});
teste('fichas', 'biblioteca: busca, filtros, detalhe, próprio (criar, editar, excluir) e pôr na ficha', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#perfil/biblioteca' });
  await campo(p, 'rasc.bibTexto').fill('supino'); await pausa(p, 100); assert.ok((await p.locator('.lista .linha strong').allInnerTexts()).every((t) => /supino/i.test(t))); await campo(p, 'rasc.bibTexto').fill(''); await a(p, 'bibGrupo', 'peito').click(); await pausa(p, 100); assert.ok((await p.locator('.lista .linha small').allInnerTexts()).every((t) => /^Peito/.test(t))); await campo(p, 'rasc.bibEquip').selectOption('halter'); await pausa(p, 100); assert.ok((await p.locator('.lista .linha small').allInnerTexts()).every((t) => /Halter/.test(t)));
  await campo(p, 'rasc.bibTexto').fill('zzzz'); await ver(p, 'Nada encontrado'); await conferir(p, 'biblioteca-nada'); await a(p, 'criarProprioDe').click(); await conferir(p, 'proprio', { inteira: true }); await a(p, 'proprioSalvar').click(); // herdou o filtro de músculo
  await ver(p, 'Exercício salvo'); let e = (await dados(p)).exercicios[0]; assert.equal(e.nome, 'zzzz'); await conferir(p, 'exercicio-proprio', { inteira: true });
  await a(p, 'proprioEditar').click(); await campo(p, 'proprio.nome').fill('Supino da Casa'); await campo(p, 'proprio.instrucoes').fill('Deite\nEmpurre'); await a(p, 'proprioSalvar').click(); await pausa(p, 200); e = (await dados(p)).exercicios[0]; assert.deepEqual([e.nome, e.instrucoes.length], ['Supino da Casa', 2]);
  await a(p, 'porNaFicha').click(); await conferir(p, 'folha-por-na-ficha'); await a(p, 'porNesta').first().click(); await pausa(p, 200); assert.ok((await dados(p)).fichas.some((f) => f.exercicios.some((x) => x.nome === 'Supino da Casa')));
  await a(p, 'folhaProprioExcluir').click(); await a(p, 'proprioExcluir').click(); await pausa(p, 200); assert.equal((await dados(p)).exercicios.length, 0); await desfazer(p); assert.equal((await dados(p)).exercicios.length, 1);
  await campo(p, 'rasc.bibTexto').fill('leg press'); await campo(p, 'rasc.bibEquip').selectOption(''); await a(p, 'bibGrupo', '').click(); await a(p, 'verItem', 'leg-press-45').click(); await conferir(p, 'exercicio', { inteira: true }); await a(p, 'evoMedida', 'rm').click(); await p.locator('.graf-lugar').click(); await ver(p, 'kg'); semErro(p);
});

// ---------- corpo ----------
teste('corpo', 'medidas: validação, salvar, editar, excluir e desfazer', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#perfil/corpo' }), n0 = (await dados(p)).medidas.length;
  await a(p, 'medidaNova').first().click(); await a(p, 'medidaSalvar').click(); await p.locator('[role=alert], .erro').first().waitFor(); await campo(p, 'medida.peso').fill('abc'); await a(p, 'medidaSalvar').click(); await ver(p, 'Confira este número'); await conferir(p, 'medida', { inteira: true });
  await campo(p, 'medida.peso').fill('77,9'); await campo(p, 'medida.cintura').fill('81,5'); await campo(p, 'medida.data').fill('2026-12-20'); await a(p, 'medidaSalvar').click(); await pausa(p, 200);
  const m = (await dados(p)).medidas.find((x) => x.peso === 77.9); assert.equal(m.medidas.cintura, 81.5); assert.equal(new Date(m.em).getDate(), 20);
  await a(p, 'medidaEditar', m.id).click(); await campo(p, 'medida.cintura').fill(''); await a(p, 'medidaSalvar').click(); await pausa(p, 200); assert.equal((await dados(p)).medidas.find((x) => x.id === m.id).medidas.cintura ?? null, null);
  await a(p, 'medidaEditar', m.id).click(); await a(p, 'medidaExcluir').click(); await pausa(p, 200); assert.equal((await dados(p)).medidas.length, n0); await desfazer(p); assert.equal((await dados(p)).medidas.length, n0 + 1);
  await campo(p, 'ui.corpoCampo').selectOption('cintura'); for (const v of ['ano', 'tudo', 'trim']) await a(p, 'corpoPer', v).click(); await conferir(p, 'corpo-cintura'); semErro(p);
});
teste('corpo', 'fotos: guardar, ver, comparar, backup completo e excluir', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#perfil/corpo' }), img = fs.readFileSync(path.join(__dirname, 'img', 'atleta.webp'));
  for (const [i, dia] of ['2026-10-10', '2026-12-20'].entries()) { await p.locator('input[data-i="arquivo.foto"]').setInputFiles({ name: 'f.webp', mimeType: 'image/webp', buffer: img }); await campo(p, 'folha.data').fill(dia); if (!i) await conferir(p, 'folha-foto'); await a(p, 'fotoSalvar').click(); await p.locator('[data-a=fotoVer]').nth(i).waitFor(); }
  await conferir(p, 'corpo-fotos', { inteira: true }); await a(p, 'fotoVer').first().click(); await conferir(p, 'folha-foto-ver'); await a(p, 'fotoComparar').click(); await pausa(p, 300); await conferir(p, 'comparar'); const at = await campo(p, 'compara.0').inputValue(); assert.notEqual(at, await campo(p, 'compara.1').inputValue());
  await p.evaluate(() => { location.hash = '#perfil/backup'; }); await ver(p, '2 fotos'); const [arq] = await Promise.all([p.waitForEvent('download'), a(p, 'baixar', 'fotos').click()]); const t = fs.readFileSync(await arq.path(), 'utf8'); assert.ok(JSON.parse(t).fotos);
  await a(p, 'voltar').click(); await p.evaluate(() => { location.hash = '#perfil/corpo'; }); await a(p, 'fotoVer').first().click(); await a(p, 'folhaFotoExcluir').click(); await a(p, 'fotoExcluir').click(); await pausa(p, 400); assert.equal(await a(p, 'fotoVer').count(), 1);
  await p.evaluate(() => { location.hash = '#perfil/backup'; }); await a(p, 'folha', 'importar').click(); await p.locator('input[data-i="arquivo.backup"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(t) }); await ver(p, 'Importado'); await p.evaluate(() => { location.hash = '#perfil/corpo'; }); await p.locator('[data-a=fotoVer]').nth(1).waitFor(); semErro(p);
});
teste('corpo', 'objetivos: todos os tipos, validação, editar, excluir e desfazer', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#perfil/corpo' }), n0 = (await dados(p)).objetivos.length;
  await a(p, 'objetivoNovo').first().click(); await a(p, 'objetivoSalvar').click(); await ver(p, 'Diga o alvo'); await campo(p, 'obj.tipo').selectOption('livre'); await a(p, 'objetivoSalvar').click(); await ver(p, 'Descreva o objetivo'); await campo(p, 'obj.texto').fill('Fazer 5 barras fixas'); await campo(p, 'obj.prazo').fill('2027-03-01'); await a(p, 'objetivoSalvar').click(); await pausa(p, 200);
  for (const [t, v] of [['medida', '80'], ['carga', '100'], ['frequencia', '4'], ['peso', '75']]) { await a(p, 'objetivoNovo').first().click(); await campo(p, 'obj.tipo').selectOption(t); await campo(p, 'obj.alvo').fill(v); if (t === 'carga') await conferir(p, 'objetivo'); await a(p, 'objetivoSalvar').click(); await pausa(p, 200); }
  const o = (await dados(p)).objetivos; assert.equal(o.length, n0 + 5); assert.ok(o.find((x) => x.tipo === 'carga' && x.exId)); await conferir(p, 'corpo-objetivos', { inteira: true });
  const lv = o.find((x) => x.tipo === 'livre'); await a(p, 'objetivoEditar', lv.id).click(); await campo(p, 'obj.concluido').check(); await a(p, 'objetivoSalvar').click(); await pausa(p, 200); assert.equal((await dados(p)).objetivos.find((x) => x.id === lv.id).concluido, true);
  await a(p, 'objetivoEditar', lv.id).click(); await a(p, 'objetivoExcluir').click(); await pausa(p, 200); assert.equal((await dados(p)).objetivos.length, n0 + 4); await desfazer(p); assert.equal((await dados(p)).objetivos.length, n0 + 5); semErro(p);
});
teste('corpo', 'ajustes: nome, tema, metas, passos, anilhas e chaves persistem', async () => {
  const p = await abrir({ local: await exemplo({ nome: '' }) }); await ver(p, 'Bora treinar.'); await a(p, 'abrirPag', 'ajustes').click(); await campo(p, 'aj.nome').fill('Ana Clara'); await campo(p, 'aj.nome').press('Enter');
  await a(p, 'tema', 'escuro').click(); assert.equal(await p.evaluate(() => document.documentElement.dataset.tema), 'escuro'); await a(p, 'ajustar', 'metaSemana:1').click(); await a(p, 'ajustar', 'descansoPadrao:1').click(); await a(p, 'ajustar', 'barra:-1').click(); await a(p, 'ajustar', 'passo.halter:1').click(); await a(p, 'anilha', '2').click(); await a(p, 'anilha', '25').click(); await campo(p, 'aj.usarRpe').check(); await campo(p, 'aj.som').uncheck(); await campo(p, 'aj.telaAcesa').uncheck();
  await p.reload(); await p.waitForSelector('main'); const j = await p.evaluate(async () => (await import('./estado.js')).E.ajustes); assert.deepEqual([j.nome, j.tema, j.metaSemana, j.descansoPadrao, j.barra, j.passoPorTipo.halter, j.anilhas.includes(2), j.anilhas.includes(25), j.usarRpe, j.som, j.telaAcesa], ['Ana Clara', 'escuro', 5, 105, 19, 1.25, true, false, true, false, false]);
  await aba(p, 'inicio'); await ver(p, 'Bora treinar, Ana'); semErro(p);
});

// ---------- evolução ----------
teste('evolucao', 'períodos, calendário, distribuição, gráficos, recordes e dicas', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#evolucao' });
  for (const v of ['mes', 'ano', 'semana']) { await a(p, 'evoPer', v).click(); await pausa(p, 150); await conferir(p, `evolucao-${v}`); }
  await p.locator('.graf-lugar').first().click({ position: { x: 90, y: 80 } }); await p.locator('.graf-lido').first().waitFor(); await a(p, 'calMes').first().click(); await pausa(p, 100); await a(p, 'calDia').first().click(); await conferir(p, 'folha-dia'); await a(p, 'fecharFolha').first().click();
  await a(p, 'evoVer', 'musculos').click(); await conferir(p, 'evolucao-musculos', { inteira: true }); await p.locator('.barra-linha').first().click(); await conferir(p, 'folha-musculo'); await a(p, 'fecharFolha').first().click(); await a(p, 'explicar').first().click(); await conferir(p, 'folha-explicar'); await a(p, 'fecharFolha').first().click(); await p.locator('g[role=button]').first().focus(); await p.keyboard.press('Enter'); await p.locator('.folha').waitFor(); await p.keyboard.press('Escape');
  await a(p, 'evoVer', 'exercicios').click(); await conferir(p, 'evolucao-exercicios', { inteira: true }); await a(p, 'evoMedida', 'rm').click(); const s = campo(p, 'evo.exId'), op = await s.locator('option').count(); await s.selectOption({ index: Math.min(3, op - 1) }); await pausa(p, 100); await a(p, 'abrirPag', 'recordes').first().click(); await conferir(p, 'recordes', { inteira: true }); await a(p, 'voltar').click();
  await a(p, 'evoVer', 'resumo').click(); await a(p, 'abrirPag', 'frequencia').click(); await conferir(p, 'frequencia', { inteira: true }); await a(p, 'voltar').click(); await a(p, 'abrirPag', 'dicas').click(); await conferir(p, 'dicas', { inteira: true }); if (await a(p, 'dica').count()) { await a(p, 'dica').first().click(); await pausa(p, 200); } semErro(p);
});
teste('evolucao', 'histórico: filtros, abrir, corrigir série, nota, excluir e desfazer', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#treinos' }); await a(p, 'treinosVer', 'historico').click(); await conferir(p, 'historico', { inteira: true });
  const cont = () => p.locator('[data-a=abrirPagSessao]').count(), n = await cont(); await campo(p, 'hist.grupo').selectOption('peito'); await pausa(p, 100); const n1 = await cont(); assert.ok(n1 > 0 && n1 < n); await campo(p, 'hist.grupo').selectOption(''); await campo(p, 'hist.exId').selectOption({ index: 1 }); await pausa(p, 100); assert.ok(await cont() < n); await a(p, 'histPer').nth(1).click(); await pausa(p, 100); if (await a(p, 'limparHist').count()) await a(p, 'limparHist').first().click();
  await campo(p, 'hist.exId').selectOption(''); await a(p, 'histPer').first().click(); const id = await a(p, 'abrirPagSessao').first().getAttribute('data-v'); await a(p, 'abrirPagSessao').first().click(); await pausa(p, 200); await conferir(p, 'sessao-historico', { inteira: true });
  const se = async () => (await dados(p)).sessoes.find((s) => s.id === id), q = (await se()).series.length, r0 = (await se()).series[0].reps; await a(p, 'editarSerie').first().click(); await a(p, 'passo', 'serie:reps:1').click(); await a(p, 'salvarSerie').click(); await pausa(p, 200); assert.equal((await se()).series.find((x) => true).reps, r0 + 1);
  await a(p, 'editarSerie').first().click(); await a(p, 'removerSerie').click(); await pausa(p, 200); assert.equal((await se()).series.length, q - 1); if (await a(p, 'desfazerAviso').count()) { await desfazer(p); assert.equal((await se()).series.length, q); }
  await p.locator('textarea').fill('Corrigido depois'); await p.locator('textarea').blur(); await pausa(p, 200); assert.equal((await se()).nota, 'Corrigido depois'); await a(p, 'folhaExcluirSessao').click(); await conferir(p, 'folha-excluir-treino'); await a(p, 'excluirSessao').click(); await pausa(p, 200); assert.equal(await se(), undefined); await desfazer(p); assert.ok(await se()); semErro(p);
});
teste('evolucao', 'mapa muda de período; músculo abre exercícios e leva à biblioteca', async () => {
  const p = await abrir({ local: await exemplo() }); await a(p, 'irMusculos').click(); for (const v of ['hoje', 'semana', 'mes', 'treino']) { await a(p, 'mapaPer', v).click(); await pausa(p, 150); } await p.locator('.legenda [data-a=musculo]').first().click(); await conferir(p, 'folha-musculo-previsto'); await a(p, 'bibliotecaGrupo').click(); await pausa(p, 200); await ver(p, 'Exercícios'); assert.ok(await p.locator('.chip[aria-pressed=true]').count()); semErro(p);
});

// ---------- cardio ----------
teste('cardio', 'cronômetro com pausa, meta, recarregar, salvar e resumo', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#cardio' }); await a(p, 'modalidade', 'corrida').click(); await a(p, 'atvInicio').click(); await conferir(p, 'folha-cardio'); await campo(p, 'folha.meta').fill('9999'); await a(p, 'comecarAtv').click(); await ver(p, 'Meta: use minutos'); await a(p, 'atvMeta', '20').click(); await a(p, 'comecarAtv').click(); await pausa(p); await p.clock.runFor(65000); await conferir(p, 'cronometro');
  const seg = async () => { const [m, s] = (await p.locator('.cronometro').innerText()).split(':').map(Number); return m * 60 + s; }; const t = await seg(); assert.ok(t >= 65 && t < 70, String(t)); await a(p, 'pausarAtv').click(); await pausa(p); const t1 = await seg(); await p.clock.runFor(60000); assert.equal(await seg(), t1); await p.reload(); await p.waitForSelector('.cronometro'); assert.equal(await seg(), t1); await a(p, 'pausarAtv').click(); await pausa(p); await p.clock.runFor(19 * 60000); await ver(p, 'Meta cumprida');
  await a(p, 'terminarAtv').click(); await pausa(p); await conferir(p, 'cardio-salvar', { inteira: true }); await a(p, 'teclado', 'atv:distancia').click(); await digitar(p, '4,2'); await campo(p, 'atv.fcMedia').fill('151'); await a(p, 'salvarAtvFim').click(); await pausa(p); await conferir(p, 'cardio-resumo', { inteira: true }); const x = (await dados(p)).atividades.find((y) => y.distancia === 4200); assert.equal(x.fcMedia, 151); await a(p, 'fecharResumo').last().click(); semErro(p);
});
teste('cardio', 'anotar, validar, editar, excluir, filtrar e recordes', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#cardio' }), n0 = (await dados(p)).atividades.length; await a(p, 'atvNova').first().click(); await a(p, 'salvarAtvForm').click(); await ver(p, 'Escreva assim'); await conferir(p, 'cardio-form', { inteira: true });
  for (const t of ['esteira', 'caminhada', 'bicicleta', 'trilha', 'escada', 'natacao', 'eliptico', 'outra']) await a(p, 'atvTipo', t).click(); await a(p, 'salvarAtvForm').click(); await ver(p, 'Dê um nome'); await campo(p, 'atv.nome').fill('Futebol'); await campo(p, 'atv.duracao').fill('1h05'); await campo(p, 'atv.calorias').fill('500'); await a(p, 'salvarAtvForm').click(); await pausa(p, 200); const x = (await dados(p)).atividades.find((y) => y.nome === 'Futebol'); assert.deepEqual([x.duracao, x.calorias], [3900, 500]); assert.equal((await dados(p)).atividades.length, n0 + 1);
  await a(p, 'atvFiltro', 'bicicleta').click(); await pausa(p, 100); assert.equal(await a(p, 'abrirAtv').count(), 2); await a(p, 'atvFiltro', 'corrida').click(); for (const v of ['ritmo', 'duracao', 'distancia']) await a(p, 'espMedida', v).click(); await a(p, 'atvFiltro', '').click();
  await a(p, 'abrirAtv', x.id).click(); await conferir(p, 'atividade-outra'); await a(p, 'atvEditar').first().click(); await campo(p, 'atv.duracao').fill('50:00'); await a(p, 'salvarAtvForm').click(); await pausa(p, 200); await a(p, 'excluirAtv').click(); await pausa(p, 200); assert.equal((await dados(p)).atividades.length, n0); await desfazer(p); assert.equal((await dados(p)).atividades.find((y) => y.id === x.id).duracao, 3000); await p.locator('[data-a=abrirAtv]').nth(1).click(); await conferir(p, 'atividade', { inteira: true }); semErro(p);
});
teste('cardio', 'importar TCX e GPX, repetido não duplica, arquivo ruim explica, texto externo não vira HTML', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#cardio' }), n0 = (await dados(p)).atividades.length; const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="x"><trk><name>&lt;img src=x onerror=window.__ruim=1&gt;</name><type>running</type><trkseg>${Array.from({ length: 30 }, (_, i) => `<trkpt lat="${(-23.5 + i * 0.0009).toFixed(5)}" lon="-46.6"><ele>700</ele><time>2026-12-19T10:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
  await a(p, 'cardioVer', 'historico').click(); await a(p, 'folha', 'importarAtv').click(); await conferir(p, 'folha-importar-atv'); const inp = p.locator('input[data-i="arquivo.atividades"]'); await inp.setInputFiles([{ name: 'a.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) }, { name: 'ruim.fit', mimeType: 'application/octet-stream', buffer: Buffer.from('nada') }]); await ver(p, '1 atividade nova'); await ver(p, 'ruim.fit'); await conferir(p, 'folha-importar-fim'); await inp.setInputFiles({ name: 'a.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) }); await ver(p, 'já estava aqui'); assert.equal((await dados(p)).atividades.length, n0 + 1); await a(p, 'fecharFolha').first().click(); assert.equal(await p.evaluate(() => window.__ruim), undefined); semErro(p);
});
teste('cardio', 'descartar atividade em andamento pede confirmação', async () => { const p = await abrir({ local: await exemplo(), hash: '#cardio' }); await a(p, 'modalidade', 'natacao').click(); await a(p, 'atvInicio').click(); await a(p, 'comecarAtv').click(); await pausa(p); await conferir(p, 'cronometro-natacao'); await a(p, 'folha', 'atvOpcoes').click(); await a(p, 'folha', 'atvDescartar').click(); await conferir(p, 'folha-descartar-atv'); await a(p, 'descartarAtv').click(); await pausa(p, 200); await ver(p, 'Atividade descartada'); semErro(p); });

// ---------- garmin ----------
teste('garmin', 'artifact: ligar, dados, atividade de musculação, 7 e 30 dias; desligado não chama o conector', async () => {
  const p = await abrir({ local: await exemplo(), claude: claudeFalso(), hash: '#perfil/garmin' }); await pausa(p, 1200); assert.equal(await p.evaluate(() => window.__mcp.length), 0); await conferir(p, 'garmin-desligado'); await a(p, 'garminLigar').click(); await ver(p, 'Sincronizado'); assert.ok(await p.evaluate(() => window.__mcp.every((q) => /^\s*select/i.test(q)))); await conferir(p, 'garmin-hoje', { inteira: true }); await a(p, 'garPer', '7').click(); await conferir(p, 'garmin-7', { inteira: true }); await a(p, 'garPer', '30').click(); await conferir(p, 'garmin-30', { inteira: true });
  await a(p, 'garminAtv', 'g1').click(); await ver(p, 'Supino'); await conferir(p, 'garmin-musculacao', { inteira: true }); await a(p, 'voltar').click(); await a(p, 'garminAtv', 'g2').click(); await conferir(p, 'garmin-corrida'); await a(p, 'voltar').click(); const at = (await dados(p)).atividades; assert.ok(at.some((x) => x.nome === 'Corrida no parque')); assert.ok(!at.some((x) => x.nome === 'Força'));
  await a(p, 'folha', 'garminDesligar').click(); await a(p, 'garminDesligar').click(); await pausa(p, 200); const n = await p.evaluate(() => window.__mcp.length); await p.reload(); await p.waitForSelector('main'); await pausa(p, 1000); assert.equal(await p.evaluate(() => window.__mcp.length), 0); assert.ok(n > 0); semErro(p);
});
teste('garmin', 'sincronizar agora respeita a espera de 5 minutos', async () => {
  const p = await abrir({ local: await exemplo({ garmin: true }), claude: claudeFalso({ pedido: { pedido: false, espera: 180 } }), hash: '#perfil/garmin' }); await ver(p, 'Sincronizado'); await pausa(p, 600); await a(p, 'garminSinc').click(); await ver(p, 'um a cada 5 minutos'); assert.ok(await a(p, 'garminSinc').isDisabled()); assert.match(await a(p, 'garminSinc').innerText(), /[23]:\d\d/); await conferir(p, 'garmin-espera'); await p.clock.runFor(185000); await pausa(p, 1200); assert.ok(!await a(p, 'garminSinc').isDisabled()); semErro(p);
});
teste('garmin', 'erros do conector e do serviço viram frase; vazio e campos null não quebram', async () => {
  const p = await abrir({ local: await exemplo(), claude: claudeFalso({ modo: 'needs_reauth' }), hash: '#perfil/garmin' }); await a(p, 'garminLigar').click(); await ver(p, 'Conecte de novo'); await conferir(p, 'garmin-erro'); await p.evaluate(() => { window.__modo = null; }); semErro(p); await p.context().close();
  const q = await abrir({ local: await exemplo(), claude: claudeFalso({ painel: painel(AGORA, { erro: 'sem_chave', vazio: true }) }), hash: '#perfil/garmin' }); await a(q, 'garminLigar').click(); await ver(q, 'Falta colar a chave'); await conferir(q, 'garmin-sem-chave'); await a(q, 'abrirPag', 'garminChave').first().click(); await ver(q, 'GARMIN_API_KEY'); semErro(q); await q.context().close();
  const pa = painel(AGORA, { partes: { hrv: 'garmin_404' } }); pa.dias = pa.dias.slice(0, 1).map((d) => ({ ...Object.fromEntries(Object.keys(d).map((k) => [k, null])), dia: d.dia, passos: 320 })); const r = await abrir({ local: await exemplo(), claude: claudeFalso({ painel: pa }), hash: '#perfil/garmin' }); await a(r, 'garminLigar').click(); await ver(r, '320'); await conferir(r, 'garmin-parcial', { inteira: true }); await a(r, 'garPer', '7').click(); await conferir(r, 'garmin-parcial-7'); semErro(r);
});
teste('garmin', 'ligado na versão antiga continua ligado e busca sozinho', async () => { const p = await abrir({ local: [...await exemplo(), ['treino:garmin-auto', JSON.stringify({ ligado: true, em: 0, sucesso: null, erro: null })]], claude: claudeFalso() }); await p.waitForFunction(() => window.__mcp.length > 0); await ver(p, 'Garmin'); semErro(p); });

// ---------- conta ----------
const nuvemFalsa = (o = {}) => { const docs = new Map(o.docs), r = { docs, pedidos: [], fora: false }; r.responder = async (u, q) => { r.pedidos.push(`${q.method()} ${u.pathname}`); if (r.fora) return null; const corpo = q.postData() ? JSON.parse(q.postData()) : null; if (q.method() === 'OPTIONS') return {}; if (/token$/.test(u.pathname)) return corpo.password === 'certa' || corpo.refresh_token ? { corpo: { access_token: 't', refresh_token: 'r', expires_in: 9e6, user: { id: 'u1', email: 'eu@exemplo.com' } } } : { status: 400, corpo: { error_code: 'invalid_credentials' } }; if (/logout$/.test(u.pathname)) return { status: 204 }; if (/rpc\/treino_pedir_garmin/.test(u.pathname)) return { corpo: o.pedido ?? { pedido: true } }; if (/rpc\//.test(u.pathname)) return { corpo: painel() }; if (/treino_docs/.test(u.pathname)) { if (q.method() === 'POST') { for (const x of corpo) docs.set(x.id, x.doc); return { status: 201 }; } const gt = u.searchParams.get('id'); const l = [...docs].map(([id, doc]) => ({ id, doc })).sort((x, y) => (x.id < y.id ? -1 : 1)); if (gt?.startsWith('eq.')) return { corpo: l.filter((x) => x.id === gt.slice(3)) }; return { corpo: gt ? l.filter((x) => x.id > gt.slice(3)) : l }; } return { status: 404, corpo: {} }; }; return r; };
teste('conta', 'primeira vez: login na abertura, senha errada, entrar, sincronizar e sair', async () => {
  const n = nuvemFalsa(), p = await abrir({ nuvem: n.responder, local: [] }); await p.locator('.login').waitFor(); await conferir(p, 'login'); await campo(p, 'login.email').fill('eu@exemplo.com'); await campo(p, 'login.senha').fill('errada'); await campo(p, 'login.senha').press('Enter'); await ver(p, 'incorretos'); await conferir(p, 'login-erro'); await campo(p, 'login.senha').fill('certa'); await p.locator('button[type=submit]').click(); await p.locator('.barra').waitFor();
  assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('certa')); await aba(p, 'perfil'); await a(p, 'abrirPag', 'ajustes').first().click(); await campo(p, 'aj.nome').fill('Nuvem'); await campo(p, 'aj.nome').press('Enter'); for (let i = 0; i < 50 && ![...n.docs.values()].some((d) => JSON.stringify(d).includes('Nuvem')); i++) await p.waitForTimeout(100); assert.ok([...n.docs.values()].some((d) => JSON.stringify(d).includes('Nuvem')));
  await a(p, 'voltar').click(); await a(p, 'abrirPag', 'conta').click(); await ver(p, 'eu@exemplo.com'); await conferir(p, 'conta-ligada'); await a(p, 'abrirPag', 'garmin').count(); await a(p, 'folha', 'sair').click(); await conferir(p, 'folha-sair'); await a(p, 'sairConta').click(); await ver(p, 'Você saiu'); assert.equal(await p.evaluate(async () => (await import('./estado.js')).E.ajustes.nome), 'Nuvem'); semErro(p);
});
teste('conta', 'dados da nuvem chegam a um aparelho novo e o Garmin vem pela nuvem', async () => {
  const base = new Map(await exemplo()), docs = [...base].filter(([k]) => k.startsWith('treino:v1:d:')).map(([k, v]) => { const d = JSON.parse(v); return [k.slice('treino:v1:d:'.length), d]; });
  const n = nuvemFalsa({ docs }), p = await abrir({ nuvem: n.responder, local: [] }); await campo(p, 'login.email').fill('eu@exemplo.com'); await campo(p, 'login.senha').fill('certa'); await p.locator('button[type=submit]').click(); await ver(p, 'Vitor'); await aba(p, 'perfil'); await a(p, 'abrirPag', 'garmin').click(); await a(p, 'garminLigar').click(); await ver(p, 'Sincronizado'); await ver(p, 'Passos'); await a(p, 'garminSinc').click(); await p.clock.runFor(60000); await pausa(p, 500); semErro(p);
});
teste('conta', 'sem conta: usa neste aparelho, avisa e não insiste', async () => { const p = await abrir({ local: [] }); await a(p, 'semConta').click(); await p.locator('.heroi').waitFor(); await p.reload(); await p.locator('.heroi').waitFor(); await p.evaluate(() => { location.hash = '#perfil/conta'; }); await ver(p, 'cada aparelho guarda só'); await campo(p, 'login.email').fill('eu@exemplo.com'); await campo(p, 'login.senha').fill('x'); await p.locator('button[type=submit]').click(); await ver(p, 'Sem conexão'); await conferir(p, 'conta-sem'); semErro(p); });

// ---------- dados antigos e backup ----------
teste('antigos', 'amostra real da v1 abre com treino em andamento e nada se perde', async () => {
  const am = JSON.parse(fs.readFileSync(path.join(__dirname, 'amostra-v1.json'), 'utf8')), p = await abrir({ local: am.local, relogio: null }); await p.waitForSelector('main'); await conferir(p, 'antigo-inicio', { inteira: true }); const d = await dados(p); assert.equal(d.sessoes.filter((s) => s.fim).length, am.estado.sessoes.length); await a(p, 'abrirSessao').first().click(); await pausa(p); await conferir(p, 'antigo-sessao'); if (await a(p, 'concluir').count()) { await a(p, 'concluir').click(); await pausa(p); } await a(p, 'sairSessao').click(); for (const v of ['treinos', 'evolucao', 'cardio', 'perfil']) { await aba(p, v); await conferir(p, 'antigo-' + v, { inteira: true }); } semErro(p);
});
// Precisa da cópia do app antigo em ../final, que não fica no repositório.
if (fs.existsSync(path.join(__dirname, '..', 'final'))) teste('antigos', 'treino, descanso e corrida abertos na versão no ar continuam no PULSE', async () => {
  const p = await abrir({ pasta: '/velho/', relogio: AGORA }), ctx = p.context(); await pausa(p, 600); await p.locator('[data-a=comecar]').first().click(); await pausa(p, 900); const dig = p.locator('[data-a=teclado]').first(); await dig.click(); for (const c of '40') await p.locator(`.tecla[data-v="${c}"]`).click(); await p.locator('[data-a=usarTeclado]').click(); await pausa(p, 900); await p.locator('[data-a=concluir]').click(); await pausa(p, 900); const nome = await p.evaluate(() => JSON.parse(localStorage.getItem('treino:ui')).s.exId);
  const q = await abrir({ contexto: ctx, relogio: AGORA + 20000 }); await q.waitForSelector('.sessao'); await q.locator('.descansando').waitFor(); assert.equal(await q.evaluate(async () => (await import('./estado.js')).ui.s.exId), nome); await a(q, 'folha', 'descanso').click(); await a(q, 'pularDescanso').click(); await pausa(q); await a(q, 'concluir').click(); await pausa(q); assert.equal((await dados(q)).sessoes[0].series.length, 2); semErro(q);
  for (const ab of ['hoje', 'treinos', 'evolucao', 'ajustes', 'lixo']) { await q.evaluate((x) => { localStorage.setItem('treino:ui', JSON.stringify({ aba: x, em: 9e15, folha: { tipo: 'naoexiste' }, historico: true, sessaoAberta: 'x', pag: 5, s: null })); window.addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true); }, ab); await q.evaluate((x) => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== 'treino:ui') f.call(this, k, v); }; void x; }); await q.reload(); await q.waitForSelector('main'); } semErro(q);
});
teste('antigos', 'corrida em andamento salva pela versão antiga reabre contando', async () => { const D = await import('./dados.js'), m = A.memoria(), l = D.criarLoja({ local: m, agora: () => AGORA - 600000 }); l.comecarAtividade({ tipo: 'corrida', meta: null }); const p = await abrir({ local: [...m.tudo(), ['treino:ui', JSON.stringify({ aba: 'treinos', em: AGORA - 1000, atvAberta: true, atv: {} })]] }); await p.locator('.cronometro').waitFor(); assert.match(await p.locator('.cronometro').innerText(), /^10:0\d/); semErro(p); });
teste('antigos', 'backup: exportar JSON e CSV, importar por arquivo e texto, erro claro, artifact usa downloads', async () => {
  const p = await abrir({ local: await exemplo(), hash: '#perfil/backup' }), baixa = async (v) => { const [d] = await Promise.all([p.waitForEvent('download'), a(p, 'baixar', v).click()]); await pausa(p, 200); return fs.readFileSync(await d.path(), 'utf8'); }; const j = await baixa('json'); assert.equal(JSON.parse(j).versao, 1); for (const v of ['series', 'atividades', 'medidas']) assert.ok((await baixa(v)).split('\n').length > 3, v); await a(p, 'folhaTexto').click(); await conferir(p, 'folha-texto'); await a(p, 'fecharFolha').first().click();
  const c = await p.evaluate(async () => { const e = (await import('./estado.js')).E; return [e.sessoes.length, e.atividades.length, e.medidas.length]; }); await p.context().close(); const q = await abrir({ local: [['treino:ui', JSON.stringify({ semConta: true, em: 1 })]], hash: '#perfil/backup' }); if (await a(q, 'semConta').count()) { await a(q, 'semConta').click(); await q.evaluate(() => { location.hash = '#perfil/backup'; }); } await a(q, 'folha', 'importar').click(); await campo(q, 'folha.texto').fill('{"nada"'); await a(q, 'importar').click(); await pausa(q, 200); await conferir(q, 'folha-importar-erro'); assert.ok(await q.locator('.folha .erro, .folha [role=alert]').count()); await campo(q, 'folha.texto').evaluate((e, t) => { e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, j); // colar de verdade: preencher pelo teclado simulado leva minutos await a(q, 'importar').click(); await ver(q, 'Importado'); assert.deepEqual(await q.evaluate(async () => { const e = (await import('./estado.js')).E; return [e.sessoes.length, e.atividades.length, e.medidas.length]; }), c); semErro(q); await q.context().close();
  const r = await abrir({ local: await exemplo(), claude: claudeFalso(), hash: '#perfil/backup' }); await pausa(r, 400); await a(r, 'baixar', 'json').click(); await r.waitForFunction(() => window.__baixados.length > 0); assert.equal(await r.evaluate(() => navigator.serviceWorker?.controller ?? null), null); semErro(r);
});
teste('antigos', 'artifact sem banco (use devolve null) funciona e salva no aparelho', async () => { const p = await abrir({ local: await exemplo(), claude: claudeFalso({ semDb: true }) }); await p.locator('.heroi').waitFor(); await pausa(p, 500); await aba(p, 'perfil'); await ver(p, 'neste aparelho'); assert.equal(await a(p, 'abrirPag', 'conta').count(), 0); semErro(p); });

// ---------- offline ----------
teste('offline', 'abre sem internet, inclusive em subcaminho, e a versão nova só entra ao toque', async () => {
  const p = await abrir({ local: await exemplo(), sw: true, relogio: null }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 }); const ctx = p.context();
  const lista = await p.evaluate(async () => { const c = (await caches.keys()).find((k) => /^pulse-(?!fontes)/.test(k)); return (await (await caches.open(c)).keys()).map((r) => r.url); }); assert.ok(lista.some((u) => u.endsWith('/mapa.js')) && lista.some((u) => u.includes('/figuras/')) && lista.some((u) => u.endsWith('/zip.js')) && lista.some((u) => u.includes('/img/'))); assert.ok(!lista.some((u) => /supabase/.test(u)));
  await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.heroi'); await a(p, 'comecar').first().click(); await pausa(p); await a(p, 'concluir').click(); await pausa(p); await p.reload(); await p.waitForSelector('.descansando'); await p.locator('.figura').first().waitFor(); await a(p, 'sairSessao').click(); await aba(p, 'evolucao'); await a(p, 'evoVer', 'musculos').click(); await p.locator('.mapa').first().waitFor(); await ctx.setOffline(false);
  const sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8'); A.troca['sw.js'] = sw.replace(/VERSAO = '[^']*'/, "VERSAO = 'nova'"); try { await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); await ver(p, 'versão nova'); await conferir(p, 'versao-nova'); await p.evaluate(() => { window.__mesma = 1; }); await pausa(p, 500); assert.equal(await p.evaluate(() => window.__mesma), 1); await Promise.all([p.waitForEvent('load'), a(p, 'atualizarApp').click()]); await p.waitForSelector('main'); assert.equal(await p.evaluate(() => window.__mesma), undefined); assert.deepEqual(await p.evaluate(async () => (await caches.keys()).filter((k) => k !== 'pulse-fontes')), ['pulse-nova']); } finally { delete A.troca['sw.js']; }
  semErro(p);
});
teste('offline', 'a lista do service worker está em dia e o manifesto aponta para arquivos que existem', async () => { require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'sw-lista.mjs'), '--conferir']); const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.webmanifest'), 'utf8')); for (const i of m.icons) assert.ok(fs.existsSync(path.join(__dirname, i.src)), i.src); assert.ok(!/src="\/|href="\//.test(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'))); });

// ---------- todas as telas, em cada tamanho ----------
const TELAS = { inicio: '#inicio', treinos: '#treinos', evolucao: '#evolucao', cardio: '#cardio', perfil: '#perfil', garmin: '#perfil/garmin', garminChave: '#perfil/garminChave', corpo: '#perfil/corpo', biblioteca: '#perfil/biblioteca', ajustes: '#perfil/ajustes', backup: '#perfil/backup', conta: '#perfil/conta' };
for (const [grupo, w, h, tema, vazio] of [['telas', 390, 844, 'claro'], ['telas', 390, 844, 'escuro'], ['telas', 390, 844, 'claro', true], ['telas2', 360, 640, 'claro'], ['telas2', 360, 640, 'escuro', true], ['telas2', 1280, 800, 'claro'], ['telas2', 1280, 800, 'escuro']]) {
  teste(grupo, `telas ${w}x${h} ${tema}${vazio ? ' sem dados' : ''}`, async () => {
    const p = await abrir({ w, h, local: vazio ? [['treino:ui', JSON.stringify({ semConta: true, em: 1 })]] : await exemplo({ garmin: true, ajustes: { tema } }), tema: tema === 'escuro' ? 'dark' : 'light' }); if (await a(p, 'semConta').count()) await a(p, 'semConta').click(); if (vazio && tema === 'escuro') { await p.evaluate(async () => (await import('./estado.js')).loja.salvarAjustes({ tema: 'sistema' })); }
    for (const [k, hash] of Object.entries(TELAS)) { await p.evaluate((x) => { location.hash = x; }, hash); await pausa(p, 100); await conferir(p, `${vazio ? 'vazio-' : ''}${k}-${w}x${h}-${tema}`, { inteira: true }); for (const [acao, v] of { evolucao: [['evoVer', 'musculos'], ['evoVer', 'exercicios']], cardio: [['cardioVer', 'historico']] }[k] ?? []) { await a(p, acao, v).click(); await pausa(p, 100); await conferir(p, `${vazio ? 'vazio-' : ''}${k}-${v}-${w}x${h}-${tema}`, { inteira: true }); } }
    if (!vazio) { await aba(p, 'inicio'); await a(p, 'comecar').first().click(); await pausa(p); await conferir(p, `sessao-${w}x${h}-${tema}`); await a(p, 'concluir').click(); await pausa(p); await conferir(p, `descanso-${w}x${h}-${tema}`); await a(p, 'folha', 'opcoes').click(); await conferir(p, `opcoes-${w}x${h}-${tema}`); } semErro(p);
  });
}

(async () => {
  const so = process.env.SO?.split(','), n = process.env.N, l = casos.filter((c) => (!so || so.includes(c.grupo)) && (!n || c.nome.includes(n))), ini = Date.now(); let ok = 0; const ruins = [];
  await A.ligar();
  const fila = [...l], um = async () => { for (let c; (c = fila.shift());) { const t = Date.now(); let tempo; try { await Promise.race([c.fn(), new Promise((_, no) => { tempo = setTimeout(() => no(new Error('passou de 100 s')), 100000); })]); ok++; console.log(`ok   ${c.nome} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { ruins.push(c.nome); console.log(`FALHA ${c.nome}\n     ${String(e.stack ?? e).split('\n').filter((x) => !/node_modules|node:internal/.test(x)).slice(0, 14).join('\n     ').slice(0, 1600)}`); } clearTimeout(tempo); } };
  await Promise.all([um(), um(), um(), um()]);
  await A.desligar();
  const v = [...new Set(A.visual)]; if (v.length) console.log(`\n${v.length} problemas visuais:\n${v.slice(0, 60).join('\n')}`);
  console.log(`\n${ok} de ${l.length} passaram, ${v.length} problemas visuais, ${((Date.now() - ini) / 1000).toFixed(0)} s`); process.exit(ruins.length || v.length ? 1 : 0);
})();

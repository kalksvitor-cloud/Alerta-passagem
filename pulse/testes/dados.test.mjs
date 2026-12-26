import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from './dados.js';
const { criarLoja, adaptadorClaudeDb } = D;

const T0 = new Date(2026, 5, 10, 18, 0).getTime();
const A = 'hipertrofia-A', B = 'hipertrofia-B', C = 'hipertrofia-C';
function relogio(t = T0) { const f = () => (f.t += 1000); f.t = t; return f; }
function memoria() {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, setItem(k, v) { if (this.falha) throw new Error('QuotaExceeded'); m.set(k, String(v)); } };
}
// Banco falso com as regras reais: paridade de segmentos, dados congelados, set substitui tudo.
function banco() {
  const dados = new Map(), voando = new Map();
  const snap = (p) => ({ id: p.split('/').pop(), exists: dados.has(p), data: () => Object.freeze(JSON.parse(dados.get(p))) });
  const b = {
    dados, falha: false, cache: false, sets: 0, simultaneas: 0, antes: null,
    doc(p) {
      assert.equal(p.split('/').length % 2, 0, p);
      return {
        async get() { if (b.falha) throw new Error('rede'); return snap(p); },
        async set(o) {
          const n = (voando.get(p) ?? 0) + 1; voando.set(p, n); b.simultaneas = Math.max(b.simultaneas, n);
          try { await b.antes?.(p, o); await null; if (b.falha) throw new Error('rede'); b.sets++; dados.set(p, JSON.stringify(o)); } finally { voando.set(p, voando.get(p) - 1); }
        },
      };
    },
    collection(p) {
      assert.equal(p.split('/').length % 2, 1, p);
      return { async get() {
        if (b.falha) throw new Error('rede');
        const ks = b.cache ? [] : [...dados.keys()].filter((k) => k.startsWith(p + '/') && k.split('/').length === p.split('/').length + 1);
        return { docs: ks.map(snap), metadata: { fromCache: b.cache } };
      } };
    },
  };
  return b;
}
const la = (b, id) => { const t = b.dados.get('data/users/u1/' + id); return t && JSON.parse(t); };
const remoto = (b) => adaptadorClaudeDb(b, 'u1');
const ficha = (id, letra = 'X') => ({ id, letra, nome: 'F' + id, dias: [], exercicios: [{ id: id + '1', nome: 'Supino ' + id, series: 3, reps: 10, carga: 40, descanso: 90, tipo: 'barra' }] });
const nova = (o = {}) => criarLoja({ local: memoria(), agora: relogio(), limiteMs: 200, esperaMs: 5, ...o });
const ids = (l) => l.estado().fichas.map((f) => f.id);
const treinar = (l, id, carga = 10) => { const s = l.comecar(id); l.concluirSerie(s.exercicios[0].id, { carga, reps: 10 }); return l.finalizar(); };
const ate = async (f) => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } assert.fail('tempo esgotado'); };

test('números com vírgula', () => {
  for (const [t, n] of [['77,5', 77.5], ['77.5', 77.5], [' 80 kg', 80], ['1.250,5', 1250.5], [',5', 0.5], ['1,25', 1.25], ['', null], ['abc', null], ['-5', null], ['1,2,3', null], [NaN, null], [null, null], ['1e3', null]]) assert.equal(D.normalizarNumero(t), n, String(t));
  assert.equal(D.fmtCarga(77.5), '77,5'); assert.equal(D.fmtCarga(0.1 + 0.2), '0,3'); assert.equal(D.fmtCarga(80), '80'); assert.equal(D.fmtCarga(null), '');
});

test('anilhas: exato, sem barra, abaixo da barra, sobra e ponto flutuante', () => {
  const a = [25, 20, 15, 10, 5, 2.5, 1.25];
  assert.deepEqual(D.anilhasPorLado(22.5, 20, a), { lado: [1.25], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(77.5, 20, a), { lado: [25, 2.5, 1.25], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(120, 0, a), { lado: [25, 25, 10], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(20, 20, a), { lado: [], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(null, 20, a), { lado: [], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(15, 20, a), { lado: [], sobra: -5 });
  assert.deepEqual(D.anilhasPorLado(23, 20, a), { lado: [1.25], sobra: 0.5 });
  assert.deepEqual(D.anilhasPorLado(80, 20, [20, 15]), { lado: [15, 15], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(20.6, 20, [0.1]), { lado: [0.1, 0.1, 0.1], sobra: 0 });
  assert.deepEqual(D.anilhasPorLado(60, 20, []), { lado: [], sobra: 40 });
});

test('descanso e volume', () => {
  assert.equal(D.descansoRestante(10000, 8500), 2); assert.equal(D.descansoRestante(1000, 9000), 0); assert.equal(D.descansoRestante(null, 1), 0);
  assert.equal(D.volume({ series: [{ carga: 1.1, reps: 3 }, { carga: 2.2, reps: 3 }] }), 9.9);
});

test('frequência com semana cruzando o ano', () => {
  const s = (d) => ({ inicio: d.getTime(), series: [{}] });
  const e = { sessoes: [s(new Date(2027, 0, 3, 23, 59)), s(new Date(2027, 0, 1)), s(new Date(2026, 11, 28)), s(new Date(2026, 11, 27, 23))] };
  const f = D.frequencia(e, 3, new Date(2027, 0, 2));
  assert.deepEqual(f.map((x) => x.total), [0, 1, 3]);
  assert.equal(f[2].inicioSemana, new Date(2026, 11, 28).getTime());
});

test('fichas iniciais: conteúdo do adendo, confirmar até salvar', () => {
  const l = nova(), e = l.estado();
  assert.deepEqual(e.fichas.map((f) => [f.letra, f.exercicios.length]), [['A', 7], ['B', 7], ['C', 6]]);
  const exs = e.fichas.flatMap((f) => f.exercicios);
  assert.ok(exs.every((x) => x.carga === null && x.series === 3 && x.reps === 12 && x.descanso === 90 && x.grupo === null));
  assert.equal(exs.filter((x) => x.tipo === 'anilhas').length, 3); assert.equal(exs.filter((x) => x.tipo === 'halter').length, 2);
  assert.ok(!('exemplo' in e)); assert.equal(e.sessoes.length, 0);
  l.salvarFicha(e.fichas[0]);
  assert.deepEqual(l.estado().fichas.map((f) => f.confirmar), [false, true, true]);
});

test('carga null: exige informar, depois lembra', () => {
  const l = nova(), ex = l.comecar(A).exercicios[0].id;
  assert.deepEqual(D.sugestaoSerie(l.estado(), ex, 0), { carga: null, reps: 12 });
  for (const carga of [null, undefined, '', 0, 'x', -1]) assert.throws(() => l.concluirSerie(ex, { carga, reps: 12 }), /carga/i);
  assert.equal(l.estado().ativa.series.length, 0);
  l.concluirSerie(ex, { carga: '32,5', reps: 12 });
  assert.equal(D.sugestaoSerie(l.estado(), ex, 1).carga, 32.5);
  l.finalizar(); assert.equal(D.sugestaoSerie(l.estado(), ex, 0).carga, 32.5);
  l.salvarFicha({ letra: 'D', nome: '', exercicios: [{ nome: 'Barra fixa', tipo: 'corpo' }] });
  const s = l.comecar(l.estado().fichas[3].id); assert.equal(D.sugestaoSerie(l.estado(), s.exercicios[0].id).carga, 0);
  assert.equal(l.concluirSerie(s.exercicios[0].id, { carga: 0, reps: 8 }).carga, 0);
});

test('rodízio A, B, C, A; ignora descartado e excluído; dias marcados têm preferência', () => {
  const l = nova(), sug = () => D.treinoSugerido(l.estado(), new Date(T0)).letra;
  assert.equal(sug(), 'A'); treinar(l, A); assert.equal(sug(), 'B');
  l.comecar(B); l.descartar(); assert.equal(sug(), 'B');
  treinar(l, C); assert.equal(sug(), 'A');
  treinar(l, A); l.excluirFicha(B); assert.equal(sug(), 'C');
  l.salvarFicha({ ...l.estado().fichas[0], dias: [new Date(T0).getDay()] }); assert.equal(sug(), 'C');
  assert.equal(D.treinoSugerido(l.estado(), new Date(T0 + 7 * 864e5)).letra, 'A');
  assert.equal(D.treinoSugerido({ fichas: [], sessoes: [] }), null);
});

test('combinados: alterna sem descanso e descansa após o último', () => {
  const l = nova(), e = (id, grupo, series = 2) => ({ id, nome: id, series, grupo, descanso: 60 });
  l.salvarFicha({ id: 'g', letra: 'G', exercicios: [e('a', 'g1'), e('b', 'g1', 1), e('c', null, 1), e('d', 'g1', 1)] });
  const s = l.comecar('g');
  assert.deepEqual(D.blocos(s.exercicios).map((b) => b.map((x) => x.id)), [['a', 'b'], ['c'], ['d']]);
  const faz = (id) => { l.concluirSerie(id, { carga: 5, reps: 5 }); return D.proximaSerie(l.estado().ativa, id); };
  assert.deepEqual(faz('a'), { exId: 'b', descansar: false, descanso: 0 });
  assert.deepEqual(faz('b'), { exId: 'a', descansar: true, descanso: 60 });
  assert.deepEqual(faz('a'), { exId: 'c', descansar: true, descanso: 60 });
  assert.equal(faz('d').exId, 'c');
  assert.deepEqual(faz('c'), { exId: null, descansar: false, descanso: 0 });
});

test('passoPorTipo aceita mudança parcial', () => {
  const local = memoria(), l = criarLoja({ local }); l.salvarAjustes({ passoPorTipo: { maquina: 2.5 } });
  assert.deepEqual(criarLoja({ local }).estado().ajustes.passoPorTipo, { barra: 2.5, anilhas: 5, maquina: 2.5, halter: 1, corpo: 1 });
  assert.ok(!('passo' in l.estado().ajustes)); assert.throws(() => l.salvarAjustes({ passoPorTipo: { barra: 0 } }));
});

test('reabrir com sessão ativa mantém cada série, sem depender de iniciar()', () => {
  const local = memoria(), agora = relogio(), l = criarLoja({ local, agora });
  const s = l.comecar(A); l.concluirSerie(s.exercicios[0].id, { carga: '42,5', reps: 10 });
  const at = criarLoja({ local, agora }).estado().ativa;
  assert.equal(at.id, s.id); assert.equal(at.series[0].carga, 42.5);
  assert.deepEqual(Object.keys(at.series[0]).sort(), ['carga', 'em', 'exId', 'id', 'nome', 'reps']);
});

test('localStorage ausente, lançando e corrompido', () => {
  const lanca = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  for (const local of [null, lanca]) { const l = criarLoja({ local }); treinar(l, A); assert.equal(l.estado().sessoes[0].series.length, 1); assert.equal(l.estado().sync, 'erro'); }
  const local = memoria(), l = criarLoja({ local, agora: relogio() });
  l.salvarFicha(ficha('x')); l.salvarFicha(ficha('y'));
  local.m.set('treino:v1:d:ficha-x', '{quebrado'); local.m.set('treino:v1:indice', '???');
  const l2 = criarLoja({ local });
  assert.ok(ids(l2).includes('y') && !ids(l2).includes('x'));
  assert.equal(local.m.get('treino:v1:danificado:ficha-x'), '{quebrado');
});

test('localStorage cheio: volta a gravar tudo quando puder', () => {
  const local = memoria(), l = criarLoja({ local, agora: relogio() }), s = l.comecar(A);
  local.falha = true; l.concluirSerie(s.exercicios[0].id, { carga: 40, reps: 10 }); assert.equal(l.estado().sync, 'erro');
  local.falha = false; l.salvarAjustes({ som: false }); assert.equal(l.estado().sync, 'local');
  assert.equal(criarLoja({ local }).estado().ativa.series.length, 1);
});

test('duas abas no mesmo aparelho não se sobrescrevem', () => {
  const local = memoria(), agora = relogio(), a = criarLoja({ local, agora });
  a.salvarFicha(ficha('x')); a.comecar('x');
  const b = criarLoja({ local, agora });
  a.concluirSerie('x1', { carga: 1, reps: 1 }); b.concluirSerie('x1', { carga: 2, reps: 2 }); a.salvarFicha(ficha('z')); b.salvarFicha(ficha('w'));
  const l = criarLoja({ local });
  assert.deepEqual(l.estado().ativa.series.map((s) => s.carga), [1, 2]);
  assert.ok(ids(l).includes('z') && ids(l).includes('w'));
});

test('sessão: editar, remover, trocar, finalizar com recorde, validação', () => {
  const l = nova(); l.salvarFicha(ficha('x'));
  assert.deepEqual(treinar(l, 'x', 40).recordes, []);
  assert.deepEqual(D.sugestaoSerie(l.estado(), 'x1', 0), { carga: 40, reps: 10 });
  l.comecar('x'); assert.throws(() => l.comecar(A), /andamento/); assert.equal(l.comecar('x').id, l.estado().ativa.id);
  const s = l.concluirSerie('x1', { carga: 45, reps: 8 }), r = l.concluirSerie('x1', { carga: 99, reps: 1 });
  l.removerSerie(r.id); l.editarSerie(s.id, { carga: 46.25 });
  assert.deepEqual(D.sugestaoSerie(l.estado(), 'x1', 1), { carga: 46.25, reps: 10 });
  for (const m of [{ carga: 1, reps: 1.5 }, { carga: 1, reps: 0 }]) assert.throws(() => l.concluirSerie('x1', m), /número/);
  const n = l.trocarExercicio('x1', { nome: 'Crossover', tipo: 'maquina' });
  assert.deepEqual(l.estado().ativa.exercicios.map((e) => [e.nome, e.series]), [['Supino x', 1], ['Crossover', 2]]);
  assert.equal(D.ultimaVez(l.estado(), n.id), null);
  const fim = l.finalizar();
  assert.equal(fim.volume, 370); assert.equal(fim.recordes[0].carga, 46.25); assert.equal(fim.recordes[0].anterior.carga, 40);
  assert.deepEqual(D.evolucao(l.estado(), 'x1').map((p) => p.carga), [40, 46.25]);
  assert.equal(D.recordes(l.estado()).length, 1);
  l.comecar('x'); assert.equal(l.finalizar().descartada, true); assert.equal(l.estado().sessoes.length, 2);
  l.excluirSessao(l.estado().sessoes[0].id); assert.equal(l.estado().sessoes.length, 1);
});

test('fichas: reordenar persiste; excluir todas não traz as iniciais de volta', () => {
  const local = memoria(), l = criarLoja({ local, agora: relogio() });
  l.reordenarFichas([C, A, B]); assert.deepEqual(ids(criarLoja({ local })), [C, A, B]);
  [A, B, C].forEach((i) => l.excluirFicha(i)); assert.deepEqual(ids(criarLoja({ local })), []);
});

test('importar: inválido não altera nada; exportar e reimportar preserva', () => {
  const local = memoria(), l = criarLoja({ local, agora: relogio() });
  l.salvarFicha(ficha('x')); treinar(l, 'x', 40); l.excluirFicha(C);
  const antes = JSON.stringify([...local.m]), bk = l.exportar(), bom = JSON.parse(bk);
  const ruim = (f) => { const c = structuredClone(bom); f(c); return JSON.stringify(c); };
  for (const t of ['', '{', '[]', '{"app":"outro"}', ruim((c) => { c.versao = 9; }), ruim((c) => { c.fichas.push({ id: 'n' }); }), ruim((c) => { c.sessoes[0].series[0].reps = 'x'; }),
    ruim((c) => { c.sessoes.push(c.sessoes[0]); }), ruim((c) => { c.meta['ficha-x'].at = 'x'; }), ruim((c) => { c.fichas[0].id = 'a/b'; }), ruim((c) => { c.ajustes = { barra: 'x' }; })]) assert.throws(() => l.importar(t), Error, t.slice(0, 30));
  assert.equal(JSON.stringify([...local.m]), antes);
  const outro = nova(); outro.importar(bk);
  assert.deepEqual(outro.estado().sessoes, l.estado().sessoes); assert.deepEqual(outro.estado().fichas, l.estado().fichas);
  l.excluirSessao(bom.sessoes[0].id); l.salvarFicha({ ...ficha('x'), nome: 'Mais nova' }); l.importar(bk);
  assert.equal(l.estado().sessoes.length, 1); assert.equal(l.estado().fichas.find((f) => f.id === 'x').nome, 'Mais nova');
});

test('importar com treino em andamento não o substitui', () => {
  const a = nova(); a.salvarFicha(ficha('x')); a.comecar('x'); a.concluirSerie('x1', { carga: 10, reps: 5 });
  const b = nova(), s = b.comecar(A); b.importar(a.exportar());
  assert.equal(b.estado().ativa.id, s.id); assert.equal(b.estado().sessoes[0].series.length, 1);
});

test('iniciais só vão ao remoto após edição ou início de treino', async () => {
  const b = banco(), l = nova(); await l.conectar(remoto(b));
  assert.equal(b.dados.size, 0); assert.equal(l.estado().sync, 'salvo');
  l.comecar(A); await l.sincronizar(); assert.equal(b.dados.size, 4);
});

test('iniciais intocadas nunca sobrescrevem o remoto', async () => {
  const b = banco(), a = nova(); a.salvarFicha({ ...a.estado().fichas[0], nome: 'Minha A' }); a.excluirFicha(C); await a.conectar(remoto(b));
  const antes = [la(b, 'ficha-' + A), la(b, 'ficha-' + C)];
  const c = nova({ agora: relogio(T0 + 9e8) }); treinar(c, B, 30); await c.conectar(remoto(b));
  assert.deepEqual(c.estado().fichas.map((f) => f.nome), ['Minha A', 'Peito, ombros e tríceps']);
  assert.deepEqual([la(b, 'ficha-' + A), la(b, 'ficha-' + C)], antes); assert.equal(c.estado().sessoes.length, 1);
});

test('editar, excluir ou reordenar a inicial antes de conectar não destrói a versão do remoto', async () => {
  const b = banco(), a = nova(); for (const f of a.estado().fichas) a.salvarFicha({ ...f, nome: 'Real ' + f.letra }); a.reordenarFichas([B, C, A]); await a.conectar(remoto(b));
  const local = memoria(), c = criarLoja({ local, agora: relogio(T0 + 9e8) });
  c.salvarFicha({ ...c.estado().fichas[0], nome: 'Às cegas' }); c.excluirFicha(B); c.reordenarFichas([C, A]);
  const d = criarLoja({ local, agora: relogio(T0 + 10e8) }); await d.conectar(remoto(b)); await a.sincronizar();
  for (const l of [d, a]) assert.deepEqual(l.estado().fichas.map((f) => f.nome), ['Real B', 'Real C', 'Real A', 'Às cegas (cópia)']);
  assert.equal(d.estado().sync, 'salvo');
  d.salvarFicha({ ...d.estado().fichas[0], nome: 'Editada depois' }); await d.sincronizar(); assert.equal(la(b, 'ficha-' + B).dado.nome, 'Editada depois');
});

test('remoto só com outras fichas: iniciais saem de cena; envio parcial é completado', async () => {
  const b = banco(), a = nova(); a.salvarFicha(ficha('real')); await a.conectar(remoto(b));
  for (const k of [A, B, C]) b.dados.delete('data/users/u1/ficha-' + k);
  const c = nova(); treinar(c, A); await c.conectar(remoto(b)); assert.deepEqual(ids(c), ['real']); assert.equal(c.estado().sessoes.length, 1);
  const b2 = banco(), d = nova(); d.comecar(A); await d.conectar(remoto(b2)); b2.dados.delete('data/users/u1/ficha-' + B);
  const e = nova(); await e.conectar(remoto(b2)); assert.deepEqual(ids(e), [A, B, C]);
});

test('fromCache vazio não conclui nada nem envia', async () => {
  const b = banco(), a = nova(); a.salvarFicha(ficha('real')); await a.conectar(remoto(b)); const n = b.sets;
  b.cache = true;
  const c = nova(); c.comecar(A); await c.conectar(remoto(b));
  assert.equal(c.estado().sync, 'erro'); assert.equal(b.sets, n);
  b.cache = false; await ate(() => c.estado().sync === 'salvo'); assert.ok(ids(c).includes('real'));
});

test('dois aparelhos: une séries da mesma sessão, respeita remoções e exclusões', async () => {
  const b = banco(), r = remoto(b), a = nova(), c = nova({ agora: relogio(T0 + 500) });
  a.salvarFicha(ficha('x')); a.comecar('x'); const s1 = a.concluirSerie('x1', { carga: 1, reps: 1 });
  await a.conectar(r); await c.conectar(r);
  a.concluirSerie('x1', { carga: 2, reps: 1 }); c.removerSerie(s1.id); c.concluirSerie('x1', { carga: 3, reps: 1 });
  for (const l of [a, c, a, c]) await l.sincronizar();
  for (const l of [a, c]) assert.deepEqual(l.estado().ativa.series.map((s) => s.carga).sort(), [2, 3]);
  a.excluirFicha('x'); a.finalizar(); await a.sincronizar(); const id = a.estado().sessoes[0].id;
  await c.sincronizar(); assert.ok(!ids(c).includes('x')); assert.equal(c.estado().ativa, null);
  c.excluirSessao(id); await c.sincronizar(); await a.sincronizar(); await c.sincronizar();
  assert.equal(a.estado().sessoes.length, 0); assert.equal(c.estado().sessoes.length, 0);
});

test('ajustes mesclam por campo', async () => {
  const b = banco(), a = nova(), c = nova({ agora: relogio(T0 + 9e6) });
  a.salvarAjustes({ barra: 15 }); await a.conectar(remoto(b)); c.salvarAjustes({ som: false }); await c.conectar(remoto(b)); await a.sincronizar();
  for (const l of [a, c]) { assert.equal(l.estado().ajustes.barra, 15); assert.equal(l.estado().ajustes.som, false); }
});

test('remoto falhando: mantém pendente e tenta sozinho', async () => {
  const b = banco(), l = nova(); b.falha = true; await l.conectar(remoto(b));
  const s = l.comecar(A); l.concluirSerie(s.exercicios[0].id, { carga: 40, reps: 10 });
  await ate(() => l.estado().sync === 'erro'); assert.equal(b.dados.size, 0);
  b.falha = false; await ate(() => l.estado().sync === 'salvo'); assert.equal(la(b, 'sessao-' + s.id).dado.series.length, 1);
});

test('mudança durante a sincronização é enviada; uma escrita por vez; nada sem mudança', async () => {
  const b = banco(), l = nova(), s = l.comecar(A); let n = 0;
  b.antes = async (p) => { if (p.includes('sessao') && n < 5) { n++; l.concluirSerie(s.exercicios[0].id, { carga: n, reps: 1 }); await new Promise((r) => setTimeout(r, 2)); } };
  await l.conectar(remoto(b));
  assert.equal(l.estado().sync, 'salvo'); assert.equal(b.simultaneas, 1); assert.equal(la(b, 'sessao-' + s.id).dado.series.length, 5);
  const antes = b.sets; await l.sincronizar(); assert.equal(b.sets, antes);
});

test('gravação sem resposta não dispara outra no mesmo documento, nem ao reconectar', async () => {
  const b = banco(), l = nova({ limiteMs: 15 }), s = l.comecar(A); let soltar, preso = true;
  b.antes = (p) => (p.includes('sessao') && preso ? (preso = false, new Promise((r) => { soltar = r; })) : null);
  await l.conectar(remoto(b)); assert.equal(l.estado().sync, 'erro');
  l.concluirSerie(s.exercicios[0].id, { carga: 7, reps: 1 }); await l.conectar(remoto(b)); assert.equal(b.simultaneas, 1);
  soltar(); await ate(() => l.estado().sync === 'salvo'); assert.equal(b.simultaneas, 1);
  assert.equal(la(b, 'sessao-' + s.id).dado.series.length, 1);
});

test('conectar de novo no meio de uma sincronização não trava', async () => {
  const b = banco(), l = nova(); l.comecar(A); const p = l.conectar(remoto(b)); await l.conectar(remoto(b)); await p;
  assert.equal(l.estado().sync, 'salvo'); assert.equal(b.dados.size, 4);
});

test('assinar avisa depois de gravar; ouvinte com erro não atrapalha', (t) => {
  t.mock.method(console, 'error', () => {});
  const local = memoria(), l = criarLoja({ local }); let ok = 0;
  l.assinar(() => { throw new Error('tela'); });
  const parar = l.assinar(() => { if (local.m.has('treino:v1:d:ajustes')) ok++; });
  l.salvarAjustes({ barra: 10 }); parar(); l.salvarAjustes({ barra: 12 }); assert.equal(ok, 1);
});

test('máquina de anilhas aceita carga zero (só o carrinho)', () => {
  const l = criarLoja({ local: null, remoto: null, agora: () => 1e12 });
  const f = l.estado().fichas[0];
  const leg = f.exercicios.find((e) => e.tipo === 'anilhas');
  l.comecar(f.id);
  l.concluirSerie(leg.id, { carga: 0, reps: 12 });
  assert.equal(l.estado().ativa.series[0].carga, 0);
});

test('definirExercicios: item provisório vira vários no treino aberto, sem perder séries', () => {
  const l = nova();
  const s = l.comecar(C), prov = s.exercicios.at(-1), p1 = s.exercicios[0];
  l.concluirSerie(p1.id, { carga: 40, reps: 12 });
  l.definirExercicios(prov.id, [{ ...prov, nome: 'Rosca Martelo', grupo: 'g' }, { nome: 'Rosca Scott', tipo: 'maquina', grupo: 'g' }]);
  const a = l.estado().ativa;
  assert.deepEqual(a.exercicios.slice(-2).map((e) => [e.nome, e.grupo]), [['Rosca Martelo', 'g'], ['Rosca Scott', 'g']]);
  assert.equal(a.exercicios.length, 7); assert.equal(a.exercicios[5].id, prov.id); assert.equal(a.series.length, 1);
  assert.throws(() => l.definirExercicios(p1.id, []), /já tem séries/);
  l.definirExercicios(prov.id, []);
  assert.equal(l.estado().ativa.exercicios.length, 6);
  assert.throws(() => l.definirExercicios(prov.id, []), /não encontrado/);
});

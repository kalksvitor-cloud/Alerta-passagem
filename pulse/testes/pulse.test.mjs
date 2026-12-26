import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import * as D from './dados.js';
import * as B from './biblioteca.js';
import * as A from './analise.js';
import { NOMES } from './figuras.js';
import { dicas } from './treinador.js';
import { lerFit, crcFit } from './fit.js';
import { crc32 } from './zip.js';
import { lerArquivo, lerArquivoBinario } from './garmin.js';
import { criarGarmin, lerResposta, explicar, CHAVE_AUTO } from './garmin-auto.js';
import { criarNuvem } from './nuvem.js';
import { temMetadados } from './fotos.js';

process.env.TZ = 'America/Sao_Paulo';
const T0 = new Date(2026, 5, 10, 18).getTime(), MIN = 60000, DIA = 864e5; // quarta-feira
const FICHA_A = 'hipertrofia-A';
const memoria = (ini) => { const m = new Map(ini); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const relogio = (t = T0) => { const f = () => f.t; f.t = t; return f; };
const nova = (o = {}) => { const agora = o.agora ?? relogio(), local = o.local ?? memoria(); return Object.assign(D.criarLoja({ local, esperaMs: 5, ...o, agora }), { agora, local }); };
function remoto() {
  const m = new Map();
  return { m, async listar() { return { docs: [...m].map(([id, t]) => ({ id, dado: JSON.parse(t) })), confiavel: true }; }, async ler(id) { return m.has(id) ? JSON.parse(m.get(id)) : null; }, async gravar(id, d) { m.set(id, JSON.stringify(d)); } };
}
const amostra = JSON.parse(readFileSync(new URL('./amostra-v1.json', import.meta.url)));
const ex = (id, nome, o = {}) => ({ id, nome, tipo: 'maquina', series: 3, reps: 10, ...o });
/** Treina a ficha f no instante t: {exId: [[carga, reps], ...]}. */
function treinar(l, f, t, feito, dur = 60) {
  l.agora.t = t; l.comecar(f);
  for (const [id, ss] of Object.entries(feito)) for (const [carga, reps] of ss) { l.agora.t += MIN; l.concluirSerie(id, { carga, reps }); }
  l.agora.t = t + dur * MIN; return l.finalizar();
}

// ---------- biblioteca ----------
test('biblioteca: 90+, chaves válidas, ficha atual inteira, nomes sem ambiguidade', () => {
  assert.ok(B.BIBLIOTECA.length >= 90);
  assert.equal(new Set(B.BIBLIOTECA.map((x) => x.id)).size, B.BIBLIOTECA.length);
  const nomes = new Set();
  for (const x of B.BIBLIOTECA) {
    for (const g of [...x.primarios, ...x.secundarios]) assert.ok(B.GRUPOS[g], x.id);
    assert.equal(x.grupo, x.primarios[0]); assert.ok(!x.secundarios.some((g) => x.primarios.includes(g)), x.id);
    assert.ok(B.EQUIPAMENTOS[x.equipamento], x.id); assert.ok(x.figura === null || NOMES.includes(x.figura), x.figura);
    assert.ok(['barra', 'anilhas', 'maquina', 'halter', 'corpo', 'tempo', 'cardio'].includes(x.tipo));
    assert.ok(x.instrucoes.length >= 3 && x.instrucoes.length <= 5 && x.instrucoes.every((i) => i.length < 130 && /\.$/.test(i)), x.id);
    for (const n of [x.nome, ...x.apelidos].map(B.limparNome)) { assert.ok(!nomes.has(n), n); nomes.add(n); }
  }
  for (const g of ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'antebracos', 'abdomen', 'quadriceps', 'posteriores', 'gluteos', 'panturrilhas']) assert.ok(B.BIBLIOTECA.filter((x) => x.primarios.includes(g)).length >= 4, g);
  for (const e of nova().estado().fichas.flatMap((f) => f.exercicios).filter((e) => e.nome !== 'Exercícios combinados')) {
    const x = B.acharPorNome(e.nome); assert.equal(x?.nome, e.nome); assert.equal(x.tipo, e.tipo, e.nome);
  }
});
test('buscar e achar por nome', () => {
  assert.equal(B.buscar('SUPINO RETO')[0].id, 'supino-reto-barra'); assert.ok(B.buscar('triceps polia').length >= 2); assert.equal(B.buscar('xyz').length, 0);
  assert.equal(B.buscar('').length, B.BIBLIOTECA.length); assert.ok(B.buscar('', { grupo: 'peito', equipamento: 'halter' }).every((x) => x.primarios.includes('peito') && x.equipamento === 'halter'));
  assert.equal(B.acharPorNome('elevação  LATERAL com halter').id, 'elevacao-lateral-halteres'); assert.equal(B.acharPorNome('Exercícios combinados'), null); assert.equal(B.acharPorNome(''), null);
  assert.deepEqual(B.musculosDoExercicio('Flexão de joelho').primarios, ['posteriores']); assert.deepEqual(B.musculosDoExercicio('Exercícios combinados').primarios, []);
  assert.deepEqual(B.musculosDoExercicio({ nome: 'X', primarios: ['peito'] }), { primarios: ['peito'], secundarios: [], inferido: false });
  assert.deepEqual(B.musculosDoExercicio({ nome: 'Meu supino', dbId: 'cadeira-extensora' }).primarios, ['quadriceps']);
});

// ---------- dados ----------
test('dados V1/V2 não são reescritos ao abrir; ordem dos campos e conteúdo guardado iguais', () => {
  const local = memoria(amostra.local), antes = [...local.m]; const l = nova({ local }); l.estado(); l.exportar(); assert.deepEqual([...local.m], antes);
  const e = l.estado(); for (const k of ['medidas', 'objetivos', 'exerciciosProprios']) assert.deepEqual(e[k], []);
  l.salvarFicha(e.fichas[0]); assert.ok(!local.m.get(`treino:v1:d:ficha-${e.fichas[0].id}`).includes('primarios'));
});
test('exercício: campos novos, padrões e validação', () => {
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino', { primarios: ['peito'], secundarios: ['peito', 'triceps'], obs: ' lento ', equipamento: 'barra', alvoRir: 2, dbId: 'supino-reto-barra' }), ex('b', 'Leg')] });
  const [a, b] = nova({ local: l.local }).estado().fichas.find((f) => f.id === 'f').exercicios;
  assert.deepEqual([a.primarios, a.secundarios, a.obs, a.equipamento, a.alvoRir, a.dbId], [['peito'], ['triceps'], 'lento', 'barra', 2, 'supino-reto-barra']);
  assert.deepEqual([b.primarios, b.obs, b.equipamento, b.alvoRir, b.dbId], [[], '', null, null, null]);
  for (const r of [{ primarios: ['asa'] }, { primarios: 'peito' }, { alvoRir: 11 }, { obs: 'x'.repeat(501) }, { dbId: 'a/b' }]) assert.throws(() => l.salvarFicha({ letra: 'G', exercicios: [ex('z', 'Z', r)] }), Error);
});
test('RPE, série extra, pular, nota', () => {
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino', { series: 1 }), ex('b', 'Leg', { series: 1 }), ex('c', 'Esteira', { tipo: 'cardio', reps: 600 })] }); l.comecar('f');
  const s = l.concluirSerie('a', { carga: 40, reps: 10, rpe: '8,5' }); assert.equal(s.rpe, 8.5);
  assert.equal(l.editarSerie(s.id, { rir: 1 }).rpe, 9); assert.equal(l.editarSerie(s.id, { carga: 41 }).rpe, 9); assert.ok(!('rpe' in l.editarSerie(s.id, { rpe: null })));
  for (const rpe of [4.5, 10.5, 8.3, 'x']) assert.throws(() => l.concluirSerie('a', { carga: 1, reps: 1, rpe }), /Esforço/);
  assert.equal(l.adicionarSerie('a'), 2); assert.equal(D.proximaSerie(l.estado().ativa, 'a').exId, 'a'); assert.throws(() => l.adicionarSerie('c'), /Cardio/);
  l.pularExercicio('b'); assert.equal(D.proximaSerie(l.estado().ativa, 'c').exId, 'c'); assert.equal(nova({ local: l.local }).estado().ativa.exercicios[1].pulado, true);
  l.ajustarMaquina('b', 'banco 3'); assert.equal(l.estado().ativa.exercicios[1].pulado, true);
  l.concluirSerie('b', { carga: 1, reps: 1, rpe: 7 }); assert.equal(l.estado().ativa.exercicios[1].pulado, undefined); l.pularExercicio('b'); l.pularExercicio('b', false); assert.ok(!l.estado().ativa.exercicios[1].pulado);
  assert.throws(() => l.finalizar({ nota: 'x'.repeat(1001) })); assert.ok(l.estado().ativa);
  const r = l.finalizar({ nota: ' bom ' }); assert.equal(r.sessao.nota, 'bom'); assert.equal(l.estado().sessoes[0].nota, 'bom'); assert.equal(D.ultimaVez(l.estado(), 'b').series[0].rpe, 7);
  assert.equal(l.editarSessao(r.sessao.id, { nota: 'ótimo' }).nota, 'ótimo'); assert.equal(l.editarSessao(r.sessao.id, { nota: '' }).nota, ''); assert.throws(() => l.editarSessao('nada', { nota: 'x' }));
});
test('duplicar ficha e modelos: sempre fichas novas, ao lado das atuais', () => {
  const l = nova(), antes = l.estado().fichas; l.duplicarFicha(FICHA_A);
  let f = l.estado().fichas; assert.equal(f.length, 4); assert.deepEqual(f.slice(0, 3), antes); assert.equal(f[3].letra, 'D'); assert.equal(f[3].nome, 'Pernas (cópia)');
  assert.ok(!f[3].exercicios.some((e) => antes[0].exercicios.some((x) => x.id === e.id)));
  for (const m of D.MODELOS) {
    const c = nova(), novas = c.criarPorModelo(m.chave); assert.equal(novas.length, m.fichas.length); assert.deepEqual(c.estado().fichas.slice(0, 3), antes); assert.equal(new Set(c.estado().fichas.map((x) => x.letra)).size, 3 + novas.length);
    for (const e of novas.flatMap((x) => x.exercicios)) { assert.ok(B.acharPorId(e.dbId)); assert.equal(e.carga, null); }
    assert.deepEqual(nova({ local: c.local }).estado().fichas, c.estado().fichas);
  }
  assert.deepEqual(D.MODELOS.map((m) => m.chave), ['abc', 'abcd', 'ppl', 'upper-lower', 'full-body']); assert.throws(() => l.criarPorModelo('x'), /Modelo/); assert.throws(() => l.duplicarFicha('x'), /Ficha/);
});
test('medidas, objetivos, exercícios próprios e ajustes', () => {
  const l = nova(), m = l.salvarMedida({ peso: '82,4', medidas: { cintura: 90, peito: null } }); assert.equal(m.em, T0); assert.equal(m.medidas.peito, null);
  l.salvarMedida({ id: m.id, medidas: { quadril: 100, cintura: null } }); const [v] = l.estado().medidas; assert.deepEqual([v.peso, v.medidas.cintura, v.medidas.quadril], [82.4, null, 100]);
  for (const x of [{}, { peso: 5 }, { peso: 900 }, { medidas: { orelha: 3 } }, { medidas: { cintura: 5 } }, { peso: 80, em: T0 + DIA }, { peso: 80, em: 'x' }, { peso: 80, medidas: [1] }, null]) assert.throws(() => l.salvarMedida(x), Error);
  const o = l.salvarObjetivo({ tipo: 'peso', inicial: 82, alvo: 78, prazo: T0 + 60 * DIA }); l.salvarObjetivo({ id: o.id, concluido: true }); assert.equal(l.estado().objetivos[0].concluido, true); assert.equal(l.estado().objetivos[0].alvo, 78);
  for (const x of [{ tipo: 'x' }, { tipo: 'peso' }, { tipo: 'livre' }, { tipo: 'medida', alvo: 80 }, { tipo: 'carga', alvo: 80 }, { tipo: 'frequencia', alvo: 2.5 }]) assert.throws(() => l.salvarObjetivo(x), Error);
  const p = l.salvarExercicioProprio({ nome: 'Rosca do Zé', grupo: 'biceps', tipo: 'halter' }); assert.deepEqual(p.primarios, ['biceps']); assert.equal(p.proprio, true);
  assert.throws(() => l.salvarExercicioProprio({ nome: 'rosca do zé', grupo: 'biceps' }), /já tem/); assert.throws(() => l.salvarExercicioProprio({ nome: 'X' }), /músculo/); assert.throws(() => l.salvarExercicioProprio({ id: 'prancha', nome: 'X', grupo: 'peito' }), /biblioteca/);
  assert.deepEqual(D.musculosDoExercicio({ nome: 'Rosca do Zé' }, l.estado()).primarios, ['biceps']);
  l.salvarAjustes({ nome: ' Ana ', tema: 'escuro', metaSemana: 4, usarRpe: true }); let a = nova({ local: l.local }).estado().ajustes; assert.deepEqual([a.nome, a.tema, a.metaSemana, a.usarRpe], ['Ana', 'escuro', 4, true]);
  l.salvarAjustes({ metaSemana: null, nome: '' }); a = nova({ local: l.local }).estado().ajustes; assert.deepEqual([a.nome, a.metaSemana], ['', null]); for (const x of [{ tema: 'azul' }, { metaSemana: 0 }, { metaSemana: 2.5 }]) assert.throws(() => l.salvarAjustes(x));
  l.excluirMedida(m.id); l.excluirObjetivo(o.id); l.excluirExercicioProprio(p.id); const e = nova({ local: l.local }).estado(); assert.equal(e.medidas.length + e.objetivos.length + e.exerciciosProprios.length, 0);
});
test('atividades: tipos novos e calorias', () => {
  const l = nova(); for (const tipo of ['caminhada', 'natacao', 'eliptico']) l.salvarAtividade({ tipo, inicio: T0 - DIA, duracao: 600, calorias: tipo === 'natacao' ? 200 : null });
  assert.deepEqual(l.estado().atividades.map((a) => [a.nome, a.calorias]).sort(), [['Caminhada', null], ['Elíptico', null], ['Natação', 200]]);
  assert.throws(() => l.salvarAtividade({ tipo: 'corrida', inicio: T0, duracao: 60, calorias: 1e6 }), /Calorias/); assert.throws(() => l.salvarAtividade({ tipo: 'musculacao', inicio: T0, duracao: 60 }));
});
function cheia(o) {
  const l = nova(o); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino', { primarios: ['peito'], obs: 'lento' })] });
  l.comecar('f'); l.concluirSerie('a', { carga: 40, reps: 10, rpe: 8 }); l.agora.t += MIN; l.finalizar({ nota: 'bom' });
  l.salvarAtividade({ id: 'at', tipo: 'caminhada', inicio: T0 - DIA, duracao: 600, calorias: 99 }); l.salvarMedida({ id: 'm1', peso: 80 }); l.salvarObjetivo({ id: 'o1', tipo: 'livre', texto: 'Correr 10 km' });
  l.salvarExercicioProprio({ id: 'p1', nome: 'Meu', grupo: 'peito' }); l.salvarAjustes({ nome: 'Ana' }); return l;
}
const semSync = ({ sync, ...e }) => e;
test('backup completo vai e volta; backup inválido não altera nada; excluído volta ao importar', () => {
  const l = cheia(), bk = l.exportar(), c = nova(); const r = c.importar(bk); assert.deepEqual(semSync(c.estado()), semSync(l.estado())); assert.deepEqual([r.medidas, r.objetivos, r.exerciciosProprios], [1, 1, 1]);
  const ruim = JSON.parse(bk); ruim.medidas[0].peso = 'x'; const antes = c.exportar(); assert.throws(() => c.importar(JSON.stringify(ruim))); assert.equal(c.exportar(), antes);
  c.excluirMedida('m1'); c.importar(bk); assert.equal(c.estado().medidas.length, 1);
  assert.equal(nova().importar(JSON.stringify({ app: 'treino', versao: 1, medidas: [{ id: 'x', em: 1, peso: 70, medidas: {}, nota: '' }] })).medidas, 1);
});
test('sincroniza documentos novos; exclusão não volta; ajustes por campo', async () => {
  const r = remoto(), a = cheia(), c = nova({ agora: relogio(T0 + 1e6) }); await a.conectar(r); await c.conectar(r); assert.deepEqual(semSync(c.estado()), semSync(a.estado())); assert.equal(c.estado().sync, 'salvo');
  c.salvarMedida({ id: 'm1', peso: 79 }); a.excluirObjetivo('o1'); await c.sincronizar(); await a.sincronizar(); await c.sincronizar(); for (const l of [a, c]) { assert.equal(l.estado().medidas[0].peso, 79); assert.equal(l.estado().objetivos.length, 0); }
});
/** O que o app antigo faz ao regravar: descarta tudo o que não conhece e carimba mais novo. */
function regravarComoV2(r, chave, mudar, at) {
  const d = JSON.parse(r.m.get(chave)); delete d.esq; d.at = at;
  for (const e of d.dado.exercicios ?? []) for (const k of ['primarios', 'secundarios', 'obs', 'equipamento', 'alvoRir', 'dbId', 'pulado']) delete e[k];
  for (const s of d.dado.series ?? []) delete s.rpe; delete d.dado.nota; if (d.tipo === 'atividade') delete d.dado.calorias;
  mudar(d.dado); r.m.set(chave, JSON.stringify(d));
}
test('aparelho com o app antigo regrava ficha, sessão e atividade: os campos novos voltam e a edição dele vale', async () => {
  const r = remoto(), a = cheia(); await a.conectar(r); const sid = a.estado().sessoes[0].id, t = T0 + DIA;
  regravarComoV2(r, 'ficha-f', (d) => { d.nome = 'Antigo'; }, t); regravarComoV2(r, `sessao-${sid}`, (d) => { d.series[0].carga = 42; d.series[0].at = t; }, t); regravarComoV2(r, 'atividade-at', (d) => { d.distancia = 900; }, t);
  await a.sincronizar(); const e = a.estado(), f = e.fichas.find((x) => x.id === 'f');
  assert.deepEqual([f.nome, f.exercicios[0].primarios, f.exercicios[0].obs], ['Antigo', ['peito'], 'lento']); assert.deepEqual([e.sessoes[0].series[0].carga, e.sessoes[0].series[0].rpe, e.sessoes[0].nota], [42, 8, 'bom']); assert.deepEqual([e.atividades[0].distancia, e.atividades[0].calorias], [900, 99]);
  const c = nova(); await c.conectar(r); assert.deepEqual(semSync(c.estado()), semSync(e)); assert.equal(a.estado().sync, 'salvo');
  // trocou o exercício mantendo o id: músculos do anterior não servem
  regravarComoV2(r, 'ficha-f', (d) => { d.exercicios[0].nome = 'Leg'; }, t + DIA); await a.sincronizar(); assert.deepEqual(a.estado().fichas.find((x) => x.id === 'f').exercicios[0].primarios, []);
  // apagar um campo no app novo continua valendo
  a.agora.t = t + 2 * DIA; a.editarSessao(sid, { nota: '' }); await a.sincronizar(); await c.sincronizar(); assert.equal(c.estado().sessoes[0].nota, '');
});
test('backup antigo sobre dados novos não apaga os campos novos', () => {
  const l = cheia(), b = JSON.parse(l.exportar()); delete b.esquema; delete b.medidas; delete b.objetivos; delete b.exerciciosProprios;
  for (const s of b.sessoes) { delete s.nota; for (const x of s.series) delete x.rpe; } for (const a of b.atividades) delete a.calorias; for (const k in b.meta) b.meta[k].at += 5;
  l.importar(JSON.stringify(b)); const e = l.estado(); assert.equal(e.sessoes[0].nota, 'bom'); assert.equal(e.sessoes[0].series[0].rpe, 8); assert.equal(e.medidas.length, 1); assert.equal(e.atividades[0].calorias, 99);
});
const doGarmin = (o = {}) => ({ tipo: 'corrida', inicio: T0 - DIA, duracao: 1800, distancia: 5000, origem: 'garmin', externoId: `garmin-${Math.floor((o.inicio ?? T0 - DIA) / 1000)}`, ...o });
test('Garmin automático: não duplica entre fontes, não ressuscita nem desfaz edição de outro aparelho', async () => {
  const AUTO = { automatico: true }, l = nova(); l.importarAtividades([doGarmin()]);
  assert.equal(l.importarAtividades([doGarmin({ tipo: 'esteira', inicio: T0 - DIA + 3000 })], AUTO).novas, 0, 'mesmo horário com outro tipo');
  assert.equal(l.importarAtividades([doGarmin({ tipo: 'caminhada', inicio: T0 - DIA + 1790000 })], AUTO).novas, 1, 'só encosta no fim: é outra');
  l.excluirAtividade(l.estado().atividades.find((a) => a.tipo === 'corrida').id); assert.equal(l.importarAtividades([doGarmin({ inicio: T0 - DIA + 1000 }), doGarmin()], AUTO).novas, 0, 'excluída, mesmo com outro identificador');
  assert.equal(nova({ local: l.local }).importarAtividades([doGarmin({ inicio: T0 - DIA + 1000 })], AUTO).novas, 0); assert.equal(l.importarAtividades([doGarmin()]).novas, 1, 'escolher o arquivo traz de volta');
  // aparelho novo importa antes de saber que o outro editou uma e excluiu outra
  const r = remoto(), a = nova(), lista = [doGarmin(), doGarmin({ inicio: T0 - 3 * DIA })]; a.importarAtividades(lista, AUTO); const [x, y] = a.estado().atividades; a.salvarAtividade({ id: x.id, nota: 'vento' }); a.excluirAtividade(y.id); await a.conectar(r);
  const c = nova({ agora: relogio(T0 + 9 * DIA) }); c.importarAtividades(lista, AUTO); await c.conectar(r); await a.sincronizar(); for (const z of [a, c]) { assert.equal(z.estado().atividades.length, 1); assert.equal(z.estado().atividades[0].nota, 'vento'); }
  const m = nova(); m.salvarAtividade({ tipo: 'trilha', inicio: T0 - DIA + 2 * MIN, duracao: 1800 }); assert.equal(m.importarAtividades([doGarmin({ tipo: 'caminhada' })], AUTO).repetidas, 1);
});

// ---------- análise ----------
test('1RM e distribuição', () => {
  assert.equal(A.umRM(100, 1), 100); assert.equal(A.umRM(100, 10), 133.3); for (const [c, r] of [[100, 13], [100, 0], [0, 5], [100, 2.5], [null, 5], [NaN, 1]]) assert.equal(A.umRM(c, r), null);
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino Reto com Barra', { tipo: 'barra' }), ex('b', 'Coisa desconhecida'), ex('c', 'Esteira', { tipo: 'cardio' }), ex('p', 'Prancha', { tipo: 'tempo' })] });
  const vazio = A.distribuicao(l.estado(), {}); assert.equal(vazio.totalSeries, 0); assert.ok(Object.values(vazio.niveis).every((n) => n === 0)); assert.ok(Object.values(vazio.pct).every((n) => n === 0)); assert.equal(Object.keys(vazio.grupos).length, 14);
  l.comecar('f'); l.concluirSerie('a', { carga: 50, reps: 10 }); l.concluirSerie('a', { carga: 50, reps: 10 }); l.concluirSerie('b', { carga: 5, reps: 5 }); l.concluirSerie('c', { reps: 600 }); l.concluirSerie('p', { reps: 40 });
  const id = l.estado().ativa.id, aberta = A.distribuicao(l.estado(), A.periodo('sessao', T0, l.estado())); assert.equal(aberta.totalSeries, 4); assert.equal(A.distribuicao(l.estado(), {}).totalSeries, 0);
  l.agora.t += MIN; l.finalizar(); const d = A.distribuicao(l.estado(), A.periodo('semana', T0)); assert.equal(d.semGrupo, 1); assert.equal(d.grupos.peito.series, 2); assert.equal(d.grupos.peito.volume, 1000); assert.equal(d.grupos.triceps.series, 1); assert.equal(d.grupos.triceps.volume, 500); assert.equal(d.niveis.peito, 1); assert.equal(d.niveis.triceps, 0.5); assert.equal(d.grupos.peito.exercicios[0].nome, 'Supino Reto com Barra');
  assert.ok(Math.abs(Object.values(d.pct).reduce((a, b) => a + b) - 100) < 1); assert.equal(A.evolucao1RM(l.estado(), 'a').length, 1); assert.equal(A.evolucao1RM(l.estado(), 'p').length, 0); assert.equal(A.comparaSessao(l.estado(), id).anterior, null); assert.equal(A.comparaSessao(l.estado(), 'x'), null);
  // músculos definidos hoje na ficha valem para o que já foi treinado
  l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('b', 'Coisa desconhecida', { primarios: ['lombar'] })] }); assert.equal(A.distribuicao(l.estado(), {}).grupos.lombar.series, 1 + 0.5);
});
test('períodos no fuso local: segunda, virada de ano e horário de verão', () => {
  const s = A.periodo('semana', new Date(2027, 0, 3, 23, 59)); assert.equal(s.de, new Date(2026, 11, 28).getTime()); assert.equal(s.ate, new Date(2027, 0, 4).getTime());
  assert.equal(A.periodo('hoje', T0).ate - A.periodo('hoje', T0).de, DIA); assert.throws(() => A.periodo('x', T0)); assert.deepEqual(A.periodo('sessao', T0, nova().estado()), { de: 0, ate: 0, sessaoId: null });
  // em 4/11/2018 o Brasil pulou de 0h para 1h: a semana tem 167 h e o dia 4 não some nem se repete
  const v = A.periodo('semana', new Date(2018, 10, 4, 12)); assert.equal(v.de, new Date(2018, 9, 29).getTime()); assert.equal((v.ate - v.de) / 3600000, 167);
  const e = { sessoes: [], atividades: [{ id: 'x', tipo: 'corrida', nome: 'c', inicio: new Date(2018, 10, 4, 23, 30).getTime(), duracao: 60, distancia: 100 }] };
  const dias = A.serieTemporal(e, { campo: 'distancia', passo: 'dia', de: new Date(2018, 10, 1).getTime(), ate: new Date(2018, 10, 8).getTime() }); assert.deepEqual(dias.map((d) => d.valor), [0, 0, 0, 100, 0, 0, 0]);
  const c = A.calendarioMes(e, 2018, 10); assert.ok(c.semanas.every((x) => x.length === 7 && new Date(x[0].em).getDay() === 1)); assert.equal(c.atividades, 1); assert.equal(c.semanas.flat().filter((d) => d.noMes).length, 30); assert.equal(c.semanas.flat().find((d) => d.noMes && d.dia === 4).atividades.length, 1);
  assert.equal(A.calendarioMes({}, 2026, 1).semanas.flat().filter((d) => d.noMes).length, 28);
});
test('comparar: mesmo trecho do período anterior, sem divisão por zero', () => {
  const at = (inicio, distancia) => ({ inicio: inicio.getTime(), distancia, duracao: 60 }), e = { atividades: [at(new Date(2026, 5, 9), 1000), at(new Date(2026, 5, 2), 500), at(new Date(2026, 5, 5), 9000)] }; // terça; terça passada; sexta passada
  const c = A.comparar(e, 'semana', T0); assert.equal(c.anterior.distancia, 500); assert.equal(c.variacao.distancia, 1); assert.equal(c.variacao.volume, null);
  const m = A.comparar({}, 'mes', new Date(2026, 2, 31, 10)); assert.equal(m.deAnterior, new Date(2026, 1, 1).getTime()); assert.equal(m.ateAnterior - 1, new Date(2026, 1, 28, 10).getTime()); assert.equal(A.comparar({}, 'ano', new Date(2028, 1, 29, 10)).ateAnterior - 1, new Date(2027, 1, 28, 10).getTime());
  assert.equal(A.comparar(e, 'tudo', T0).anterior, null); assert.equal(A.comparar(e, 'sessao', T0).variacao.volume, null); assert.equal(A.comparar(e, 'hoje', T0).atual.atividades, 0);
  assert.deepEqual(A.serieTemporal({}, { campo: 'volume' }), []); assert.throws(() => A.serieTemporal({}, { campo: 'x' })); assert.throws(() => A.serieTemporal({}, { campo: 'volume', passo: 'x' }));
  const s = A.serieTemporal(e, { campo: 'distancia', ate: T0 }); assert.deepEqual(s.map((x) => x.valor), [9500, 1000]);
  const p = A.serieTemporal({ medidas: [{ em: T0 - 30 * DIA, peso: 81, medidas: {} }, { em: T0, peso: 80, medidas: {} }] }, { campo: 'peso', passo: 'mes', ate: T0 + 1 }); assert.deepEqual(p.map((x) => x.valor), [81, 80]);
});
test('sessões: comparar com a da mesma ficha, treino esquecido aberto, próximos treinos', () => {
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino')] }); for (const x of l.estado().fichas) if (x.id !== 'f') l.excluirFicha(x.id); l.salvarFicha({ id: 'g', letra: 'G', exercicios: [ex('b', 'Leg')] });
  treinar(l, 'f', T0 - 7 * DIA, { a: [[40, 10]] }); treinar(l, 'g', T0 - 5 * DIA, { b: [[40, 10]] }); const s = treinar(l, 'f', T0, { a: [[50, 10], [50, 8]] }, 900).sessao;
  const c = A.comparaSessao(l.estado(), s.id); assert.equal(c.anterior.volume, 400); assert.equal(c.variacao.volume, 1.25); assert.equal(c.exercicios[0].anterior.melhor.carga, 40); assert.equal(c.atual.duracao, 120, 'mais de 4 h: até a última série');
  assert.equal(A.comparar(l.estado(), 'sessao', T0 + DIA).variacao.volume, 1.25);
  assert.deepEqual(A.proximosTreinos(l.estado(), 3, T0).map((x) => [x.em, x.ficha.id]), [[null, 'g'], [null, 'f'], [null, 'g']]);
  l.salvarFicha({ ...l.estado().fichas[0], dias: [3, 5] }); const p = A.proximosTreinos(l.estado(), 3, T0); assert.deepEqual(p.map((x) => new Date(x.em).getDay()), [5, 3, 5]); assert.equal(p[0].hoje, false); assert.deepEqual(A.proximosTreinos({}, 3, T0), []);
});
test('CSV: BOM, ponto e vírgula, vírgula decimal, fórmula neutralizada', () => {
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', nome: '=SOMA(A1)', exercicios: [ex('a', 'Supino; "reto"')] }); l.comecar('f'); l.concluirSerie('a', { carga: 42.5, reps: 10 }); l.finalizar({ nota: '+55\nlinha' });
  const t = A.csvSeries(l.estado()); assert.ok(t.startsWith('\uFEFFData;Hora')); assert.ok(t.includes(`10/06/2026;18:00;F;'=SOMA(A1);"Supino; ""reto""";1;42,5;10;;;;425;"'+55\nlinha"\r\n`), t);
  l.salvarAtividade({ tipo: 'corrida', inicio: T0 - DIA, duracao: 1890, distancia: 5250, nome: '@x' }); assert.ok(A.csvAtividades(l.estado()).includes("Corrida na rua;'@x;31,5;5,25;6;")); l.salvarMedida({ peso: 80.5 }); assert.ok(A.csvMedidas(l.estado()).includes('10/06/2026;18:00;80,5;;;')); assert.equal(A.csvSeries({}).split('\r\n').length, 2);
});
test('objetivos: progresso para cima e para baixo', () => {
  const e = { medidas: [{ peso: null, medidas: { cintura: 88 } }, { peso: 79, medidas: {} }] }; assert.equal(A.progressoObjetivo(e, { tipo: 'peso', inicial: 82, alvo: 76 }).fracao, 0.5); assert.equal(A.progressoObjetivo(e, { tipo: 'medida', campo: 'cintura', inicial: 90, alvo: 88 }).atingido, true);
  assert.equal(A.progressoObjetivo({}, { tipo: 'peso', inicial: 82, alvo: 76, concluido: false }).fracao, null); assert.equal(A.progressoObjetivo(e, { tipo: 'peso', inicial: null, alvo: 76 }).fracao, null); assert.equal(A.progressoObjetivo(e, { tipo: 'livre', alvo: null, concluido: false }).fracao, null);
});

// ---------- treinador ----------
test('treinador: calado sem dados; recorde, estagnado, meta e recuperação com base', () => {
  assert.deepEqual(dicas(nova().estado(), T0), []); assert.deepEqual(dicas({}, T0, { dias: [] }), []);
  const caso = (cargas, passo = 5) => { const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [ex('a', 'Supino', { series: 1, reps: 12 })] }); cargas.forEach((c, i) => treinar(l, 'f', T0 - (cargas.length - 1 - i) * passo * DIA, { a: [[c, 8]] })); return l; };
  const tipos = (l, g) => dicas(l.estado(), T0 + 2 * 3600000, g).map((d) => d.tipo);
  const r = dicas(caso([40, 40, 45], 8).estado(), T0 + 2 * 3600000); assert.equal(r[0].tipo, 'recorde'); assert.match(r[0].texto, /45 kg.*40 kg/); assert.ok(r.every((d) => d.base && d.id && 'acao' in d && !('em' in d)));
  assert.ok(tipos(caso(Array(8).fill(40))).includes('estagnado')); assert.ok(!tipos(caso([40, 40, 40])).includes('estagnado')); assert.ok(tipos(caso([40, 41, 42, 43, 44, 45, 46, 46, 46], 5)).includes('progresso')); assert.ok(tipos(caso(Array(8).fill(40))).includes('pouco-treinado'));
  const l = caso([40]); l.salvarAjustes({ metaSemana: 3 }); assert.match(dicas(l.estado(), T0)[0].titulo, /Faltam 2/); assert.deepEqual(dicas(l.estado(), T0 + 4 * DIA), [], 'domingo: não cobra o impossível');
  const dias = Array.from({ length: 15 }, (_, i) => { const d = new Date(2026, 5, 10 - i); return { dia: `2026-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, sono_seg: i ? 27000 : 17000, fc_repouso: null, hrv: null }; });
  assert.ok(tipos(nova(), { dias }).includes('recuperacao')); assert.ok(!tipos(nova(), { dias: dias.slice(0, 4) }).includes('recuperacao')); assert.ok(!dicas(nova().estado(), T0 + 5 * DIA, { dias }).length, 'dado velho não conta');
  for (const d of [...dicas(caso(Array(8).fill(40)).estado(), T0, { dias })]) assert.ok(!/garant|vai |deve /.test(d.texto), d.texto);
});

// ---------- FIT ----------
const EPOCA = 631065600, G0 = Date.UTC(2026, 4, 3, 9, 0, 0), GS = G0 / 1000 - EPOCA;
const TAM = { 0: 1, 0x83: 2, 0x84: 2, 0x85: 4, 0x86: 4, 0x02: 1, 0x88: 4 };
function num(v, tipo, le) { const b = new Uint8Array(TAM[tipo]), d = new DataView(b.buffer); ({ 1: () => d.setUint8(0, v), 2: () => d.setUint16(0, v & 0xffff, le), 4: () => (tipo === 0x88 ? d.setFloat32(0, v, le) : d.setUint32(0, v >>> 0, le)) })[TAM[tipo]](); return [...b]; }
const INVALIDO = { 0: 0xff, 2: 0xff, 0x84: 0xffff, 0x86: 0xffffffff };
/** campos: [[número, tipo base, valor|'texto'|null]]; dev: bytes de campo de desenvolvedor. */
function msg(global, campos, { local = 0, le = true, dev = null, comprimido = null, semDef = false } = {}) {
  const corpo = campos.map(([, t, v]) => (t === 7 ? [...new TextEncoder().encode(v), 0] : num(v ?? INVALIDO[t], t, le)));
  const def = [0x40 | (dev ? 0x20 : 0) | local, 0, le ? 0 : 1, ...num(global, 0x84, le), campos.length, ...campos.flatMap(([n, t], i) => [n, corpo[i].length, t]), ...(dev ? [1, 0, dev.length, 0] : [])];
  return [...(semDef ? [] : def), comprimido === null ? local : 0x80 | (local << 5) | comprimido, ...corpo.flat(), ...(dev ?? [])];
}
function fit(...msgs) {
  const dados = msgs.flat(), cab = [14, 0x20, ...num(2132, 0x84, true), ...num(dados.length, 0x86, true), 0x2e, 0x46, 0x49, 0x54];
  const b = Uint8Array.from([...cab, ...num(crcFit(Uint8Array.from(cab)), 0x84, true), ...dados]); return Uint8Array.from([...b, ...num(crcFit(b), 0x84, true)]);
}
const fileId = (t = 4) => msg(0, [[0, 0, t]]);
const sessao = (o = {}, op) => { const s = { esporte: 1, sub: 0, inicio: GS, total: 1300000, tempo: 1200400, dist: 400030, kcal: 310, fc: 150, max: 171, sobe: 25, ...o }; return msg(18, [[253, 0x86, GS + 1300], [2, 0x86, s.inicio], [5, 0, s.esporte], [6, 0, s.sub], [7, 0x86, s.total], [8, 0x86, s.tempo], [9, 0x86, s.dist], [11, 0x84, s.kcal], [16, 2, s.fc], [17, 2, s.max], [22, 0x84, s.sobe]], op); };
const xmlDaMesma = `<gpx><trk><type>running</type><trkseg><trkpt lat="0" lon="0"><time>${new Date(G0).toISOString()}</time></trkpt><trkpt lat="0.036" lon="0"><time>${new Date(G0 + 1300000).toISOString()}</time></trkpt></trkseg></trk></gpx>`;

test('FIT: sessão no mesmo formato do TCX/GPX, com cronômetro, FC, subida e calorias', () => {
  const [a] = lerFit(fit(fileId(), sessao()).buffer);
  assert.deepEqual(a, { id: null, tipo: 'corrida', inicio: G0, duracao: 1200, distancia: 4000, subida: 25, inclinacao: null, nivel: null, fcMedia: 150, fcMax: 171, calorias: 310, nota: '', origem: 'garmin', externoId: `garmin-${G0 / 1000}` });
  assert.deepEqual(Object.keys(lerArquivo(xmlDaMesma)[0]).sort(), Object.keys(a).sort()); assert.equal(lerArquivo(xmlDaMesma)[0].externoId, a.externoId);
  const l = nova(); assert.equal(l.importarAtividades([a]).novas, 1); assert.equal(l.importarAtividades(lerArquivo(xmlDaMesma)).repetidas, 1);
});
test('FIT: big-endian, campos de desenvolvedor, horário comprimido, sem resumo de FC, encadeado', () => {
  const be = fit(fileId(), sessao({}, { le: false, dev: [1, 2, 3], local: 5 })); assert.equal(lerFit(be)[0].distancia, 4000);
  const rec = [[2, 0x84, (100 + 500) * 5], [3, 2, 100]], pts = [msg(20, [[253, 0x86, GS], ...rec], { local: 1 }), msg(20, [[2, 0x84, (110 + 500) * 5], [3, 2, 120]], { local: 2, comprimido: (GS + 40) & 31 }), msg(20, [[2, 0x84, null], [3, 2, null]], { local: 2, comprimido: 3, semDef: true })];
  const s = lerFit(fit(fileId(), ...pts, sessao({ fc: null, max: null, sobe: null, dist: null, kcal: null, esporte: 4, sub: 15 })))[0]; assert.deepEqual([s.tipo, s.fcMedia, s.fcMax, s.subida, s.distancia, s.calorias], ['eliptico', 110, 120, 10, null, null]);
  const dois = Uint8Array.from([...fit(fileId(), sessao()), ...fit(fileId(), sessao({ inicio: GS + 9000, esporte: 5, sub: 18 })), 0, 0]); assert.deepEqual(lerFit(dois).map((x) => x.tipo), ['corrida', 'natacao']);
  const tri = lerFit(fit(fileId(), sessao({ esporte: 5 }), sessao({ esporte: 3, inicio: GS + 2000 }), sessao({ esporte: 2, inicio: GS + 2100 }))); assert.deepEqual(tri.map((x) => x.tipo), ['natacao', 'bicicleta']);
  for (const [esporte, sub, t] of [[1, 1, 'esteira'], [1, 45, 'esteira'], [1, 3, 'trilha'], [2, 8, 'bicicleta'], [11, 0, 'caminhada'], [17, 0, 'trilha'], [4, 16, 'escada'], [10, 26, 'outra'], [1, 58, 'esteira'], [null, null, 'outra']]) assert.equal(lerFit(fit(fileId(), sessao({ esporte, sub })))[0].tipo, t, `${esporte}/${sub}`);
});
test('FIT truncado, corrompido, sem atividade: erro em português e nunca trava', () => {
  const bom = fit(fileId(), sessao()); for (let n = 0; n < bom.length; n++) assert.throws(() => lerFit(bom.slice(0, n)), /FIT|vazio/, `cortado em ${n}`);
  for (let i = 0; i < bom.length; i++) { const r = bom.slice(); r[i] ^= 0x41; assert.throws(() => lerFit(r), Error, `byte ${i}`); }
  const crc = (m) => fit(m); assert.throws(() => lerFit(crc([0x00, 1, 2, 3])), /danificado/, 'dados sem definição'); assert.throws(() => lerFit(crc([0x40, 0, 0, 0, 0, 200])), /danificado/); assert.throws(() => lerFit(crc([0x40, 0, 7, 0, 0, 0])), /danificado/); assert.throws(() => lerFit(crc([...msg(18, [[2, 0x86, 1]]).slice(0, -2)])), /danificado/);
  assert.throws(() => lerFit(fit(fileId(6))), /percurso/); assert.throws(() => lerFit(fit(fileId())), /resumo/); assert.throws(() => lerFit(fit(fileId(), sessao({ esporte: 10, sub: 20 }))), /musculação/); assert.throws(() => lerFit(fit(fileId(), sessao({ inicio: 5 }))), /horário/); assert.throws(() => lerFit(fit(fileId(), sessao({ tempo: null, total: null }))), /duração/); assert.throws(() => lerFit('x'), /ler/);
  let semente = 7; const lixo = () => (semente = (semente * 1103515245 + 12345) & 0x7fffffff) & 255; for (let i = 0; i < 400; i++) { try { lerFit(fit(Array.from({ length: 300 }, lixo))); } catch (e) { assert.match(e.message, /FIT|atividade/); } }
});
function zip(itens) {
  const partes = [], dir = []; let pos = 0;
  for (const { nome, dados, metodo = 8, crc = crc32(dados), marcas = 0, tamanho = dados.length } of itens) {
    const c = metodo === 8 ? deflateRawSync(dados) : Buffer.from(dados), n = Buffer.from(nome), l = Buffer.alloc(30), d = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(metodo, 8); l.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(marcas, 8); d.writeUInt16LE(metodo, 10); d.writeUInt32LE(crc, 16); d.writeUInt32LE(c.length, 20); d.writeUInt32LE(tamanho, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(pos, 42);
    partes.push(l, n, c); dir.push(d, n); pos += 30 + n.length + c.length;
  }
  const f = Buffer.alloc(22), tam = Buffer.concat(dir).length; f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(itens.length, 8); f.writeUInt16LE(itens.length, 10); f.writeUInt32LE(tam, 12); f.writeUInt32LE(pos, 16); return new Uint8Array(Buffer.concat([...partes, ...dir, f]));
}
test('arquivo binário: decide pelo conteúdo; zip do Garmin; zip ruim', async () => {
  const f = fit(fileId(), sessao()), texto = new TextEncoder().encode(xmlDaMesma); for (const metodo of [0, 8]) assert.equal((await lerArquivoBinario(zip([{ nome: 'leia.txt', dados: texto }, { nome: 'a/1_ACTIVITY.fit', dados: f, metodo }]), 'x.zip'))[0].distancia, 4000);
  assert.equal((await lerArquivoBinario(f.buffer, 'semnome'))[0].tipo, 'corrida'); assert.equal((await lerArquivoBinario(texto, 'a.fit.gpx')).length, 1); assert.equal((await lerArquivoBinario(new Uint8Array(Buffer.from('\uFEFF' + xmlDaMesma, 'utf16le')), 'a.gpx')).length, 1);
  const parcial = await lerArquivoBinario(zip([{ nome: 'a.fit', dados: f }, { nome: 'b.fit', dados: f.slice(0, 40) }])); assert.equal(parcial.length, 1); assert.match(parcial.falhas[0], /^b\.fit: /);
  const z = zip([{ nome: 'a.fit', dados: f }]);
  for (const [b, re] of [[z.slice(0, -5), /zip/], [z.slice(0, 60), /zip/], [zip([{ nome: 'a.fit', dados: f, crc: 1 }]), /danificado/], [zip([{ nome: 'a.fit', dados: f, marcas: 1 }]), /senha/], [zip([{ nome: 'a.txt', dados: f }]), /nenhum arquivo/], [zip([{ nome: 'a.fit', dados: f, tamanho: 9 }]), /danificado/],
    [zip([{ nome: 'bomba.fit', dados: new Uint8Array(30 * 2 ** 20) }]), /25 MB/], [new Uint8Array(0), /vazio/], [f.slice(0, 11), /./], [new Uint8Array([1, 2, 3]), /não é um TCX/]]) await assert.rejects(lerArquivoBinario(b, ''), re);
  await assert.rejects(lerArquivoBinario(f.slice(0, 5), 'a.fit'), /FIT/); await assert.rejects(lerArquivoBinario(new Uint8Array(26 * 2 ** 20)), /25 MB/); await assert.rejects(lerArquivoBinario('x'), /ler/);
});

// ---------- Garmin automático ----------
const painel = (o = {}) => ({ estado: { sucesso: T0, tentativa: T0, erro: null, partes: { atividades: 'ok', sono: 'garmin_404' } },
  atividades: [{ externo_id: 'garmin-1780000000', tipo: 'corrida', chave: 'running', nome: 'Corrida', inicio: 1780000000000, duracao: 1800.4, distancia: 5000.6, subida: 12.4, fc_media: 150.2, fc_max: 170, calorias: 400.7, cadencia: 170 },
    { externo_id: 'garmin-1780100000', tipo: 'musculacao', chave: 'strength_training', nome: null, inicio: 1780100000000, duracao: 3600, exercicios: [{ categoria: 'SQUAT', sub: null, series: 3, reps: 30, peso_max_g: 40000, volume: 1 }] }, { externo_id: 'x' }],
  dias: [{ dia: '2026-06-09', passos: 9000, hrv_status: 'BALANCED' }, { dia: '2026-06-10', passos: '12', sono_seg: null }, { dia: 'ontem' }], ...o });
const resposta = (d) => ({ payload: { result: `Aviso\n\n<untrusted-data-a-1>\n${JSON.stringify([{ dados: d }])}\n</untrusted-data-a-1>\n\nfim` } });
test('criarGarmin no artifact: painel, importação, cache, intervalo e erros', async () => {
  const pedidos = [], mcp = { d: painel(), async callTool(s, t, a) { pedidos.push(a.query); if (this.falha) throw Object.assign(new Error('x'), { code: this.falha }); return resposta(this.d); } };
  const l = nova(), local = memoria(), agora = relogio(), g = criarGarmin({ mcp: () => Promise.resolve(mcp), local, loja: l, agora }); let avisos = 0; g.assinar(() => avisos++);
  assert.equal((await g.buscar()).buscou, false, 'desligado'); const [r, r2] = await Promise.all([g.ligar(), g.buscar({ pedido: true })]); assert.equal(r, r2); assert.deepEqual([r.novas, r.erro, pedidos.length], [1, null, 1]); assert.match(pedidos[0], /^select treino\.garmin_painel\(\d+\) as dados$/); assert.ok(avisos >= 2);
  const e = g.estado(); assert.equal(e.atividades.length, 2); assert.equal(e.atividades[0].tipo, 'musculacao'); assert.equal(e.atividades[0].exercicios[0].categoria, 'SQUAT'); assert.deepEqual(e.dias.map((d) => [d.dia, d.passos]), [['2026-06-10', 12], ['2026-06-09', 9000]]); assert.equal(e.dias[0].hrv, null); assert.equal(e.partes.sono, 'garmin_404');
  const [a] = l.estado().atividades; assert.deepEqual([a.duracao, a.distancia, a.subida, a.fcMedia, a.calorias], [1800, 5001, 12, 150, 401]);
  const g2 = criarGarmin({ mcp, local, loja: l, agora }); assert.deepEqual(g2.estado().dias, e.dias); assert.equal((await g2.buscar()).buscou, false); agora.t += 16 * MIN; assert.deepEqual((await g2.buscar()).novas, 0); l.excluirAtividade(a.id); await g2.buscar({ pedido: true }); assert.equal(l.estado().atividades.length, 0);
  mcp.falha = 'needs_reauth'; assert.equal((await g2.buscar({ pedido: true })).erro, 'needs_reauth'); assert.equal(g2.estado().dias.length, 2, 'erro não apaga o que já veio'); assert.match(explicar(g2.estado().erro), /venceu/); assert.equal((await criarGarmin({ mcp: async () => null, local: null }).ligar()).erro, 'sem_mcp');
  g2.desligar(); assert.equal(JSON.parse(local.m.get(CHAVE_AUTO)).ligado, false);
  const antigo = criarGarmin({ mcp: { callTool: async () => resposta(painel()) }, local: memoria([[CHAVE_AUTO, JSON.stringify({ ligado: true, em: T0, sucesso: 5, erro: null })]]), agora: relogio() }); assert.equal(antigo.estado().ligado, true); assert.equal((await antigo.buscar()).buscou, true, 'veio da V2, ainda sem painel: busca já');
  assert.throws(() => lerResposta({ result: '[]' }));
});
test('criarGarmin na PWA: mesmo JSON por rpc; pedir sincronização acompanha até chegar', async () => {
  let t = T0, n = 0; const chamadas = [], agora = relogio(), nuvem = { async rpc(f, a) { chamadas.push([f, a]); if (f === 'treino_pedir_garmin') return this.pedir ?? { pedido: true }; if (++n === 3) t += 1; return painel({ estado: { sucesso: T0, tentativa: t, erro: null, partes: {} } }); } };
  const g = criarGarmin({ nuvem, local: memoria(), agora, esperar: async () => {} }); await g.ligar(); const r = await g.pedirSincronizacao(); assert.deepEqual([r.pedido, r.concluido, r.erro, n], [true, true, null, 3]); assert.equal(g.estado().pedindo, false); assert.equal(g.estado().esperaAte, T0 + 300000); assert.deepEqual(chamadas[0], ['treino_garmin_painel', { dias: 365 }]);
  nuvem.pedir = { pedido: false, espera: 120 }; const s = await g.pedirSincronizacao(); assert.deepEqual([s.pedido, s.espera], [false, 120]); nuvem.rpc = async () => { throw Object.assign(new Error(), { code: 'offline' }); }; assert.equal((await g.pedirSincronizacao()).erro, 'offline'); assert.match(explicar('offline'), /internet/);
});

// ---------- nuvem ----------
function supabase() {
  const s = { docs: new Map(), renovacoes: 0, token: 0, valido: null, renovar: null, pedidos: [], pagina: 2, fora: false };
  s.buscar = async (url, o) => {
    if (s.fora) throw new TypeError('Failed to fetch'); await null; const u = new URL(url), corpo = o.body && JSON.parse(o.body), sim = (d, status = 200) => new Response(d === null ? null : JSON.stringify(d), { status }); s.pedidos.push([o.method, u.pathname]); assert.equal(o.headers.apikey, 'k');
    const novo = () => { s.token++; s.valido = `t${s.token}`; s.renovar = `r${s.token}`; return sim({ access_token: s.valido, refresh_token: s.renovar, expires_in: 3600, user: { id: 'u1', email: 'a@b.co' } }); };
    if (u.pathname === '/auth/v1/token') { if (u.searchParams.get('grant_type') === 'password') return corpo.password === 'ok' ? novo() : sim({ error_code: 'invalid_credentials' }, 400); s.renovacoes++; await new Promise((r) => setTimeout(r, 5)); return corpo.refresh_token === s.renovar ? novo() : sim({}, 400); }
    if (u.pathname === '/auth/v1/logout') return sim(null, 204); if (o.headers.Authorization !== `Bearer ${s.valido}`) return sim({}, 401); if (u.pathname.startsWith('/rest/v1/rpc/')) return sim({ f: u.pathname.split('/').pop(), corpo });
    if (o.method === 'POST') { assert.match(o.headers.Prefer, /merge-duplicates/); for (const d of corpo) s.docs.set(d.id, JSON.stringify(d.doc)); return sim(null, 201); }
    const id = u.searchParams.get('id') ?? '', l = [...s.docs].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, d]) => ({ id: k, doc: JSON.parse(d) })); return sim(id.startsWith('eq.') ? l.filter((x) => x.id === id.slice(3)) : l.filter((x) => !id || x.id > id.slice(3)).slice(0, s.pagina));
  };
  return s;
}
const NUVEM = (s, o = {}) => criarNuvem({ url: 'https://x.supabase.co/', chave: 'k', local: memoria(), buscar: s.buscar, ...o });
test('nuvem: entrar, sair, credenciais, offline, sem configuração', async () => {
  const s = supabase(), local = memoria(), n = NUVEM(s, { local }); const mudancas = []; n.assinar((x) => mudancas.push(x?.id ?? null));
  for (const [e, p] of [['x', 'ok'], ['a@b.co', ''], ['a@b.co', 'errada']]) await assert.rejects(n.entrar(e, p), { code: 'credenciais' }); assert.equal(n.sessao(), null); await assert.rejects(n.rpc('f'), { code: 'sem_login' });
  assert.deepEqual(await n.entrar(' a@b.co ', 'ok'), { id: 'u1', email: 'a@b.co' }); assert.deepEqual(NUVEM(s, { local }).sessao(), n.sessao()); assert.deepEqual(await n.rpc('treino_x', { dias: 3 }), { f: 'treino_x', corpo: { dias: 3 } });
  s.fora = true; await assert.rejects(n.rpc('f'), { code: 'offline' }); assert.ok(n.sessao(), 'sem internet não desloga'); await n.sair(); assert.equal(n.sessao(), null); assert.deepEqual(mudancas, ['u1', null]); assert.ok(!local.m.get('treino:nuvem'));
  const v = criarNuvem({}); assert.equal(v.configurada, false); await assert.rejects(v.entrar('a@b.co', 'x'), { code: 'nao_configurada' }); const { NUVEM: cfg } = await import('./config.js'); assert.deepEqual(Object.keys(cfg), ['url', 'chave']);
});
test('nuvem: renova uma vez só, com folga; 401 renova e repete; renovação recusada desloga', async () => {
  const s = supabase(), agora = relogio(), local = memoria(), n = NUVEM(s, { agora, local }); await n.entrar('a@b.co', 'ok'); agora.t += 3590000; await Promise.all([n.rpc('a'), n.rpc('b'), n.rpc('c')]); assert.equal(s.renovacoes, 1);
  s.valido = 'outro'; await Promise.all([n.rpc('a'), n.rpc('b')]).catch(() => {}); assert.equal(s.renovacoes, 2); assert.ok(n.sessao());
  s.renovar = 'nada'; s.valido = 'nada'; await assert.rejects(n.rpc('a'), { code: 'sem_login' }); assert.equal(n.sessao(), null);
  const q = NUVEM(s, { local: { getItem: () => null, setItem() { throw new Error('cheio'); } } }); await q.entrar('a@b.co', 'ok'); assert.ok(q.sessao()); await q.sair(); assert.equal(q.sessao(), null);
});
test('nuvem: a loja sincroniza dois aparelhos pelo adaptador, com páginas curtas', async () => {
  const s = supabase(), liga = async (l) => { const n = NUVEM(s); await n.entrar('a@b.co', 'ok'); await l.conectar(n.adaptador()); s.ultimo = n; return l; };
  const a = await liga(cheia()); assert.equal(a.estado().sync, 'salvo'); assert.ok(s.docs.size > 6); const c = await liga(nova()); assert.deepEqual(semSync(c.estado()), semSync(a.estado()));
  await s.ultimo.sair(); assert.throws(() => s.ultimo.adaptador(), { code: 'sem_login' }); c.salvarMedida({ peso: 70 }); await c.sincronizar(); assert.equal(c.estado().sync, 'erro'); assert.equal(c.estado().medidas.length, 2, 'fica guardado aqui');
});
test('fotos: detecta metadados em JPEG', () => {
  const seg = (m, n) => [0xff, m, 0, n + 2, ...Array(n).fill(1)], j = (...s) => Uint8Array.from([0xff, 0xd8, ...s.flat(), 0xff, 0xda, 0, 2]);
  assert.equal(temMetadados(j(seg(0xe0, 5))), false); assert.equal(temMetadados(j(seg(0xe0, 5), seg(0xe1, 9))), true); assert.equal(temMetadados(Uint8Array.of(1, 2, 3, 4)), null); assert.equal(temMetadados(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 9])), null);
});

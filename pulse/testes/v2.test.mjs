import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as D from './dados.js';
import { lerArquivo, mapearEsporte, TAMANHO_MAXIMO } from './garmin.js';
const { criarLoja } = D;

const T0 = new Date(2026, 5, 10, 18).getTime(), MIN = 60000;
const A = 'hipertrofia-A';
const memoria = (ini) => { const m = new Map(ini); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const relogio = (t = T0) => { const f = () => f.t; f.t = t; return f; };
const nova = (o = {}) => { const agora = o.agora ?? relogio(), local = o.local ?? memoria(); return Object.assign(criarLoja({ local, agora, esperaMs: 5, ...o }), { agora, local }); };
function remoto() {
  const m = new Map();
  return { m, async listar() { return { docs: [...m].map(([id, t]) => ({ id, dado: JSON.parse(t) })), confiavel: true }; }, async ler(id) { return m.has(id) ? JSON.parse(m.get(id)) : null; }, async gravar(id, d) { m.set(id, JSON.stringify(d)); } };
}
const amostra = JSON.parse(readFileSync(new URL('./amostra-v1.json', import.meta.url)));
/** O que a V1 mostrava tem de continuar igual; campos novos podem aparecer com valor vazio. */
function igualV1(atual) {
  const limpar = (e) => { const c = structuredClone(e); for (const g of [...c.fichas, ...c.sessoes, c.ativa]) for (const x of g.exercicios) { assert.equal(x.repsMin, null); assert.equal(x.ajuste, ''); delete x.repsMin; delete x.ajuste; for (const [k, v] of Object.entries({ primarios: [], secundarios: [], obs: '', equipamento: null, alvoRir: null, dbId: null })) { assert.deepEqual(x[k], v); delete x[k]; } }
    for (const s of [...c.sessoes, c.ativa]) { assert.equal(s.nota, ''); delete s.nota; }
    for (const [k, v] of Object.entries({ nome: '', tema: 'claro', metaSemana: null, usarRpe: false })) { assert.equal(c.ajustes[k], v); delete c.ajustes[k]; }
    return c; };
  for (const k of ['fichas', 'sessoes', 'ativa', 'ajustes']) assert.deepEqual(limpar(atual)[k], amostra.estado[k], k);
}

test('dados salvos pela V1 abrem sem perda e continuam editáveis', () => {
  const local = memoria(amostra.local), l = nova({ local, agora: relogio(T0 + 1e9) });
  igualV1(l.estado()); assert.deepEqual(l.estado().atividades, []); assert.equal(l.estado().atividadeAtiva, null);
  assert.ok(![...local.m.keys()].some((k) => k.includes('danificado')));
  l.concluirSerie('x2', { carga: 20, reps: 8 }); l.finalizar();
  assert.equal(nova({ local }).estado().sessoes[0].series.length, 3);
});
test('backup V1 importa sem perda; dados V1 no remoto também', async () => {
  const l = nova({ agora: relogio(T0 + 1e9) }); l.importar(amostra.backup); igualV1(l.estado());
  const r = remoto(); for (const [k, v] of amostra.local) if (k.startsWith('treino:v1:d:')) r.m.set(k.slice(12), v);
  const c = nova({ agora: relogio(T0 + 1e9) }); await c.conectar(r); igualV1(c.estado()); assert.equal(c.estado().sync, 'salvo');
});

test('formatos: duração, ritmo, distância', () => {
  for (const [t, n] of [['31:12', 1872], ['1:02:03', 3723], ['90:00', 5400], ['0:45', 45], ['2h48', 10080], ['2h', 7200], ['30 min', 1800], ['45 s', 45], ['1h05min', 3900], ['1min30s', 90], ['45', null], ['1:75', null], ['1:70:00', null], ['0:00', null], ['', null], ['h', null], ['abc', null], [null, null]]) assert.equal(D.lerDuracao(t), n, String(t));
  assert.equal(D.fmtDuracao(1872), '31:12'); assert.equal(D.fmtDuracao(10080), '2h48'); assert.equal(D.fmtDuracao(3600), '1h00'); assert.equal(D.fmtDuracao(45), '0:45');
  assert.equal(D.fmtRitmo(359.7), '6:00'); assert.equal(D.fmtRitmo(null), '');
  assert.deepEqual([5200, 5000, 5250, 400, 10240].map(D.fmtDistancia), ['5,2', '5,0', '5,25', '0,4', '10,24']); assert.equal(D.fmtDistancia(null), '');
  assert.equal(D.ritmo({ distancia: 5200, duracao: 1872 }), 360); assert.equal(D.ritmo({ distancia: null, duracao: 60 }), null);
});

test('cronômetro: pausas, fechar o app no meio, relógio que volta', () => {
  const l = nova(), a = l.agora; l.comecarAtividade({ tipo: 'esteira', meta: 1800 });
  a.t += 10 * MIN; l.pausarAtividade(); l.pausarAtividade(); a.t += 5 * MIN;
  const l2 = nova({ local: l.local, agora: a }); assert.equal(D.duracaoAtiva(l2.estado().atividadeAtiva, a.t), 600);
  a.t += 60 * MIN; assert.equal(D.duracaoAtiva(l2.estado().atividadeAtiva, a.t), 600);
  l2.retomarAtividade(); l2.retomarAtividade(); a.t += 7 * MIN + 400;
  const l3 = nova({ local: l.local, agora: a }); assert.equal(D.duracaoAtiva(l3.estado().atividadeAtiva, a.t), 1020);
  assert.throws(() => l3.comecarAtividade({ tipo: 'corrida' }), /andamento/);
  a.t -= 200 * MIN; assert.equal(D.duracaoAtiva(l3.estado().atividadeAtiva, a.t), 0); l3.pausarAtividade(); assert.ok(nova({ local: l.local }).estado().atividadeAtiva);
});
test('concluir: recordes, anterior, erro não perde o cronômetro, concluir em pausa', () => {
  const l = nova(), a = l.agora;
  const correr = (min, dados, tipo = 'corrida', nome) => { l.comecarAtividade({ tipo, nome }); a.t += min * MIN; const r = l.concluirAtividade(dados); a.t += 1e8; return r; };
  let r = correr(30, { distancia: 5000 }); assert.deepEqual(r.recordes, []); assert.equal(r.anterior, null); assert.equal(r.atividade.duracao, 1800); assert.equal(r.atividade.nome, 'Corrida na rua');
  r = correr(35, { distancia: 6000, nota: 'boa', tipo: 'outra', inicio: 1 }); assert.deepEqual(r.recordes, [{ tipo: 'maisLonge', valor: 6000, anterior: 5000 }, { tipo: 'melhorRitmo', valor: 350, anterior: 360 }]);
  assert.equal(r.atividade.tipo, 'corrida'); assert.equal(r.anterior.distancia, 5000);
  assert.deepEqual(correr(1, { distancia: 500 }).recordes, []);
  correr(20, { distancia: 100 }, 'outra', 'Natação'); assert.deepEqual(correr(20, { distancia: 900 }, 'outra', 'Remo').recordes, []);
  l.comecarAtividade({ tipo: 'trilha' }); a.t += 10 * MIN; l.pausarAtividade(); a.t += MIN;
  assert.throws(() => l.concluirAtividade({ distancia: 'x' }), /Distância/); assert.ok(l.estado().atividadeAtiva);
  assert.equal(l.concluirAtividade().atividade.duracao, 600); assert.equal(l.estado().atividadeAtiva, null);
  l.comecarAtividade({ tipo: 'escada' }); l.descartarAtividade(); assert.equal(l.estado().atividadeAtiva, null); assert.equal(l.estado().atividades.length, 6);
  const e = l.estado(); assert.equal(D.recordesAtividade(e, 'corrida').maisLonge.distancia, 6000); assert.equal(D.evolucaoAtividade(e, ['corrida', 'trilha']).length, 4);
});
test('salvar no passado, editar, excluir; não altera o rodízio; resumo da semana', () => {
  const l = nova(), a = l.agora, seg = T0 - 2 * 864e5;
  const s = l.salvarAtividade({ tipo: 'corrida', inicio: seg, duracao: 1800, distancia: 5000 });
  l.salvarAtividade({ id: s.id, nota: 'vento' }); assert.equal(l.estado().atividades[0].distancia, 5000); assert.equal(l.estado().atividades[0].nota, 'vento');
  assert.equal(D.treinoSugerido(l.estado()).letra, 'A');
  const t = l.comecar(A); l.concluirSerie(t.exercicios[0].id, { carga: 10, reps: 10 }); l.finalizar();
  const r = D.resumoSemana(l.estado(), new Date(T0)); assert.equal(new Date(r.inicioSemana).getDay(), 1);
  assert.deepEqual([r.treinos, r.series, r.volume, r.atividades, r.distancia, r.duracao], [1, 1, 100, 1, 5000, 1800]); assert.deepEqual(r.dias[0].atividades, ['corrida']); assert.deepEqual(r.dias[2].treinos, ['A']);
  for (const x of [{ tipo: 'voo' }, { tipo: 'constructor' }, { duracao: 0 }, { inicio: a.t + 1e7 }, { distancia: -1 }, { fcMedia: 900 }]) assert.throws(() => l.salvarAtividade({ tipo: 'corrida', inicio: seg, duracao: 60, ...x }));
  l.excluirAtividade(s.id); assert.equal(l.estado().atividades.length, 0);
});

test('tempo e cardio na ficha: validação, volume, recordes, sugestão', () => {
  const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [{ id: 'p', nome: 'Prancha', tipo: 'tempo', reps: 45 }, { id: 'c', nome: 'Esteira', tipo: 'cardio', reps: 1200, series: 4 }, { id: 'b', nome: 'Supino', tipo: 'barra', repsMin: 8, reps: 12, ajuste: ' banco no 4 ' }] });
  const [p, c, b] = l.estado().fichas.find((f) => f.id === 'f').exercicios;
  assert.equal(c.series, 1); assert.equal(b.repsMin, 8); assert.equal(b.ajuste, 'banco no 4'); assert.equal(p.repsMin, null);
  assert.throws(() => l.salvarFicha({ letra: 'G', exercicios: [{ nome: 'X', repsMin: 15, reps: 12 }] }), /mínimo/); assert.throws(() => l.salvarFicha({ letra: 'G', exercicios: [{ nome: 'X', ajuste: 'a'.repeat(201) }] }));
  l.comecar('f'); assert.deepEqual(D.sugestaoSerie(l.estado(), 'p'), { carga: 0, reps: 45 }); assert.deepEqual(D.sugestaoSerie(l.estado(), 'c'), { carga: 0, reps: 1200 });
  l.concluirSerie('p', { carga: 10, reps: 40 }); l.concluirSerie('p', { reps: 50 }); l.concluirSerie('b', { carga: 50, reps: 10 });
  const s = l.concluirSerie('c', { reps: 1260, distancia: 3400 }); l.editarSerie(s.id, { distancia: '3500' });
  l.agora.t += MIN; assert.equal(l.finalizar().volume, 500);
  const e = l.estado(); assert.equal(D.recordes(e).find((r) => r.exId === 'p').reps, 50); assert.deepEqual(D.evolucao(e, 'p').map((x) => x.reps), [50]); assert.equal(D.ultimaVez(e, 'c').series[0].distancia, 3500);
  l.agora.t += 1e8; l.comecar('f'); l.concluirSerie('p', { carga: 0, reps: 61 }); const n = l.trocarExercicio('b', { nome: 'Isometria', tipo: 'tempo' }); assert.equal(n.reps, 30);
  const fim = l.finalizar(); assert.deepEqual([fim.recordes[0].reps, fim.recordes[0].anterior.reps, fim.recordes[0].tipo], [61, 50, 'tempo']);
  // mudar o tipo do exercício não mistura repetições antigas com segundos
  l.salvarFicha({ id: 'f', letra: 'F', exercicios: [{ ...p, tipo: 'corpo', reps: 12 }] }); assert.equal(D.ultimaVez(l.estado(), 'p'), null);
  assert.equal(nova({ local: l.local }).estado().sessoes[1].series.length, 4);
});

test('sugestão de carga', () => {
  const caso = (treinos, ex = {}) => {
    const l = nova(); l.salvarFicha({ id: 'f', letra: 'F', exercicios: [{ id: 'e', nome: 'Leg', tipo: 'maquina', series: 2, repsMin: 8, reps: 12, ...ex }] });
    for (const t of treinos) { l.comecar('f'); for (const [carga, reps] of t) l.concluirSerie('e', { carga, reps }); l.agora.t += 1e8; l.finalizar(); }
    return D.sugestaoCarga(l.estado(), 'e');
  };
  const ok = [[40, 12], [40, 13]];
  const s = caso([ok, ok]); assert.equal(s.de, 40); assert.equal(s.para, 45); assert.match(s.motivo, /40 kg/);
  assert.equal(caso([ok, ok], { tipo: 'halter' }).para, 41); assert.equal(caso([ok, ok], { reps: '8-12', repsMin: null }).para, 45);
  assert.equal(caso([ok]), null); assert.equal(caso([ok, [[40, 12]]]), null); assert.equal(caso([ok, [[40, 12], [40, 11]]]), null);
  assert.equal(caso([[[35, 12], [35, 12]], ok]), null); assert.equal(caso([ok, [[40, 12], [45, 12]]]), null); assert.equal(caso([ok, ok], { tipo: 'corpo' }), null); assert.equal(caso([]), null);
});

test('backup com atividades e cronômetro; sincroniza um doc por atividade; exclusão não volta', async () => {
  const l = nova(); l.salvarAtividade({ tipo: 'corrida', inicio: T0 - 1e8, duracao: 1800, distancia: 5000 }); l.comecarAtividade({ tipo: 'trilha' }); l.agora.t += 1000; l.pausarAtividade();
  const c = nova(); c.importar(l.exportar()); assert.deepEqual(c.estado().atividades, l.estado().atividades); assert.deepEqual(c.estado().atividadeAtiva, l.estado().atividadeAtiva);
  const ruim = JSON.parse(l.exportar()); ruim.atividades[0].duracao = 'x'; const antes = c.exportar(); assert.throws(() => c.importar(JSON.stringify(ruim))); assert.equal(c.exportar(), antes);
  const r = remoto(), d = nova({ agora: relogio(T0 + 1e6) }); await l.conectar(r); await d.conectar(r); assert.equal([...r.m.keys()].filter((k) => k.startsWith('atividade-')).length, 2);
  l.concluirAtividade({ distancia: 800 }); d.retomarAtividade(); await l.sincronizar(); await d.sincronizar(); await l.sincronizar();
  for (const x of [l, d]) { assert.equal(x.estado().atividadeAtiva, null); assert.equal(x.estado().atividades[0].distancia, 800); }
  d.excluirAtividade(d.estado().atividades[1].id); await d.sincronizar(); await l.sincronizar(); assert.equal(l.estado().atividades.length, 1);
});

// ---------- Garmin ----------
const Z = (ms) => new Date(ms).toISOString();
const G0 = Date.UTC(2026, 4, 3, 9, 0, 0);
const pontoTcx = (s, { d, alt, hr, gps = true } = {}) => `<Trackpoint><Time>${Z(G0 + s * 1000)}</Time>${gps ? '<Position><LatitudeDegrees>-23.5</LatitudeDegrees><LongitudeDegrees>-46.6</LongitudeDegrees></Position>' : ''}${alt === undefined ? '' : `<AltitudeMeters>${alt}</AltitudeMeters>`}${d === undefined ? '' : `<DistanceMeters>${d}</DistanceMeters>`}${hr ? `<HeartRateBpm><Value>${hr}</Value></HeartRateBpm>` : ''}<Extensions><ns3:TPX><ns3:Speed>2.9</ns3:Speed></ns3:TPX></Extensions></Trackpoint>`;
const volta = (s, t, d, fc, pts = '') => `<Lap StartTime="${Z(G0 + s * 1000)}"><TotalTimeSeconds>${t}</TotalTimeSeconds>${d === null ? '' : `<DistanceMeters>${d}</DistanceMeters>`}<Calories>1</Calories>${fc ? `<AverageHeartRateBpm><Value>${fc[0]}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${fc[1]}</Value></MaximumHeartRateBpm>` : ''}<Track>${pts}</Track></Lap>`;
const tcx = (voltas, sport = 'Running', p = '') => `\uFEFF<?xml version="1.0" encoding="UTF-8"?>\n<${p}TrainingCenterDatabase xmlns:ns3="x" xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><${p}Activities><${p}Activity Sport="${sport}"><${p}Id>${Z(G0)}</${p}Id>${voltas}<Creator><Name>Forerunner 255</Name><UnitId>1</UnitId></Creator></${p}Activity></${p}Activities></${p}TrainingCenterDatabase>`;
const gpx = (segs, tipo = 'running', nome = 'S&#227;o Paulo &amp; <![CDATA[<b>]]>') => `<?xml version="1.0"?><gpx creator="Garmin > Connect" xmlns:ns3="y"><metadata><time>${Z(G0)}</time></metadata><trk><name>${nome}</name><type>${tipo}</type>${segs.map((s) => `<trkseg>${s}</trkseg>`).join('')}</trk></gpx>`;
const pt = (s, lat, ele, hr) => `<trkpt lat="${lat}" lon='-46.6'>${ele === undefined ? '' : `<ele>${ele}</ele>`}<time>${Z(G0 + s * 1000)}</time>${hr ? `<extensions><ns3:TrackPointExtension><ns3:hr>${hr}</ns3:hr></ns3:TrackPointExtension></extensions>` : ''}</trkpt>`;

test('TCX: várias voltas, pausa fora do tempo, FC ponderada, subida sem ruído', () => {
  const alts = [100, 101, 100, 101.5, 104, 103, 102, 110]; // +4 e +8
  const [a, ...resto] = lerArquivo(tcx(volta(0, 300.4, 1000, [140, 150], alts.map((alt, i) => pontoTcx(i * 40, { alt })).join('')) + volta(900, 600.2, 2000.6, [155, 171]) + volta(1500, 100, 300, null)), 'a.tcx');
  assert.equal(resto.length, 0);
  assert.deepEqual(a, { id: null, tipo: 'corrida', inicio: G0, duracao: 1001, distancia: 3301, subida: 12, inclinacao: null, nivel: null, fcMedia: 150, fcMax: 171, calorias: 3, nota: '', origem: 'garmin', externoId: `garmin-${G0 / 1000}` });
});
test('TCX: sem distância, esteira sem GPS, namespace com prefixo, FC só nos pontos', () => {
  assert.equal(lerArquivo(tcx(volta(0, 60, null), 'Other'))[0].distancia, null); assert.equal(lerArquivo(tcx(volta(0, 60, null), 'Other'))[0].tipo, 'outra');
  const e = lerArquivo(tcx(volta(0, 60, 0, null, pontoTcx(0, { gps: false, hr: 100 }) + pontoTcx(60, { gps: false, d: 200, hr: 120 }))))[0];
  assert.deepEqual([e.tipo, e.distancia, e.subida, e.fcMedia, e.fcMax], ['esteira', 200, null, 110, 120]);
  assert.equal(lerArquivo(tcx(volta(0, 60, 9), 'Biking', 'tcx:'))[0].tipo, 'bicicleta');
});
test('GPX: haversine, segmentos, pausa no tempo total, FC e nome', () => {
  const g = lerArquivo(gpx([pt(0, 0, 10, 100) + pt(300, 0.01, 10.5, 140), pt(900, 0.02, 20) + pt(1200, 0.03)]), 'x.gpx')[0];
  assert.ok(Math.abs(g.distancia - 2224) <= 1, g.distancia); assert.equal(g.duracao, 1200); assert.equal(g.subida, 10); assert.equal(g.fcMedia, 120); assert.equal(g.nome, 'São Paulo & <b>');
  const m = lerArquivo(gpx([pt(0, 1) + pt(60, 1)]))[0]; assert.equal(m.distancia, null); assert.equal(m.subida, null);
});
test('esportes', () => {
  for (const [e, t] of [['Running', 'corrida'], ['treadmill_running', 'esteira'], ['trail_running', 'trilha'], ['hiking', 'trilha'], ['walking', 'caminhada'], ['lap_swimming', 'natacao'], ['elliptical', 'eliptico'], ['indoor_walking', 'caminhada'], ['mountain_biking', 'bicicleta'], ['Biking', 'bicicleta'], ['stair_climbing', 'escada'], ['strength_training', 'outra'], [undefined, 'outra']]) assert.equal(mapearEsporte(e), t, e);
});
test('arquivos inválidos: erro claro em português, sem travar', () => {
  const bom = tcx(volta(0, 60, 100));
  for (const [t, n, re] of [['', '', /vazio/], [null, '', /ler/], ['oi', '', /TCX ou GPX/], ['<html></html>', '', /TCX ou GPX/], ['PK\x03\x04', 'a.zip', /compactado/], ['\x0e\x10abcdef.FIT', 'a.fit', /FIT/],
    [bom.slice(0, -40), '', /danificado/], [bom.replace('</Lap>', '</Lip>'), '', /danificado/], ['<gpx><trk a=b></trk></gpx>'.replace('trk a', 'trk><trkseg><trkpt a').replace('</trk>', '</trkpt></trkseg></trk>'), '', /danificado/],
    ['<!DOCTYPE x [<!ENTITY a "b">]><gpx>&a;</gpx>', '', /DOCTYPE/], ['<gpx></gpx>', '', /nenhuma/], [`<gpx><trk><trkseg><trkpt lat="1" lon="1"/></trkseg></trk></gpx>`, '', /horários/],
    ['<TrainingCenterDatabase><Courses></Courses></TrainingCenterDatabase>', '', /nenhuma/], [tcx(''), '', /duração/], [tcx(volta(0, '1e999', 'NaN')), '', /duração/], [`<gpx>${'<a>'.repeat(1e5)}`, '', /danificado/],
    ['<gpx>' + '<'.repeat(1e6), '', /danificado/], ['<gpx ' + 'a '.repeat(1e6), '', /danificado/], ['<gpx>' + ' '.repeat(TAMANHO_MAXIMO), '', /25 MB/]]) assert.throws(() => lerArquivo(t, n), re, String(t).slice(0, 60));
});
test('arquivo grande (~24 MB) lê em poucos segundos', () => {
  const p = []; let n = 0; for (let i = 0; n < 23.5 * 2 ** 20; i++) { p.push(pontoTcx(i, { d: i * 3, alt: 700 + (i % 2), hr: 150 })); n += p.at(-1).length; }
  const t = tcx(volta(0, p.length, p.length * 3, [150, 160], p.join(''))); assert.ok(t.length < TAMANHO_MAXIMO);
  const t0 = performance.now(), a = lerArquivo(t)[0], ms = performance.now() - t0; assert.equal(a.duracao, p.length); assert.equal(a.subida, 0); assert.ok(ms < 8000, `${ms} ms`);
  console.log(`# ${(t.length / 2 ** 20).toFixed(1)} MB em ${Math.round(ms)} ms`);
});
test('importar duas vezes, em TCX e GPX, em dois aparelhos, ou já anotada à mão: não duplica', async () => {
  const t = lerArquivo(tcx(volta(0, 1200, 4000))), g = lerArquivo(gpx([pt(4, 0) + pt(1300, 0.036)]));
  const l = nova(); assert.deepEqual(l.importarAtividades(t), { novas: 1, repetidas: 0 }); assert.deepEqual(l.importarAtividades(t), { novas: 0, repetidas: 1 }); assert.deepEqual(l.importarAtividades(g), { novas: 0, repetidas: 1 });
  assert.deepEqual(nova({ local: l.local }).importarAtividades([...t, ...t]), { novas: 0, repetidas: 2 });
  l.salvarAtividade({ id: l.estado().atividades[0].id, tipo: 'trilha' }); assert.equal(l.importarAtividades(t).repetidas, 1);
  const r = remoto(), d = nova(); d.importarAtividades(t); await l.conectar(r); await d.conectar(r); assert.equal(d.estado().atividades.length, 1);
  l.excluirAtividade(l.estado().atividades[0].id); l.agora.t += 1; assert.equal(l.importarAtividades(t).novas, 1);
  const m = nova(); m.salvarAtividade({ tipo: 'corrida', inicio: G0 + 4 * MIN, duracao: 1200 }); assert.equal(m.importarAtividades(t).repetidas, 1);
  const o = nova(); o.salvarAtividade({ tipo: 'corrida', inicio: G0 + 6 * MIN, duracao: 1200 }); assert.equal(o.importarAtividades(t).novas, 1);
  assert.throws(() => o.importarAtividades([t[0], { tipo: 'x' }])); assert.equal(o.estado().atividades.length, 2);
});

test('ajuste da máquina: vale na ficha e no treino aberto, sem conferir a ficha', () => {
  const l = nova(), id = l.estado().fichas[0].exercicios[0].id;
  l.comecar(A); l.ajustarMaquina(id, 'Banco no 4');
  const { fichas, ativa } = l.estado();
  assert.equal(fichas.find((f) => f.id === A).exercicios[0].ajuste, 'Banco no 4');
  assert.equal(ativa.exercicios[0].ajuste, 'Banco no 4');
  assert.equal(fichas.find((f) => f.id === A).confirmar, true);
  assert.equal(fichas.length, 3);
  assert.throws(() => l.ajustarMaquina('nada', 'x'), /encontrado/);
  l.descartar?.();
});

test('Garmin automático: lê a resposta, importa e não ressuscita excluída', async () => {
  const { lerResposta, explicar } = await import('./garmin-auto.js');
  const linhas = [{ dados: { estado: { sucesso: 5, erro: null }, atividades: [['garmin-1798200000', 'corrida', 'Corrida </untrusted-data-x>', 1798200000000, 1872, 5201, 31, 151, 172], ['garmin-1798100000', 'esteira', '', 1798100000000, 1500, null, null, null, null]] } }];
  const texto = `Aviso <untrusted-data-a-1> limites.\n\n<untrusted-data-a-1>\n${JSON.stringify(linhas)}\n</untrusted-data-a-1>\n\nUse <untrusted-data-a-1> fim.`;
  for (const p of [{ result: texto }, JSON.stringify({ result: texto }), texto]) assert.equal(lerResposta(p).atividades.length, 2);
  assert.throws(() => lerResposta({ result: 'nada' }));
  assert.match(explicar('sem_chave'), /chave/);
  const l = nova(), a = lerResposta({ result: texto }).atividades;
  assert.deepEqual(l.importarAtividades(a, { automatico: true }), { novas: 2, repetidas: 0 });
  l.excluirAtividade(l.estado().atividades[0].id); l.agora.t += 1;
  assert.equal(l.importarAtividades(a, { automatico: true }).novas, 0); assert.equal(l.estado().atividades.length, 1);
  assert.equal(l.importarAtividades(a).novas, 1);
});

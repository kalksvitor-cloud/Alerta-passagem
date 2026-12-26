import test from 'node:test'; import assert from 'node:assert/strict';
import { converter, tipoDe, entrar, atividades, parte, fatias } from './garmin-api.js';
const A = (x = {}) => ({ activityName: 'Corrida', beginTimestamp: 1798200000000, duration: 1872.4, distance: 5200.7, averageHR: 151, maxHR: 172, elevationGain: 31, calories: 402.6, activityType: { typeKey: 'running' }, startLatitude: -19.9, ownerFullName: 'X', ...x });
test('converte, sem local nem dono', () => {
  const c = converter(A()); assert.equal(c.externo_id, 'garmin-1798200000'); assert.equal(c.distancia, 5201); assert.equal(c.calorias, 403); assert.ok(!/X|19\.9/.test(JSON.stringify(c)));
  const m = converter(A({ activityType: { typeKey: 'strength_training' }, distance: 0, summarizedExerciseSets: [{ category: 'SQUAT', sets: 3, reps: 36, maxWeight: 40000 }] }));
  assert.equal(m.tipo, 'musculacao'); assert.equal(m.exercicios[0].series, 3); assert.equal(m.distancia, null);
  assert.deepEqual(['walking', 'hiking', 'lap_swimming', 'elliptical', 'road_biking', 'treadmill_running', 'yoga'].map(tipoDe), ['caminhada', 'trilha', 'natacao', 'eliptico', 'bicicleta', 'esteira', 'outra']);
  assert.equal(converter(null), null); assert.equal(converter(A({ duration: 0 })), null);
});
const falso = (resp, st = 200) => { const v = []; return Object.assign(async (u, o) => { v.push([u, o]); if (o.method === 'POST') return new Response('jwt', { status: st }); const r = resp(u); return r instanceof Response ? r : Response.json(r); }, { v }); };
test('entra, pagina, 204 e erros', async () => {
  let n = 0; const p = falso(() => (n++ ? [A({ beginTimestamp: 1798400000000 })] : [A(), A({ beginTimestamp: 1798300000000 })]));
  const ler = await entrar('K', p); assert.equal((await atividades(ler, 'a', 'b', 2)).length, 3); assert.equal(p.v[0][1].headers.Authorization, 'ApiKey K'); assert.equal(p.v[1][1].headers.Authorization, 'Bearer jwt');
  await assert.rejects(entrar('K', falso(() => null, 401)), /chave_recusada/);
  const vazio = await entrar('K', falso(() => new Response(null, { status: 204 })));
  for (const x of ['resumo', 'sono', 'hrv', 'vo2', 'peso']) assert.deepEqual(await parte(vazio, x, '2026-12-01', '2026-12-05'), []);
  await assert.rejects(parte(await entrar('K', falso(() => new Response('', { status: 429 }))), 'sono', '2026-12-01', '2026-12-05'), /garmin_429/);
});
test('dias: leitura e fatias', async () => {
  assert.deepEqual(fatias('2026-01-01', '2026-02-05', 28), [['2026-01-01', '2026-01-28'], ['2026-01-29', '2026-02-05']]);
  const com = async (n, r) => parte(await entrar('K', falso(() => r)), n, '2026-12-01', '2026-12-02');
  const [r] = await com('resumo', { data: [{ calendarDate: '2026-12-01', movement: { steps: { value: 8000, goal: 9000 } }, heartRate: { restingValue: 55 }, stress: { avgLevel: -1 } }] });
  assert.deepEqual([r.passos, r.fc_repouso, r.estresse, r.spo2], [8000, 55, null, null]);
  const [s] = await com('sono', [{ calendarDate: '2026-12-01', sleepTimeSeconds: 27000, sleepStartTimestampGMT: 1798200000000, sleepScores: { overall: { value: 80 } } }, { calendarDate: '2026-12-02', sleepTimeSeconds: null }]);
  assert.deepEqual([s.sono_nota, s.sono_inicio], [80, 1798200000000]);
  assert.equal((await com('hrv', { hrvSummaries: [{ calendarDate: '2026-12-01', lastNightAvg: 48, baseline: { balancedLow: 40, balancedUpper: 60 } }] }))[0].hrv, 48);
  assert.equal((await com('vo2', [{ generic: { calendarDate: '2026-12-01', vo2MaxPreciseValue: 44.26 } }]))[0].vo2max, 44.3);
  assert.deepEqual(await com('peso', [{ calendarDate: '2026-12-01', weight: 82500, date: 2 }, { calendarDate: '2026-12-01', weight: 83, date: 1 }]), [{ dia: '2026-12-01', peso_kg: 82.5 }]);
  await assert.rejects(com('sono', { erro: 1 }), /resposta_inesperada/);
});

// API pessoal oficial da Garmin (developer.garmin.com/gc-developer-program/personal). So leitura.
// Guarda so o que o app mostra: nada de percurso, local, nome de usuario ou resposta bruta.
export const BASE = 'https://personal.connectapi.garmin.com';
const num = (v, min, max, casas = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10 ** casas) / 10 ** casas : null);
const diaOk = (d) => (/^\d{4}-\d\d-\d\d$/.test(String(d ?? '').slice(0, 10)) ? String(d).slice(0, 10) : null);
const CORRIDA = new Set(['running', 'street_running', 'track_running', 'trail_running', 'ultra_run', 'virtual_run', 'obstacle_run']);

export function tipoDe(chave) {
  const k = String(chave ?? '').toLowerCase();
  if (/strength/.test(k)) return 'musculacao';
  if (k === 'treadmill_running' || k === 'indoor_running') return 'esteira';
  if (CORRIDA.has(k)) return 'corrida';
  if (/hiking|rucking|mountaineering/.test(k)) return 'trilha';
  if (/walking/.test(k)) return 'caminhada';
  if (/cycling|biking|bmx|cyclocross/.test(k)) return 'bicicleta';
  if (/swimming/.test(k)) return 'natacao';
  if (/elliptical/.test(k)) return 'eliptico';
  if (/stair_climbing|floor_climbing/.test(k)) return 'escada';
  return 'outra';
}
function instante(ms, texto) {
  const n = num(typeof ms === 'string' && /^\d{12,14}$/.test(ms) ? Number(ms) : ms, 631152000000, 4102444800000);
  if (n !== null) return n;
  if (!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d/.test(String(texto ?? ''))) return null;
  const t = Date.parse(String(texto).slice(0, 19).replace(' ', 'T') + 'Z');
  return Number.isFinite(t) ? t : null;
}
export function converter(a) {
  if (!a || typeof a !== 'object') return null;
  const chave = String(a.activityType?.typeKey ?? '').toLowerCase().slice(0, 60);
  const inicio = instante(a.beginTimestamp, a.startTimeGMT), duracao = num(a.duration, 1, 864000);
  if (inicio === null || duracao === null) return null;
  const ex = Array.isArray(a.summarizedExerciseSets) ? a.summarizedExerciseSets.slice(0, 60).map((e) => ({
    categoria: String(e?.category ?? '').slice(0, 60), sub: e?.subCategory ? String(e.subCategory).slice(0, 60) : null,
    series: num(e?.sets, 0, 1000), reps: num(e?.reps, 0, 100000), peso_max_g: num(e?.maxWeight, 0, 1e7), volume: num(e?.volume, 0, 1e9),
  })) : null;
  return {
    externo_id: `garmin-${Math.floor(inicio / 1000)}`, // igual ao dos arquivos TCX/GPX/FIT: nao duplica
    tipo: tipoDe(chave), chave, nome: String(a.activityName ?? '').slice(0, 120), inicio, duracao,
    distancia: num(a.distance, 1, 2000000), subida: num(a.elevationGain, 0, 100000),
    fc_media: num(a.averageHR, 20, 260), fc_max: num(a.maxHR, 20, 260), calorias: num(a.calories, 1, 50000),
    cadencia: num(a.averageRunningCadenceInStepsPerMinute ?? a.averageBikingCadenceInRevPerMinute, 1, 400),
    efeito_aerobico: num(a.aerobicTrainingEffect, 0, 10, 1), efeito_anaerobico: num(a.anaerobicTrainingEffect, 0, 10, 1),
    carga_treino: num(a.activityTrainingLoad, 0, 10000), series: num(a.activeSets ?? a.totalSets, 0, 1000), reps: num(a.totalReps, 0, 100000),
    exercicios: ex?.length ? ex : null,
  };
}
const itens = (r) => (Array.isArray(r) ? r : r === null ? [] : null);
/** Cada leitor devolve [{dia, ...colunas}] ou lanca 'resposta_inesperada'. */
export const LEITORES = {
  resumo(r) {
    const l = r === null ? [] : itens(r?.data ?? null);
    if (!l) throw new Error('resposta_inesperada');
    return l.map((d) => ({
      dia: diaOk(d.calendarDate), passos: num(d.movement?.steps?.value, 0, 300000), meta_passos: num(d.movement?.steps?.goal, 1, 300000),
      distancia: num(d.movement?.steps?.distanceInMeters, 0, 500000), andares: num(d.movement?.floorsAscended?.value, 0, 5000),
      kcal_total: num(d.calories?.burnedTotal, 1, 50000), kcal_ativas: num(d.calories?.burnedActive, 0, 50000),
      fc_repouso: num(d.heartRate?.restingValue, 20, 200), fc_min: num(d.heartRate?.minValue, 20, 260), fc_max: num(d.heartRate?.maxValue, 20, 260),
      estresse: num(d.stress?.avgLevel, 0, 100), bateria_min: num(d.bodyBattery?.minValue, 0, 100), bateria_max: num(d.bodyBattery?.maxValue, 0, 100),
      min_moderados: num(d.intensityMinutes?.moderate, 0, 1440), min_vigorosos: num(d.intensityMinutes?.vigorous, 0, 1440),
      respiracao: num(d.respiration?.avgValue, 3, 60), spo2: num(d.pulseOx?.avgValue, 50, 100),
    }));
  },
  sono(r) {
    const l = itens(r);
    if (!l) throw new Error('resposta_inesperada');
    return l.filter((d) => num(d?.sleepTimeSeconds, 1, 86400)).map((d) => ({
      dia: diaOk(d.calendarDate), sono_seg: num(d.sleepTimeSeconds, 1, 86400), sono_profundo: num(d.deepSleepSeconds, 0, 86400), sono_leve: num(d.lightSleepSeconds, 0, 86400),
      sono_rem: num(d.remSleepSeconds, 0, 86400), sono_acordado: num(d.awakeSleepSeconds, 0, 86400), sono_nota: num(d.sleepScores?.overall?.value, 0, 100),
      sono_inicio: instante(d.sleepStartTimestampGMT, d.sleepStartTimestampGMT), sono_fim: instante(d.sleepEndTimestampGMT, d.sleepEndTimestampGMT),
    }));
  },
  hrv(r) {
    const l = r === null ? [] : itens(r?.hrvSummaries ?? null);
    if (!l) throw new Error('resposta_inesperada');
    return l.map((d) => ({
      dia: diaOk(d.calendarDate), hrv: num(d.lastNightAvg, 1, 400), hrv_semana: num(d.weeklyAvg, 1, 400), hrv_status: d.status ? String(d.status).slice(0, 40) : null,
      hrv_base_min: num(d.baseline?.balancedLow, 1, 400), hrv_base_max: num(d.baseline?.balancedUpper, 1, 400),
    }));
  },
  vo2(r) {
    const l = itens(r);
    if (!l) throw new Error('resposta_inesperada');
    return l.map((d) => { const v = d?.generic ?? d?.cycling; return { dia: diaOk(v?.calendarDate), vo2max: num(v?.vo2MaxPreciseValue ?? v?.vo2MaxValue, 5, 100, 1) }; }).filter((d) => d.vo2max !== null);
  },
  peso(r) {
    const l = itens(r);
    if (!l) throw new Error('resposta_inesperada');
    const v = new Map(); // o ultimo do dia
    for (const d of [...l].sort((a, b) => (a?.date ?? 0) - (b?.date ?? 0))) { const p = num(d?.weight > 1000 ? d.weight / 1000 : d?.weight, 20, 400, 1); if (p !== null) v.set(diaOk(d.calendarDate), p); }
    return [...v].map(([dia, peso_kg]) => ({ dia, peso_kg }));
  },
};
const PARTES = {
  resumo: [350, (a, b) => `/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`],
  sono: [28, (a, b) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`],
  hrv: [28, (a, b) => `/hrv-service/hrv/daily/${a}/${b}`],
  vo2: [28, (a, b) => `/metrics-service/metrics/maxmet/daily/${a}/${b}`],
  peso: [350, (a, b) => `/weight-service/weight/all/${a}/${b}`],
};
export const dia = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Intervalos [de, ate] de ate `n` dias, inclusivos e sem buracos nem repeticao. */
export function fatias(de, ate, n) {
  const f = [];
  for (let a = Date.parse(de); a <= Date.parse(ate); a += n * 864e5) f.push([dia(a), dia(Math.min(a + (n - 1) * 864e5, Date.parse(ate)))]);
  return f;
}
export async function entrar(chave, pedir = fetch) {
  const t = await pedir(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { Authorization: `ApiKey ${chave}` } });
  if (t.status === 401 || t.status === 403) throw new Error('chave_recusada');
  if (!t.ok) throw new Error(`garmin_${t.status}`);
  const token = (await t.text()).trim().replace(/^"|"$/g, '');
  if (!token) throw new Error('sem_token');
  return async (caminho) => {
    const r = await pedir(BASE + caminho, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    if (r.status === 204) return null;
    if (!r.ok) throw new Error(`garmin_${r.status}`);
    const texto = await r.text();
    if (!texto.trim()) return null;
    try { return JSON.parse(texto); } catch { throw new Error('resposta_inesperada'); }
  };
}
export async function atividades(ler, desde, ate, pagina = 100, maximo = 1000) {
  const v = new Map();
  for (let i = 0; i < maximo; i += pagina) {
    const l = itens(await ler(`/activitylist-service/activities/search/activities?${new URLSearchParams({ startDate: desde, endDate: ate, start: String(i), limit: String(pagina) })}`));
    if (!l) throw new Error('resposta_inesperada');
    for (const a of l) { const c = converter(a); if (c) v.set(c.externo_id, c); }
    if (l.length < pagina) break;
  }
  return [...v.values()];
}
export async function parte(ler, nome, desde, ate) {
  const [n, url] = PARTES[nome], v = [];
  for (const [a, b] of fatias(desde, ate, n)) v.push(...LEITORES[nome](await ler(url(a, b))));
  return v.filter((d) => d.dia);
}

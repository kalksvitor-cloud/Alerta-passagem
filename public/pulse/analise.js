// Contas sobre o estado da loja. Puro: sem DOM, sem relógio próprio (só `agora`) e sem efeito colateral.
//
// Intervalos são sempre [de, ate): `ate` não entra. Dias, semanas (segunda a domingo) e meses são os do fuso do
// aparelho, montados pelo calendário e não por 24 h, para o horário de verão não deslocar nada.
// Só contam sessões finalizadas com pelo menos uma série; para olhar o treino aberto, passe `sessaoId`.
//
// Distribuição muscular (estimativa): cada série vale 1 para os músculos principais e 0,5 para os secundários.
// O volume (carga x repetições) segue a mesma proporção. Cardio dentro da ficha não entra; séries por tempo entram sem volume.
import { criarChave, volume, ritmo, frequencia, CAMPOS_MEDIDA, NOME_ATIVIDADE } from './dados.js';
import { CHAVES_GRUPOS, limparNome, musculosDoExercicio } from './biblioteca.js';
export { musculosDoExercicio };

const PESO_SECUNDARIO = 0.5;
const arred = (n, c = 2) => Math.round((n + Number.EPSILON) * 10 ** c) / 10 ** c;
const soma = (l, f) => arred(l.reduce((t, x) => t + (f(x) || 0), 0));
const dia0 = (ms, n = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
const segunda = (ms, semanas = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 7 * semanas).getTime(); };
const mes1 = (ms, n = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const no = (de, ate) => (x) => x.inicio >= (de ?? 0) && x.inicio < (ate ?? Infinity);
const finalizadas = (estado) => (estado.sessoes ?? []).filter((s) => s.series.length);
function acharSessao(estado, id) {
  if (!id) return null;
  return estado.ativa?.id === id ? estado.ativa : (estado.sessoes ?? []).find((s) => s.id === id) ?? null;
}
/** Sessões do recorte: uma só (sessaoId, que pode ser a aberta) ou as do intervalo. */
function sessoesDe(estado, { de, ate, sessaoId }) {
  if (sessaoId !== undefined) { const s = acharSessao(estado, sessaoId); return s?.series.length ? [s] : []; }
  return finalizadas(estado).filter(no(de, ate));
}

/** Segundos do treino. Se ficou aberto por mais de 4 h (esqueceu de finalizar), vale até a última série. */
export function duracaoSessao(s) {
  const ultima = Math.max(s.inicio, ...s.series.map((x) => x.em));
  const fim = s.fim ?? ultima;
  return Math.max(0, Math.round(((fim - s.inicio > 4 * 3600000 ? Math.min(fim, ultima) : fim) - s.inicio) / 1000));
}

// ---------- músculos ----------
function criarMusculos(estado) {
  const daFicha = new Map();
  for (const f of estado.fichas ?? []) for (const e of f.exercicios) if (e.primarios?.length) daFicha.set(e.id, e);
  return (ex) => {
    // Treinos antigos não guardavam os músculos: vale o que a ficha diz hoje, se ainda for o mesmo exercício.
    const f = ex.primarios?.length ? ex : daFicha.get(ex.id);
    return musculosDoExercicio(f && limparNome(f.nome) === limparNome(ex.nome) ? f : ex, estado.exerciciosProprios);
  };
}
/**
 * -> {grupos: {chave: {series, volume, exercicios: [{exId, nome, series, volume}]}}, totalSeries, semGrupo, niveis, pct}
 * grupos, niveis e pct têm sempre as 14 chaves. niveis: 0..1, relativo ao grupo mais treinado do recorte.
 * pct: parte de cada grupo, de 0 a 100. semGrupo: séries de exercícios cujo músculo não se sabe (entram em totalSeries).
 */
export function distribuicao(estado, recorte = {}) {
  const grupos = Object.fromEntries(CHAVES_GRUPOS.map((g) => [g, { series: 0, volume: 0, exercicios: new Map() }]));
  const musculos = criarMusculos(estado), chave = criarChave(estado);
  let totalSeries = 0, semGrupo = 0;
  for (const s of sessoesDe(estado, recorte)) {
    const exs = new Map(s.exercicios.map((e) => [e.id, e])), feitos = new Map();
    for (const x of s.series) feitos.set(x.exId, [...(feitos.get(x.exId) ?? []), x]);
    for (const [exId, series] of feitos) {
      const ex = exs.get(exId) ?? { id: exId, nome: series[0].nome };
      if (ex.tipo === 'cardio') continue;
      const vol = ex.tipo === 'tempo' ? 0 : soma(series, (x) => x.carga * x.reps);
      const m = musculos(ex);
      totalSeries += series.length;
      if (!m.primarios.length) { semGrupo += series.length; continue; }
      for (const [lista, peso] of [[m.primarios, 1], [m.secundarios, PESO_SECUNDARIO]]) for (const g of lista) {
        const alvo = grupos[g];
        if (!alvo) continue;
        const k = chave.ex(exId), linha = alvo.exercicios.get(k) ?? { exId, nome: chave.achar(exId)?.nome ?? ex.nome, series: 0, volume: 0 };
        linha.series += series.length * peso; linha.volume = arred(linha.volume + vol * peso);
        alvo.series += series.length * peso; alvo.volume = arred(alvo.volume + vol * peso);
        alvo.exercicios.set(k, linha);
      }
    }
  }
  const maior = Math.max(...CHAVES_GRUPOS.map((g) => grupos[g].series)), total = soma(CHAVES_GRUPOS, (g) => grupos[g].series);
  for (const g of CHAVES_GRUPOS) grupos[g].exercicios = [...grupos[g].exercicios.values()].sort((a, b) => b.series - a.series || b.volume - a.volume);
  const por = (f) => Object.fromEntries(CHAVES_GRUPOS.map((g) => [g, f(grupos[g].series)]));
  return { grupos, totalSeries, semGrupo, niveis: por((n) => (maior ? arred(n / maior, 3) : 0)), pct: por((n) => (total ? arred((n / total) * 100, 1) : 0)) };
}

// ---------- períodos ----------
export const PERIODOS = Object.freeze(['sessao', 'hoje', 'semana', 'mes', 'ano', 'tudo']);
/** -> {de, ate}. Em 'sessao', passe o estado: {de, ate, sessaoId}, do treino aberto (se já tem série) ou do último. */
export function periodo(nome, agora = Date.now(), estado = null) {
  const t = new Date(agora).getTime();
  if (nome === 'hoje') return { de: dia0(t), ate: dia0(t, 1) };
  if (nome === 'semana') return { de: segunda(t), ate: segunda(t, 1) };
  if (nome === 'mes') return { de: mes1(t), ate: mes1(t, 1) };
  if (nome === 'ano') { const a = new Date(t).getFullYear(); return { de: new Date(a, 0, 1).getTime(), ate: new Date(a + 1, 0, 1).getTime() }; }
  if (nome === 'tudo') return { de: 0, ate: dia0(t, 1) };
  if (nome !== 'sessao') throw new Error('Período inválido.');
  const s = estado?.ativa?.series.length ? estado.ativa : finalizadas(estado ?? {})[0];
  return s ? { de: s.inicio, ate: (s.fim ?? Math.max(t, s.inicio)) + 1, sessaoId: s.id } : { de: 0, ate: 0, sessaoId: null };
}

const CAMPOS_RESUMO = ['treinos', 'series', 'volume', 'duracao', 'atividades', 'distancia', 'duracaoCardio'];
function resumir(sessoes, atividades) {
  return {
    treinos: sessoes.length, series: soma(sessoes, (s) => s.series.length), volume: soma(sessoes, volume), duracao: soma(sessoes, duracaoSessao),
    atividades: atividades.length, distancia: soma(atividades, (a) => a.distancia), duracaoCardio: soma(atividades, (a) => a.duracao),
  };
}
/** Durações em segundos, distância em metros, volume em kg. Distância e duracaoCardio são só das atividades avulsas. */
export function resumo(estado, recorte = {}) {
  return resumir(sessoesDe(estado, recorte), recorte.sessaoId !== undefined ? [] : (estado.atividades ?? []).filter(no(recorte.de, recorte.ate)));
}

/** O mesmo instante no período anterior; 31 de março cai em 28 (ou 29) de fevereiro, não em março de novo. */
function recuar(nome, agora) {
  const d = new Date(agora), hora = [d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()];
  if (nome === 'hoje' || nome === 'semana') return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (nome === 'hoje' ? 1 : 7), ...hora).getTime();
  const ano = d.getFullYear() - (nome === 'ano' ? 1 : 0), mes = d.getMonth() - (nome === 'mes' ? 1 : 0);
  return new Date(ano, mes, Math.min(d.getDate(), new Date(ano, mes + 1, 0).getDate()), ...hora).getTime();
}
const variar = (a, b) => (b ? arred((a - b) / b, 4) : null);
/**
 * -> {atual, anterior, variacao: {campo: fração|null}, de, ate, deAnterior, ateAnterior}
 * O período em curso é comparado com o mesmo trecho do anterior (segunda a quarta com segunda a quarta).
 * variacao é null sem base (anterior zero ou inexistente). 'tudo' não tem anterior. 'sessao' compara com a última da mesma ficha.
 */
export function comparar(estado, nome, agora = Date.now()) {
  const t = new Date(agora).getTime(), p = periodo(nome, t, estado);
  let atual, anterior = null, deAnterior = null, ateAnterior = null;
  if (nome === 'sessao') {
    atual = resumo(estado, p);
    const antes = anteriorDaFicha(estado, acharSessao(estado, p.sessaoId));
    if (antes) { anterior = resumir([antes], []); deAnterior = antes.inicio; ateAnterior = antes.fim + 1; }
  } else {
    atual = resumo(estado, { de: p.de, ate: t + 1 });
    if (nome !== 'tudo') {
      ateAnterior = recuar(nome, t) + 1;
      deAnterior = periodo(nome, ateAnterior - 1).de;
      anterior = resumo(estado, { de: deAnterior, ate: ateAnterior });
    }
  }
  return { atual, anterior, variacao: Object.fromEntries(CAMPOS_RESUMO.map((c) => [c, anterior ? variar(atual[c], anterior[c]) : null])), de: p.de, ate: p.ate, deAnterior, ateAnterior };
}

const INICIO_PASSO = { dia: dia0, semana: segunda, mes: mes1 };
/**
 * -> [{de, ate, valor}] sem buracos, do mais antigo ao mais novo. campo: um dos de resumo() (vazio = 0),
 * ou 'peso' / uma chave de CAMPOS_MEDIDA (a última medida do trecho; sem medida = null).
 * Sem `de` (ou 0), começa no primeiro dado; sem nenhum dado, []. O último trecho pode estar em curso.
 */
export function serieTemporal(estado, { campo, passo = 'semana', de = 0, ate = Date.now() }) {
  const inicioDe = INICIO_PASSO[passo], corpo = campo === 'peso' || Object.hasOwn(CAMPOS_MEDIDA, campo);
  if (!inicioDe) throw new Error('Passo inválido.');
  if (!corpo && !CAMPOS_RESUMO.includes(campo)) throw new Error('Campo inválido.');
  const naFaixa = no(de, ate);
  const sessoes = corpo ? [] : finalizadas(estado).filter(naFaixa), atividades = corpo ? [] : (estado.atividades ?? []).filter(naFaixa);
  const medidas = !corpo ? [] : (estado.medidas ?? []).map((m) => ({ inicio: m.em, valor: campo === 'peso' ? m.peso : m.medidas?.[campo] ?? null })).filter((m) => m.valor !== null && naFaixa(m));
  const todos = [...sessoes, ...atividades, ...medidas].map((x) => x.inicio);
  const comeco = de || (todos.length ? todos.reduce((a, b) => Math.min(a, b)) : null);
  if (comeco === null || !(ate > comeco) || !Number.isFinite(ate)) return [];
  const caixas = new Map();
  for (let t = inicioDe(comeco); t < ate && caixas.size < 5000; t = inicioDe(t, 1)) caixas.set(t, { s: [], a: [], m: null });
  for (const s of sessoes) caixas.get(inicioDe(s.inicio))?.s.push(s);
  for (const a of atividades) caixas.get(inicioDe(a.inicio))?.a.push(a);
  for (const m of medidas) { const c = caixas.get(inicioDe(m.inicio)); if (c && (!c.m || m.inicio > c.m.inicio)) c.m = m; }
  return [...caixas].map(([t, c]) => ({ de: t, ate: inicioDe(t, 1), valor: corpo ? c.m?.valor ?? null : resumir(c.s, c.a)[campo] }));
}

// ---------- força ----------
/** Carga máxima para 1 repetição, estimada (Epley). Acima de 12 repetições a conta deixa de fazer sentido: null. */
export function umRM(carga, reps) {
  if (!Number.isFinite(carga) || carga <= 0 || !Number.isInteger(reps) || reps < 1 || reps > 12) return null;
  return reps === 1 ? carga : arred(carga * (1 + reps / 30), 1);
}
const COM_CARGA = ['barra', 'anilhas', 'maquina', 'halter'];
/** Melhor estimativa de cada treino, do mais antigo ao mais novo: [{em, sessaoId, umRM, carga, reps}]. */
export function evolucao1RM(estado, exId) {
  const chave = criarChave(estado), alvo = chave.ex(exId), pontos = [];
  for (const s of estado.sessoes ?? []) {
    const tipos = new Map(s.exercicios.map((e) => [e.id, e.tipo]));
    let melhor = null;
    for (const x of s.series) {
      if (chave.serie(s, x) !== alvo || !COM_CARGA.includes(tipos.get(x.exId) ?? 'maquina')) continue;
      const v = umRM(x.carga, x.reps);
      if (v !== null && (!melhor || v > melhor.umRM)) melhor = { em: x.em, sessaoId: s.id, umRM: v, carga: x.carga, reps: x.reps };
    }
    if (melhor) pontos.push(melhor);
  }
  return pontos.sort((a, b) => a.em - b.em);
}

function anteriorDaFicha(estado, s) {
  return s ? finalizadas(estado).filter((x) => x.id !== s.id && x.fichaId === s.fichaId && x.inicio < s.inicio).sort((a, b) => b.inicio - a.inicio)[0] ?? null : null;
}
function porExercicio(s, chave) {
  const m = new Map();
  for (const x of s?.series ?? []) {
    const k = chave.serie(s, x), tipo = s.exercicios.find((e) => e.id === x.exId)?.tipo, tempo = tipo === 'tempo' || tipo === 'cardio';
    const r = m.get(k) ?? { exId: x.exId, nome: chave.achar(x.exId)?.nome ?? x.nome, tipo: tipo ?? 'maquina', series: 0, reps: 0, volume: 0, melhor: null };
    r.series++; r.reps += x.reps; r.volume = arred(r.volume + (tempo ? 0 : x.carga * x.reps));
    const [p, q] = tempo ? ['reps', 'carga'] : ['carga', 'reps'];
    if (!r.melhor || x[p] > r.melhor[p] || (x[p] === r.melhor[p] && x[q] > r.melhor[q])) r.melhor = { carga: x.carga, reps: x.reps };
    m.set(k, r);
  }
  return m;
}
/**
 * Compara um treino (o aberto também serve) com o anterior da mesma ficha.
 * -> null se o treino não existe; {atual, anterior|null, variacao, sessaoAnterior: {id, inicio}|null,
 *     exercicios: [{exId, nome, tipo, atual, anterior|null, variacaoVolume}]}; atual/anterior do exercício = {series, reps, volume, melhor: {carga, reps}}
 */
export function comparaSessao(estado, sessaoId) {
  const s = acharSessao(estado, sessaoId);
  if (!s) return null;
  const antes = anteriorDaFicha(estado, s), chave = criarChave(estado), velhos = porExercicio(antes, chave);
  const atual = resumir([s], []), anterior = antes ? resumir([antes], []) : null, campos = ['series', 'volume', 'duracao'];
  const so = ({ series, reps, volume: v, melhor }) => ({ series, reps, volume: v, melhor });
  return {
    atual, anterior, variacao: Object.fromEntries(campos.map((c) => [c, anterior ? variar(atual[c], anterior[c]) : null])),
    sessaoAnterior: antes ? { id: antes.id, inicio: antes.inicio } : null,
    exercicios: [...porExercicio(s, chave)].map(([k, x]) => {
      const v = velhos.get(k);
      return { exId: x.exId, nome: x.nome, tipo: x.tipo, atual: so(x), anterior: v ? so(v) : null, variacaoVolume: v ? variar(x.volume, v.volume) : null };
    }),
  };
}

// ---------- calendário ----------
/**
 * Próximos treinos: [{em, hoje, ficha}]. Com dias da semana marcados, segue os dias (em = 0h daquele dia; as fichas sem dia
 * ficam de fora). Sem nenhum dia marcado, é o rodízio a partir da última ficha feita, com em = null: não há data prometida.
 */
export function proximosTreinos(estado, n = 3, agora = Date.now()) {
  const fichas = (estado.fichas ?? []).filter((f) => f.exercicios.length), saida = [];
  if (!fichas.length || !(n > 0)) return saida;
  const t = new Date(agora).getTime(), ids = new Set(fichas.map((f) => f.id));
  const feitas = [...(estado.ativa ? [estado.ativa] : []), ...(estado.sessoes ?? [])];
  const daSessao = (s) => (ids.has(s.fichaId) ? s.fichaId : fichas.find((f) => f.letra === s.letra)?.id);
  if (!fichas.some((f) => f.dias.length)) {
    const ultima = feitas.map(daSessao).find(Boolean), i = fichas.findIndex((f) => f.id === ultima) + 1;
    return Array.from({ length: n }, (_, k) => ({ em: null, hoje: false, ficha: fichas[(i + k) % fichas.length] }));
  }
  const hoje = dia0(t), jaHoje = new Set(feitas.filter((s) => dia0(s.inicio) === hoje).map(daSessao));
  for (let k = 0; saida.length < n && k < 7 * n + 8; k++) {
    const em = dia0(t, k), dia = new Date(em).getDay();
    for (const f of fichas) if (f.dias.includes(dia) && !(k === 0 && jaHoje.has(f.id)) && saida.length < n) saida.push({ em, hoje: k === 0, ficha: f });
  }
  return saida;
}

/** mes de 0 a 11, como em Date. -> {ano, mes, semanas: [[7 x {em, dia, noMes, treinos, atividades}]], treinos, atividades, diasAtivos}. */
export function calendarioMes(estado, ano, mes) {
  const primeiro = new Date(ano, mes, 1), fim = new Date(ano, mes + 1, 1).getTime(), semanas = [], porDia = new Map();
  const caixa = (ms) => { const k = dia0(ms); if (!porDia.has(k)) porDia.set(k, { treinos: [], atividades: [] }); return porDia.get(k); };
  const cresce = (a, b) => a.inicio - b.inicio;
  for (const s of finalizadas(estado).sort(cresce)) caixa(s.inicio).treinos.push({ id: s.id, letra: s.letra, nome: s.nome, inicio: s.inicio });
  for (const a of [...(estado.atividades ?? [])].sort(cresce)) caixa(a.inicio).atividades.push({ id: a.id, tipo: a.tipo, nome: a.nome, inicio: a.inicio, distancia: a.distancia, duracao: a.duracao });
  let treinos = 0, atividades = 0, diasAtivos = 0;
  for (let s = segunda(primeiro.getTime()); s < fim; s = segunda(s, 1)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => {
      const em = dia0(s, i), noMes = em >= primeiro.getTime() && em < fim, c = porDia.get(em) ?? { treinos: [], atividades: [] };
      if (noMes) { treinos += c.treinos.length; atividades += c.atividades.length; diasAtivos += c.treinos.length || c.atividades.length ? 1 : 0; }
      return { em, dia: new Date(em).getDate(), noMes, treinos: [...c.treinos], atividades: [...c.atividades] };
    }));
  }
  return { ano: primeiro.getFullYear(), mes: primeiro.getMonth(), semanas, treinos, atividades, diasAtivos };
}

// ---------- objetivos ----------
/** -> {atual: número|null, fracao: 0..1|null, atingido}. Objetivo livre não tem número: fração null. */
export function progressoObjetivo(estado, o, agora = Date.now()) {
  let atual = null;
  if (o.tipo === 'peso') atual = (estado.medidas ?? []).find((m) => m.peso !== null)?.peso ?? null;
  else if (o.tipo === 'medida') atual = (estado.medidas ?? []).find((m) => m.medidas?.[o.campo] != null)?.medidas[o.campo] ?? null;
  else if (o.tipo === 'frequencia') atual = frequencia(estado, 1, agora)[0].total;
  else if (o.tipo === 'carga') {
    const chave = criarChave(estado), alvo = chave.ex(o.exId);
    for (const s of estado.sessoes ?? []) for (const x of s.series) if (chave.serie(s, x) === alvo && x.carga > (atual ?? 0)) atual = x.carga;
  }
  if (atual === null || o.alvo === null) return { atual, fracao: o.concluido ? 1 : null, atingido: o.concluido };
  const de = o.inicial ?? (o.tipo === 'frequencia' || o.tipo === 'carga' ? 0 : null);
  if (de === null || de === o.alvo) return { atual, fracao: atual === o.alvo ? 1 : null, atingido: o.concluido || atual === o.alvo };
  const f = (atual - de) / (o.alvo - de); // serve para subir e para descer
  return { atual, fracao: arred(Math.min(1, Math.max(0, f)), 3), atingido: o.concluido || f >= 1 };
}

// ---------- planilhas ----------
const dois = (n) => String(n).padStart(2, '0');
const dataBr = (ms) => { const d = new Date(ms); return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`; };
const horaBr = (ms) => { const d = new Date(ms); return `${dois(d.getHours())}:${dois(d.getMinutes())}`; };
const numBr = (n) => (typeof n === 'number' && Number.isFinite(n) ? String(arred(n)).replace('.', ',') : '');
/** Texto que a planilha leria como fórmula ganha um apóstrofo na frente. */
function celula(v) {
  if (typeof v === 'number' || v === null || v === undefined) return numBr(v);
  let t = String(v);
  if (/^[\s]*[=+\-@\t\r|]/.test(t)) t = `'${t}`;
  return /[;"\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}
const csv = (linhas) => `\uFEFF${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`;
const antigoPrimeiro = (l) => [...l].sort((a, b) => a.inicio - b.inicio);
export function csvSeries(estado) {
  const linhas = [['Data', 'Hora', 'Treino', 'Nome do treino', 'Exercício', 'Série', 'Carga (kg)', 'Repetições', 'Tempo (s)', 'Distância (km)', 'RPE', 'Volume (kg)', 'Nota do treino']];
  for (const s of antigoPrimeiro(finalizadas(estado))) {
    const conta = new Map(), tipos = new Map(s.exercicios.map((e) => [e.id, e.tipo]));
    for (const x of s.series) {
      const n = (conta.get(x.exId) ?? 0) + 1, tipo = tipos.get(x.exId), tempo = tipo === 'tempo' || tipo === 'cardio';
      conta.set(x.exId, n);
      linhas.push([dataBr(x.em), horaBr(x.em), s.letra, s.nome, x.nome, n, tipo === 'cardio' ? null : x.carga, tempo ? null : x.reps, tempo ? x.reps : null, x.distancia ? x.distancia / 1000 : null, x.rpe ?? null, tempo ? null : x.carga * x.reps, s.nota ?? '']);
    }
  }
  return csv(linhas);
}
export function csvAtividades(estado) {
  return csv([['Data', 'Hora', 'Tipo', 'Nome', 'Duração (min)', 'Distância (km)', 'Ritmo (min/km)', 'Subida (m)', 'FC média', 'FC máxima', 'Calorias', 'Origem', 'Nota'],
    ...antigoPrimeiro(estado.atividades ?? []).map((a) => { const r = ritmo(a); return [dataBr(a.inicio), horaBr(a.inicio), NOME_ATIVIDADE[a.tipo] ?? a.tipo, a.nome, a.duracao / 60, a.distancia === null ? null : a.distancia / 1000,
      r === null ? null : r / 60, a.subida, a.fcMedia, a.fcMax, a.calorias ?? null, a.origem === 'garmin' ? 'Garmin' : 'Anotada', a.nota]; })]);
}
export function csvMedidas(estado) {
  const campos = Object.keys(CAMPOS_MEDIDA);
  return csv([['Data', 'Hora', 'Peso (kg)', ...campos.map((c) => `${CAMPOS_MEDIDA[c]} (cm)`), 'Nota'],
    ...[...(estado.medidas ?? [])].sort((a, b) => a.em - b.em).map((m) => [dataBr(m.em), horaBr(m.em), m.peso, ...campos.map((c) => m.medidas?.[c] ?? null), m.nota])]);
}

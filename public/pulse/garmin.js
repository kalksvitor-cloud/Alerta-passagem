// Lê arquivos TCX, GPX e FIT do Garmin Connect. Sem DOM e sem rede.
//
//   lerArquivoBinario(ArrayBuffer|Uint8Array, nomeArquivo) -> Promise<Atividade[]>: FIT, TCX, GPX ou o .zip do Garmin
//   lerArquivo(texto, nomeArquivo) -> Atividade[] (só TCX e GPX)
//   Atividades vêm com id null; quem grava é loja.importarAtividades.
//
// O arquivo é entrada não confiável: há limite de tamanho e de profundidade, DOCTYPE/entidades são
// recusados e o texto é percorrido uma única vez, sem montar árvore nem usar regex sobre ele.
//
// TCX é o formato preferido: traz o tempo do cronômetro do relógio (sem as pausas).
// GPX só tem horários, então a duração é o tempo total, com as pausas dentro.

import { ehFit, lerFit } from './fit.js';
import { abrirZip } from './zip.js';

export const TAMANHO_MAXIMO = 25 * 1024 * 1024;
const PROFUNDIDADE_MAXIMA = 64;
const RUIDO_SUBIDA = 3; // m: variações menores que isso são ruído do altímetro/GPS

const erro = (msg) => { throw new Error(msg); };
export const DANIFICADO = 'O arquivo está incompleto ou danificado. Exporte de novo no Garmin Connect.';

// ---------- leitor de XML ----------
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodificar(t) {
  return t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (tudo, e) => {
    if (e[0] !== '#') return ENTIDADES[e.toLowerCase()];
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
  });
}
const branco = (c) => c === 32 || c === 9 || c === 10 || c === 13;
const semPrefixo = (n) => n.slice(n.indexOf(':') + 1);

function lerAtributos(t) {
  const saida = Object.create(null);
  let i = 0;
  while (i < t.length) {
    const igual = t.indexOf('=', i);
    if (igual < 0) break;
    let j = igual + 1;
    while (j < t.length && branco(t.charCodeAt(j))) j++;
    const aspas = t[j];
    if (aspas !== '"' && aspas !== "'") erro(DANIFICADO);
    const fim = t.indexOf(aspas, j + 1);
    if (fim < 0) erro(DANIFICADO);
    saida[semPrefixo(t.slice(i, igual).trim())] = decodificar(t.slice(j + 1, fim));
    i = fim + 1;
  }
  return saida;
}

/**
 * Percorre o XML chamando abrir(nome, atributos(), pai) e fechar(nome, texto, pai), com nomes sem namespace.
 * `texto` só vem para os nomes em `comTexto`.
 */
function percorrer(xml, { abrir, fechar, comTexto }) {
  const pilha = [];
  let texto = '', i = 0, raiz = false;
  const topo = () => pilha[pilha.length - 1]?.nome;
  const juntar = (t) => { if (pilha.length && comTexto.has(topo()) && texto.length < 10000) texto += t.slice(0, 10000); };
  for (;;) {
    const m = xml.indexOf('<', i);
    if (m < 0) break;
    if (m > i && comTexto.has(topo())) juntar(decodificar(xml.slice(i, Math.min(m, i + 10000))));
    const c = xml[m + 1];
    if (c === '!') {
      const [marca, fecho] = xml.startsWith('<!--', m) ? ['<!--', '-->'] : xml.startsWith('<![CDATA[', m) ? ['<![CDATA[', ']]>'] : erro('Este arquivo tem conteúdo não permitido (DOCTYPE).');
      const f = xml.indexOf(fecho, m + marca.length);
      if (f < 0) erro(DANIFICADO);
      if (fecho === ']]>') juntar(xml.slice(m + marca.length, Math.min(f, m + 10000)));
      i = f + 3;
    } else if (c === '?') {
      const f = xml.indexOf('?>', m);
      if (f < 0) erro(DANIFICADO);
      i = f + 2;
    } else if (c === '/') {
      const f = xml.indexOf('>', m);
      const aberto = pilha.pop();
      if (f < 0 || !aberto || xml.slice(m + 2, f).trim() !== aberto.inteiro) erro(DANIFICADO);
      fechar(aberto.nome, comTexto.has(aberto.nome) ? texto.trim() : '', topo());
      texto = '';
      i = f + 1;
    } else {
      // O ">" pode aparecer dentro de um atributo entre aspas.
      let f = m + 1, aspas = 0;
      for (; f < xml.length; f++) {
        const k = xml.charCodeAt(f);
        if (aspas) { if (k === aspas) aspas = 0; } else if (k === 34 || k === 39) aspas = k; else if (k === 62) break;
      }
      if (f >= xml.length) erro(DANIFICADO);
      const vazia = xml.charCodeAt(f - 1) === 47;
      const fimTag = vazia ? f - 1 : f;
      let n = m + 1;
      while (n < fimTag && !branco(xml.charCodeAt(n))) n++;
      const inteiro = xml.slice(m + 1, n), nome = semPrefixo(inteiro);
      if (!nome || (!pilha.length && raiz)) erro(DANIFICADO);
      raiz = true;
      texto = '';
      const pai = topo();
      abrir(nome, () => lerAtributos(xml.slice(n, fimTag)), pai);
      if (vazia) fechar(nome, '', pai);
      else if (pilha.push({ inteiro, nome }) > PROFUNDIDADE_MAXIMA) erro(DANIFICADO);
      i = f + 1;
    }
  }
  if (pilha.length || !raiz) erro(DANIFICADO);
}

// ---------- valores ----------
function numero(t) {
  if (typeof t !== 'string' || !t.trim() || t.length > 40) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function horario(t) {
  if (typeof t !== 'string' || t.length > 40 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t)) return null;
  const n = Date.parse(t);
  return n > 631152000000 && n < 4102444800000 ? n : null; // 1990 a 2100
}
const positivo = (n) => (n !== null && n > 0 ? n : 0);
const bpm = (n) => (n !== null && n >= 20 && n <= 260 ? Math.round(n) : null);

/** Subida acumulada, contando só ganhos que passam do ruído a partir do ponto mais baixo. */
export function medidorSubida() {
  let ref = null, total = 0;
  return {
    ponto(alt) {
      if (alt === null || alt < -1000 || alt > 10000) return;
      if (ref === null || alt < ref) ref = alt;
      else if (alt - ref >= RUIDO_SUBIDA) { total += alt - ref; ref = alt; }
    },
    total: () => (ref === null ? null : Math.round(total)),
  };
}
export function medidorFc() {
  let soma = 0, peso = 0, max = null;
  return {
    media(v, p = 1) { const n = bpm(v); if (n !== null && p > 0) { soma += n * p; peso += p; } },
    maximo(v) { const n = bpm(v); if (n !== null && (max === null || n > max)) max = n; },
    valor: () => ({ fcMedia: peso ? Math.round(soma / peso) : null, fcMax: max }),
  };
}
const RAIO = 6371008.8, rad = Math.PI / 180;
function haversine(a, b) {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * RAIO * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function mapearEsporte(esporte) {
  const e = String(esporte ?? '').toLowerCase();
  const tem = (...p) => p.some((x) => e.includes(x));
  if (tem('treadmill', 'indoor_running', 'indoor running', 'virtual_run', 'virtual run')) return 'esteira';
  if (tem('bik', 'cycl', 'ride')) return 'bicicleta'; // antes de trilha: mountain_biking
  if (tem('trail', 'hik', 'mountaineer')) return 'trilha';
  if (tem('walk')) return 'caminhada';
  if (tem('swim')) return 'natacao';
  if (tem('elliptical')) return 'eliptico';
  if (tem('stair', 'floor_climb', 'floor climb')) return 'escada';
  if (tem('run')) return 'corrida';
  return 'outra';
}

export function montar({ tipo, nome, inicio, duracao, distancia, subida, fc, calorias = null }) {
  return {
    id: null, tipo, ...(nome && { nome: nome.slice(0, 120) }), inicio,
    duracao: Math.max(1, Math.round(duracao)), distancia: distancia >= 1 ? Math.round(distancia) : null,
    subida, inclinacao: null, nivel: null, ...fc, calorias: calorias >= 1 && calorias <= 50000 ? Math.round(calorias) : null, nota: '',
    origem: 'garmin', externoId: `garmin-${Math.floor(inicio / 1000)}`,
  };
}

// ---------- TCX ----------
function lerTcx(xml) {
  const saida = [];
  let a = null, volta = null, ponto = null, achou = 0;
  percorrer(xml, {
    comTexto: new Set(['Id', 'Calories', 'TotalTimeSeconds', 'DistanceMeters', 'Value', 'Time', 'AltitudeMeters']),
    abrir(nome, atributos) {
      if (nome === 'Activity') {
        achou++;
        a = { esporte: atributos().Sport, id: null, voltas: 0, tempo: 0, dist: 0, kcal: 0, de: null, ate: null, ultimaDist: 0, pontos: 0, gps: false, subida: medidorSubida(), fcVoltas: medidorFc(), fcPontos: medidorFc() };
      } else if (!a) return;
      else if (nome === 'Lap') volta = { inicio: horario(atributos().StartTime), tempo: 0, dist: 0, media: null };
      else if (nome === 'Trackpoint') { ponto = {}; a.pontos++; } else if (nome === 'Position') a.gps = true;
    },
    fechar(nome, texto, pai) {
      if (!a) return;
      if (nome === 'Id' && pai === 'Activity') a.id = horario(texto);
      else if (pai === 'Lap' && volta) {
        if (nome === 'TotalTimeSeconds') volta.tempo = positivo(numero(texto));
        else if (nome === 'DistanceMeters') volta.dist = positivo(numero(texto));
        else if (nome === 'Calories') a.kcal += positivo(numero(texto));
      } else if (pai === 'Trackpoint' && ponto) {
        if (nome === 'Time') ponto.em = horario(texto);
        else if (nome === 'AltitudeMeters') a.subida.ponto(numero(texto));
        else if (nome === 'DistanceMeters') a.ultimaDist = Math.max(a.ultimaDist, positivo(numero(texto)));
      } else if (nome === 'Value') {
        const v = numero(texto);
        if (pai === 'AverageHeartRateBpm' && volta) volta.media = v;
        else if (pai === 'MaximumHeartRateBpm') a.fcVoltas.maximo(v);
        else if (pai === 'HeartRateBpm') { a.fcPontos.media(v); a.fcPontos.maximo(v); }
      }
      if (nome === 'Trackpoint' && ponto) {
        if (ponto.em) { a.de = Math.min(a.de ?? ponto.em, ponto.em); a.ate = Math.max(a.ate ?? ponto.em, ponto.em); }
        ponto = null;
      } else if (nome === 'Lap' && volta) {
        a.voltas++; a.tempo += volta.tempo; a.dist += volta.dist;
        a.inicio ??= volta.inicio;
        a.fcVoltas.media(volta.media, volta.tempo || 1);
        volta = null;
      } else if (nome === 'Activity') {
        const inicio = a.id ?? a.inicio ?? a.de;
        const duracao = a.tempo || (a.de ? (a.ate - a.de) / 1000 : 0);
        if (inicio && duracao > 0) {
          let tipo = mapearEsporte(a.esporte);
          // O TCX chama tudo de "Running"; corrida com pontos e nenhum GPS é esteira (ou pista coberta).
          if (tipo === 'corrida' && a.pontos && !a.gps) tipo = 'esteira';
          const v = a.fcVoltas.valor(), p = a.fcPontos.valor();
          saida.push(montar({
            tipo, inicio, duracao, distancia: a.dist || a.ultimaDist, subida: a.subida.total(), calorias: a.kcal,
            fc: { fcMedia: v.fcMedia ?? p.fcMedia, fcMax: v.fcMax ?? p.fcMax },
          }));
        }
        a = volta = ponto = null;
      }
    },
  });
  if (!achou) erro('Este arquivo TCX não tem nenhuma atividade feita (pode ser um percurso ou treino planejado).');
  if (!saida.length) erro('A atividade deste arquivo não tem horário ou duração.');
  return saida;
}

// ---------- GPX ----------
function lerGpx(xml) {
  const saida = [];
  let t = null, p = null, anterior = null, trilhas = 0;
  percorrer(xml, {
    comTexto: new Set(['name', 'type', 'time', 'ele', 'hr']),
    abrir(nome, atributos) {
      if (nome === 'trk') { trilhas++; t = { nome: '', tipo: '', dist: 0, de: null, ate: null, subida: medidorSubida(), fc: medidorFc() }; } else if (!t) return;
      else if (nome === 'trkseg') anterior = null; // entre segmentos não houve registro: não inventa distância
      else if (nome === 'trkpt') {
        const at = atributos(), lat = numero(at.lat), lon = numero(at.lon);
        p = { lat, lon, ok: lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 };
      }
    },
    fechar(nome, texto, pai) {
      if (!t) return;
      if (pai === 'trk' && nome === 'name') t.nome = texto;
      else if (pai === 'trk' && nome === 'type') t.tipo = texto;
      else if (p && pai === 'trkpt' && nome === 'time') {
        const em = horario(texto);
        if (em) { t.de = Math.min(t.de ?? em, em); t.ate = Math.max(t.ate ?? em, em); }
      } else if (p && pai === 'trkpt' && nome === 'ele') t.subida.ponto(numero(texto));
      else if (p && nome === 'hr') { const v = numero(texto); t.fc.media(v); t.fc.maximo(v); } else if (nome === 'trkpt') {
        if (p?.ok) { if (anterior) t.dist += haversine(anterior, p); anterior = p; }
        p = null;
      } else if (nome === 'trk') {
        if (t.de && t.ate > t.de) {
          saida.push(montar({
            tipo: mapearEsporte(t.tipo || t.nome), nome: t.nome, inicio: t.de, duracao: (t.ate - t.de) / 1000,
            distancia: t.dist, subida: t.subida.total(), fc: t.fc.valor(),
          }));
        }
        t = null;
      }
    },
  });
  if (!trilhas) erro('Este arquivo GPX não tem nenhuma atividade gravada (pode ser só um percurso).');
  if (!saida.length) erro('Este arquivo GPX não tem horários, então não dá para saber a duração.');
  return saida;
}

export function lerArquivo(texto, nomeArquivo = '') {
  if (typeof texto !== 'string') erro('Não foi possível ler o arquivo.');
  if (texto.length > TAMANHO_MAXIMO) erro('Arquivo grande demais: o limite é 25 MB.');
  const nome = String(nomeArquivo ?? '').toLowerCase();
  const comeco = texto.slice(0, 4096).replace(/^\uFEFF/, '').trimStart();
  if (!comeco) erro('O arquivo está vazio.');
  if (comeco.startsWith('PK') || nome.endsWith('.zip')) erro('Este arquivo está compactado (.zip) e não pode ser lido como texto.');
  if (nome.endsWith('.fit') || comeco.slice(8, 12) === '.FIT') erro('Este arquivo é FIT e não pode ser lido como texto.');
  if (comeco[0] !== '<') erro('Este arquivo não é um TCX ou GPX do Garmin Connect.');
  // O formato sai do elemento raiz, não da extensão.
  const raiz = /<(?:[\w.-]{1,40}:)?(TrainingCenterDatabase|gpx)[\s>]/.exec(comeco)?.[1];
  if (raiz === 'gpx') return lerGpx(texto.replace(/^\uFEFF/, ''));
  if (raiz) return lerTcx(texto.replace(/^\uFEFF/, ''));
  if (/<!DOCTYPE(?!\s+html)/i.test(comeco)) erro('Este arquivo tem conteúdo não permitido (DOCTYPE).');
  return erro('Este arquivo não é um TCX ou GPX do Garmin Connect.');
}

/** Decide pelo conteúdo, não pela extensão. Aceita o .zip que o Garmin Connect entrega em "Exportar original". */
export async function lerArquivoBinario(dados, nomeArquivo = '') {
  const b = dados instanceof Uint8Array ? dados : dados instanceof ArrayBuffer ? new Uint8Array(dados) : erro('Não foi possível ler o arquivo.');
  if (b.length > TAMANHO_MAXIMO) erro('Arquivo grande demais: o limite é 25 MB.');
  if (!b.length) erro('O arquivo está vazio.');
  if (b[0] === 0x50 && b[1] === 0x4b) {
    const dentro = await abrirZip(b, { extensoes: ['.fit', '.tcx', '.gpx'], tamanhoMaximo: TAMANHO_MAXIMO, quantidade: 50 });
    if (!dentro.length) erro('Este .zip não tem nenhum arquivo FIT, TCX ou GPX dentro.');
    const saida = [];
    const falhas = [];
    for (const f of dentro) { try { saida.push(...lerUm(f.dados, f.nome)); } catch (e) { falhas.push(`${f.nome}: ${e.message}`); } }
    if (!saida.length) erro(falhas.length === 1 ? falhas[0].slice(dentro[0].nome.length + 2) : falhas[0]);
    if (falhas.length) saida.falhas = falhas; // parte do .zip entrou, parte não: a tela conta quais
    return saida;
  }
  return lerUm(b, nomeArquivo);
}
function lerUm(b, nome) {
  if (ehFit(b)) return lerFit(b);
  if (/\.fit$/i.test(nome)) erro('Este arquivo FIT está incompleto ou danificado. Baixe de novo no Garmin Connect.');
  const utf16 = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null;
  return lerArquivo(new TextDecoder(utf16 ?? 'utf-8').decode(b), nome);
}

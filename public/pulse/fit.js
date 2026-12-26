// Decodifica o formato FIT (Garmin) pelo protocolo público. Sem DOM, sem rede e sem biblioteca.
//
//   lerFit(ArrayBuffer|Uint8Array) -> Atividade[], no mesmo formato de lerArquivo (garmin.js)
//   decodificarFit(bytes, aoLer(global, campos)) -> percorre as mensagens; campos = {número: valor|null}
//
// Um arquivo: cabeçalho (12 ou 14 bytes), registros e CRC de 2 bytes. Pode haver vários arquivos encadeados.
// Registro: cabeçalho normal (definição ou dados) ou com horário comprimido (5 bits sobre o último horário).
// A definição diz a ordem dos bytes e a lista de campos; campos de desenvolvedor são pulados pelo tamanho.
import { mapearEsporte, medidorFc, medidorSubida, montar, TAMANHO_MAXIMO } from './garmin.js';

const erro = (msg) => { throw new Error(msg); };
const RUIM = 'Este arquivo FIT está incompleto ou danificado. Baixe de novo no Garmin Connect.';
const EPOCA = 631065600; // 31/12/1989 0h UTC, em segundos
const HORARIO = 253;

const TABELA_CRC = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];
export function crcFit(b, de = 0, ate = b.length) {
  let c = 0;
  for (let i = de; i < ate; i++) {
    c = ((c >> 4) & 0xfff) ^ TABELA_CRC[c & 15] ^ TABELA_CRC[b[i] & 15];
    c = ((c >> 4) & 0xfff) ^ TABELA_CRC[c & 15] ^ TABELA_CRC[b[i] >> 4];
  }
  return c;
}

// tipo base (5 bits) -> [bytes, leitor do DataView, valor que significa "sem dado"]
const TIPOS = {
  0: [1, 'getUint8', 0xff], 1: [1, 'getInt8', 0x7f], 2: [1, 'getUint8', 0xff], 3: [2, 'getInt16', 0x7fff], 4: [2, 'getUint16', 0xffff],
  5: [4, 'getInt32', 0x7fffffff], 6: [4, 'getUint32', 0xffffffff], 8: [4, 'getFloat32', NaN], 9: [8, 'getFloat64', NaN],
  10: [1, 'getUint8', 0], 11: [2, 'getUint16', 0], 12: [4, 'getUint32', 0], 13: [1, 'getUint8', 0xff],
};
function lerCampo(v, b, i, tamanho, tipo, le) {
  if (tipo === 7) {
    let f = i;
    while (f < i + tamanho && b[f]) f++;
    return new TextDecoder().decode(b.subarray(i, f)).trim() || null;
  }
  const t = TIPOS[tipo];
  if (!t || tamanho < t[0] || tamanho % t[0]) return null; // 64 bits e tipos desconhecidos não interessam aqui
  const n = v[t[1]](i, le); // em listas, basta o primeiro
  return Number.isNaN(n) || n === t[2] ? null : n;
}

export function ehFit(b) {
  return b.length >= 12 && b[8] === 0x2e && b[9] === 0x46 && b[10] === 0x49 && b[11] === 0x54; // ".FIT"
}

export function decodificarFit(b, aoLer, aoTrocar = () => {}) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 0, arquivos = 0;
  while (p < b.length) {
    // Alguns programas completam o fim com zeros.
    if (arquivos && b.length - p < 14 && b.subarray(p).every((x) => !x)) break;
    const cab = b[p];
    if ((cab !== 12 && cab !== 14) || p + cab + 2 > b.length || !ehFit(b.subarray(p))) erro(arquivos ? RUIM : 'Este arquivo não é um FIT válido.');
    if (b[p + 1] >> 4 > 2) erro('Este arquivo FIT é de uma versão mais nova, que ainda não sei ler. Exporte como TCX.');
    const fim = p + cab + v.getUint32(p + 4, true);
    if (fim + 2 > b.length) erro(RUIM);
    const crcCab = cab === 14 ? v.getUint16(p + 12, true) : 0; // zero = não calculado
    if ((crcCab && crcCab !== crcFit(b, p, p + 12)) || crcFit(b, p, fim) !== v.getUint16(fim, true)) erro(RUIM);
    aoTrocar(arquivos++);
    lerRegistros(b, v, p + cab, fim, aoLer);
    p = fim + 2;
  }
  if (!arquivos) erro('O arquivo está vazio.');
}

function lerRegistros(b, v, i, fim, aoLer) {
  const definicoes = new Array(16);
  let ultimo = null; // último horário completo, base do comprimido
  const caber = (n) => { if (i + n > fim) erro(RUIM); };
  while (i < fim) {
    const h = b[i++];
    let local, comprimido = null;
    if (h & 0x80) { local = (h >> 5) & 3; comprimido = h & 0x1f; } else {
      local = h & 0x0f;
      if (h & 0x40) {
        caber(5);
        const le = b[i + 1] === 0, n = b[i + 4], d = { global: v.getUint16(i + 2, le), le, campos: [], tamanho: 0 };
        if (b[i + 1] > 1) erro(RUIM);
        i += 5;
        caber(n * 3);
        for (let k = 0; k < n; k++, i += 3) { d.campos.push([b[i], b[i + 1], b[i + 2] & 0x1f]); d.tamanho += b[i + 1]; }
        if (h & 0x20) {
          caber(1);
          const nd = b[i++];
          caber(nd * 3);
          for (let k = 0; k < nd; k++, i += 3) d.tamanho += b[i + 1];
        }
        definicoes[local] = d;
        continue;
      }
    }
    const d = definicoes[local] ?? erro(RUIM);
    caber(d.tamanho);
    const campos = {};
    let c = i;
    for (const [num, tamanho, tipo] of d.campos) { campos[num] = lerCampo(v, b, c, tamanho, tipo, d.le); c += tamanho; }
    i += d.tamanho;
    if (comprimido !== null && ultimo !== null) {
      ultimo += (comprimido - (ultimo & 0x1f)) & 0x1f; // passou de 31: deu a volta
      campos[HORARIO] = ultimo;
    } else if (typeof campos[HORARIO] === 'number') ultimo = campos[HORARIO];
    aoLer(d.global, campos);
  }
}

// ---------- atividade ----------
const ESPORTES = { 1: 'running', 2: 'cycling', 5: 'swimming', 11: 'walking', 16: 'mountaineering', 17: 'hiking', 21: 'e_biking', 48: 'floor_climbing' };
const SUBESPORTES = { 1: 'treadmill', 3: 'trail_running', 5: 'cycling', 6: 'cycling', 15: 'elliptical', 16: 'stair_climbing', 17: 'swimming', 18: 'swimming', 20: 'strength', 45: 'indoor_running', 58: 'virtual', 27: 'indoor_walking' };
function tipoFit(esporte, sub) {
  const s = SUBESPORTES[sub], e = ESPORTES[esporte] ?? '';
  if (s === 'strength') return 'musculacao';
  if (s === 'virtual') return esporte === 1 ? 'esteira' : mapearEsporte(e);
  return mapearEsporte(s ?? e);
}
const TIPO_ARQUIVO = { 5: 'um treino planejado', 6: 'um percurso', 9: 'uma lista de medidas', 15: 'um registro diário', 28: 'um registro diário', 32: 'um registro diário', 49: 'um registro de sono' };

export function lerFit(dados) {
  const b = dados instanceof Uint8Array ? dados : dados instanceof ArrayBuffer ? new Uint8Array(dados) : erro('Não foi possível ler o arquivo.');
  if (b.length > TAMANHO_MAXIMO) erro('Arquivo grande demais: o limite é 25 MB.');
  if (!b.length) erro('O arquivo está vazio.');
  const arquivos = [];
  let a = null;
  decodificarFit(b, (global, c) => {
    if (global === 0) a.tipo = c[0] ?? a.tipo;
    else if (global === 18) a.sessoes.push(c);
    else if (global === 20) {
      const alt = c[78] ?? c[2] ?? null;
      a.subida.ponto(alt === null ? null : alt / 5 - 500);
      a.fc.media(c[3] ?? null); a.fc.maximo(c[3] ?? null);
    }
  }, () => { a = { tipo: null, sessoes: [], subida: medidorSubida(), fc: medidorFc() }; arquivos.push(a); });

  const saida = [];
  let musculacao = false, sessoes = 0;
  for (const x of arquivos) for (const s of x.sessoes) {
    sessoes++;
    if (s[5] === 3) continue; // transição do triatlo
    const tipo = tipoFit(s[5], s[6]);
    if (tipo === 'musculacao') { musculacao = true; continue; }
    const inicio = s[2] >= 0x10000000 ? (s[2] + EPOCA) * 1000 : null; // abaixo disso é tempo relativo, sem data
    const duracao = (s[8] ?? s[7] ?? 0) / 1000;
    if (inicio === null || !(duracao > 0) || duracao > 7 * 86400) continue;
    const distancia = (s[9] ?? 0) / 100, nome = typeof s[110] === 'string' ? s[110] : '';
    // Só dá para completar pelos pontos quando o arquivo tem uma sessão só.
    const p = x.sessoes.length === 1 ? { ...x.fc.valor(), subida: x.subida.total() } : { fcMedia: null, fcMax: null, subida: null };
    const fc = medidorFc();
    fc.media(s[16] ?? null); fc.maximo(s[17] ?? null);
    const { fcMedia, fcMax } = fc.valor();
    saida.push(montar({
      tipo, nome, inicio, duracao, distancia: distancia <= 2000000 ? distancia : 0, subida: typeof s[22] === 'number' && s[22] <= 30000 ? s[22] : p.subida,
      fc: { fcMedia: fcMedia ?? p.fcMedia, fcMax: fcMax ?? p.fcMax }, calorias: s[11] ?? null,
    }));
  }
  if (saida.length) return saida;
  if (musculacao) erro('Este arquivo é de um treino de musculação. As séries são registradas aqui no app; no Garmin elas aparecem na página Garmin.');
  const outro = arquivos.map((x) => TIPO_ARQUIVO[x.tipo]).find(Boolean);
  if (outro && !sessoes) erro(`Este arquivo FIT é ${outro}, não uma atividade feita.`);
  return erro(sessoes ? 'A atividade deste arquivo não tem horário ou duração.' : 'Este arquivo FIT não tem o resumo de nenhuma atividade.');
}

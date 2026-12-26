// Abre arquivos .zip em memória, sem biblioteca. Entrada não confiável: tudo é conferido e o tamanho descompactado tem teto.
//   abrirZip(Uint8Array, {extensoes, tamanhoMaximo, quantidade}) -> Promise<[{nome, dados: Uint8Array}]>
const erro = (msg) => { throw new Error(msg); };
const RUIM = 'O arquivo .zip está incompleto ou danificado. Baixe de novo no Garmin Connect.';

let tabela;
export function crc32(b) {
  tabela ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tabela[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflar(dados, maximo) {
  if (typeof DecompressionStream !== 'function') erro('Este navegador não abre .zip. Descompacte o arquivo e escolha o que está dentro.');
  let leitor;
  try { leitor = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); } catch { erro('Este navegador não abre .zip. Descompacte o arquivo e escolha o que está dentro.'); }
  const partes = [];
  let total = 0;
  for (;;) {
    let r;
    try { r = await leitor.read(); } catch { erro(RUIM); }
    if (r.done) break;
    total += r.value.length;
    if (total > maximo) { leitor.cancel().catch(() => {}); erro('O conteúdo do .zip é grande demais: o limite é 25 MB.'); }
    partes.push(r.value);
  }
  const saida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { saida.set(p, i); i += p.length; }
  return saida;
}

export async function abrirZip(b, { extensoes, tamanhoMaximo, quantidade }) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // O fim do diretório fica nos últimos 22 bytes + comentário (até 64 KB).
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) erro(RUIM);
  const total = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true), somado = 0;
  const saida = [];
  for (let n = 0; n < total; n++) {
    if (p + 46 > fim || v.getUint32(p, true) !== 0x02014b50) erro(RUIM);
    const marcas = v.getUint16(p + 8, true), metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
    const comprimido = v.getUint32(p + 20, true), tamanho = v.getUint32(p + 24, true), nNome = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    if (p + 46 + nNome > fim) erro(RUIM);
    const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nNome));
    p += 46 + nNome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    const curto = nome.split('/').pop();
    if (curto.startsWith('.') || !extensoes.some((e) => curto.toLowerCase().endsWith(e))) continue;
    if (saida.length >= quantidade) erro(`O .zip tem arquivos demais: o limite é ${quantidade}.`);
    if (marcas & 1) erro('Este .zip tem senha. Descompacte o arquivo e escolha o que está dentro.');
    if (metodo !== 0 && metodo !== 8) erro('Este .zip usa um formato que não sei abrir. Descompacte e escolha o que está dentro.');
    if (local + 30 > b.length || v.getUint32(local, true) !== 0x04034b50) erro(RUIM);
    const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    if (inicio + comprimido > b.length) erro(RUIM);
    const cru = b.subarray(inicio, inicio + comprimido);
    const dados = metodo === 8 ? await inflar(cru, tamanhoMaximo - somado) : cru.slice();
    somado += dados.length;
    if (somado > tamanhoMaximo) erro('O conteúdo do .zip é grande demais: o limite é 25 MB.');
    if (dados.length !== tamanho || crc32(dados) !== crc) erro(RUIM);
    saida.push({ nome: curto, dados });
  }
  return saida;
}

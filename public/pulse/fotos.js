// Fotos de progresso: ficam só neste aparelho, no IndexedDB `pulse-fotos`. Nunca vão para o banco nem para a nuvem.
// Cada foto é redesenhada em um canvas (até 1600 px, JPEG): local, data e modelo da câmera (EXIF/GPS) não sobrevivem.
//
//   salvar(blob, {em, pose}) -> {id, em, pose, largura, altura, bytes}
//   listar() -> [as mesmas informações], mais recente primeiro   url(id) -> endereço para <img> | null   excluir(id)
//   exportarTudo() -> {app, versao, fotos: [{id, em, pose, largura, altura, dados (base64)}]}   importarTudo(obj|texto) -> {novas, repetidas}
//   backupCompleto(loja) -> texto   restaurarCompleto(loja, texto) -> {...loja.importar(), fotos}; aceita backup sem fotos
export const POSES = Object.freeze({ frente: 'Frente', costas: 'Costas', lado: 'Lado', outra: 'Outra' });
const BANCO = 'pulse-fotos', LADO_MAXIMO = 1600, QUALIDADE = 0.86, ENTRADA_MAXIMA = 60 * 1024 * 1024, FOTO_MAXIMA = 12 * 1024 * 1024, QUANTIDADE = 5000;
const erro = (msg) => { throw new Error(msg); };
const ID_OK = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

let aberto = null;
function banco() {
  return aberto ??= new Promise((ok, nao) => {
    if (!globalThis.indexedDB) erro('Este navegador não deixa guardar fotos aqui.');
    const p = indexedDB.open(BANCO, 1);
    p.onupgradeneeded = () => p.result.createObjectStore('fotos', { keyPath: 'id' }).createIndex('em', 'em');
    p.onsuccess = () => {
      const db = p.result;
      db.onversionchange = () => { db.close(); aberto = null; };
      db.onclose = () => { aberto = null; };
      ok(db);
    };
    p.onerror = p.onblocked = () => nao(new Error('Não consegui abrir as fotos guardadas. Feche outras abas do app e tente de novo.'));
  }).catch((e) => { aberto = null; throw e; });
}
async function transacao(modo, fazer) {
  const db = await banco();
  return new Promise((ok, nao) => {
    const t = db.transaction('fotos', modo), pedido = fazer(t.objectStore('fotos'));
    const falhou = () => nao(t.error?.name === 'QuotaExceededError' ? new Error('Não há espaço neste aparelho para guardar a foto.') : new Error('Não consegui guardar as fotos agora.'));
    t.oncomplete = () => ok(pedido?.result);
    t.onerror = t.onabort = falhou;
  });
}

// ---------- imagem ----------
async function decodificar(blob) {
  // O endereço em <img> já vem com a rotação do EXIF aplicada em todos os navegadores atuais.
  const u = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = u;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) erro('vazia');
    return img;
  } catch { return erro('Não consegui abrir esta imagem. Tente uma foto em JPEG, PNG ou HEIC.'); } finally { URL.revokeObjectURL(u); }
}
async function reduzir(blob) {
  const img = await decodificar(blob);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
  const largura = Math.max(1, Math.round(img.naturalWidth * escala)), altura = Math.max(1, Math.round(img.naturalHeight * escala));
  const c = document.createElement('canvas');
  c.width = largura; c.height = altura;
  const x = c.getContext('2d') ?? erro('Não consegui preparar a foto neste navegador.');
  x.fillStyle = '#fff'; x.fillRect(0, 0, largura, altura); // PNG transparente não vira fundo preto
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, largura, altura);
  const saida = await new Promise((r) => { c.toBlob(r, 'image/jpeg', QUALIDADE); });
  c.width = c.height = 0; // o iPhone demora a devolver a memória do canvas
  if (!saida || saida.type !== 'image/jpeg') erro('Não consegui preparar a foto neste navegador.');
  return { bytes: new Uint8Array(await saida.arrayBuffer()), largura, altura };
}
/** true se o JPEG traz EXIF, XMP, IPTC ou comentário. Nulo = não é um JPEG legível. */
export function temMetadados(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xda || m === 0xd9) return false; // começa a imagem
    if (m === 0xe1 || m === 0xed || m === 0xfe) return true;
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
const novoId = () => `f${Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => x.toString(16).padStart(2, '0')).join('')}`;
const vPose = (p) => (Object.hasOwn(POSES, p ?? 'outra') ? p ?? 'outra' : erro('Pose inválida.'));
const vEm = (em) => (typeof em === 'number' && em > 0 && em < Date.now() + 300000 ? em : erro('A data da foto é inválida ou está no futuro.'));

// ---------- API ----------
const ver = ({ id, em, pose, largura, altura, dados }) => ({ id, em, pose, largura, altura, bytes: dados.byteLength });
export async function salvar(blob, { em = Date.now(), pose = 'outra' } = {}) {
  if (!(blob instanceof Blob) || !blob.size) erro('Escolha uma foto.');
  if (blob.type && !blob.type.startsWith('image/')) erro('Este arquivo não é uma imagem.');
  if (blob.size > ENTRADA_MAXIMA) erro('Foto grande demais: o limite é 60 MB.');
  vEm(em); vPose(pose);
  const { bytes, largura, altura } = await reduzir(blob);
  // Guarda os bytes, e não o Blob: algumas versões do Safari perdem Blobs guardados.
  const foto = { id: novoId(), em, pose, largura, altura, dados: bytes.buffer };
  await transacao('readwrite', (s) => s.put(foto));
  return ver(foto);
}
export async function listar() {
  return (await transacao('readonly', (s) => s.getAll())).map(ver).sort((a, b) => b.em - a.em || (a.id < b.id ? 1 : -1));
}
const enderecos = new Map();
/** O endereço vale até excluir a foto ou fechar a página; chamar de novo devolve o mesmo. */
export async function url(id) {
  if (!enderecos.has(id)) {
    const f = await transacao('readonly', (s) => s.get(id));
    if (!f) return null;
    if (!enderecos.has(id)) enderecos.set(id, URL.createObjectURL(new Blob([f.dados], { type: 'image/jpeg' })));
  }
  return enderecos.get(id);
}
export async function excluir(id) {
  await transacao('readwrite', (s) => s.delete(id));
  if (enderecos.has(id)) { URL.revokeObjectURL(enderecos.get(id)); enderecos.delete(id); }
}

function paraBase64(dados) {
  const b = new Uint8Array(dados);
  let t = '';
  for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(t);
}
export async function exportarTudo() {
  const fotos = await transacao('readonly', (s) => s.getAll());
  return { app: 'pulse-fotos', versao: 1, fotos: fotos.map(({ dados, ...f }) => ({ ...f, dados: paraBase64(dados) })) };
}
/** Confere tudo antes de gravar. Foto com metadados (de outro programa) é redesenhada como em salvar(). */
export async function importarTudo(entrada) {
  let b = entrada;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { erro('Este texto não é um backup de fotos válido.'); } }
  if (b?.app !== 'pulse-fotos' || !Array.isArray(b.fotos)) erro('Este arquivo não é um backup de fotos do app.');
  if (b.versao !== 1) erro('Este backup de fotos é de outra versão do app.');
  if (b.fotos.length > QUANTIDADE) erro('Este backup tem fotos demais.');
  const temos = new Set(await transacao('readonly', (s) => s.getAllKeys())), novas = [];
  let repetidas = 0;
  for (const f of b.fotos) {
    if (typeof f?.id !== 'string' || !ID_OK.test(f.id) || typeof f.dados !== 'string' || f.dados.length > FOTO_MAXIMA * 1.4) erro('Backup de fotos danificado.');
    vEm(f.em); vPose(f.pose);
    if (temos.has(f.id)) { repetidas++; continue; }
    let bytes;
    try { bytes = Uint8Array.from(atob(f.dados), (c) => c.charCodeAt(0)); } catch { erro('Backup de fotos danificado.'); }
    let img = temMetadados(bytes);
    if (img === null) erro('Backup de fotos danificado.');
    const blob = new Blob([bytes], { type: 'image/jpeg' });
    if (img) { img = await reduzir(blob); bytes = img.bytes; } else { const i = await decodificar(blob); img = { largura: i.naturalWidth, altura: i.naturalHeight }; }
    temos.add(f.id);
    novas.push({ id: f.id, em: f.em, pose: f.pose ?? 'outra', largura: img.largura, altura: img.altura, dados: bytes.buffer });
  }
  if (novas.length) await transacao('readwrite', (s) => { for (const f of novas) s.put(f); });
  return { novas: novas.length, repetidas };
}

export async function backupCompleto(loja) {
  return JSON.stringify({ ...JSON.parse(loja.exportar()), fotos: await exportarTudo() });
}
/** Os dados entram primeiro; se as fotos falharem, o erro diz que o resto já está salvo. */
export async function restaurarCompleto(loja, texto) {
  const r = loja.importar(texto), { fotos } = JSON.parse(texto);
  if (!fotos) return { ...r, fotos: { novas: 0, repetidas: 0 } };
  try { return { ...r, fotos: await importarTudo(fotos) }; } catch (e) { return erro(`Os dados voltaram, mas as fotos não: ${e.message}`); }
}

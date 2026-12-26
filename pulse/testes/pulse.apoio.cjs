// Apoio do pulse.e2e.js: servidor local, navegador sem rede externa, dados de exemplo e conferência visual.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
process.env.TZ = 'America/Sao_Paulo';
const SAIDA = path.join(__dirname, '..', 'shots-pulse-app'), FONTE = path.join(__dirname, '..', 'shots-pulse-app', 'fonte', 'figtree-latin-wght-normal.woff2');
fs.mkdirSync(SAIDA, { recursive: true });
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const AGORA = new Date(2026, 11, 23, 18, 30).getTime(); // quarta-feira
const troca = {}; // caminho -> texto: simula uma versão nova publicada
const servidor = http.createServer((q, r) => {
  const cam = decodeURIComponent(new URL(q.url, 'http://x').pathname), velho = cam.startsWith('/velho/'), u = cam.replace(/^\/(sub\/pulse|velho)\//, '/').slice(1) || 'index.html', f = path.join(__dirname, velho ? '../final' : '.', u), // /velho/: a versão anterior, na mesma origem
     fora = path.basename(u).startsWith('.');
  if (!velho && troca[u] !== undefined) { r.writeHead(200, { 'content-type': TIPO[path.extname(u)] }); r.end(troca[u]); return; }
  fs.readFile(f, (e, d) => { r.writeHead(e || fora ? 404 : 200, { 'content-type': TIPO[path.extname(f)] || 'text/plain', 'cache-control': 'no-cache' }); r.end(e || fora ? '' : d); });
});
let navegador, base;
const visual = [];
async function ligar() { await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${servidor.address().port}/sub/pulse/`; navegador = await chromium.launch(); }
async function desligar() { await navegador.close(); servidor.close(); }

/** Abre o app. local: pares do localStorage; claude: simula window.claude; nuvem: responde pelo Supabase. */
async function abrir({ w = 390, h = 844, tema = 'light', local, claude, nuvem, relogio = AGORA, contexto, hash = '', pasta, init, sw = false, movimento = 'no-preference', esperar = true } = {}) {
  const ctx = contexto ?? await navegador.newContext({ viewport: { width: w, height: h }, colorScheme: tema, reducedMotion: movimento, hasTouch: w < 900, isMobile: w < 900, deviceScaleFactor: w < 900 ? 2 : 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, serviceWorkers: sw ? 'allow' : 'block' });
  const erros = [];
  if (!contexto) {
    await ctx.route((u) => !u.href.startsWith('http://127.0.0.1') && !/^(data|blob):/.test(u.href), async (rota) => {
      const u = new URL(rota.request().url());
      if (u.hostname === 'fonts.googleapis.com') return fs.existsSync(FONTE) ? rota.fulfill({ contentType: 'text/css', body: "@font-face{font-family:Figtree;font-weight:300 900;src:url(https://fonts.gstatic.com/f.woff2) format('woff2')}" }) : rota.abort();
      if (u.hostname === 'fonts.gstatic.com' && fs.existsSync(FONTE)) return rota.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(FONTE) });
      if (nuvem && /supabase\.co$/.test(u.hostname)) { const x = await nuvem(u, rota.request()); return x ? rota.fulfill({ status: x.status ?? 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: x.corpo === undefined ? '' : JSON.stringify(x.corpo) }) : rota.abort(); }
      return rota.abort();
    });
  }
  const p = await ctx.newPage();
  p.erros = erros;
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/fonts\.g|ERR_FAILED|ERR_INTERNET|status of 400|AudioContext|blocked by Playwright/.test(m.text() + m.location().url)) erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push(String(e.stack ?? e)));
  if (relogio) await p.clock.install({ time: relogio });
  if (local && !contexto) await ctx.addInitScript((l) => { if (!localStorage.getItem('teste:pronto')) { for (const [k, v] of l) localStorage.setItem(k, v); localStorage.setItem('teste:pronto', '1'); } }, Array.isArray(local) ? local : Object.entries(local));
  if (claude) await p.addInitScript(claude.fn, claude.dados);
  if (init) await p.addInitScript(init);
  await p.goto((pasta ? base.replace('/sub/pulse/', pasta) : base) + hash);
  if (esperar) await p.waitForSelector(pasta ? '#app > *' : 'main');
  return p;
}
const pausa = (p, ms = 760) => p.waitForTimeout(ms);
const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i], tudo: () => [...m] }; };

/** Dois meses de uso plausível, feitos pela própria loja. */
async function exemplo({ ate = AGORA, nome = 'Vitor', ativa = false, garmin = false, ajustes = {} } = {}) {
  const D = await import('./dados.js'), local = memoria();
  let t = ate - 61 * 864e5;
  const l = D.criarLoja({ local, agora: () => t }), DIA = 864e5;
  l.salvarAjustes({ nome, metaSemana: 4, ...ajustes });
  const fichas = l.criarPorModelo('ppl');
  l.salvarFicha({ ...l.estado().fichas.find((f) => f.id === fichas[0].id), dias: [] });
  const cargaIni = { barra: 40, halter: 14, maquina: 35, polia: 25, anilhas: 80 };
  const treinar = (f, em, k, parar) => {
    t = em;
    const s = l.comecar(f.id); let n = 0;
    for (const e of f.exercicios) {
      const base = (cargaIni[e.tipo] ?? 0) + (e.nome.length % 5) * 2.5;
      for (let i = 0; i < e.series; i++) {
        if (parar !== undefined && n >= parar) return s;
        t += 150000 + (n % 3) * 9000; n++;
        l.concluirSerie(e.id, { carga: ['tempo', 'corpo'].includes(e.tipo) ? null : base + Math.floor(k / 2) * 2.5, reps: e.tipo === 'tempo' ? 45 : Math.max(6, e.reps - (i > 2 ? 2 : 0)) });
      }
    }
    t += 120000;
    return l.finalizar();
  };
  const F = () => l.estado().fichas.filter((f) => fichas.some((x) => x.id === f.id));
  const seg = ate - 2 * DIA - 9 * 36e5; // segunda desta semana, 9h30
  for (let w = 8; w >= 0; w--) for (let d = 0; d < 3; d++) { const em = seg - w * 7 * DIA + d * 2 * DIA; if (em < ate - 6 * 36e5) treinar(F()[d], em, 8 - w); }
  t = ate - 864e5 - 1e7; treinar(F()[1], t, 8);
  for (let i = 0; i < 9; i++) { t = ate; const em = ate - (i * 6 + 1) * DIA - 11 * 36e5; l.salvarAtividade({ tipo: ['corrida', 'corrida', 'bicicleta', 'esteira'][i % 4], inicio: em, duracao: 1800 + i * 60, distancia: i % 4 === 2 ? 14200 : 5200 + (9 - i) * 90, subida: i % 4 === 2 ? 120 : null, fcMedia: 148 + i, fcMax: 171, calorias: 390, nota: '' }); }
  for (let i = 0; i < 8; i++) { t = ate - i * 8 * DIA; l.salvarMedida({ em: t, peso: 78.4 + i * 0.4, medidas: i % 2 ? {} : { cintura: 82 + i * 0.5, bracoD: 38 - i * 0.1, bracoE: 37.8 - i * 0.1, peito: 104 }, nota: '' }); }
  t = ate - 40 * DIA; l.salvarObjetivo({ tipo: 'peso', texto: '', inicial: 82, alvo: 76, prazo: ate + 70 * DIA, concluido: false }); l.salvarObjetivo({ tipo: 'frequencia', texto: '', alvo: 4, prazo: null, concluido: false });
  t = ate;
  if (ativa !== false) { treinar(F()[0], ate - 11 * 60000, 9, ativa); }
  const lista = local.tudo();
  if (garmin) lista.push(['treino:garmin-auto', JSON.stringify({ ligado: true, em: ate - 6e5, sucesso: ate - 6e5, tentativa: ate - 6e5, erro: null, partes: { atividades: 'ok', resumo: 'ok', sono: 'ok', hrv: 'ok', vo2: 'ok', peso: 'ok' }, esperaAte: null })], ['treino:garmin-painel', JSON.stringify({ atividades: painel(ate).atividades, dias: painel(ate).dias })]);
  return lista;
}
const isoDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Resposta do serviço do Garmin no formato do contrato. Hoje vem incompleto, como acontece de verdade. */
function painel(ate = AGORA, { erro = null, partes = {}, vazio = false } = {}) {
  const nada = Object.fromEntries('passos meta_passos distancia andares kcal_total kcal_ativas fc_repouso fc_min fc_max estresse bateria_min bateria_max min_moderados min_vigorosos sono_seg sono_profundo sono_leve sono_rem sono_acordado sono_nota sono_inicio sono_fim hrv hrv_semana hrv_status hrv_base_min hrv_base_max vo2max peso_kg respiracao spo2'.split(' ').map((k) => [k, null]));
  const dias = vazio ? [] : Array.from({ length: 30 }, (_, i) => { const m = ate - i * 864e5, v = (i * 37) % 11, meia = new Date(m); meia.setHours(0, 0, 0, 0); return { ...nada, dia: isoDia(m), passos: 7200 + v * 460, meta_passos: 10000, distancia: 5400 + v * 300, fc_repouso: 52 + (v % 5), kcal_total: 2280 + v * 40, kcal_ativas: 540 + v * 20, estresse: 28 + v, bateria_min: 18 + v, bateria_max: 84 + (v % 7), min_moderados: 22, min_vigorosos: 14, ...(i > 0 && { hrv: 55 + v, hrv_status: 'BALANCED', hrv_base_min: 54, hrv_base_max: 68, vo2max: 47.5 }), sono_seg: 25200 + v * 420, sono_profundo: 5400, sono_leve: 13800 + v * 420, sono_rem: 6000, sono_acordado: 900, sono_nota: 78 + (v % 9), sono_inicio: meia.getTime() - 36e5 * 0.6, sono_fim: meia.getTime() + 36e5 * 6.7 }; });
  const at = (id, tipo, i, o) => ({ externo_id: id, tipo, chave: tipo, nome: null, inicio: ate - i * 864e5 - 10 * 36e5, duracao: 3120, distancia: null, subida: null, fc_media: 132, fc_max: 168, calorias: 410, cadencia: null, efeito_aerobico: 2.8, efeito_anaerobico: 1.4, carga_treino: 96, series: null, reps: null, exercicios: null, ...o });
  return { estado: { sucesso: erro ? null : ate - 6e5, tentativa: ate - 6e5, erro, partes: { atividades: 'ok', resumo: 'ok', sono: 'ok', hrv: 'ok', vo2: 'ok', peso: 'ok', ...partes } }, atividades: vazio ? [] : [at('g1', 'musculacao', 2, { nome: 'Força', series: 18, reps: 196, exercicios: [{ categoria: 'BENCH_PRESS', sub: 'BARBELL_BENCH_PRESS', series: 4, reps: 40, peso_max_g: 60000, volume: null }, { categoria: 'UNKNOWN', sub: null, series: 3, reps: 36, peso_max_g: null, volume: null }] }), at('g2', 'corrida', 4, { nome: 'Corrida no parque', distancia: 6240, duracao: 2010, cadencia: 168, subida: 42 }), at('g3', 'natacao', 6, { distancia: 1500 })], dias };
}
/** window.claude de mentira: banco em memória e Supabase pelo mcp. */
const claudeFalso = (o = {}) => ({ dados: { painel: painel(), ...o }, fn: (o) => {
  const docs = new Map(), espera = (v) => new Promise((ok) => setTimeout(() => ok(v), 20));
  window.__mcp = []; window.__baixados = []; window.__modo = o.modo ?? null; window.__pedido = o.pedido ?? { pedido: true };
  const db = { doc: (c) => ({ get: async () => ({ exists: docs.has(c), id: c.split('/').pop(), data: () => docs.get(c) }), set: async (d) => { docs.set(c, d); }, delete: async () => { docs.delete(c); } }), collection: (c) => ({ get: async () => { const l = [...docs].filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.split('/').pop(), exists: true, data: () => v })); return { docs: l, size: l.length, forEach: (f) => l.forEach(f) }; } }) };
  const mcp = { callTool: async (s, f, a) => { window.__mcp.push(a.query); await espera(); if (window.__modo) throw Object.assign(new Error('x'), { code: window.__modo }); const v = /pedir_garmin/.test(a.query) ? window.__pedido : o.painel; return { payload: { result: `<untrusted-data-abc>\n${JSON.stringify([{ dados: v }])}\n</untrusted-data-abc>` } }; } };
  window.claude = { use: (n) => espera(n === 'db' ? (o.semDb ? null : db) : n === 'user' ? { id: async () => 'u1' } : n === 'mcp' ? mcp : n === 'downloads' ? { save: async (x) => { window.__baixados.push(x); }, saveFile: async (x) => { window.__baixados.push(x); } } : null) };
} });

/** Sem rolagem lateral, nada cortado, alvos de 44 px, rótulos em tudo que se toca. */
async function conferir(p, nome, { inteira = false, foto = true } = {}) {
  await p.waitForTimeout(450);
  const ruins = await p.evaluate(() => {
    const r = [], W = document.documentElement.clientWidth, vis = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
    if (document.scrollingElement.scrollWidth > W + 1) r.push('rolagem lateral ' + document.scrollingElement.scrollWidth + '>' + W);
    const rolavel = (e) => e.closest('.fichas-filtro, .chips, .modelos, .anilhas, .segmentado');
    for (const e of document.querySelectorAll('button, input, textarea, select, h1, h2, h3, strong, small, a[href], label.botao, .cifra, .etiqueta, g[role=button]')) {
      const b = e.getBoundingClientRect();
      if (!b.width || !vis(e) || e.closest('[inert]')) continue;
      const q = `${e.tagName}.${e.getAttribute('class') ?? ''} "${(e.getAttribute('aria-label') || e.textContent).slice(0, 34)}"`;
      if (!rolavel(e) && (b.left < -1 || b.right > W + 1)) r.push(`fora da tela: ${q} ${b.left | 0}-${b.right | 0}`);
      if (/BUTTON|INPUT|TEXTAREA|SELECT|LABEL|^A$/.test(e.tagName)) {
        const alvo = e.closest('label.chave') ?? e, c = alvo.getBoundingClientRect();
        if (c.height < 43.5 || c.width < 43.5) r.push(`alvo pequeno: ${q} ${c.width | 0}x${c.height | 0}`);
        if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length)) r.push('sem rótulo: ' + e.outerHTML.slice(0, 90));
      }
      if (/INPUT|SELECT|TEXTAREA/.test(e.tagName) && !['checkbox', 'file'].includes(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16 && !e.readOnly) r.push(`campo < 16px: ${q}`);
      if (/STRONG|SMALL|H1|H2/.test(e.tagName) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible' && getComputedStyle(e).display !== 'inline') r.push(`texto vaza: ${q}`);
    }
    if (/undefined|NaN|\[object|null|Infinity/.test(document.getElementById('app').innerText)) r.push('texto quebrado: ' + document.getElementById('app').innerText.match(/.{0,30}(undefined|NaN|\[object|null|Infinity).{0,20}/)?.[0]);
    const s = document.querySelector('main.sessao');
    if (s && innerWidth < 900 && s.scrollHeight > s.clientHeight + 1) r.push(`sessão rola: ${s.scrollHeight}>${s.clientHeight}`);
    if (s) { const c = document.querySelector('[data-a=concluir]'); if (c && c.getBoundingClientRect().bottom > innerHeight) r.push('botão de concluir fora da tela'); }
    return [...new Set(r)];
  });
  visual.push(...ruins.map((x) => `${nome}: ${x}`));
  if (foto) await p.screenshot({ path: path.join(SAIDA, nome + '.png'), fullPage: inteira });
}
const dados = (p) => p.evaluate(() => { const d = Object.keys(localStorage).filter((k) => k.startsWith('treino:v1:d:') && localStorage[k]).map((k) => JSON.parse(localStorage[k])).filter((x) => !x.del), de = (t) => d.filter((x) => x.tipo === t).map((x) => x.dado); return { sessoes: de('sessao'), fichas: de('ficha'), atividades: de('atividade'), medidas: de('medida'), objetivos: de('objetivo'), exercicios: de('exercicio') }; });
module.exports = { AGORA, SAIDA, ligar, desligar, abrir, pausa, exemplo, painel, claudeFalso, conferir, dados, visual, troca, memoria, isoDia, novoContexto: (o) => navegador.newContext(o), base: () => base };

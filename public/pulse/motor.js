// Motor de desenho: árvore leve com atualização no lugar. Reaproveitar os elementos mantém foco, rolagem, dedo
// pressionado e animações. Texto é sempre nó de texto; HTML só entra pelos módulos do próprio app (ícones, mapa, figuras, gráficos).
import { ICONES } from './icones.js';
import { mapa as desenharMapa, GRUPOS_FRENTE, GRUPOS_COSTAS } from './mapa.js';
import { linha, colunas, fasesSono } from './graficos.js';
import { figura, figuraDoExercicio, carregar, festa } from './figuras.js';
import { fmtCarga, fmtDistancia, fmtDuracao, fmtRitmo } from './dados.js';

export function h(sel, attrs, ...filhos) {
  const [t, ...cls] = sel.split('.');
  const a = { ...attrs };
  const classe = [...cls, a.class].filter(Boolean).join(' ');
  if (classe) a.class = classe; else delete a.class;
  const { key } = a;
  delete a.key;
  return { t, a, key, f: filhos.flat(9).filter((x) => x !== null && x !== undefined && x !== false && x !== '').map((x) => (typeof x === 'object' ? x : { x: String(x) })) };
}
export const icone = (n, classe) => h('svg.icone', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', class: classe, cru: ICONES[n] ?? '' });
export const b = (cls, a, v, attrs, ...f) => h('button' + (cls ? '.' + cls : ''), { 'data-a': a, 'data-v': v, ...attrs }, ...f);

const SVG = 'http://www.w3.org/2000/svg';
/** Estilo embutido repassado por CSSOM: vale mesmo se a página publicada o bloquear. */
const reaplicar = (el) => { for (const e of el.querySelectorAll('[style]')) e.style.cssText = e.getAttribute('style'); };
let redesenhar = () => {};
export const aoFalharFigura = (fn) => { redesenhar = fn; };

const especiais = {
  cru(el, v) { el.innerHTML = v; reaplicar(el); },
  figura: porFigura,
  festa(el) { el.innerHTML = festa(); reaplicar(el); },
  mapa: porMapa,
  graf(el, v) { el._graf = v; el._feito = null; el._sel = null; porGraf(el); },
  mini(el, v) { void porMini(el, v); },
  value(el, v) { if (el.value !== (v ?? '')) el.value = v ?? ''; },
};
function porAttrs(el, novo, velho) {
  for (const k of new Set([...Object.keys(velho), ...Object.keys(novo)])) {
    const v = novo[k], o = velho[k];
    if (k === 'style') { // via CSSOM: não depende de estilo embutido liberado na CSP
      for (const p of Object.keys(o ?? {})) if (!(p in (v ?? {}))) el.style.removeProperty(p);
      for (const [p, x] of Object.entries(v ?? {})) if (o?.[p] !== x) el.style.setProperty(p, x);
    } else if (k === 'checked') { if (el.checked !== !!v) el.checked = !!v; } else if (v === o) continue;
    else if (especiais[k]) especiais[k](el, v, o);
    else if (v === null || v === undefined || v === false) el.removeAttribute(k);
    else el.setAttribute(k, v === true ? '' : v);
  }
}
const opaco = (a) => 'cru' in a || 'figura' in a || 'festa' in a || 'mapa' in a || 'graf' in a || 'mini' in a;
function criar(v, svg) {
  if (!v.t) { const n = document.createTextNode(v.x); n._v = v; return n; }
  svg = svg || v.t === 'svg';
  const el = svg ? document.createElementNS(SVG, v.t) : document.createElement(v.t);
  if (v.t === 'button') el.type = 'button';
  if (!opaco(v.a)) porFilhos(el, v.f, svg);
  porAttrs(el, v.a, {});
  el._v = v;
  return el;
}
export function porFilhos(pai, novos, svg) {
  const velhos = [...pai.childNodes];
  const usados = new Set();
  const nos = novos.map((v) => {
    const n = velhos.find((o) => !usados.has(o) && o._v && o._v.key === v.key && o._v.t === v.t && (!o._v.t || opaco(o._v.a) === opaco(v.a)));
    if (!n) return criar(v, svg);
    usados.add(n);
    if (!v.t) { if (n._v.x !== v.x) n.data = v.x; } else { if (!opaco(v.a)) porFilhos(n, v.f, svg || v.t === 'svg'); porAttrs(n, v.a, n._v.a); }
    n._v = v;
    return n;
  });
  for (const o of velhos) if (!usados.has(o)) o.remove();
  nos.forEach((n, i) => { if (pai.childNodes[i] !== n) pai.insertBefore(n, pai.childNodes[i] ?? null); });
}

// ---------- figuras ----------
const falhou = new Set();
document.addEventListener('figura-falhou', (e) => { falhou.add(e.detail); redesenhar(); });
/** Nome da figura do exercício, ou null (sem figura própria ou arquivo que falhou). */
export function nomeFigura(nome, tipo) {
  const f = figuraDoExercicio(nome, tipo).figura;
  return f && f !== 'generica' && !falhou.has(f) ? f : null;
}
export const lugarFigura = (nome, estado) => (!nome || falhou.has(nome) ? null : h('div.figura-lugar', { key: 'fig-' + nome, 'aria-hidden': 'true', figura: `${nome}|${estado}` }));
export const adiantar = (nome) => { if (nome) void carregar(nome); };
/** Troca só o estado quando a figura é a mesma, para o movimento não recomeçar a cada desenho. */
function porFigura(el, valor, antes) {
  const [nome, estado] = valor.split('|');
  if (antes?.split('|')[0] !== nome || !el.firstElementChild) {
    el.innerHTML = figura(nome, { estado });
    reaplicar(el);
    void carregar(nome).then(() => reaplicar(el));
  } else for (const e of ['anda', 'pausada', 'parada']) el.firstElementChild.classList.toggle('figura--' + e, e === estado);
}

// ---------- mapa muscular ----------
const TRONCO = ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'antebracos', 'abdomen', 'trapezio', 'lombar'];
/** Com perna acesa, o corpo inteiro; senão, o tronco. */
export const corteDe = (niveis) => (Object.keys(niveis).some((g) => niveis[g] > 0 && !TRONCO.includes(g)) ? 'inteiro' : 'tronco');
/** A vista que mostra os músculos principais. */
export function vistaDe(grupos) {
  const f = grupos.every((g) => GRUPOS_FRENTE.includes(g)), c = grupos.every((g) => GRUPOS_COSTAS.includes(g));
  return f && c ? 'ambas' : f ? 'frente' : c ? 'costas' : 'ambas';
}
export const mapa = ({ niveis = {}, vista = 'ambas', corte = corteDe(niveis), interativo = false, rotulo, foco = null, key = 'mapa' }) => h('div.mapa-lugar', { key, mapa: JSON.stringify({ niveis, vista, corte, interativo, rotulo, foco }) });
/** O mapa pesa uns 100 KB: se só a cor mudou, mexe na opacidade em vez de refazer. */
function porMapa(el, valor) {
  const m = JSON.parse(valor), forma = `${m.vista}|${m.corte}|${m.interativo}|${m.rotulo ?? ''}`;
  if (el._forma !== forma) { el.innerHTML = desenharMapa(m); reaplicar(el); el._forma = forma; } else {
    for (const g of el.querySelectorAll('.mapa-musculo')) {
      const n = Math.min(1, Math.max(0, Number(m.niveis[g.dataset.v]) || 0));
      g.classList.toggle('aceso', n > 0);
      g.querySelector('.mapa-cor').style.opacity = n ? (0.34 + 0.66 * n).toFixed(2) : '0';
    }
  }
  if (m.interativo) for (const g of el.querySelectorAll('.mapa-musculo')) g.setAttribute('aria-pressed', String(g.dataset.v === m.foco));
}

// ---------- gráficos ----------
const milhar = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.');
const FORMATOS = {
  n: fmtCarga, mil: milhar, volume: (v) => (v >= 1000 ? `${fmtCarga(Math.round(v / 100) / 10)}k` : milhar(v)), kg: (v) => `${fmtCarga(v)} kg`, cm: (v) => `${fmtCarga(v)} cm`,
  ritmo: fmtRitmo, tempo: (v) => fmtRitmo(v), duracao: fmtDuracao, horas: (v) => `${fmtCarga(Math.round(v / 360) / 10)}h`, km: (v) => fmtDistancia(v), min: (v) => `${Math.round(v / 60)}`, pct: (v) => `${Math.round(v)}%`,
};
/** g = {tipo:'linha'|'colunas', pontos:[{valor, rotulo, texto}], descricao, formato, altura, zero, faixa, meta, menor} */
export const grafico = (g, key = 'graf') => (g.pontos.some((p) => p.valor !== null) ? h('div.graf-lugar', { key, 'data-a': 'graf', graf: JSON.stringify(g) }) : null);
function porGraf(el) {
  const largura = Math.round(el.clientWidth);
  if (!largura || el._feito === largura + '|' + el._sel) return;
  el._feito = largura + '|' + el._sel;
  const g = JSON.parse(el._graf), fmt = FORMATOS[g.formato ?? 'n'];
  // Ritmo: menos é melhor. O eixo vira (valores negativos por dentro), para subir continuar sendo melhorar.
  const pontos = g.menor ? g.pontos.map((p) => ({ ...p, valor: p.valor === null ? null : -p.valor, texto: p.texto ?? `${p.rotulo}: ${fmt(p.valor)}` })) : g.pontos;
  const op = { largura, altura: g.altura ?? 180, formato: g.menor ? (v) => fmt(-v) : fmt, zero: g.zero, faixa: g.faixa, meta: g.meta, descricao: g.descricao, selecionado: el._sel };
  el.innerHTML = (g.tipo === 'colunas' ? colunas : linha)(pontos, op);
  const p = el._sel === null ? null : g.pontos[el._sel];
  const t = document.createElement('p');
  t.className = 'graf-lido'; t.setAttribute('role', 'status');
  t.textContent = p ? p.texto ?? `${p.rotulo}: ${fmt(p.valor)}` : '';
  el.append(t);
}
export function acertarGraficos(raiz) { for (const el of raiz.querySelectorAll('.graf-lugar')) porGraf(el); }
/** Tocar no gráfico mostra o valor do ponto mais perto. */
export function tocarGrafico(el, x) {
  const svg = el.querySelector('svg'), g = JSON.parse(el._graf), r = svg.getBoundingClientRect(), n = g.pontos.length;
  if (g.tipo === 'colunas') { const i = Math.min(n - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * n))); el._sel = g.pontos[i].valor === null ? el._sel : i; } else {
    const antes = el._sel; let perto = null;
    // O gráfico longo só desenha alguns pontos: a posição de cada um sai do eixo, entre o primeiro e o último.
    const traco = [...svg.querySelectorAll('.graf-ponto, .graf-linha')].map((e) => e.getBoundingClientRect()), de = Math.min(...traco.map((c) => c.left)), ate = Math.max(...traco.map((c) => c.right));
    const vivos = g.pontos.map((p, i) => (p.valor === null ? -1 : i)).filter((i) => i >= 0), i0 = vivos[0], i1 = vivos.at(-1);
    for (const i of vivos) { const cx = i1 === i0 ? de : de + ((i - i0) / (i1 - i0)) * (ate - de), d = Math.abs(cx - x); if (perto === null || d < perto.d) perto = { i, d }; }
    el._sel = perto?.i ?? antes;
  }
  porGraf(el);
}
export const anelDe = (parte, classe) => {
  // O traço muda por --parte; o svg não é refeito.
  const p = Math.min(1, Math.max(0, parte || 0)).toFixed(4);
  return h('svg.anel', { key: 'anel', class: classe, viewBox: '0 0 40 40', 'aria-hidden': 'true', style: { '--parte': p } }, h('circle.anel-trilho', { cx: 20, cy: 20, r: 17 }), h('circle.anel-feito', { cx: 20, cy: 20, r: 17, pathLength: 1, class: Number(p) === 0 ? 'anel-zero' : '' }));
};
export const sonoEmFases = (f) => h('div', { key: 'fases', cru: fasesSono(f) });

// ---------- miniaturas ----------
// Uma figura animada tem uns 200 KB: em listas entra só a pose final, desenhada uma vez como imagem pequena.
const RECORTE = { peito: ['frente', 120, 200, 360], ombros: ['frente', 70, 170, 460], biceps: ['frente', 60, 290, 480], antebracos: ['frente', 0, 420, 600], abdomen: ['frente', 130, 350, 340], quadriceps: ['frente', 100, 640, 400], adutores: ['frente', 120, 640, 360], trapezio: ['costas', 110, 130, 360], costas: ['costas', 90, 220, 400], triceps: ['costas', 50, 270, 480], lombar: ['costas', 130, 380, 320], gluteos: ['costas', 110, 560, 360], posteriores: ['costas', 110, 700, 360], panturrilhas: ['costas', 110, 980, 360] };
const minis = new Map();
let regras = null;
function cssDe(classe) {
  if (!regras) {
    regras = [];
    for (const s of document.styleSheets) { try { for (const r of s.cssRules) if (r.selectorText && /\.(figura|mapa-cor|mapa-foco)/.test(r.selectorText) && !/data-tema/.test(r.selectorText)) regras.push(r.cssText); } catch { /* folha de fora */ } }
  }
  const e = document.createElement('i'); e.className = 'figura'; e.hidden = true; document.body.append(e);
  const cs = getComputedStyle(e), nomes = new Set(regras.join('').match(/--k\w+/g)), vars = [...nomes].map((n) => `${n}:${cs.getPropertyValue(n)}`).join(';');
  e.remove();
  return `${regras.filter((r) => r.includes(classe)).join('')}.figura{${vars}}`;
}
async function rasterizar(svg) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 128;
  c.getContext('2d').drawImage(img, 0, 0, 128, 128);
  return c.toDataURL('image/png');
}
async function fazerMini(chave) {
  const [tipo, nome] = chave.split(':');
  if (tipo === 'm') {
    const [vista, x, y, l] = RECORTE[nome] ?? ['frente', 0, 0, 600];
    const s = desenharMapa({ niveis: { [nome]: 1 }, vista }).replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${l} ${l}" width="128" height="128" xmlns="http://www.w3.org/2000/svg"`);
    return rasterizar(s.replace('>', `><style>.mapa{isolation:isolate}${cssDe('mapa')}.mapa-cor{transition:none}</style>`));
  }
  if (nome === 'supino-barra') return new URL('img/supino.webp', import.meta.url).href;
  if (!await carregar(nome)) throw new Error('figura');
  const s = figura(nome, { estado: 'parada' }), p = Number(/--p:(\d+)/.exec(s)[1]);
  return rasterizar(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ').replace('>', `><style>${cssDe('figura')}.figura .filme{animation:none!important;transform:translateX(${p * -2400}px)!important}</style>`));
}
const temaAgora = () => getComputedStyle(document.documentElement).colorScheme;
async function porMini(el, chave) {
  const k = chave + '|' + (chave[0] === 'm' ? '' : temaAgora());
  el._mini = chave;
  if (!minis.has(k)) minis.set(k, fazerMini(chave).catch(() => null));
  const src = await minis.get(k);
  if (el._mini !== chave || !src) return;
  const img = document.createElement('img');
  img.src = src; img.alt = ''; img.decoding = 'async';
  el.replaceChildren(img);
}
/** Figura do exercício ou, sem figura, o músculo principal aceso. */
export function miniatura(nome, tipo, grupo) {
  const f = nomeFigura(nome, tipo), chave = f ? 'f:' + f : grupo ? 'm:' + grupo : null;
  return chave ? h('span.miniatura', { key: 'mini' + chave, 'aria-hidden': 'true', mini: chave }) : h('span.miniatura.miniatura--vazia', { key: 'mini0', 'aria-hidden': 'true' }, icone('treinos'));
}
export function refazerMinis(raiz) { for (const el of raiz.querySelectorAll('.miniatura')) if (el._mini) void porMini(el, el._mini); }

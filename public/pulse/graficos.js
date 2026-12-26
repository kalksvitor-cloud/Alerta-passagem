// Gráficos do PULSE: funções puras que devolvem SVG em texto. Cores e estilo em pulse.css (.graf*, .anel*).
// Passe a largura real do lugar (el.clientWidth), para o texto do eixo ficar em 12 px.
const n1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let serie = 0;

function escala(min, max, partes = 4) {
  if (min === max) { const f = Math.abs(min) * 0.1 || 1; min -= f; max += f; }
  const bruto = (max - min) / partes, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= bruto - 1e-9);
  const de = Math.floor(min / passo + 1e-9) * passo, ate = Math.ceil(max / passo - 1e-9) * passo, marcas = [];
  for (let v = de; v <= ate + passo / 2; v += passo) marcas.push(+v.toFixed(6));
  return { de, ate, marcas };
}
// Curva que nunca passa dos pontos (monótona), para não inventar pico nem vale.
function curva(p) {
  if (p.length < 3) return p.map(([x, y], i) => `${i ? 'L' : 'M'}${n1(x)} ${n1(y)}`).join('');
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === p.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return p.map(([x, y], i) => {
    if (!i) return `M${n1(x)} ${n1(y)}`;
    const [a, b] = p[i - 1], h = (x - a) / 3;
    return `C${n1(a + h)} ${n1(b + m[i - 1] * h)} ${n1(x - h)} ${n1(y - m[i] * h)} ${n1(x)} ${n1(y)}`;
  }).join('');
}

/**
 * Linha com área lima. pontos: [{valor: número|null, rotulo, texto?}] em ordem; null abre lacuna.
 * opções: largura, altura, formato(v) para o eixo, zero (começa em 0), faixa: {min,max} (ex.: base da HRV),
 * faixas: [{min,max}|null] por ponto, descricao (aria-label), selecionado (índice).
 */
export function linha(pontos, { largura = 330, altura = 180, formato = (v) => String(v), zero = false, faixa = null, descricao = '', selecionado = null, maxRotulos = 7 } = {}) {
  const v = pontos.map((p) => p.valor).filter((x) => Number.isFinite(x));
  if (!v.length) return '';
  const todos = faixa ? [...v, faixa.min, faixa.max] : v;
  const e = escala(zero ? 0 : Math.min(...todos), Math.max(...todos));
  const esq = 8 + 6.6 * Math.max(...e.marcas.map((m) => formato(m).length)), dir = 12, topo = 10, base = 26;
  const L = largura - esq - dir, A = altura - topo - base;
  const x = (i) => esq + 10 + (pontos.length === 1 ? (L - 10) / 2 : (i / (pontos.length - 1)) * (L - 10)), y = (k) => topo + A - ((k - e.de) / (e.ate - e.de || 1)) * A;
  const trechos = []; let t = null;
  pontos.forEach((p, i) => { if (Number.isFinite(p.valor)) { if (!t) trechos.push(t = []); t.push([x(i), y(p.valor)]); } else t = null; });
  const id = `graf-area-${++serie}`, pulo = Math.ceil(pontos.length / maxRotulos), ultimo = pontos.findLastIndex((p) => Number.isFinite(p.valor)), sel = selecionado ?? ultimo;
  return `<svg class="graf" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="${esc(descricao)}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop class="graf-tom1" offset="0"/><stop class="graf-tom2" offset="1"/></linearGradient></defs>`
    + e.marcas.map((m) => `<path class="graf-grade" d="M${n1(esq)} ${n1(y(m))}H${largura - 4}"/><text class="graf-eixo" x="${n1(esq - 6)}" y="${n1(y(m) + 4)}" text-anchor="end">${esc(formato(m))}</text>`).join('')
    + (faixa ? `<rect class="graf-faixa" x="${n1(esq)}" y="${n1(y(faixa.max))}" width="${n1(largura - 4 - esq)}" height="${n1(y(faixa.min) - y(faixa.max))}" rx="4"/>` : '')
    + trechos.filter((s) => s.length > 1).map((s) => { const c = curva(s); return `<path fill="url(#${id})" d="${c}L${n1(s.at(-1)[0])} ${topo + A}L${n1(s[0][0])} ${topo + A}Z"/><path class="graf-linha" d="${c}"/>`; }).join('')
    + pontos.map((p, i) => (Number.isFinite(p.valor) && (pontos.length <= 16 || i === sel || !Number.isFinite(pontos[i - 1]?.valor) && !Number.isFinite(pontos[i + 1]?.valor)) ? `<circle class="graf-ponto${i === sel ? ' atual' : ''}" cx="${n1(x(i))}" cy="${n1(y(p.valor))}" r="${i === sel ? 5 : 4}" data-i="${i}"><title>${esc(p.texto ?? `${p.rotulo}: ${formato(p.valor)}`)}</title></circle>` : '')).join('')
    + pontos.map((p, i) => (p.rotulo && (pontos.length - 1 - i) % pulo === 0 ? `<text class="graf-eixo" x="${n1(Math.min(x(i), largura - 14))}" y="${altura - 6}" text-anchor="middle">${esc(p.rotulo)}</text>` : '')).join('')
    + '</svg>';
}

/** Colunas (passos, treinos por semana). pontos como em linha(); meta desenha a linha tracejada. */
export function colunas(pontos, { largura = 330, altura = 150, formato = (v) => String(v), meta = null, descricao = '', maxRotulos = 7 } = {}) {
  const v = pontos.map((p) => p.valor).filter((x) => Number.isFinite(x));
  if (!v.length) return '';
  const topoV = Math.max(...v, meta ?? 0) || 1, topo = 12, base = 24, A = altura - topo - base, passo = largura / pontos.length, w = Math.min(28, passo * 0.62), pulo = Math.ceil(pontos.length / maxRotulos);
  const y = (k) => topo + A - (k / topoV) * A;
  return `<svg class="graf" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="${esc(descricao)}">`
    + (meta ? `<path class="graf-meta" d="M0 ${n1(y(meta))}H${largura}"/>` : '')
    + pontos.map((p, i) => {
      const cx = passo * (i + 0.5), h = Number.isFinite(p.valor) ? Math.max(p.valor ? 4 : 0, (p.valor / topoV) * A) : 0;
      return `<rect class="graf-trilho" x="${n1(cx - w / 2)}" y="${topo}" width="${n1(w)}" height="${n1(A)}" rx="${n1(Math.min(8, w / 2))}"/>`
        + (h ? `<rect class="graf-coluna${meta && p.valor < meta ? ' abaixo' : ''}" x="${n1(cx - w / 2)}" y="${n1(topo + A - h)}" width="${n1(w)}" height="${n1(h)}" rx="${n1(Math.min(8, w / 2, h / 2))}" data-i="${i}"><title>${esc(p.texto ?? `${p.rotulo}: ${formato(p.valor)}`)}</title></rect>` : '')
        + ((pontos.length - 1 - i) % pulo === 0 ? `<text class="graf-eixo" x="${n1(cx)}" y="${altura - 6}" text-anchor="middle">${esc(p.rotulo)}</text>` : '');
    }).join('') + '</svg>';
}

/** Anel de progresso (descanso, meta). parte: 0..1. Para animar, mude só style="--parte". */
export const anel = (parte, { classe = '' } = {}) => `<svg class="anel${classe && ' ' + classe}" viewBox="0 0 40 40" aria-hidden="true" style="--parte:${Math.min(1, Math.max(0, parte || 0)).toFixed(4)}"><circle class="anel-trilho" cx="20" cy="20" r="17"/><circle class="anel-feito" cx="20" cy="20" r="17" pathLength="1"/></svg>`;

/** Fases do sono em proporção. fases: {profundo, leve, rem, acordado} em segundos (null = não medido). */
export function fasesSono(fases) {
  const ordem = ['profundo', 'leve', 'rem', 'acordado'], total = ordem.reduce((s, k) => s + (fases[k] || 0), 0);
  return total ? `<div class="fases" aria-hidden="true">${ordem.filter((k) => fases[k] > 0).map((k) => `<i class="fase fase--${k}" style="flex-grow:${fases[k]}"></i>`).join('')}</div>` : '';
}

// Peças de tela usadas em vários lugares. O markup segue prototipo.html.
import { h, icone, b } from '../motor.js';
import { fmtCarga } from '../dados.js';
import { arred, salvamento, ui, folhas } from '../estado.js';

export const cab = (titulo, { sub, ic, a, v, rot, volta = 'voltar', voltaRot = 'Voltar' } = {}) => h('header.topo.topo--volta', { key: 'cab' }, b('redondo', volta, null, { 'aria-label': voltaRot }, icone('voltar')),
  h('div', {}, h('h1', {}, titulo), sub && h('small', {}, sub)), a ? b('redondo', a, v, { 'aria-label': rot }, icone(ic)) : h('span'));
export const secao = (t, dir) => h('div.secao', { key: 'sec-' + t }, h('h2', {}, t), typeof dir === 'string' ? h('small', {}, dir) : dir);
export const elo = (texto, a, v, ic) => b('elo', a, v, {}, ic && icone(ic, 'icone--p'), texto);
export const cartaTopo = (t, dir) => h('div.carta-topo', {}, h('h2.carta-titulo', {}, t), typeof dir === 'string' ? h('small.apoio', {}, dir) : dir);
export const info = (rot, v) => b('redondo', 'explicar', v, { 'aria-label': rot }, icone('info'));
export const valorUn = (cls, valor, un) => h('strong.' + cls, {}, valor, un && [' ', h('small', {}, un)]);
export const cifra = (ic, valor, un, rotulo, mais) => h('div.cifra', { key: rotulo }, ic && icone(ic), valorUn('valor', valor, un), h('span', {}, rotulo), mais);
/** fr = fração (0.18 = +18%); null = sem base, não mostra nada. */
export function variacao(fr, nua) {
  if (fr === null || fr === undefined) return null;
  const p = arred(fr * 100, Math.abs(fr) < 1 ? 1 : 0);
  return selo(p, `${p > 0 ? '+' : '−'}${fmtCarga(Math.abs(p))}%`, nua);
}
export const selo = (n, texto, nua) => h('span.variacao', { key: 'vari', class: [n < 0 ? 'variacao--menos' : n === 0 ? 'variacao--igual' : '', nua && 'variacao--nua'].filter(Boolean).join(' ') },
  icone(n > 0 ? 'subir' : n < 0 ? 'descer' : 'igual'), h('span.so-leitor', {}, n > 0 ? 'subiu ' : n < 0 ? 'desceu ' : ''), n === 0 ? 'igual' : texto);
/** ini = texto do disco (letra) ou nome de ícone. */
export const disco = (ini, cls) => h('span.disco', { class: cls }, /^[a-z]{3,}/.test(ini) ? icone(ini) : ini);
export const linha = (ini, titulo, apoio, a, v, { fim, cls, li, key } = {}) => h('li', { key: key ?? `${a}-${v}`, ...li }, b('linha', a, v, { class: cls }, typeof ini === 'string' ? disco(ini) : ini,
  h('span.linha-texto', {}, h('strong', {}, titulo), apoio && h('small', {}, apoio)), fim === undefined ? icone('avancar') : fim));
export const opcao = (ic, titulo, apoio, a, v, attrs) => b('linha', a, v, { key: a + (v ?? ''), ...attrs }, icone(ic), h('span.linha-texto', {}, h('strong', {}, titulo), apoio && h('small', {}, apoio)));
export const linhaValor = (v, s) => h('span.linha-valor', {}, v, s && h('small', {}, s));
export const erroTxt = (t, id) => t && h('span.erro', { key: 'erro', id, role: 'alert' }, icone('alerta'), h('span', {}, t));
/** Campo de formulário; `i` liga ao que `campos` sabe guardar. */
export function campo(i, rotulo, valor, { erro, tipo, dica, ...attrs } = {}) {
  const id = 'c-' + i.replace(/\W/g, '-');
  return h('div.campo', { key: i }, h('label', { for: id }, rotulo),
    h((tipo === 'texto' ? 'textarea' : 'input') + '.entrada', { id, 'data-i': i, value: valor ?? '', autocomplete: 'off', enterkeyhint: tipo === 'texto' ? null : 'done', ...attrs, 'aria-invalid': erro ? 'true' : null, 'aria-describedby': erro ? id + '-e' : null }),
    dica && h('small', {}, dica), erroTxt(erro, id + '-e'));
}
export const escolha = (i, rotulo, valor, opcoes, attrs) => h('div.campo', { key: i }, h('label', { for: 'c-' + i.replace(/\W/g, '-') }, rotulo),
  h('select.entrada', { id: 'c-' + i.replace(/\W/g, '-'), 'data-i': i, ...attrs, value: valor ?? '' }, opcoes.map(([v, t]) => h('option', { key: 'o' + v, value: v }, t))));
export const chave = (i, rotulo, ligada, apoio, attrs) => h('label.chave', { key: i }, h('span', {}, rotulo, apoio && h('small', {}, apoio)), h('input', { type: 'checkbox', role: 'switch', 'data-i': i, checked: ligada, ...attrs }));
/** itens = [[valor, texto]]. Como abas (o conteúdo abaixo troca) ou como escolha única. */
export const segmentado = (a, itens, atual, rotulo, escolher) => h('div.segmentado', { key: 'seg-' + a, role: escolher ? 'radiogroup' : 'tablist', 'aria-label': rotulo },
  itens.map(([v, t]) => b('', a, v, escolher ? { key: v, role: 'radio', 'aria-checked': String(v === atual) } : { key: v, role: 'tab', 'aria-selected': String(v === atual) }, t)));
export const chips = (a, itens, atual, rotulo, quebra) => h('div.fichas-filtro', { key: 'chips-' + a, role: 'group', 'aria-label': rotulo, class: quebra ? 'fichas-filtro--quebra' : '' },
  itens.map(([v, t]) => b('chip', a, v, { key: 'k' + v, 'aria-pressed': String([atual].flat().includes(v)) }, t)));
export const vazio = (ic, titulo, texto, ...acoes) => h('div.vazio', { key: 'vazio' }, icone(ic, 'icone--g'), h('h3', {}, titulo), h('p', {}, texto), acoes);
export const nota = (texto, { ic = 'info', cls, acao, key } = {}) => h('div.nota', { key: key ?? 'nota' + ic, class: cls }, icone(ic), h('span', {}, texto), acao);
export function notaSalvar() {
  const s = salvamento();
  return s.erro && h('div.nota.nota--erro', { key: 'erro-salvar', role: 'status' }, icone('nuvemFora'), h('span', {}, s.longo));
}
export const trilho = (parte) => h('span.trilho', {}, h('i', { style: { '--parte': String(arred(Math.min(1, Math.max(0, parte || 0)), 3)) } }));
export const progresso = (parte, rotulo) => h('div.progresso', { key: 'progresso', role: 'progressbar', 'aria-label': rotulo, 'aria-valuenow': Math.round(parte * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { '--parte': String(arred(parte, 3)) } }));

export function folha(titulo, ...conteudo) {
  return h('div.cortina', { key: 'folha', 'data-a': 'fundo' },
    h('section.folha', { key: ui.folha.tipo + (ui.folha.id ?? ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, tabindex: '-1' },
      h('div.folha-topo', {}, h('h2', {}, titulo), b('redondo', 'fecharFolha', null, { 'aria-label': 'Fechar' }, icone('fechar'))), ...conteudo));
}
export const confirmar = (titulo, texto, rotulo, a, v, manter = 'Cancelar') => folha(titulo, h('p.apoio', {}, texto),
  h('div.acoes', {}, b('botao.botao--perigo.botao--largo', a, v, {}, icone('lixo'), rotulo), b('botao.botao--largo', 'fecharFolha', null, {}, manter)));

const EXPLICA = {
  mapa: ['Como o mapa é estimado', ['Cada série registrada conta 1 ponto para o músculo principal do exercício e meio ponto para os secundários.', 'Quanto mais forte o verde, mais séries aquele músculo recebeu em relação ao mais treinado do período. É uma estimativa: não mede esforço nem ativação muscular.', 'Se um exercício aparecer no músculo errado, ajuste em Treinos, editando o exercício.']],
  volume: ['Como o volume é calculado', ['Volume é a soma de carga × repetições de todas as séries. Uma série de 40 kg × 12 vale 480 kg.', 'Exercícios sem carga, por tempo e cardio não entram no volume.', 'O período em curso é comparado com o mesmo trecho do anterior: de segunda até hoje com segunda até o mesmo dia da semana passada.']],
  rm: ['O que é 1RM estimado', ['É a carga máxima que você faria em uma única repetição, estimada pela fórmula de Epley a partir das séries de 1 a 12 repetições.', 'Serve para comparar treinos com repetições diferentes. É uma estimativa: não use como carga para testar.']],
};
folhas.explicar = (f) => folha(EXPLICA[f.id][0], EXPLICA[f.id][1].map((t) => h('p', {}, t)), b('botao.botao--largo', 'fecharFolha', null, {}, 'Entendi'));
export const telaDe = (key, op, ...f) => h('main.tela', { key, class: op.estreita ? 'tela--estreita' : '' }, notaSalvar(), ...f);
/** Letras dos dias, de segunda a domingo. */
export const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
export const comparacao = (itens) => h('ul.comparar', { key: 'comparar' }, itens.filter(Boolean).map(([rot, valor, vari]) => h('li', { key: rot }, h('span', {}, rot), h('strong', {}, valor), vari ?? h('span'))));
/** Legenda do mapa: cada músculo é um botão para o detalhe. */
export const legenda = (grupos, niveis, nomes, v) => h('ul.legenda.legenda--toque', { key: 'legenda' }, grupos.map((g) => h('li', { key: g, class: niveis[g] < 0.6 ? 'fraco' : '' }, b('', 'musculo', `${g}:${v}`, {}, nomes[g]))));

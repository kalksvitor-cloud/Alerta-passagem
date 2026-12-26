// Treinos feitos: resumo ao terminar, detalhe para corrigir e a lista com filtros.
import { h, icone, b, mapa, lugarFigura } from '../motor.js';
import { fmtCarga } from '../dados.js';
import { GRUPOS, CHAVES_GRUPOS } from '../biblioteca.js';
import { periodo, distribuicao, comparaSessao, duracaoSessao } from '../analise.js';
import {
  E, ui, loja, acoes, folhas, paginas, campos, agora, norm, pl, fmtMil, fmtMin, fmtSerie, fmtSeg, porTempo, fmtDia, fmtQuando, horaLocal, volumeDe, porExercicio, exerciciosTreinados, musculos, abrirFolha, voltar, trocarAba, avisar, recorte, topo, DIAS, eAntes, nomesGrupos,
} from '../estado.js';
import { cab, cartaTopo, info, cifra, variacao, selo, campo, escolha, vazio, telaDe, comparacao, legenda, linha, linhaValor, confirmar, chips } from './comum.js';

const FESTA_MS = 2500;
export function telaResumo() {
  const r = ui.resumo, s = E.sessoes.find((x) => x.id === r.sessaoId), festa = agora() - r.em < FESTA_MS;
  return telaDe('resumo', { estreita: true }, cab('Resumo', { volta: 'fecharResumo', voltaRot: 'Fechar' }),
    h('div.fim', { key: 'fim' }, lugarFigura('comemorar', festa ? 'anda' : 'parada'), r.recordes.length > 0 && h('div.festa-lugar', { key: 'festa' + r.em, 'aria-hidden': 'true', festa: true }), h('h2.titulo', {}, 'Treino concluído'), h('p', {}, `${s.nome} · ${fmtDia(s.inicio)}`)),
    numeros(s), r.recordes.length > 0 && h('section', { key: 'recs', 'aria-label': 'Recordes' }, r.recordes.map((x) => recorde(x))),
    comparacaoSessao(s), mapaSessao(s), notaSessao(s), b('botao.botao--lima.botao--largo', 'fecharResumo', null, { key: 'ok' }, 'Pronto'), b('botao.botao--nu.botao--largo', 'abrirPagSessao', s.id, { key: 'ver' }, 'Ver e corrigir as séries'));
}
const recorde = (r) => {
  const tempo = porTempo(r.tipo), maisCarga = !tempo && r.carga > r.anterior.carga;
  return h('div.recorde', { key: r.exId }, h('span.disco', {}, icone('trofeu')), h('div', {}, h('strong', {}, r.nome), h('small', {}, `${tempo ? 'Maior tempo' : maisCarga ? 'Maior carga' : 'Mais repetições'} · antes ${tempo ? fmtSeg(r.anterior.reps) : maisCarga ? `${fmtCarga(r.anterior.carga)} kg` : r.anterior.reps}`)), h('span.valor', {}, tempo ? fmtSeg(r.reps) : maisCarga ? `${fmtCarga(r.carga)} kg` : `${r.reps} reps`));
};
const numeros = (s) => {
  const v = volumeDe(s);
  return h('div.grade.grade--3', { key: 'nums' }, cifra(null, fmtMil(v), null, 'kg de volume'), cifra(null, s.series.length, null, s.series.length === 1 ? 'série' : 'séries'), cifra(null, ...fmtDur(s), 'duração'));
};
const fmtDur = (s) => { const t = fmtMin(duracaoSessao(s)); return t.endsWith(' min') ? [t.slice(0, -4), 'min'] : [t, null]; };
function comparacaoSessao(s) {
  const c = comparaSessao(E, s.id);
  if (!c?.anterior) return h('section.carta', { key: 'comp' }, h('h2.carta-titulo', {}, 'Primeira vez'), h('p.apoio', {}, 'Na próxima vez que fizer este treino, a comparação aparece aqui.'));
  const dMin = Math.round((c.atual.duracao - c.anterior.duracao) / 60), dSer = c.atual.series - c.anterior.series, sinal = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
  const linhas = c.exercicios.filter((e) => e.anterior).map((e) => {
    const t = porTempo(e.tipo), a = e.atual.melhor, z = e.anterior.melhor, dc = t ? a.reps - z.reps : a.carga - z.carga, dr = a.reps - z.reps;
    return h('li', { key: e.exId }, h('span', {}, e.nome), h('strong', {}, fmtSerie(a, e.tipo, true)), dc ? selo(dc, `${dc > 0 ? '+' : '−'}${t ? fmtSeg(Math.abs(dc)) : `${fmtCarga(Math.abs(dc))} kg`}`) : selo(dr, `${sinal(dr)} ${Math.abs(dr) === 1 ? 'rep' : 'reps'}`));
  });
  return [h('section.carta', { key: 'comp' }, h('h2.carta-titulo', {}, `Comparado ao Treino ${s.letra} de ${fmtDia(c.sessaoAnterior.inicio)}`), comparacao([
    ['Volume', `${fmtMil(c.atual.volume)} kg`, variacao(c.variacao.volume)], ['Séries', c.atual.series, selo(dSer, sinal(dSer))], ['Duração', fmtMin(c.atual.duracao), selo(dMin, `${sinal(dMin)} min`)]])),
  linhas.length > 0 && h('section.carta', { key: 'comp2' }, h('h2.carta-titulo', {}, 'Melhor série de cada exercício'), h('ul.comparar.comparar--longa', {}, linhas))];
}
function mapaSessao(s) {
  const { niveis } = distribuicao(E, { sessaoId: s.id }), gs = CHAVES_GRUPOS.filter((g) => niveis[g] > 0).sort((x, y) => niveis[y] - niveis[x]).slice(0, 5);
  return gs.length > 0 && h('section.carta.carta-mapa', { key: 'mapa' }, cartaTopo('Músculos trabalhados', info('Como o mapa é estimado', 'mapa')), mapa({ niveis, interativo: false, rotulo: `Músculos trabalhados: ${nomesGrupos(gs).join(', ')}` }), legenda(gs, niveis, GRUPOS, `sessao:${s.id}`), h('p.mapa-nota', {}, 'Estimativa pelas séries registradas.'));
}
const notaSessao = (s) => campo('nota.' + s.id, 'Nota do treino', ui.rasc['nota.' + s.id] ?? s.nota ?? '', { tipo: 'texto', maxlength: 1000, placeholder: 'Como foi?' });
campos.nota = { input: (c, v) => { ui.rasc['nota.' + c] = v; }, change: (c, v) => { try { loja.editarSessao(c, { nota: v }); } catch (e) { avisar(e.message); } delete ui.rasc['nota.' + c]; } };

paginas.sessao = (p) => {
  const s = E.sessoes.find((x) => x.id === p.id), d = new Date(s.inicio);
  return telaDe('sessao-' + s.id, { estreita: true }, cab(`Treino ${s.letra}`, { sub: `${DIAS[d.getDay()]}, ${fmtDia(s.inicio)}, às ${horaLocal(s.inicio)}` }), h('p.apoio', { key: 'nome' }, s.nome), numeros(s),
    porExercicio(s).map(({ ex, series }) => h('section.carta.carta-series', { key: ex.id }, cartaTopo(ex.nome, b('elo', 'verEx', ex.id, { 'aria-label': `Ver ${ex.nome}` }, 'Ver')), h('ol', {}, series.map((x, i) => h('li', { key: x.id }, b('serie.feita', 'editarSerie', x.id, { 'aria-label': `${i + 1}ª série: ${fmtSerie(x, ex.tipo)}. Corrigir` }, h('span.serie-bola', {}, icone('certo')), h('span', {}, `${i + 1}ª série`), h('span', {}, fmtSerie(x, ex.tipo) + (x.rpe ? ` · RPE ${fmtCarga(x.rpe)}` : '')))))))),
    comparacaoSessao(s), mapaSessao(s), notaSessao(s), b('botao.botao--perigo.botao--largo', 'folhaExcluirSessao', s.id, { key: 'del' }, icone('lixo'), 'Excluir treino'));
};
folhas.excluirSessao = (f) => confirmar('Excluir este treino?', 'As séries dele saem do histórico, dos recordes e dos gráficos.', 'Excluir treino', 'excluirSessao', f.id, 'Manter');

// ---------- lista ----------
const PER = [['tudo', 'Tudo'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']];
export function sessoesFiltradas(f) {
  const { de, ate } = periodo(f.per, agora(), E), nome = f.exId && norm(exerciciosTreinados().find((e) => e.id === f.exId)?.nome);
  return E.sessoes.filter((s) => (f.per === 'tudo' || (s.inicio >= de && s.inicio < ate)) && (!f.exId || s.series.some((x) => x.exId === f.exId || norm(x.nome) === nome)) && (!f.grupo || porExercicio(s).some(({ ex }) => { const m = musculos(ex); return m.primarios.includes(f.grupo) || m.secundarios.includes(f.grupo); })));
}
export function listaHistorico() {
  const f = ui.hist;
  if (!E.sessoes.length) return vazio('calendario', 'Seu histórico começa no primeiro treino', 'Cada treino finalizado fica aqui, para ver, corrigir ou excluir.', E.ativa ? b('botao.botao--lima', 'abrirSessao', null, {}, 'Voltar ao treino') : E.fichas.length ? b('botao.botao--lima', 'comecar', null, {}, 'Começar treino') : b('botao.botao--lima', 'novaFicha', null, {}, 'Criar ficha'));
  const l = sessoesFiltradas(f), n = ui.tudo.hist ?? 20, exs = exerciciosTreinados().sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')), filtrado = f.grupo || f.exId || f.per !== 'tudo';
  return [chips('histPer', PER, f.per, 'Período'),
    h('div.grade', { key: 'filtros' }, escolha('hist.grupo', 'Músculo', f.grupo, [['', 'Todos'], ...CHAVES_GRUPOS.map((g) => [g, GRUPOS[g]])]), escolha('hist.exId', 'Exercício', f.exId, [['', 'Todos'], ...exs.map((e) => [e.id, e.nome])])),
    h('p.apoio', { key: 'conta', role: 'status' }, h('strong', {}, pl(l.length, 'treino', 'treinos')), l.length ? ` · ${fmtMil(l.reduce((t, s) => t + volumeDe(s), 0))} kg no total` : ''),
    l.length ? h('ul.lista', { key: 'hist' }, l.slice(0, n).map((s) => {
      
      const g = [...new Set(porExercicio(s).flatMap(({ ex }) => musculos(ex).primarios))].slice(0, 3);
      return linha(s.letra, s.nome, `${fmtQuando(s.inicio)} · ${fmtMin(duracaoSessao(s))}${g.length ? ` · ${eAntes(nomesGrupos(g)).toLowerCase()}` : ''}`, 'abrirPagSessao', s.id, { fim: linhaValor(volumeDe(s) ? `${fmtMil(volumeDe(s))} kg` : pl(s.series.length, 'série', 'séries'), volumeDe(s) ? pl(s.series.length, 'série', 'séries') : null) });
    })) : vazio('filtro', 'Nada com estes filtros', 'Tente outro período, músculo ou exercício.', b('botao', 'limparHist', null, {}, 'Limpar filtros')),
    l.length > n && b('botao.botao--largo', 'verMais', 'hist', { key: 'mais' }, 'Mostrar mais'), l.length > 0 && filtrado && h('div.centro', { key: 'limpar' }, b('elo', 'limparHist', null, {}, 'Limpar filtros'))];
}
campos.hist = { change: (c, v) => { ui.hist[c] = v; delete ui.tudo.hist; } };
Object.assign(acoes, {
  fecharResumo: () => { ui.resumo = null; ui.resumoAtv = null; },
  abrirPagSessao: (v) => { if (ui.aba !== 'treinos' && ui.aba !== 'evolucao') { trocarAba('treinos'); ui.treinosVer = 'historico'; } acoes.abrirPag('sessao', { id: v }); },
  folhaExcluirSessao: (v) => abrirFolha('excluirSessao', { id: v }),
  excluirSessao: (v) => { const volta = recorte('sessao', v); ui.folha = null; if (topo()?.tipo === 'sessao') voltar(); loja.excluirSessao(v); avisar('Treino excluído', { backup: volta }); },
  histPer: (v) => { ui.hist.per = v; delete ui.tudo.hist; },
  limparHist: () => { ui.hist = { grupo: '', exId: '', per: 'tudo' }; },
});

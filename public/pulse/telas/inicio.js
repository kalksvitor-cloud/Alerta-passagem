import { h, icone, b, mapa, miniatura } from '../motor.js';
import { fmtCarga, treinoSugerido, resumoSemana, NOME_ATIVIDADE } from '../dados.js';
import { GRUPOS } from '../biblioteca.js';
import { periodo, distribuicao } from '../analise.js';
import {
  E, G, ui, agora, acoes, folhas, abrirFolha, mesmoDia, pl, fmtMil, fmtMin, fmtFaixa, fmtQuando, DIAS, fichaDe, reais, totalSeries, musculos, gruposDaFicha, nomesGrupos, frase, maiuscula, minutosFicha, provisorio,
} from '../estado.js';
import { secao, elo, cartaTopo, info, cifra, variacao, linha, linhaValor, folha, nota, vazio, segmentado, telaDe, comparacao, legenda, opcao } from './comum.js';
import { diaRecente } from './garmin.js';

const primeiroNome = () => E.ajustes.nome.trim().split(/\s+/)[0];
/** Músculos de uma ficha, com o peso das séries previstas: serve para o mapa antes de treinar. */
export function planoDe(f) {
  const g = {};
  for (const e of reais(f.exercicios)) { const m = musculos(e); for (const x of m.primarios) g[x] = (g[x] ?? 0) + e.series; for (const x of m.secundarios) g[x] = (g[x] ?? 0) + e.series / 2; }
  const max = Math.max(0, ...Object.values(g));
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v / max]));
}
export const doTreino = () => E.ativa ?? fichaDe(ui.escolhida?.id) ?? treinoSugerido(E, new Date(agora()));

export function telaInicio() {
  const hoje = new Date(agora()), a = E.ativa, ficha = doTreino(), feito = E.sessoes.find((s) => mesmoDia(s.inicio, hoje)), r = resumoSemana(E, hoje), nome = primeiroNome(), meta = E.ajustes.metaSemana;
  return telaDe('inicio', {},
    h('header.topo.topo--inicio', { key: 'topo' }, h('span.marca', {}, 'PULSE')),
    h('h1.titulo.titulo--saudacao', { key: 'ola' }, nome ? `Bora treinar, ${nome}.` : 'Bora treinar.'),
    h('div.coluna.larga', { key: 'c1' }, heroi(a, ficha, feito),
      !a && E.fichas.length > 1 && b('elo.elo--centro', 'irFichas', null, { key: 'outro' }, 'Escolher outro treino'),
      secao('Sua semana', meta ? `${r.treinos} de ${pl(meta, 'treino', 'treinos')}` : pl(r.treinos, 'treino', 'treinos')), semana(r, hoje)),
    h('div.coluna.estreita', { key: 'c2' }, E.atividadeAtiva && cartaoCardio(E.atividadeAtiva), secao('Ir para'), atalhos(),
      !nome && nota('Como quer ser chamado?', { ic: 'perfil', key: 'nome', acao: b('elo', 'abrirPag', 'ajustes', {}, 'Dizer o nome') })));
}
/** Os lugares mais procurados, com o último valor registrado quando existe. */
function atalhos() {
  const p = diaRecente('passos'), peso = E.medidas.find((m) => m.peso !== null), n = E.sessoes.length;
  return h('div.atalhos', { key: 'atalhos' }, [
    ['corrida', 'Cardio', 'Corrida, bike e mais', 'aba', 'cardio'],
    ['relogio', 'Garmin', p ? `${fmtMil(p.passos)} passos ${p.quando === 'Hoje' ? 'hoje' : `· ${p.quando.toLowerCase()}`}` : 'Passos e sono', 'abrirPag', 'garmin'],
    ['calendario', 'Histórico', n ? pl(n, 'treino feito', 'treinos feitos') : 'Treinos feitos', 'irHistorico'],
    ['peso', 'Peso e medidas', peso ? `${fmtCarga(peso.peso)} kg` : 'Anotar peso', 'abrirPag', 'corpo'],
    ['evolucao', 'Músculos', 'O que você treinou', 'irMusculos'],
    ['livro', 'Exercícios', 'Como fazer cada um', 'abrirPag', 'biblioteca'],
  ].map(([ic, t, s, a, v]) => b('cifra.atalho-bloco', a, v ?? null, { key: t }, icone(ic), h('strong', {}, t), h('span', {}, s))));
}
function heroi(a, f, feito) {
  const atleta = h('div.heroi-atleta', { key: 'atleta', 'aria-hidden': 'true' }, h('img', { src: './img/atleta.webp', alt: '', width: 620, height: 817 }));
  if (!f) return h('section.heroi', { key: 'heroi' }, h('span.heroi-sobre', {}, 'Comece por aqui'), h('h2', {}, 'Sua ficha'), h('p', {}, 'Monte uma vez e depois é só treinar.'), b('botao.botao--lima', 'aba', 'treinos', {}, 'Criar ficha', icone('seta')), atleta);
  const grupos = gruposDaFicha(f), linha2 = a ? `${a.series.length} de ${pl(totalSeries(a.exercicios), 'série', 'séries')} · ${fmtMin((agora() - a.inicio) / 1000)}` : grupos.length ? frase(nomesGrupos(grupos)).replace('posteriores de coxa', 'posteriores') : f.nome;
  const curto = f.nome.length <= 12, titulo = !f.letra || curto ? f.nome : `Treino ${f.letra}`, qual = curto && f.letra ? ` · ${f.letra}` : '';
  return h('section.heroi', { key: 'heroi' }, h('span.heroi-sobre', {}, (a ? 'Em andamento' : feito ? 'Próximo treino' : 'Treino de hoje') + qual), h('h2', {}, titulo), h('p', {}, linha2),
    a ? b('botao.botao--lima', 'abrirSessao', null, { key: 'cont' }, 'Continuar', icone('seta')) : f.exercicios.length ? b('botao.botao--lima', 'comecar', f.id, { key: 'ini' }, 'Iniciar treino', icone('seta')) : b('botao.botao--lima', 'editarFicha', f.id, { key: 'add' }, 'Montar ficha', icone('seta')), atleta);
}
function semana(r, hoje) {
  const quando = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  return h('ol.semana', { key: 'semana' }, r.dias.map((d, i) => {
    const eh = mesmoDia(d.em, hoje), dito = [quando[i], eh && 'hoje', d.treinos.length && 'treino feito', d.atividades.length && pl(d.atividades.length, 'atividade de cardio', 'atividades de cardio')].filter(Boolean).join(', ');
    return h('li.dia', { key: 'd' + i, class: [d.treinos.length && 'feito', !d.treinos.length && d.atividades.length && 'mexeu', eh && 'hoje'].filter(Boolean).join(' '), 'aria-label': dito }, 'STQQSSD'[i], d.treinos.length ? icone('certo') : d.atividades.length ? icone(d.atividades[0]) : null);
  }));
}
const cartaoCardio = (at) => b('carta.atalho', 'abrirAtividade', null, { key: 'cardio' }, h('span.disco.disco--lima', {}, icone(at.tipo)), h('span', {}, h('strong', {}, at.nome || NOME_ATIVIDADE[at.tipo]), h('small', {}, 'Em andamento. Toque para voltar')), icone('avancar'));

// ---------- mapa ----------
const PERS = [['semana', 'Semana'], ['mes', 'Mês'], ['hoje', 'Hoje'], ['treino', 'Treino']];
function dadosDoMapa(per) {
  if (per !== 'treino') return { d: distribuicao(E, periodo(per, agora(), E)), plano: false };
  if (E.ativa?.series.length) return { d: distribuicao(E, { sessaoId: E.ativa.id }), plano: false };
  return { niveis: planoDe(doTreino()), plano: true };
}
export const perDoMapa = () => (PERS.some(([k]) => k === ui.mapaPer) && (ui.mapaPer !== 'treino' || doTreino()) ? ui.mapaPer : 'semana');
export function cartaoMapa() {
  const ficha = doTreino(), pers = ficha ? PERS : PERS.slice(0, 3), per = perDoMapa(), { d, niveis = d.niveis, plano } = dadosDoMapa(per), grupos = Object.keys(niveis).filter((g) => niveis[g] > 0).sort((x, y) => niveis[y] - niveis[x]).slice(0, 5);
  return h('section.carta.carta-mapa', { key: 'mapa' }, cartaTopo(plano ? 'Próximo treino' : 'Músculos trabalhados', info('Como o mapa é estimado', 'mapa')),
    h('div.mapa-per', { key: 'per' }, segmentado('mapaPer', pers, per, 'Período do mapa')),
    mapa({ niveis, interativo: true, rotulo: grupos.length ? `Músculos: ${nomesGrupos(grupos).join(', ')}. Toque em um músculo` : 'Nenhum músculo trabalhado no período' }),
    grupos.length ? legenda(grupos, niveis, GRUPOS, per) : h('p.legenda.apoio', { key: 'nada' }, 'Nada registrado ainda.'),
    h('p.mapa-nota', { key: 'nota' }, plano ? `Previsto para o Treino ${ficha.letra}. Estimativa.` : `Estimativa pelas séries registradas.${d.semGrupo ? ` ${pl(d.semGrupo, 'série sem músculo definido', 'séries sem músculo definido')}.` : ''}`));
}
const TITULO_PER = { treino: 'neste treino', sessao: 'neste treino', hoje: 'hoje', semana: 'nesta semana', mes: 'neste mês', ano: 'neste ano', tudo: 'desde o início' };
folhas.musculo = (f) => {
  const { d, plano } = f.recorte ? { d: distribuicao(E, f.recorte) } : dadosDoMapa(f.per), g = f.grupo, q = d?.grupos[g];
  const previstos = plano ? reais(doTreino().exercicios).map((e) => ({ e, m: musculos(e) })).filter(({ m }) => m.primarios.includes(g) || m.secundarios.includes(g)) : [];
  return folha(GRUPOS[g], plano ? [
    h('p.apoio', {}, `Previsto no ${doTreino().nome}.`),
    previstos.length ? h('ul.lista', {}, previstos.map(({ e, m }) => h('li.linha', { key: e.id }, miniatura(e.nome, e.tipo, m.primarios[0]), h('span.linha-texto', {}, h('strong', {}, e.nome), h('small', {}, m.primarios.includes(g) ? 'Principal' : 'Secundário')), linhaValor(e.series, e.series === 1 ? 'série' : 'séries')))) : h('p', {}, 'Nenhum exercício deste treino trabalha este músculo.'),
  ] : q?.exercicios.length ? [
    h('div.grade', {}, cifra(null, fmtCarga(q.series), null, `séries ${TITULO_PER[f.per] ?? 'no período'}`), cifra(null, fmtMil(q.volume), 'kg', 'volume')),
    h('ul.lista', {}, q.exercicios.map((e) => linha(miniatura(e.nome, 'maquina', g), e.nome, `${fmtCarga(e.series)} ${e.series === 1 ? 'série' : 'séries'}`, 'verEx', e.exId, { fim: linhaValor(e.volume ? `${fmtMil(e.volume)} kg` : '–') }))),
    h('p.apoio', {}, 'Estimativa: série de exercício em que o músculo é secundário conta meia.'),
  ] : vazio('treinos', `Nada de ${GRUPOS[g].toLowerCase()}`, `Nenhuma série registrada ${TITULO_PER[f.per] ?? 'no período'}.`),
  b('botao.botao--largo', 'bibliotecaGrupo', g, {}, icone('livro'), 'Exercícios para este músculo'));
};
folhas.ficha = (f) => {
  const x = fichaDe(f.id), t = minutosFicha(x), i = E.fichas.indexOf(x), u = E.sessoes.find((s) => s.fichaId === x.id);
  return folha(`Treino ${x.letra}`, h('p.apoio', {}, `${x.nome}. ${pl(x.exercicios.length, 'exercício', 'exercícios')}, ${t.medido ? `${t.min} min da última vez` : `cerca de ${t.min} min`}${u ? `. Feito: ${fmtQuando(u.inicio).toLowerCase()}` : ''}.`),
    !E.ativa && x.exercicios.length > 0 && b('botao.botao--lima.botao--largo', 'comecar', x.id, {}, 'Iniciar treino', icone('seta')),
    h('div.lista', {}, !E.ativa && opcao('calendario', 'Deixar para hoje', 'Vira o treino em destaque no Início', 'escolher', x.id),
      opcao('editar', 'Editar ficha', x.exercicios.some(provisorio) ? 'Falta dizer os exercícios combinados' : null, 'editarFicha', x.id), opcao('copiar', 'Duplicar', null, 'duplicarFicha', x.id),
      i > 0 && opcao('subir', 'Mover para cima', null, 'moverFicha', `${i}:-1`), i < E.fichas.length - 1 && opcao('descer', 'Mover para baixo', null, 'moverFicha', `${i}:1`)),
    b('botao.botao--perigo.botao--largo', 'excluirFicha', x.id, {}, icone('lixo'), 'Excluir ficha'));
};
Object.assign(acoes, {
  irFichas: () => { acoes.aba('treinos'); ui.treinosVer = 'fichas'; },
  irMusculos: () => { acoes.aba('evolucao'); ui.evoVer = 'musculos'; },
  mapaPer: (v) => { ui.mapaPer = v; },
  musculo: (v) => { const [grupo, per, extra] = v.split(':'); abrirFolha('musculo', { id: grupo, grupo, per: per ?? perDoMapa(), ...(per === 'sessao' && { recorte: { sessaoId: extra } }) }); },
  folhaFicha: (v) => abrirFolha('ficha', { id: v }),
  escolher: (v) => { ui.escolhida = { id: v, em: agora() }; ui.folha = null; acoes.aba('inicio'); },
  bibliotecaGrupo: (v) => { ui.rasc.bibGrupo = v; ui.rasc.bibTexto = ''; ui.rasc.bibEquip = ''; acoes.abrirPag('biblioteca'); },
});

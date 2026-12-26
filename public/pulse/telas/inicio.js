import { h, icone, b, mapa, miniatura } from '../motor.js';
import { fmtCarga, fmtDistancia, treinoSugerido, resumoSemana } from '../dados.js';
import { GRUPOS } from '../biblioteca.js';
import { periodo, distribuicao, comparar, proximosTreinos } from '../analise.js';
import { dicas } from '../treinador.js';
import {
  E, G, ui, agora, acoes, folhas, abrirFolha, mesmoDia, pl, fmtMil, fmtMin, fmtFaixa, fmtQuando, DIAS, fichaDe, reais, totalSeries, musculos, gruposDaFicha, nomesGrupos, frase, maiuscula, minutosFicha, provisorio,
} from '../estado.js';
import { secao, elo, cartaTopo, info, cifra, variacao, linha, linhaValor, folha, nota, vazio, segmentado, telaDe, comparacao, legenda, opcao } from './comum.js';
import { dicaCartao } from './evolucao.js';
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
  const hoje = new Date(agora()), a = E.ativa, ficha = doTreino(), feito = E.sessoes.find((s) => mesmoDia(s.inicio, hoje)), r = resumoSemana(E, hoje), comp = comparar(E, 'semana', agora()), dica = dicas(E, agora(), G)[0], nome = primeiroNome();
  const prox = proximosTreinos(E, 3, agora()).filter((p) => p.ficha.id !== ficha?.id).slice(0, 2), tempo = comp.atual.duracao + comp.atual.duracaoCardio;
  const meta = E.ajustes.metaSemana, semTudo = !comp.anterior || (!comp.anterior.series && !comp.anterior.atividades);
  const comparado = h('section.carta', { key: 'comp' }, cartaTopo('Comparado à semana passada', info('Como a comparação é feita', 'volume')), !comp.atual.treinos && !comp.atual.atividades && semTudo ? h('p.apoio', {}, 'Sua primeira semana registrada aparece aqui, e a próxima já vem com comparação.') : comparacao([
        ['Volume', `${fmtMil(comp.atual.volume)} kg`, variacao(comp.variacao.volume)],
        ['Séries', comp.atual.series, variacao(comp.variacao.series)],
        ['Tempo', fmtMin(tempo), variacao(comp.anterior && comp.anterior.duracao + comp.anterior.duracaoCardio ? tempo / (comp.anterior.duracao + comp.anterior.duracaoCardio) - 1 : null)],
      ]), semTudo && (comp.atual.treinos > 0 || comp.atual.atividades > 0) && h('p.apoio', {}, 'Na semana passada não houve registros até este dia.'));
  return telaDe('inicio', {},
    h('header.topo.topo--inicio', { key: 'topo' }, h('span.marca', {}, 'PULSE')),
    h('h1.titulo.titulo--saudacao', { key: 'ola' }, nome ? `Bora treinar, ${nome}.` : 'Bora treinar.'),
    h('div.coluna.larga', { key: 'c1' }, heroi(a, ficha, feito),
      secao('Semana', fmtFaixa(r.inicioSemana, r.dias[6].em)), semana(r, hoje),
      h('div.grade', { key: 'cifras' }, cifra('treinos', fmtMil(comp.atual.volume), 'kg', 'Volume semanal'), cifra('calendarioFeito', r.treinos, meta ? `de ${meta}` : null, meta ? 'Treinos na semana' : r.treinos === 1 ? 'Treino na semana' : 'Treinos na semana')),
      innerWidth >= 900 && comparado),
    h('div.coluna.estreita', { key: 'c2' }, ficha && cartaoMapa(ficha),
      (prox.length > 0 || ficha) && secao('Próximos treinos', elo('Ver todos', 'aba', 'treinos')),
      prox.length > 0 ? h('ul.lista', { key: 'prox' }, prox.map((p) => linha(p.ficha.letra, p.ficha.nome, [p.em ? `${maiuscula(DIAS[new Date(p.em).getDay()])} · ` : '', gruposOuConta(p.ficha)], 'folhaFicha', p.ficha.id, {}))) : ficha && h('p.apoio', { key: 'so' }, 'Você tem uma ficha só. Crie outra para alternar os treinos.'),
      innerWidth < 900 && comparado, cartaoCardio(r), dica && h('section.carta', { key: 'dica' }, cartaTopo('Treinador', elo('Ver dicas', 'irDicas')), dicaCartao(dica)), cartaoGarmin(),
      !nome && nota('Como quer ser chamado?', { ic: 'perfil', key: 'nome', acao: b('elo', 'abrirPag', 'ajustes', {}, 'Dizer o nome') })));
}
/** Os músculos, a não ser que o nome da ficha já diga isso. */
const gruposOuConta = (f) => { const g = frase(nomesGrupos(gruposDaFicha(f))); return !g || g.toLowerCase() === f.nome.trim().toLowerCase() ? pl(f.exercicios.length, 'exercício', 'exercícios') : g; };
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
function cartaoCardio(r) {
  const at = E.atividadeAtiva;
  return b('carta.atalho', at ? 'abrirAtividade' : 'aba', at ? null : 'cardio', { key: 'cardio' }, h('span.disco.disco--lima', {}, icone(at?.tipo ?? 'corrida')),
    h('span', {}, h('strong', {}, at ? at.nome : 'Registrar cardio'), h('small', {}, at ? 'Em andamento. Toque para voltar' : r.atividades ? `${pl(r.atividades, 'atividade', 'atividades')} na semana${r.distancia ? ` · ${fmtDistancia(r.distancia)} km` : ''}` : 'Cronometrar ou lançar uma atividade')), icone('avancar'));
}
function cartaoGarmin() {
  const p = diaRecente('passos'), s = diaRecente('sono_seg'), f = diaRecente('fc_repouso');
  const itens = [p && ['Passos', fmtMil(p.passos), p], s && ['Sono', fmtMin(s.sono_seg), s], f && ['FC repouso', `${f.fc_repouso} bpm`, f]].filter(Boolean);
  if (!itens.length) return null;
  return b('carta.cartao-garmin', 'abrirPag', 'garmin', { key: 'garmin' }, h('span.carta-topo', {}, h('strong.carta-titulo', {}, 'Garmin'), icone('avancar')), h('span.trio', {}, itens.map(([rot, v, d]) => h('span', { key: rot }, h('strong.num', {}, v), h('small', {}, `${rot} · ${d.quando.toLowerCase()}`)))));
}

// ---------- mapa ----------
const PERS = [['treino', 'Treino'], ['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês']];
function dadosDoMapa(per) {
  if (per !== 'treino') return { d: distribuicao(E, periodo(per, agora(), E)), plano: false };
  if (E.ativa?.series.length) return { d: distribuicao(E, { sessaoId: E.ativa.id }), plano: false };
  return { niveis: planoDe(doTreino()), plano: true };
}
function cartaoMapa(ficha) {
  const per = PERS.some(([k]) => k === ui.mapaPer) ? ui.mapaPer : 'treino', { d, niveis = d.niveis, plano } = dadosDoMapa(per), grupos = Object.keys(niveis).filter((g) => niveis[g] > 0).sort((x, y) => niveis[y] - niveis[x]).slice(0, 5);
  return h('section.carta.carta-mapa', { key: 'mapa' }, cartaTopo(plano ? 'Mapa muscular do treino' : 'Mapa muscular', info('Como o mapa é estimado', 'mapa')),
    h('div.mapa-per', { key: 'per' }, segmentado('mapaPer', PERS, per, 'Período do mapa')),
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
  mapaPer: (v) => { ui.mapaPer = v; },
  musculo: (v) => { const [grupo, per, extra] = v.split(':'); abrirFolha('musculo', { id: grupo, grupo, per: per ?? (ui.aba === 'inicio' ? ui.mapaPer : ui.evo.per), ...(per === 'sessao' && { recorte: { sessaoId: extra } }) }); },
  folhaFicha: (v) => abrirFolha('ficha', { id: v }),
  escolher: (v) => { ui.escolhida = { id: v, em: agora() }; ui.folha = null; acoes.aba('inicio'); },
  bibliotecaGrupo: (v) => { ui.rasc.bibGrupo = v; ui.rasc.bibTexto = ''; ui.rasc.bibEquip = ''; acoes.abrirPag('biblioteca'); },
});

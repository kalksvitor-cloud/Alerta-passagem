import { h, icone, b, mapa, grafico, miniatura } from '../motor.js';
import { fmtCarga, recordes, evolucao, frequencia, fmtDistancia } from '../dados.js';
import { GRUPOS, CHAVES_GRUPOS } from '../biblioteca.js';
import { periodo, distribuicao, comparar, serieTemporal, calendarioMes, evolucao1RM } from '../analise.js';
import { dicas } from '../treinador.js';
import {
  E, G, ui, agora, acoes, folhas, paginas, campos, pl, fmtMil, fmtMin, fmtDia, fmtQuando, fmtSerie, fmtSeg, porTempo, exerciciosTreinados, musculos, abrirFolha, maiuscula, MESES, mesmoDia, DIAS, volumeDe, horaLocal, fmtMostrador, trocarAba,
} from '../estado.js';
import { cab, secao, elo, cartaTopo, info, variacao, selo, trilho, linha, linhaValor, folha, escolha, vazio, segmentado, telaDe, LETRAS } from './comum.js';

const PER = [['semana', 'Semanal'], ['mes', 'Mensal'], ['ano', 'Anual']];
const DITO = { semana: ['na semana', 'vs. mesmo trecho da semana anterior'], mes: ['no mês', 'vs. mesmo trecho do mês anterior'], ano: ['no ano', 'vs. mesmo trecho do ano anterior'] };
export const dicaCartao = (d) => h('div.dica', { key: d.id }, h('span.disco.disco--lima', {}, icone(d.tipo === 'recorde' ? 'trofeu' : d.tipo === 'frequencia' ? 'calendario' : d.tipo === 'recuperacao' ? 'sono' : 'dica')),
  h('div', {}, h('strong', {}, d.titulo), h('p', {}, d.texto), h('small', {}, d.base), d.acao && b('elo.dica-acao', 'dica', `${d.acao.tipo}:${d.acao.valor ?? ''}`, {}, d.acao.rotulo)));
/** Volume do período: soma acumulada por dia (semana e mês) ou coluna por mês (ano). Dias que ainda não vieram ficam sem ponto. */
function graficoVolume(per, agoraMs) {
  const { de } = periodo(per, agoraMs, E), d0 = new Date(de), fim = per === 'semana' ? new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 7) : per === 'mes' ? new Date(d0.getFullYear(), d0.getMonth() + 1, 1) : new Date(d0.getFullYear() + 1, 0, 1);
  const pontos = serieTemporal(E, { campo: 'volume', passo: per === 'ano' ? 'mes' : 'dia', de, ate: fim.getTime() });
  if (per === 'ano') return { tipo: 'colunas', formato: 'volume', altura: innerWidth >= 900 ? 330 : 190, descricao: 'Volume de cada mês do ano', pontos: pontos.map((p) => { const m = new Date(p.de).getMonth(); return { valor: p.de > agoraMs ? null : p.valor, rotulo: MESES[m][0].toUpperCase(), texto: `${maiuscula(MESES[m])}: ${fmtMil(p.valor)} kg` }; }) };
  let soma = 0;
  return { tipo: 'linha', formato: 'volume', altura: innerWidth >= 900 ? 330 : 190, zero: true, descricao: `Volume acumulado ${DITO[per][0]}`, pontos: pontos.map((p) => { const d = new Date(p.de); soma += p.valor; const rot = per === 'semana' ? DIAS[d.getDay()].slice(0, 3) : String(d.getDate()); return { valor: p.de > agoraMs ? null : soma, rotulo: rot, texto: `${per === 'semana' ? rot : fmtDia(p.de)}: ${fmtMil(p.valor)} kg no dia, ${fmtMil(soma)} kg somados` }; }) };
}
export function telaEvolucao() {
  const cabeca = h('h1.titulo', { key: 't' }, 'Sua evolução');
  if (!E.sessoes.length) {
    return telaDe('evolucao', {}, cabeca, vazio('evolucao', 'Seu primeiro gráfico começa aqui', 'Conclua um treino para ver volume, recordes e músculos trabalhados.', E.ativa ? b('botao.botao--lima', 'abrirSessao', null, {}, 'Voltar ao treino') : b('botao.botao--lima', 'aba', 'treinos', {}, 'Escolher treino')),
      E.atividades.length > 0 && calendario(), E.atividades.length > 0 && h('ul.lista', { key: 'cardio' }, linha('corrida', 'Evolução do cardio', 'Ritmo, distância e recordes', 'aba', 'cardio')));
  }
  const per = PER.some(([k]) => k === ui.evo.per) ? ui.evo.per : 'semana', c = comparar(E, per, agora()), a = c.atual, meta = per === 'semana' && E.ajustes.metaSemana, ds = dicas(E, agora(), G), dTre = c.anterior ? a.treinos - c.anterior.treinos : null, temAntes = c.anterior && (c.anterior.series > 0 || c.anterior.atividades > 0);
  return telaDe('evolucao', {}, cabeca, segmentado('evoPer', PER, per, 'Período'),
    h('section.carta.larga', { key: 'vol' }, cartaTopo('Volume de treino', info('Como o volume é calculado', 'volume')), h('div.valor-linha', {}, h('strong.valor-g', {}, fmtMil(a.volume), ' ', h('small', {}, 'kg')), variacao(c.variacao.volume)), h('small.apoio', {}, temAntes ? DITO[per][1] : `Sem registros no período anterior para comparar`), a.volume > 0 ? grafico(graficoVolume(per, agora()), 'graf-' + per) : h('p.apoio.graf-vazio', { key: 'sem' }, `Nenhuma série com carga ${DITO[per][0]} ainda.`)),
    h('div.coluna.estreita', { key: 'c2' }, h('div.grade', { key: 'cifras' },
      cartaoCifra('treinos', 'Volume total', [fmtMil(a.volume), ' ', h('small', {}, 'kg')], variacao(c.variacao.volume, true)), cartaoCifra('calendarioFeito', 'Treinos', meta ? [a.treinos, ' ', h('small', {}, 'de'), ` ${meta}`] : a.treinos, temAntes && selo(dTre, `${dTre > 0 ? '+' : '−'}${Math.abs(dTre)}`, true)),
      cartaoCifra('cronometro', 'Tempo de treino', fmtMin(a.duracao), variacao(c.variacao.duracao, true)), cartaoCifra('certo', 'Séries', a.series, variacao(c.variacao.series, true))), distribuicaoCartao(per)),
    frequenciaCartao(), calendario(), exercicioCartao(), recordesCartao(),
    h('section.carta', { key: 'dicas', id: 'dicas' }, cartaTopo('Treinador'), ds.length ? h('div.pilha-dicas', {}, ds.map(dicaCartao)) : h('p.apoio', {}, 'As dicas aparecem quando houver histórico suficiente para comparar. Elas usam só os seus registros.')),
    secao('Últimos treinos', elo('Ver histórico', 'irHistorico')), h('ul.lista', { key: 'ult' }, E.sessoes.slice(0, 3).map((s) => linha(s.letra, s.nome, `${fmtQuando(s.inicio)} · ${pl(s.series.length, 'série', 'séries')}`, 'abrirPagSessao', s.id, { fim: linhaValor(`${fmtMil(volumeDe(s))} kg`) }))));
}
const cartaoCifra = (ic, rot, valor, v) => h('div.cifra', { key: rot }, h('div.cifra-linha', {}, icone(ic), rot), h('strong.valor', {}, valor), v);
function distribuicaoCartao(per) {
  const d = distribuicao(E, periodo(per, agora(), E)), gs = CHAVES_GRUPOS.filter((g) => d.pct[g] > 0).sort((x, y) => d.pct[y] - d.pct[x]), ver = ui.tudo.dist ? gs : gs.slice(0, 7), max = d.pct[gs[0]] || 1;
  return h('section.carta', { key: 'dist' }, cartaTopo('Distribuição muscular', info('Como a distribuição é estimada', 'mapa')), gs.length ? [h('div.distribuicao', { key: 'd' }, mapa({ niveis: d.niveis, interativo: true, corte: 'inteiro', rotulo: `Distribuição muscular: ${gs.slice(0, 3).map((g) => `${GRUPOS[g]} ${Math.round(d.pct[g])}%`).join(', ')}. Toque em um músculo` }),
    h('ul.barras', {}, ver.map((g) => h('li', { key: g }, b('barra-linha', 'musculo', `${g}:${per}`, { 'aria-label': `${GRUPOS[g]}: ${Math.round(d.pct[g])}%` }, h('span', {}, g === 'posteriores' ? 'Posterior' : GRUPOS[g]), trilho(d.pct[g] / max), h('span', {}, `${Math.round(d.pct[g])}%`)))))),
  h('p.apoio.mapa-nota', { key: 'n' }, `Estimativa pelas séries.${d.semGrupo ? ` ${pl(d.semGrupo, 'série', 'séries')} sem músculo definido.` : ''} `, gs.length > 7 && b('elo', 'verTudo', 'dist', {}, ui.tudo.dist ? 'Mostrar menos' : `Ver os ${gs.length}`))] : h('p.apoio', {}, `Nenhuma série registrada ${DITO[per][0]}.`));
}
function frequenciaCartao() {
  const f = frequencia(E, 8, new Date(agora())), meta = E.ajustes.metaSemana, media = f.reduce((t, x) => t + x.total, 0) / f.length;
  return h('section.carta.meia', { key: 'freq' }, cartaTopo('Frequência', meta ? `Meta: ${meta} por semana` : b('elo', 'abrirPag', 'ajustes', {}, 'Definir meta')), h('strong.valor-g', {}, fmtCarga(Math.round(media * 10) / 10), ' ', h('small', {}, 'por semana')), h('br'), h('small.apoio', {}, 'Média das últimas 8 semanas'),
    grafico({ tipo: 'colunas', altura: 150, meta: meta || undefined, formato: 'n', descricao: `Treinos por semana, média ${fmtCarga(Math.round(media * 10) / 10)}`, pontos: f.map((x) => { const d = new Date(x.inicioSemana); return { valor: x.total, rotulo: `${d.getDate()}/${d.getMonth() + 1}`, texto: `Semana de ${fmtDia(x.inicioSemana)}: ${pl(x.total, 'treino', 'treinos')}` }; }) }, 'freq'));
}
function calendario() {
  const h0 = new Date(agora()), ref = new Date(h0.getFullYear(), h0.getMonth() - (ui.evo.mes || 0), 1), c = calendarioMes(E, ref.getFullYear(), ref.getMonth());
  return h('section.carta.meia', { key: 'cal' }, h('div.carta-topo', {}, b('redondo', 'calMes', 1, { 'aria-label': 'Mês anterior' }, icone('voltar')), h('h2.carta-titulo.centro', {}, `${maiuscula(MESES[ref.getMonth()])}${ref.getFullYear() !== h0.getFullYear() ? ` ${ref.getFullYear()}` : ''}`, h('small.apoio.cal-conta', {}, `${pl(c.treinos, 'treino', 'treinos')}${c.atividades ? ` · ${c.atividades} de cardio` : ''}`)), b('redondo', 'calMes', -1, { 'aria-label': 'Próximo mês', disabled: !ui.evo.mes }, icone('avancar'))),
    h('div.calendario', {}, LETRAS.map((l, i) => h('span', { key: 's' + i, 'aria-hidden': 'true' }, l)), c.semanas.flat().map((d) => {
      if (!d.noMes) return h('span', { key: 'v' + d.em });
      const algo = d.treinos.length + d.atividades.length, hoje = mesmoDia(d.em, agora()), cls = [d.treinos.length && 'feito', !d.treinos.length && algo && 'mexeu', hoje && 'hoje'].filter(Boolean).join(' ');
      const dito = `${d.dia} de ${MESES[ref.getMonth()]}: ${algo ? [d.treinos.length && pl(d.treinos.length, 'treino', 'treinos'), d.atividades.length && pl(d.atividades.length, 'atividade', 'atividades')].filter(Boolean).join(' e ') : 'sem registro'}`;
      return algo ? b('dia', 'calDia', d.em, { key: 'd' + d.em, class: cls, 'aria-label': dito }, d.dia) : h('span.dia', { key: 'd' + d.em, class: cls, 'aria-label': dito }, d.dia);
    })), c.diasAtivos > 0 && h('p.graf-legenda', {}, h('i.amostra.amostra--treino'), 'Treino', h('i.amostra.amostra--cardio'), 'Só cardio'));
}
folhas.dia = (f) => {
  const ss = E.sessoes.filter((s) => mesmoDia(s.inicio, f.em)), as = E.atividades.filter((a) => mesmoDia(a.inicio, f.em)), d = new Date(f.em);
  return folha(`${DIAS[d.getDay()]}, ${fmtDia(f.em)}`, h('ul.lista', {}, ss.map((s) => linha(s.letra, s.nome, `${horaLocal(s.inicio)} · ${pl(s.series.length, 'série', 'séries')}`, 'abrirPagSessao', s.id)), as.map((a) => linha(a.tipo, a.nome, `${horaLocal(a.inicio)} · ${fmtMostrador(a.duracao)}${a.distancia ? ` · ${fmtDistancia(a.distancia)} km` : ''}`, 'abrirAtv', a.id))));
};

// ---------- por exercício ----------
/** Carga (ou tempo, ou repetições sem carga) ou 1RM estimado de um exercício ao longo do tempo. */
export function graficoExercicio(exId, medida) {
  const pontos = evolucao(E, exId), ex = exerciciosTreinados().find((e) => e.id === exId), tempo = porTempo(ex?.tipo), soReps = !tempo && pontos.every((p) => !p.carga), rot = (em) => { const d = new Date(em); return `${d.getDate()}/${d.getMonth() + 1}`; };
  if (medida === 'rm') {
    const l = evolucao1RM(E, exId);
    return l.length ? { pontos: l.map((p) => ({ valor: Math.round(p.umRM * 10) / 10, rotulo: rot(p.em), texto: `${fmtDia(p.em)}: ${fmtCarga(Math.round(p.umRM * 10) / 10)} kg estimados (${fmtCarga(p.carga)} × ${p.reps})` })), formato: 'n', un: 'kg', nome: '1RM estimado' } : null;
  }
  return pontos.length ? { pontos: pontos.map((p) => ({ valor: tempo || soReps ? p.reps : p.carga, rotulo: rot(p.em), texto: `${fmtDia(p.em)}: ${fmtSerie(p, ex?.tipo ?? 'maquina')}` })), formato: tempo ? 'tempo' : 'n', un: tempo ? null : soReps ? 'reps' : 'kg', nome: tempo ? 'Tempo' : soReps ? 'Repetições' : 'Carga', tempo } : null;
}
export function blocoGrafico(exId, medida, key) {
  const g = graficoExercicio(exId, medida);
  if (!g) return h('p.apoio.graf-vazio', { key: key + 'v' }, medida === 'rm' ? 'O 1RM estimado precisa de séries com carga, de 1 a 12 repetições.' : 'Sem séries registradas ainda.');
  const u = g.pontos.at(-1).valor, p = g.pontos[0].valor, dif = Math.round((u - p) * 10) / 10, txt = (n) => (g.tempo ? fmtSeg(n) : fmtCarga(n));
  return [h('div.valor-linha', { key: key + 'l' }, h('strong.valor-g', {}, txt(u), g.un && [' ', h('small', {}, g.un)]), g.pontos.length > 1 && selo(dif, `${dif > 0 ? '+' : '−'}${txt(Math.abs(dif))}${g.un ? ` ${g.un}` : ''}`)), h('small.apoio', { key: key + 's' }, g.pontos.length > 1 ? `Desde ${fmtDia(evolucao(E, exId)[0].em)}` : `Em ${fmtDia(evolucao(E, exId)[0].em)}. Com mais um treino a linha aparece.`), g.pontos.length > 1 && grafico({ tipo: 'linha', altura: 180, formato: g.formato, descricao: `${g.nome}: de ${txt(p)} para ${txt(u)}`, pontos: g.pontos }, key)];
}
function exercicioCartao() {
  const l = exerciciosTreinados(), id = l.some((e) => e.id === ui.evo.exId) ? ui.evo.exId : l[0]?.id, ex = l.find((e) => e.id === id), rm = ex && !porTempo(ex.tipo) && evolucao1RM(E, id).length > 0, medida = rm && ui.evo.medida === 'rm' ? 'rm' : 'carga';
  return ex && h('section.carta.meia', { key: 'ex' }, cartaTopo('Por exercício', medida === 'rm' ? info('O que é 1RM estimado', 'rm') : null), h('div.pilha', {}, escolha('evo.exId', 'Exercício', id, [...l].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).map((e) => [e.id, e.nome])), rm && segmentado('evoMedida', [['carga', 'Carga'], ['rm', '1RM estimado']], medida, 'Medida')),
    h('div.pilha-graf', { key: 'g' }, blocoGrafico(id, medida, `ex-${id}-${medida}`)), b('elo', 'verEx', id, {}, 'Ver exercício'));
}
function recordesCartao() {
  const l = recordes(E).sort((x, y) => y.em - x.em);
  return l.length > 0 && h('section.carta.meia', { key: 'rec' }, cartaTopo('Recordes', l.length > 4 && b('elo', 'abrirPag', 'recordes', {}, `Ver ${l.length}`)), h('ul.comparar', {}, l.slice(0, 4).map((r) => h('li', { key: r.exId }, h('span', {}, r.nome, h('small.apoio.bloco', {}, fmtQuando(r.em))), h('strong', {}, fmtSerie(r, r.tipo, true)), h('span')))));
}
paginas.recordes = () => {
  const l = recordes(E).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')), g = ui.rasc.recGrupo ?? '', ver = l.filter((r) => !g || musculos(r).primarios.includes(g)), gs = CHAVES_GRUPOS.filter((k) => l.some((r) => musculos(r).primarios.includes(k)));
  return telaDe('recordes', { estreita: true }, cab('Recordes'), escolha('rasc.recGrupo', 'Músculo', g, [['', 'Todos'], ...gs.map((k) => [k, GRUPOS[k]])]), ver.length ? h('ul.lista', { key: 'l' }, ver.map((r) => linha(miniatura(r.nome, r.tipo, musculos(r).primarios[0]), r.nome, fmtQuando(r.em), 'verEx', r.exId, { fim: linhaValor(fmtSerie(r, r.tipo, true)) }))) : vazio('trofeu', 'Nenhum recorde aqui', 'Troque o músculo para ver os outros.'));
};
campos.evo = { change: (c, v) => { ui.evo[c] = v; } };
Object.assign(acoes, {
  evoPer: (v) => { ui.evo.per = v; }, evoMedida: (v) => { ui.evo.medida = v; }, calMes: (v) => { ui.evo.mes = Math.max(0, (ui.evo.mes || 0) + Number(v)); }, calDia: (v) => abrirFolha('dia', { em: Number(v) }),
  verTudo: (v) => { ui.tudo[v] = !ui.tudo[v]; },
  irHistorico: () => { trocarAba('treinos'); ui.treinosVer = 'historico'; },
  irDicas: () => { trocarAba('evolucao'); setTimeout(() => document.getElementById('dicas')?.scrollIntoView({ block: 'center' }), 60); },
  dica: (v) => { const i = v.indexOf(':'), t = v.slice(0, i), x = v.slice(i + 1); if (t === 'exercicio') acoes.verEx(x); else if (t === 'grupo') acoes.bibliotecaGrupo(x); else if (t === 'garmin') acoes.abrirPag('garmin'); else acoes.abrirPag('ajustes'); },
});

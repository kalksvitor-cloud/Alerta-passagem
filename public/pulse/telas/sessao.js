// Treino aberto: uma tela, um toque por série. Tudo o que muda é guardado na hora.
import { h, icone, b, mapa, vistaDe, lugarFigura, nomeFigura, adiantar, anelDe, miniatura } from '../motor.js';
import {
  recordes, ultimaVez, sugestaoSerie, sugestaoCarga, proximaSerie, blocos, anilhasPorLado, descansoRestante, duracaoAtiva,
  normalizarNumero, fmtCarga, fmtDistancia, lerDuracao, treinoSugerido,
} from '../dados.js';
import { GRUPOS, BIBLIOTECA, buscar } from '../biblioteca.js';
import {
  E, ui, loja, acoes, folhas, campos, agora, norm, provisorio, limitar, arred, pl, fmtMin, fmtRelogio, fmtMostrador, fmtSerie, porTempo, zeroVale,
  NOME_TIPO, feitasDe, reais, totalSeries, fichaDe, itemDe, musculos, nomesGrupos, ajusteDe, exerciciosTreinados, trocarAba, abrirFolha, fecharFolha, travar, avisar, recorte,
  animar, tocar, tela, salvamento, resumoEx, guardar,
} from '../estado.js';
import { folha, opcao, linha, disco, campo, escolha, erroTxt, nota, progresso, confirmar } from './comum.js';

// ---------- lógica ----------
export const falta = (a, e) => feitasDe(a, e.id).length < e.series;
export const pendente = (a, e) => falta(a, e) && !e.pulado;
/** A ordem de hoje: os adiados vão para o fim e os pulados saem. */
function ordemDeHoje(a) {
  const ex = a.exercicios.filter((e) => !e.pulado || feitasDe(a, e.id).length), ad = ui.s.adiados;
  return { ...a, exercicios: [...ex.filter((e) => !ad.includes(e.id)), ...ad.map((id) => ex.find((e) => e.id === id)).filter(Boolean)] };
}
const blocoDe = (exs, id) => blocos(exs).find((x) => x.some((e) => e.id === id)) ?? [];
function proximoFora(a, exId) {
  const lista = blocos(ordemDeHoje(a).exercicios), i = lista.findIndex((x) => x.some((e) => e.id === exId));
  let ordem;
  if (i >= 0) ordem = [...lista.slice(i + 1), ...lista.slice(0, i)];
  else { // o atual foi pulado: segue pela posição original dele
    const pos = a.exercicios.findIndex((e) => e.id === exId), depois = new Set(a.exercicios.slice(pos + 1).map((e) => e.id));
    ordem = [...lista.filter((x) => depois.has(x[0].id)), ...lista.filter((x) => !depois.has(x[0].id))];
  }
  return ordem.flat().find((e) => e.id !== exId && pendente(a, e)) ?? null;
}
export const exAtual = () => E.ativa.exercicios.find((e) => e.id === ui.s.exId);
export function valores(ex) {
  const v = sugestaoSerie(E, ex.id, feitasDe(E.ativa, ex.id).length);
  // Por tempo, a meta da ficha é o piso: ter parado antes na última vez não a diminui.
  if (porTempo(ex.tipo)) v.reps = Math.max(ex.reps, ex.tipo === 'tempo' ? v.reps : 0);
  if (ex.tipo === 'cardio') v.distancia = null;
  return { ...v, ...ui.s.valores[ex.id] };
}
export function irPara(exId, anima = true) {
  const s = ui.s;
  if (exId !== s.exId && anima) animar('.palco', 'palco--proximo');
  if (exId !== s.exId && s.tempo && E.ativa.exercicios.find((e) => e.id === s.tempo.exId)?.tipo === 'tempo') s.tempo = null;
  s.exId = exId;
  const grupo = blocoDe(E.ativa.exercicios, exId).map((e) => e.id);
  s.adiados = s.adiados.filter((i) => !grupo.includes(i));
}
export const restoDescanso = (d) => d.resta ?? Math.min(descansoRestante(d.fim, agora()), d.total);

function concluir() {
  const ex = exAtual(), a = E.ativa, s = ui.s;
  if (provisorio(ex)) return;
  const v = valores(ex);
  if (v.carga === null) { abrirTeclado('carga'); return; }
  const nome = norm(ex.nome), marca = recordes(E).find((r) => (r.exId === ex.id || norm(r.nome) === nome) && porTempo(r.tipo) === porTempo(ex.tipo));
  const deHoje = a.series.filter((x) => x.exId === ex.id || norm(x.nome) === nome), [p, q] = porTempo(ex.tipo) ? ['reps', 'carga'] : ['carga', 'reps'];
  const supera = (x) => v[p] > x[p] || (v[p] === x[p] && v[q] > x[q]);
  let serie;
  try { serie = loja.concluirSerie(ex.id, v); } catch (e) { s.registro = { em: agora(), tipo: 'erro', texto: e.message }; return; }
  travar();
  s.tempo = null;
  delete s.valores[ex.id];
  const n = feitasDe(E.ativa, ex.id).length, adiados = [...s.adiados], prox = proximaSerie(ordemDeHoje(E.ativa), ex.id);
  s.registro = {
    em: agora(), tipo: 'serie', serieId: serie.id, exId: ex.id, n, carga: serie.carga, reps: serie.reps, distancia: serie.distancia, adiados,
    recorde: !!marca && supera(marca) && deHoje.every(supera), completo: !falta(E.ativa, ex) && prox.exId !== ex.id,
  };
  s.rpe = E.ajustes.usarRpe && !porTempo(ex.tipo) ? serie.id : null;
  s.acabou = false;
  s.descanso = prox.descansar && prox.descanso > 0 ? { fim: agora() + prox.descanso * 1000, total: prox.descanso } : null;
  if (prox.exId && prox.exId !== ex.id) irPara(prox.exId);
}
function desfazerRegistro() {
  const s = ui.s, r = s.registro;
  if (!r) return;
  if (r.tipo === 'serie') {
    loja.removerSerie(r.serieId);
    s.descanso = null; s.acabou = false; s.rpe = null;
    irPara(r.exId);
    s.adiados = r.adiados.filter((i) => i !== r.exId);
    s.valores[r.exId] = { carga: r.carga, reps: r.reps, ...(r.distancia !== undefined && { distancia: r.distancia, medido: true }) };
  } else if (r.tipo === 'adiado') { irPara(r.exId); s.adiados = r.adiados; } else if (r.tipo === 'pulado') { loja.pularExercicio(r.exId, false); irPara(r.exId); s.adiados = r.adiados; } else if (r.tipo === 'removida') {
    loja.concluirSerie(r.exId, { carga: r.carga, reps: r.reps, distancia: r.distancia, ...(r.rpe && { rpe: r.rpe }) });
    irPara(r.exId);
  } else if (r.tipo === 'trocado') irPara(loja.trocarExercicio(r.novoId, r.antigo).id);
  s.registro = null;
  travar();
}
function sair(tipo) {
  const s = ui.s, a = E.ativa, ex = exAtual(), prox = proximoFora(a, ex.id), antes = { exId: ex.id, adiados: [...s.adiados] };
  if (tipo === 'adiado') {
    if (!prox) return;
    const grupo = blocoDe(a.exercicios, ex.id).filter((e) => falta(a, e)).map((e) => e.id);
    irPara(prox.id);
    s.adiados = [...s.adiados.filter((i) => !grupo.includes(i)), ...grupo];
  } else {
    loja.pularExercicio(ex.id, true);
    if (prox) irPara(prox.id);
  }
  s.acabou = false;
  s.registro = { em: agora(), tipo, ...antes, nome: ex.nome };
  travar();
}
export function acabarDescanso(pulou) {
  const s = ui.s, atraso = agora() - s.descanso.fim;
  s.descanso = null; s.acabou = !pulou;
  travar(pulou ? 400 : 700);
  if (!pulou && E.ajustes.som && atraso < 4000 && document.visibilityState === 'visible') tocar();
}
/** Traz para o treino aberto o que foi definido no lugar de "Exercícios combinados". */
export function aplicarDefinicao() {
  const d = ui.definindo, a = E.ativa;
  if (!d || !a) { ui.definindo = null; return; }
  const f = fichaDe(d.fichaId), item = a.exercicios.find((e) => e.id === d.exId);
  if (!f || !item || !provisorio(item) || feitasDe(a, item.id).length) { ui.definindo = null; return; }
  const alvo = f.exercicios.find((e) => e.id === d.exId), novos = f.exercicios.filter((e) => e.id === d.exId || !d.idsAntes.includes(e.id));
  if (alvo && provisorio(alvo) && novos.length === 1) return; // nada mudou ainda
  try { loja.definirExercicios(d.exId, novos); } catch { return; }
  d.idsAntes = [...new Set([...d.idsAntes, ...novos.map((e) => e.id)])];
  if (!alvo || !provisorio(alvo)) ui.definindo = null;
  const primeiro = novos.find((e) => !provisorio(e));
  if (primeiro) irPara(primeiro.id, false);
}
export function arrumarSessao(a) {
  if (ui.s?.id !== a.id) ui.s = { id: a.id, exId: null, adiados: [], valores: {}, descanso: null, acabou: false, registro: null, tempo: null };
  const s = ui.s, ids = new Set(a.exercicios.map((e) => e.id));
  s.valores ??= {};
  // A versão antiga guardava os pulados só na tela; agora eles ficam no treino.
  const pulados = s.pulados ?? []; delete s.pulados; delete s.extra;
  for (const id of pulados) if (ids.has(id) && !a.exercicios.find((e) => e.id === id).pulado) { try { loja.pularExercicio(id, true); } catch { /* segue */ } }
  s.adiados = (s.adiados ?? []).filter((i) => ids.has(i));
  if (!ids.has(s.exId)) s.exId = (a.exercicios.find((e) => pendente(a, e) && !provisorio(e)) ?? a.exercicios.find((e) => pendente(a, e)) ?? a.exercicios[0])?.id ?? null;
  if (!s.exId) ui.sessaoAberta = false;
  if (s.tempo && !ids.has(s.tempo.exId)) s.tempo = null;
  if (s.rpe && !a.series.some((x) => x.id === s.rpe)) s.rpe = null;
  if (s.registro && agora() - (s.registro.em ?? 0) > 7000) s.registro = null;
}

// ---------- tela ----------
export function telaSessao(inert) {
  const a = E.ativa, s = ui.s, ex = exAtual(), pos = a.exercicios.indexOf(ex), total = totalSeries(a.exercicios);
  const feitasTotal = a.exercicios.reduce((t, e) => t + Math.min(feitasDe(a, e.id).length, e.series), 0);
  const seguinte = proximoFora(a, ex.id);
  if (seguinte) adiantar(nomeFigura(seguinte.nome, seguinte.tipo));
  const prov = provisorio(ex), v = !prov && valores(ex), feitas = feitasDe(a, ex.id), mede = s.tempo?.exId === ex.id, completo = !prov && (feitas.length >= ex.series || !!ex.pulado);
  return h('main.sessao', { key: 'sessao', inert },
    h('header.topo.topo--volta', { key: 'topo' }, b('redondo', 'sairSessao', null, { 'aria-label': 'Sair sem encerrar' }, icone('voltar')),
      h('div.cobre-pai', {}, h('h1', {}, ex.nome), h('small', {}, `Exercício ${pos + 1} de ${a.exercicios.length}`), b('cobre', 'folha', 'lista', { 'aria-label': `Exercício ${pos + 1} de ${a.exercicios.length}. Ver a lista` })),
      b('redondo', 'folha', 'opcoes', { 'aria-label': 'Opções do exercício' }, icone('menu'))),
    progresso(total ? feitasTotal / total : 0, 'Séries feitas no treino'),
    h('div.palco', { key: 'palco-' + ex.id }, prov ? palcoProvisorio(ex) : palco(a, s, ex, v, completo, mede)),
    prov ? docaProvisoria(a, ex) : [
      sugestao(a, s, ex, v),
      faixa(a, s, ex, feitas, completo, mede, v),
      registro(a, s, ex, v, feitas, completo, mede),
      acao(a, s, ex, v, feitas, completo, mede)],
    avisoRegistro(a, s));
}
function palco(a, s, ex, v, completo, mede) {
  const nome = nomeFigura(ex.nome, ex.tipo), m = musculos(ex), parado = s.descanso || (mede && s.tempo.pausas?.at(-1)?.ate === null);
  const niveis = Object.fromEntries([...m.secundarios.map((g) => [g, 0.4]), ...m.primarios.map((g) => [g, 1])]);
  const ajuste = ajusteDe(ex), grupo = blocoDe(a.exercicios, ex.id), peso = textoCarga(ex.tipo, v.carga);
  const ficha = (ic, texto, acaoF, val, rot) => b('palco-chip', acaoF, val, { key: ic + texto, 'aria-label': rot }, h('span.etiqueta', {}, icone(ic), h('span', {}, texto)));
  return [
    nome ? lugarFigura(nome, completo ? 'parada' : parado ? 'pausada' : 'anda')
      : m.primarios.length ? h('div.palco-mapa', { key: 'mapa' }, mapa({ niveis, vista: vistaDe(m.primarios), corte: 'inteiro', rotulo: `Músculos: ${nomesGrupos(m.primarios).join(', ')}` }))
        : h('div.palco-nada', { key: 'nada' }, icone('treinos'), h('p', {}, 'Sem músculo definido'), b('botao.botao--p', 'editarNaFicha', ex.id, {}, 'Definir na ficha')),
    h('div.palco-chips', { key: 'chips' },
      grupo.length > 1 && grupo.filter((e) => e !== ex).map((e) => ficha('elo', `Combinado: ${e.nome}`, 'irPara', e.id, `Combinado com ${e.nome}. Ir para ele`)),
      peso && ficha('peso', peso, 'folha', 'carga', `${peso}. Ver a montagem`),
      ajuste && ficha('ajustes', ajuste, 'folha', 'ajuste', `Ajuste da máquina: ${ajuste}. Editar`),
      ex.alvoRir !== null && ex.alvoRir !== undefined && ficha('alvo', `Alvo: ${ex.alvoRir} na reserva`, 'folha', 'rir', `Alvo de ${ex.alvoRir} repetições na reserva. O que é`),
      ex.obs && ficha('nota', ex.obs, 'folha', 'obs', `Observação: ${ex.obs}`)),
  ];
}
/** O que pôr na barra ou na máquina, com as anilhas que a pessoa tem. */
function montagem(tipo, carga) {
  if ((tipo !== 'barra' && tipo !== 'anilhas') || carga === null) return null;
  const barra = tipo === 'barra' ? E.ajustes.barra : 0, { lado, sobra } = anilhasPorLado(carga, barra, E.ajustes.anilhas);
  return { barra, lado, sobra, soma: lado.reduce((t, p) => t + p, 0) };
}
function textoCarga(tipo, carga) {
  if (tipo === 'halter' && carga) return `${fmtCarga(carga)} kg em cada mão`;
  const m = montagem(tipo, carga);
  if (!m) return null;
  if (m.sobra < 0) return `A barra já pesa ${fmtCarga(m.barra)} kg`;
  return m.lado.length ? `${fmtCarga(m.soma)} kg de cada lado` : tipo === 'barra' ? 'Só a barra' : 'Sem anilhas';
}
function sugestao(a, s, ex, v) {
  if (s.descanso || s.rpe || feitasDe(a, ex.id).length || s.sugIgnorada?.includes(ex.id)) return null;
  const g = sugestaoCarga(E, ex.id);
  if (!g || v.carga !== g.de) return null;
  return h('div.sugestao', { key: 'subir-' + ex.id, role: 'group', 'aria-label': g.motivo }, h('span', {}, `Que tal ${fmtCarga(g.para)} kg hoje?`, h('small', {}, 'Tudo completo nas 2 últimas vezes')),
    b('botao.botao--p.botao--lima', 'aceitarCarga', g.para, {}, 'Usar'), b('redondo', 'ignorarCarga', null, { 'aria-label': 'Agora não' }, icone('fechar')));
}
const medido = () => duracaoAtiva(ui.s.tempo, agora());
function faixa(a, s, ex, feitas, completo, mede, v) {
  const grupo = blocoDe(a.exercicios, ex.id), conta = ex.tipo === 'cardio' ? 'Cardio' : `Série ${Math.min(feitas.length + 1, ex.series)} de ${ex.series}`;
  if (mede) {
    const t = s.tempo, passou = medido(), pausado = t.pausas?.at(-1)?.ate === null, resta = Math.max(0, t.alvo - passou);
    return h('div.serie-faixa.descansando', { key: 'faixa' }, h('strong', {}, pausado ? 'Pausado' : conta), anelDe(t.alvo ? passou / t.alvo : 0),
      h('span.relogio', { role: 'timer', 'aria-label': 'Tempo do exercício' }, fmtMostrador(ex.tipo === 'cardio' ? passou : resta)), b('redondo', 'pausarTempo', null, { 'aria-label': pausado ? 'Continuar' : 'Pausar' }, icone(pausado ? 'tocar' : 'pausa')));
  }
  const d = s.descanso;
  if (d) {
    const r = restoDescanso(d), parado = d.resta !== undefined, outro = s.registro?.completo;
    return h('div.serie-faixa.descansando', { key: 'faixa' }, h('strong', {}, completo ? 'Descanso' : conta), h('div.cobre-pai.faixa-tempo', {}, anelDe(d.total ? r / d.total : 0), h('span.relogio', { role: 'timer', 'aria-label': 'Descanso restante' }, fmtRelogio(r)), b('cobre', 'folha', 'descanso', { 'aria-label': 'Ajustar ou pular o descanso', 'data-outro': outro ? '1' : null })),
      b('redondo', 'pausarDescanso', null, { 'aria-label': parado ? 'Continuar descanso' : 'Pausar descanso' }, icone(parado ? 'tocar' : 'pausa')));
  }
  const texto = ex.pulado && falta(a, ex) ? 'Pulado hoje' : completo ? 'Exercício concluído' : conta;
  return h('div.serie-faixa', { key: 'faixa', class: s.acabou && !completo ? 'acabou' : '' }, h('strong', {}, texto),
    s.acabou && !completo ? h('span.faixa-dito', { role: 'status' }, 'Descanso terminado') : h('span.faixa-dito', { 'aria-label': `Treino há ${fmtMin((agora() - a.inicio) / 1000)}` }, grupo.length > 1 && !completo ? `Combinado ${grupo.indexOf(ex) + 1} de ${grupo.length}` : [icone('cronometro', 'icone--p'), fmtMin((agora() - a.inicio) / 1000)]));
}
const UNIDADE = { maquina: 'kg', anilhas: 'kg', barra: 'kg', halter: 'kg', corpo: 'kg extra', tempo: 'kg extra', cardio: '' };
const especie = (c, tipo) => (c === 'distancia' ? 'km' : c === 'duracao' || (c === 'reps' && porTempo(tipo)) ? 'tempo' : c === 'reps' ? 'reps' : 'carga');
const fmtValor = (n, esp) => (n === null || n === undefined ? '' : esp === 'tempo' ? fmtMostrador(n) : esp === 'km' ? fmtDistancia(n) : fmtCarga(n));
/** Rótulo, menos, valor (toque para digitar) e mais. */
export function passador(c, valor, alvo, tipo, rotulo) {
  const esp = especie(c, tipo), nome = rotulo ?? { carga: tipo === 'corpo' || tipo === 'tempo' ? 'Carga extra' : tipo === 'halter' ? 'Carga (cada)' : 'Carga', reps: 'Repetições', tempo: 'Tempo', km: 'Distância' }[esp], t = fmtValor(valor, esp), un = { carga: 'kg', reps: 'reps', km: 'km', tempo: '' }[esp];
  return h('div', { key: c }, h('span.passos-rotulo', {}, nome), h('div.passador', {},
    b('passo', 'passo', `${alvo}:${c}:-1`, { 'aria-label': `Diminuir ${nome.toLowerCase()}` }, icone('menos')),
    b('passo-valor', 'teclado', `${alvo}:${c}`, { 'data-campo': c, class: (t + un).length >= 7 ? 'passo-valor--longo' : '', 'aria-label': `${nome}: ${t ? `${t} ${un}` : 'não informada'}. Tocar para digitar` }, t || '–', un && [' ', h('small', {}, un)]),
    b('passo', 'passo', `${alvo}:${c}:1`, { 'aria-label': `Aumentar ${nome.toLowerCase()}` }, icone('mais'))));
}
export const cargas = (v, tipo, alvo) => h('div.cargas', { key: 'cargas' }, tipo === 'cardio' ? [passador('reps', v.reps, alvo, tipo), passador('distancia', v.distancia ?? null, alvo, tipo)] : [passador('carga', v.carga, alvo, tipo), passador('reps', v.reps, alvo, tipo)]);
function registro(a, s, ex, v, feitas, completo, mede) {
  const antes = ultimaVez(E, ex.id), ref = antes?.series[Math.min(completo ? antes.series.length - 1 : feitas.length, antes.series.length - 1)], n = Math.max(ex.series, feitas.length), ultima = s.rpe && a.series.find((x) => x.id === s.rpe);
  const planejada = (i) => { const p = i === feitas.length ? v : { ...sugestaoSerie(E, ex.id, i), carga: v.carga }; return p.carga === null ? `${p.reps} reps` : fmtSerie(porTempo(ex.tipo) ? { ...p, reps: ex.tipo === 'cardio' || i === feitas.length ? v.reps : Math.max(ex.reps, p.reps), distancia: null } : p, ex.tipo); };
  return h('section.registro', { key: 'registro', 'aria-label': 'Séries' },
    h('div.anterior', { key: 'ant' }, icone('evolucao'), h('span', {}, ref ? 'Desempenho anterior' : 'Primeira vez aqui'), ref && h('span', {}, fmtSerie(ref, ex.tipo))),
    !completo && !mede && !(ultima && innerHeight < 700) && cargas(v, ex.tipo, 'sessao'),
    ultima && h('div.rpe', { key: 'rpe', role: 'group', 'aria-label': `Esforço da série ${s.registro?.n ?? ''}` }, h('span', {}, 'Esforço'), [6, 7, 8, 9, 10].map((r) => b('chip', 'rpe', r, { 'aria-pressed': String(ultima.rpe === r) }, r)), b('redondo', 'semRpe', null, { 'aria-label': 'Não registrar o esforço' }, icone('fechar'))),
    h('ol.series', { key: 'series' }, Array.from({ length: n }, (_, i) => {
      const f = feitas[i], atual = i === feitas.length && !completo;
      return h('li', { key: f?.id ?? 'n' + i }, f ? b('serie.feita', 'editarSerie', f.id, { 'data-n': i + 1, 'aria-label': `${i + 1}ª série, feita: ${fmtSerie(f, ex.tipo)}. Editar` }, h('span.serie-bola', {}, icone('certo')), h('span', {}, `${i + 1}ª série`), h('span', {}, fmtSerie(f, ex.tipo) + (f.rpe ? ` · ${fmtCarga(f.rpe)}` : '')))
        : h('div.serie', { class: atual ? 'atual' : ex.pulado ? 'pulada' : '', 'aria-current': atual ? 'step' : null }, h('span.serie-bola'), h('span', {}, `${i + 1}ª série${atual ? ' (atual)' : ''}`), h('span', {}, planejada(i))));
    })));
}
function acao(a, s, ex, v, feitas, completo, mede) {
  const g = (cls, ac, val, key, ...f) => b(`botao.botao--gigante${cls}`, ac, val, { key }, ...f), dupla = (...f) => h('div.botoes.botoes--acao', { key: 'dupla' }, f);
  if (mede) return dupla(g('', 'cancelarTempo', null, 'cancelar-tempo', 'Cancelar'), g('.botao--lima', 'terminarTempo', null, 'terminar-tempo', ex.tipo === 'cardio' ? 'Terminar' : 'Parar antes'));
  if (completo) {
    const prox = proximoFora(a, ex.id) ?? blocoDe(a.exercicios, ex.id).find((e) => pendente(a, e));
    return dupla(ex.pulado && falta(a, ex) ? g('', 'despular', ex.id, 'despular', 'Fazer') : ex.tipo !== 'cardio' && g('', 'extra', null, 'extra', '+1 série'),
      prox ? g('.botao--lima', 'irPara', prox.id, 'proximo', 'Próximo', icone('seta')) : g('.botao--lima', 'finalizar', null, 'finalizar', 'Finalizar', icone('certo')));
  }
  if (porTempo(ex.tipo) && !v.medido) return dupla(g('', 'concluir', null, 'sem-tempo', 'Já fiz'), g('.botao--lima', 'comecarTempo', null, 'comecar-tempo', 'Começar', icone('tocar')));
  if (v.carga === null) return g('.botao--lima', 'teclado', 'sessao:carga', 'digitar', 'Informar a carga');
  const grupo = blocoDe(a.exercicios, ex.id), par = proximaSerie(ordemDeHoje({ ...a, series: [...a.series, { exId: ex.id }] }), ex.id);
  return g('.botao--lima', 'concluir', null, 'concluir', grupo.length > 1 && par.exId && par.exId !== ex.id && !par.descansar ? 'Concluir e trocar' : 'Concluir série', icone('certo'));
}
function palcoProvisorio(ex) {
  return h('div.palco-nada', {}, icone('elo'), h('strong', {}, ex.pulado ? 'Pulado hoje' : 'Falta dizer quais são'), h('p', {}, 'Defina uma vez: os exercícios entram neste treino e na sua ficha.'));
}
function docaProvisoria(a, ex) {
  const prox = proximoFora(a, ex.id);
  return h('div.botoes.botoes--acao', { key: 'dupla' }, ex.pulado || !prox ? (prox ? b('botao.botao--gigante', 'irPara', prox.id, { key: 'seg' }, 'Seguir') : b('botao.botao--gigante', 'finalizar', null, { key: 'fin' }, 'Finalizar')) : b('botao.botao--gigante', 'pular', null, { key: 'pular' }, 'Pular'),
    b('botao.botao--lima.botao--gigante', 'definir', null, { key: 'definir' }, 'Definir'));
}
/** Confirma o que acabou de acontecer, com desfazer; some sozinho. */
function avisoRegistro(a, s) {
  const r = s.registro, grave = salvamento().grave;
  if (!r) return grave && h('div.avisos.avisos--topo', { key: 'reg' }, h('div.aviso.aviso--erro', { key: 'grave', role: 'alert' }, icone('nuvemFora'), h('span', {}, 'Nada está sendo salvo neste navegador.')));
  const ex = a.exercicios.find((e) => e.id === r.exId);
  let ic = 'certo', texto = r.texto;
  if (r.tipo === 'serie') {
    const x = a.series.find((y) => y.id === r.serieId);
    if (!x || !ex) return null;
    const v = fmtSerie(x, ex.tipo);
    texto = r.recorde ? `Recorde: ${v}` : r.completo ? `${ex.nome}: tudo feito` : r.exId !== s.exId ? `${ex.nome}: ${v}` : `${r.n}ª série: ${v}`;
    if (r.recorde) ic = 'trofeu';
  } else if (r.tipo !== 'erro') [ic, texto] = { adiado: ['depois', `${r.nome} ficou para depois`], pulado: ['pular', `${r.nome}: pulado hoje`], removida: ['lixo', 'Série removida'], trocado: ['trocar', `Trocado por ${r.nome}`] }[r.tipo] ?? ['info', ''];
  return h('div.avisos.avisos--topo', { key: 'reg' }, h('div.aviso', { key: 'reg-' + (r.serieId ?? r.tipo + r.exId), role: r.tipo === 'erro' ? 'alert' : 'status', class: r.tipo === 'erro' ? 'aviso--erro' : r.recorde ? 'aviso--recorde' : '' }, icone(r.tipo === 'erro' ? 'alerta' : ic), h('span', {}, texto),
    r.tipo === 'erro' ? b('botao', 'fecharRegistro', null, {}, 'Fechar') : !r.semVolta && b('botao', 'desfazer', null, {}, 'Desfazer')));
}
/** A lista de séries rola por dentro: a atual sempre à vista. */
export function mostrarAtual() {
  const li = document.querySelector('.series .serie.atual'), ol = li?.closest('.series');
  if (ol && ol.scrollHeight > ol.clientHeight + 1) { const y = li.offsetTop - ol.offsetTop; ol.scrollTop = Math.max(0, y - Math.max(0, ol.clientHeight - li.offsetHeight * 1.5)); }
}

// ---------- folhas ----------
folhas.lista = () => {
  const a = E.ativa;
  return folha(a.nome, h('p.apoio', {}, `${pl(a.series.length, 'série feita', 'séries feitas')} · ${fmtMin((agora() - a.inicio) / 1000)}`), h('ul.lista', {}, a.exercicios.map((e, i) => {
    const n = feitasDe(a, e.id).length, feito = !falta(a, e), atual = e.id === ui.s.exId, { carga } = sugestaoSerie(E, e.id, n), conta = `${n} de ${pl(e.series, 'série', 'séries')}`;
    const apoio = provisorio(e) ? (e.pulado ? 'Pulado hoje' : 'Falta dizer quais são') : atual ? `Agora · ${conta}` : e.pulado ? `Pulado hoje · ${conta}` : ui.s.adiados.includes(e.id) ? `Ficou para depois · ${conta}` : n ? conta : resumoEx(e) + (carga ? ` · ${fmtCarga(carga)} kg` : '');
    return linha(disco(feito ? 'certo' : String(i + 1), feito ? 'disco--lima' : atual ? 'disco--grafite' : ''), e.nome, [apoio, e.grupo && a.exercicios[i + 1]?.grupo === e.grupo ? ' · combinado com o próximo' : ''], 'irPara', e.id, {});
  })), b('botao.botao--largo', 'finalizar', null, {}, 'Finalizar treino'));
};
folhas.opcoes = () => {
  const a = E.ativa, ex = exAtual(), prov = provisorio(ex), naFicha = E.fichas.some((f) => f.exercicios.some((e) => e.id === ex.id)), pend = blocoDe(a.exercicios, ex.id).some((e) => pendente(a, e));
  return folha(ex.nome, h('div.lista', {},
    opcao('treinos', 'Ver todos os exercícios', `${reais(a.exercicios).filter((e) => !falta(a, e)).length} de ${a.exercicios.length} feitos`, 'folha', 'lista'),
    prov && opcao('elo', 'Definir exercícios', 'Abre a ficha para você dizer quais são', 'definir'),
    !prov && itemDe(ex)?.instrucoes?.length > 0 && opcao('livro', 'Como fazer', 'Instruções e músculos', 'folha', 'como'),
    opcao('trocar', 'Trocar exercício', 'Só neste treino. A ficha não muda.', 'folha', 'trocar'),
    !prov && naFicha && opcao('ajustes', 'Ajuste da máquina', ajusteDe(ex) || 'Banco, encosto, pegada', 'folha', 'ajuste'),
    pend && proximoFora(a, ex.id) && opcao('depois', 'Fazer depois', 'Máquina ocupada? Ele volta no fim.', 'adiar'),
    !prov && ex.tipo !== 'cardio' && opcao('mais', 'Série extra', 'Mais uma série, só hoje', 'extra'),
    ex.pulado ? opcao('sincronizar', 'Fazer este exercício', 'Desfaz o pulo de hoje', 'despular', ex.id) : pend && opcao('pular', 'Pular hoje', 'O que já foi feito fica registrado', 'pular'),
    opcao('certo', 'Finalizar treino', `${a.series.length} de ${pl(totalSeries(a.exercicios), 'série', 'séries')}`, 'finalizar')),
  b('botao.botao--perigo.botao--largo', 'folha', 'descartar', {}, icone('lixo'), 'Descartar treino'));
};
folhas.como = () => { const ex = exAtual(), it = itemDe(ex), m = musculos(ex); return folha(ex.nome, h('p.apoio', {}, `Principal: ${nomesGrupos(m.primarios).join(', ').toLowerCase()}${m.secundarios.length ? `. Também: ${nomesGrupos(m.secundarios).join(', ').toLowerCase()}` : ''}.`), h('ol.passos-lista', {}, (it?.instrucoes ?? []).map((t) => h('li', {}, h('span', {}, t)))), b('botao.botao--largo', 'fecharFolha', null, {}, 'Voltar ao treino')); };
folhas.obs = () => folha('Observação', h('p', {}, exAtual().obs), b('botao.botao--largo', 'fecharFolha', null, {}, 'Fechar'));
folhas.rir = () => folha('Repetições na reserva', h('p', {}, 'É quantas repetições você ainda conseguiria fazer ao parar a série, com boa execução.'), h('p', {}, `O alvo que você marcou para ${exAtual().nome} é ${exAtual().alvoRir}.`), b('botao.botao--largo', 'fecharFolha', null, {}, 'Entendi'));
folhas.carga = () => {
  const ex = exAtual(), v = valores(ex), m = montagem(ex.tipo, v.carga);
  if (!m) return folha('Halteres', h('p', {}, `${fmtCarga(v.carga)} kg em cada mão.`), b('botao.botao--largo', 'fecharFolha', null, {}, 'Fechar'));
  const qt = [...new Set(m.lado)].map((p) => [p, m.lado.filter((x) => x === p).length]);
  return folha(`Montar ${fmtCarga(v.carga)} kg`, m.sobra < 0 ? nota(`A barra pesa ${fmtCarga(m.barra)} kg, mais que o total pedido.`, { ic: 'alerta' }) : [
    h('p.apoio', {}, m.barra ? `Barra de ${fmtCarga(m.barra)} kg, mais de cada lado:` : 'De cada lado:'),
    qt.length ? h('ul.lista', {}, qt.map(([p, n]) => h('li.linha', { key: 'a' + p }, disco(String(n) + '×'), h('span.linha-texto', {}, h('strong', {}, `${pl(n, 'anilha', 'anilhas')} de ${fmtCarga(p)} kg`))))) : h('p', {}, 'Nenhuma anilha.'),
    m.sobra > 0 && nota(`Faltam ${fmtCarga(m.sobra)} kg: não dá com as anilhas que você marcou.`, { ic: 'alerta' })],
  b('botao.botao--largo', 'abrirPag', 'ajustes', {}, 'Mudar barra e anilhas'));
};
folhas.descanso = () => {
  const d = ui.s.descanso;
  if (!d) return null;
  const r = restoDescanso(d);
  return folha('Descanso', h('div.visor', { role: 'timer' }, fmtRelogio(r)), h('div.botoes', {}, b('botao', 'somarDescanso', -15, {}, '−15 s'), b('botao', 'somarDescanso', 15, {}, '+15 s'), b('botao', 'somarDescanso', 30, {}, '+30 s')),
    b('botao.botao--lima.botao--gigante', 'pularDescanso', null, {}, 'Pular descanso'));
};
folhas.trocar = (f) => {
  const a = E.ativa, ex = exAtual(), usados = new Set(a.exercicios.map((e) => norm(e.nome))), m = musculos(ex).primarios[0], t = f.texto ?? '', meus = conhecidos().filter((e) => !usados.has(norm(e.nome)) && norm(e.nome).includes(norm(t)));
  const lib = buscar(t, { grupo: t.trim() ? undefined : m, proprios: E.exerciciosProprios }).filter((e) => !usados.has(norm(e.nome)) && !meus.some((x) => norm(x.nome) === norm(e.nome))).slice(0, 30);
  const parecidos = t.trim() ? meus : meus.filter((e) => musculos(e).primarios.includes(m));
  return folha('Trocar exercício', h('p.apoio', {}, `No lugar de ${ex.nome}, só neste treino.`), h('div.busca', {}, icone('busca'), h('input.entrada', { type: 'search', 'data-i': 'folha.texto', value: t, maxlength: 120, placeholder: 'Buscar ou escrever um nome', 'aria-label': 'Buscar exercício', autocomplete: 'off', enterkeyhint: 'search' })), erroTxt(f.erro),
    t.trim() && ![...meus, ...lib].some((e) => norm(e.nome) === norm(t)) && b('botao.botao--largo', 'trocarNovo', null, {}, icone('mais'), `Usar “${t.trim()}”`),
    parecidos.length > 0 && [h('h3.carta-titulo', { key: 'h1' }, 'Seus'), h('ul.lista', { key: 'l1' }, parecidos.slice(0, 20).map((e) => linha(miniatura(e.nome, e.tipo, musculos(e).primarios[0]), e.nome, NOME_TIPO[e.tipo], 'trocarPor', 'm:' + e.id, {})))],
    lib.length > 0 && [h('h3.carta-titulo', { key: 'h2' }, t.trim() || !m ? 'Biblioteca' : `Biblioteca: ${GRUPOS[m].toLowerCase()}`), h('ul.lista', { key: 'l2' }, lib.map((e) => linha(miniatura(e.nome, e.tipo, e.grupo), e.nome, `${GRUPOS[e.grupo]} · ${NOME_TIPO[e.tipo]}`, 'trocarPor', 'b:' + e.id, {})))]);
};
export function conhecidos() {
  const m = new Map();
  for (const e of [...E.fichas.flatMap((f) => reais(f.exercicios)), ...exerciciosTreinados()]) if (!m.has(norm(e.nome))) m.set(norm(e.nome), e);
  return [...m.values()].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
}
folhas.finalizar = () => {
  const a = E.ativa;
  if (!a.series.length) return folha('Nenhuma série registrada', h('p.apoio', {}, 'Um treino sem séries não entra no histórico.'), h('div.acoes', {}, b('botao.botao--lima.botao--largo', 'fecharFolha', null, {}, 'Continuar treinando'), b('botao.botao--perigo.botao--largo', 'descartar', null, {}, 'Encerrar sem salvar')));
  return folha('Finalizar agora?', h('p.apoio', {}, `Você fez ${a.series.length} de ${pl(totalSeries(a.exercicios), 'série', 'séries')}. O que foi feito fica no histórico.`), h('div.acoes', {}, b('botao.botao--lima.botao--largo', 'finalizarJa', null, {}, 'Finalizar treino'), b('botao.botao--largo', 'fecharFolha', null, {}, 'Continuar treinando')));
};
folhas.descartar = () => { const n = E.ativa?.series.length; return E.ativa && confirmar('Descartar este treino?', n ? `${n === 1 ? 'A série registrada será apagada' : `As ${n} séries registradas serão apagadas`}.` : 'Nenhuma série foi registrada ainda.', 'Descartar treino', 'descartar', null, 'Manter treino'); };
folhas.ajuste = (f) => folha('Ajuste da máquina', campo('folha.texto', 'Como você deixa a máquina', f.texto ?? ajusteDe(exAtual()), { maxlength: 200, placeholder: 'Banco no 4', erro: f.erro }), b('botao.botao--lima.botao--largo', 'salvarAjusteMaquina', null, {}, 'Salvar'));
/** A série pode ser do treino aberto ou de um treino do histórico. */
const donoDa = (id) => [E.ativa, ...E.sessoes].find((s) => s?.series.some((x) => x.id === id));
const exDa = (id) => { const s = donoDa(id), x = s?.series.find((y) => y.id === id); return x && { s, x, ex: s.exercicios.find((e) => e.id === x.exId) ?? { id: x.exId, nome: x.nome, tipo: 'maquina', series: 1 } }; };
export const serieExiste = (id) => !!donoDa(id);
folhas.serie = (f) => {
  const { s, x, ex } = exDa(f.id), n = feitasDe(s, x.exId).findIndex((y) => y.id === x.id) + 1;
  return folha(`${n}ª série`, h('p.apoio', {}, ex.nome), h('div.carta', {}, cargas(f, ex.tipo, 'serie')),
    !porTempo(ex.tipo) && (E.ajustes.usarRpe || x.rpe) && escolha('folha.rpe', 'Esforço (RPE)', f.rpe ?? '', [['', 'Não informar'], ...Array.from({ length: 11 }, (_, i) => { const r = 5 + i / 2; return [r, `${fmtCarga(r)}${r === 10 ? ', nenhuma na reserva' : ''}`]; })]),
    erroTxt(f.erro), h('div.acoes', {}, b('botao.botao--lima.botao--largo', 'salvarSerie', null, {}, 'Salvar'), b('botao.botao--perigo.botao--largo', 'removerSerie', null, {}, icone('lixo'), 'Remover série')));
};
folhas.teclado = (f) => {
  const { tipo, atual } = alvoTeclado(f), esp = especie(f.campo, tipo), n = lerTeclado(f, tipo), mostra = f.texto === undefined ? fmtValor(atual, esp) : esp === 'tempo' ? doisPontos(f.texto) : f.texto;
  return folha(f.titulo, h('div.visor', { 'aria-live': 'polite', class: f.texto === undefined ? 'visor--antigo' : '' }, mostra || '0', h('small', {}, { carga: UNIDADE[tipo], reps: 'reps', km: 'km', tempo: '' }[esp])),
    h('div.teclado', {}, [...'123456789,0'].map((t) => b('tecla', 'tecla', t, { key: 't' + t, class: t === ',' ? 'tecla--nua' : '', disabled: t === ',' && esp !== 'carga' && esp !== 'km', 'aria-label': t === ',' ? 'Vírgula' : null }, t)), b('tecla.tecla--nua', 'tecla', 'apagar', { key: 'apagar', 'aria-label': 'Apagar' }, icone('apagar'))),
    b('botao.botao--lima.botao--gigante', 'usarTeclado', null, { disabled: n === null }, n === null ? { carga: 'Digite a carga', reps: 'Digite as repetições', km: 'Digite a distância', tempo: 'Digite o tempo' }[esp] : `Usar ${fmtValor(n, esp)}${{ carga: ' kg', km: ' km', tempo: '', reps: n === 1 ? ' repetição' : ' repetições' }[esp]}`));
};

// ---------- teclado e passos ----------
const doisPontos = (t) => { const x = t.padStart(3, '0'); return x.length <= 4 ? `${Number(x.slice(0, -2))}:${x.slice(-2)}` : `${Number(x.slice(0, -4))}:${x.slice(-4, -2)}:${x.slice(-2)}`; };
function alvoTeclado(f) {
  if (f.alvo === 'atv') return { tipo: null, atual: ui.atv.d[f.campo] ?? null };
  if (f.alvo === 'serie') return { tipo: exDa(f.volta.id).ex.tipo, atual: f.volta[f.campo] ?? null };
  const ex = exAtual();
  return { tipo: ex.tipo, atual: valores(ex)[f.campo] ?? null };
}
function lerTeclado(f, tipo) {
  if (f.texto === undefined) return alvoTeclado(f).atual;
  const esp = especie(f.campo, tipo);
  if (esp === 'tempo') return f.texto ? lerDuracao(doisPontos(f.texto)) : null;
  const n = normalizarNumero(f.texto);
  if (n === null) return null;
  if (esp === 'km') return n > 0 && n <= 2000 ? Math.round(n * 1000) : null;
  if (esp === 'reps') return Number.isInteger(n) && n >= 1 && n <= 999 ? n : null;
  return n <= 2000 && (n > 0 || zeroVale(tipo)) ? n : null;
}
function abrirTeclado(c, alvo = 'sessao') {
  const volta = alvo === 'serie' ? ui.folha : undefined;
  ui.folha = { tipo: 'teclado', campo: c, alvo, titulo: { carga: 'Carga', reps: 'Repetições', distancia: 'Distância', duracao: 'Tempo' }[c], volta };
  if (especie(c, alvoTeclado(ui.folha).tipo) === 'tempo') ui.folha.titulo = 'Tempo';
}
/** Novo valor após um toque em − ou +; nunca cai abaixo do que dá para registrar. */
export function passar(c, valor, dir, tipo) {
  const esp = especie(c, tipo);
  if (esp === 'tempo') { const p = tipo === 'tempo' ? 5 : 60; return limitar(((dir > 0 ? Math.floor : Math.ceil)((valor ?? 0) / p) + dir) * p, tipo === 'tempo' ? 5 : 60, 86400); }
  if (esp === 'km') { const n = (valor ?? 0) + dir * 100; return n <= 0 ? null : Math.min(n, 2000000); }
  if (tipo === 'tempo') return limitar(arred((valor ?? 0) + dir), 0, 500);
  if (c === 'reps') return limitar(valor + dir, 1, 999);
  const p = E.ajustes.passoPorTipo[tipo];
  if (valor === null) return dir > 0 ? (tipo === 'barra' ? Math.max(E.ajustes.barra, p) : p) : null;
  const n = arred(valor + dir * p);
  if (dir < 0) {
    if (tipo === 'barra' && valor >= E.ajustes.barra && n < E.ajustes.barra) return E.ajustes.barra || valor;
    if (n < 0) return zeroVale(tipo) ? 0 : valor;
    if (n === 0 && !zeroVale(tipo)) return valor;
  }
  return Math.min(n, 2000);
}
const mudarValor = (ex, c, n) => { ui.s.valores[ex.id] = { ...ui.s.valores[ex.id], [c]: n }; };
export function terminarTempo(alvo) {
  const s = ui.s, ex = exAtual(), feito = Math.max(1, alvo ?? medido());
  s.tempo = null;
  s.valores[ex.id] = { ...s.valores[ex.id], reps: feito };
  if (ex.tipo === 'cardio') { s.valores[ex.id].medido = true; travar(); return; } // falta dizer a distância
  concluir();
  if (alvo && E.ajustes.som && document.visibilityState === 'visible') tocar();
}
function trocar(novo) {
  const antigo = exAtual(), feitas = feitasDe(E.ativa, antigo.id).length;
  let ex;
  try { ex = loja.trocarExercicio(antigo.id, novo); } catch (e) { ui.folha.erro = e.message; return; }
  ui.folha = null;
  irPara(ex.id);
  ui.s.registro = { em: agora(), tipo: 'trocado', exId: ex.id, novoId: ex.id, nome: ex.nome, antigo, semVolta: feitas > 0 };
  travar();
}
/** O que levar da biblioteca para uma ficha ou treino. */
export const deBiblioteca = (it) => ({ nome: it.nome, tipo: it.tipo, equipamento: it.equipamento ?? null, dbId: it.id, primarios: it.proprio ? it.primarios : [], secundarios: it.proprio ? it.secundarios : [], obs: '' });
export function abrirSessao() {
  guardar.ficha();
  aplicarDefinicao();
  trocarAba('inicio');
  ui.sessaoAberta = true; tela.tentar = true;
  travar();
}

Object.assign(acoes, {
  comecar: (v) => {
    if (E.ativa) { abrirSessao(); return; }
    const id = v ?? treinoSugerido(E, new Date(agora()))?.id;
    try { loja.comecar(id); } catch (e) { avisar(e.message); return; }
    ui.escolhida = null;
    abrirSessao();
  },
  abrirSessao,
  sairSessao: () => trocarAba('inicio'),
  descartar: () => {
    if (!E.ativa) return;
    const volta = E.ativa.series.length ? recorte('sessao', E.ativa.id) : null;
    loja.descartar();
    trocarAba('inicio');
    avisar('Treino descartado', volta && { backup: volta });
  },
  concluir,
  desfazer: desfazerRegistro,
  fecharRegistro: () => { ui.s.registro = null; },
  adiar: () => { ui.folha = null; sair('adiado'); },
  pular: () => { ui.folha = null; sair('pulado'); },
  despular: (v) => { ui.folha = null; loja.pularExercicio(v, false); irPara(v); ui.s.registro = null; travar(400); },
  irPara: (v) => { ui.folha = null; ui.s.registro = null; irPara(v); travar(400); },
  extra: () => { ui.folha = null; try { loja.adicionarSerie(ui.s.exId); ui.s.registro = null; } catch (e) { ui.s.registro = { em: agora(), tipo: 'erro', texto: e.message }; } travar(400); },
  rpe: (v) => { const id = ui.s.rpe, x = E.ativa.series.find((y) => y.id === id); try { loja.editarSerie(id, { rpe: x.rpe === Number(v) ? null : Number(v) }); } catch { /* a série saiu */ } ui.s.rpe = null; },
  semRpe: () => { ui.s.rpe = null; },
  pausarDescanso: () => { const d = ui.s.descanso; if (!d) return; if (d.resta !== undefined) { d.fim = agora() + d.resta * 1000; delete d.resta; } else d.resta = restoDescanso(d); },
  somarDescanso: (v) => {
    const d = ui.s.descanso, n = Number(v);
    if (!d) return;
    if (d.resta !== undefined) d.resta = Math.max(0, d.resta + n); else d.fim += n * 1000;
    const r = d.resta ?? descansoRestante(d.fim, agora());
    d.total = Math.max(d.total, r);
    if (r <= 0) { ui.folha = null; acabarDescanso(true); }
  },
  pularDescanso: () => { ui.folha = null; if (ui.s.descanso) acabarDescanso(true); },
  definir: () => {
    const f = fichaDe(E.ativa.fichaId), ex = exAtual(), alvo = f?.exercicios.find((e) => e.id === ex.id);
    if (!alvo) { abrirFolha('trocar'); return; }
    if (!provisorio(alvo)) { // já foi definido na ficha: só traz
      const bloco = blocoDe(f.exercicios, alvo.id);
      ui.definindo = { fichaId: f.id, exId: ex.id, idsAntes: f.exercicios.filter((e) => !bloco.includes(e)).map((e) => e.id) };
      ui.folha = null; aplicarDefinicao(); travar();
      return;
    }
    acoes.editarFicha(f.id);
    acoes.editarExercicio(ex.id);
  },
  editarNaFicha: (v) => { const f = E.fichas.find((x) => x.exercicios.some((e) => e.id === v)); if (!f) { abrirFolha('trocar'); return; } acoes.editarFicha(f.id); acoes.editarExercicio(v); },
  finalizar: () => {
    const a = E.ativa;
    if (!a.series.length || a.exercicios.some((e) => !provisorio(e) && pendente(a, e))) abrirFolha('finalizar'); else acoes.finalizarJa();
  },
  finalizarJa: () => {
    const r = loja.finalizar();
    trocarAba('inicio');
    if (!r.descartada) ui.resumo = { sessaoId: r.sessao.id, recordes: r.recordes, em: agora() };
  },
  trocarNovo: () => trocar({ nome: ui.folha.texto.trim(), tipo: exAtual().tipo, dbId: null, primarios: [], secundarios: [], obs: '' }),
  trocarPor: (v) => {
    const id = v.slice(2);
    if (v[0] === 'b') { trocar(deBiblioteca([...BIBLIOTECA, ...E.exerciciosProprios].find((e) => e.id === id))); return; }
    const e = conhecidos().find((x) => x.id === id);
    trocar({ id: e.id, nome: e.nome, tipo: e.tipo, ajuste: e.ajuste, dbId: e.dbId ?? null, primarios: e.primarios ?? [], secundarios: e.secundarios ?? [], obs: e.obs ?? '', equipamento: e.equipamento ?? null, ...(e.reps && { reps: e.reps, repsMin: e.repsMin }), ...(e.descanso !== undefined && { descanso: e.descanso }) });
  },
  editarSerie: (v) => { const { x } = exDa(v); abrirFolha('serie', { id: v, carga: x.carga, reps: x.reps, distancia: x.distancia ?? null, rpe: x.rpe ?? null }); },
  salvarSerie: () => {
    const f = ui.folha, { ex } = exDa(f.id);
    try { loja.editarSerie(f.id, { carga: f.carga, reps: f.reps, ...(ex.tipo === 'cardio' && { distancia: f.distancia }), rpe: f.rpe === '' || f.rpe === null ? null : Number(f.rpe) }); } catch (e) { f.erro = e.message; return; }
    const r = ui.s?.registro;
    if (r?.serieId === f.id) ui.s.registro = null;
    fecharFolha();
  },
  removerSerie: () => {
    const { s, x } = exDa(ui.folha.id);
    if (s !== E.ativa && s.series.length === 1) { ui.folha.erro = 'É a única série deste treino. Exclua o treino inteiro, se for o caso.'; return; }
    const volta = s !== E.ativa && recorte('sessao', s.id);
    loja.removerSerie(x.id);
    fecharFolha();
    if (volta) { avisar('Série removida', { backup: volta, serie: true }); return; }
    ui.s.registro = { em: agora(), tipo: 'removida', exId: x.exId, carga: x.carga, reps: x.reps, distancia: x.distancia, rpe: x.rpe };
    if (x.exId !== ui.s.exId) irPara(x.exId);
  },
  teclado: (v) => { const [alvo, c] = v.split(':'); abrirTeclado(c, alvo); },
  tecla: (v) => {
    const f = ui.folha, esp = especie(f.campo, alvoTeclado(f).tipo);
    let t = f.texto ?? '';
    if (v === 'apagar') t = f.texto === undefined ? '' : t.slice(0, -1);
    else if (esp === 'tempo') { if (v === ',') return; t = (t + v).replace(/^0+/, ''); if (t.length > 6) return; } else if (v === ',') { if (esp === 'reps' || t.includes(',')) return; t = (t || '0') + ','; } else {
      t = t === '0' ? v : t + v;
      const [int, dec = ''] = t.split(',');
      if (int.length > (esp === 'reps' ? 3 : 4) || dec.length > 2) return;
    }
    f.texto = t;
  },
  usarTeclado: () => {
    const f = ui.folha, n = lerTeclado(f, alvoTeclado(f).tipo);
    if (n === null) return;
    if (f.alvo === 'atv') ui.atv.d[f.campo] = n; else if (f.alvo === 'serie') { f.volta[f.campo] = n; f.volta.erro = undefined; } else mudarValor(exAtual(), f.campo, n);
    fecharFolha();
    travar();
  },
  passo: (v) => {
    const [alvo, c, dir] = v.split(':'), d = Number(dir);
    if (alvo === 'atv') { ui.atv.d[c] = passar(c, ui.atv.d[c] ?? null, d, null); return; }
    if (alvo === 'serie') { ui.folha[c] = passar(c, ui.folha[c], d, exDa(ui.folha.id).ex.tipo); ui.folha.erro = undefined; return; }
    const ex = exAtual(), atual = valores(ex)[c] ?? null, novo = passar(c, atual, d, ex.tipo);
    if (novo !== atual) mudarValor(ex, c, novo);
  },
  comecarTempo: () => { const ex = exAtual(), v = valores(ex); ui.s.tempo = { exId: ex.id, inicio: agora(), alvo: v.reps, pausas: [] }; ui.s.acabou = false; ui.s.descanso = null; ui.s.registro = null; travar(); },
  pausarTempo: () => { const p = (ui.s.tempo.pausas ??= []), u = p.at(-1); if (u?.ate === null) u.ate = agora(); else p.push({ de: agora(), ate: null }); },
  terminarTempo: () => terminarTempo(),
  cancelarTempo: () => { ui.s.tempo = null; travar(); },
  aceitarCarga: (v) => mudarValor(exAtual(), 'carga', Number(v)),
  ignorarCarga: () => { ui.s.sugIgnorada = [...(ui.s.sugIgnorada ?? []), ui.s.exId]; },
  salvarAjusteMaquina: () => { const f = ui.folha; try { loja.ajustarMaquina(ui.s.exId, f.texto ?? ajusteDe(exAtual())); } catch (e) { f.erro = e.message; return; } fecharFolha(); },
});
campos.folha = { input: (c, v) => { ui.folha[c] = v; ui.folha.erro = undefined; } };

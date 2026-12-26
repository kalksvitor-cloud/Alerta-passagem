import { h, icone, b, mapa, vistaDe, lugarFigura, nomeFigura, miniatura } from '../motor.js';
import { recordes } from '../dados.js';
import { evolucao1RM } from '../analise.js';
import { GRUPOS, CHAVES_GRUPOS, EQUIPAMENTOS, BIBLIOTECA, buscar, acharPorId } from '../biblioteca.js';
import { E, ui, loja, acoes, folhas, paginas, campos, agora, norm, pl, fmtQuando, fmtSerie, porTempo, NOME_TIPO, itemDe, musculos, nomesGrupos, exerciciosTreinados, porExercicio, abrirPag, voltar, topo, avisar, recorte, abrirFolha } from '../estado.js';
import { cab, cartaTopo, info, folha, campo, escolha, erroTxt, vazio, segmentado, chips, telaDe, linha, linhaValor, confirmar } from './comum.js';
import { blocoGrafico } from './evolucao.js';
import { deBiblioteca } from './sessao.js';

paginas.biblioteca = () => {
  const t = ui.rasc.bibTexto ?? '', g = ui.rasc.bibGrupo ?? '', eq = ui.rasc.bibEquip ?? '', l = buscar(t, { grupo: g || undefined, equipamento: eq && eq !== 'meus' ? eq : undefined, proprios: E.exerciciosProprios }).filter((e) => eq !== 'meus' || e.proprio), n = ui.tudo.bib ?? 30;
  return telaDe('biblioteca', { estreita: true }, cab('Biblioteca', { ic: 'mais', a: 'proprioNovo', rot: 'Criar exercício' }),
    h('div.busca', { key: 'busca' }, icone('busca'), h('input.entrada', { type: 'search', 'data-i': 'rasc.bibTexto', value: t, placeholder: 'Buscar exercício', 'aria-label': 'Buscar exercício', enterkeyhint: 'search', autocomplete: 'off' })),
    chips('bibGrupo', [['', 'Todos'], ...CHAVES_GRUPOS.map((k) => [k, GRUPOS[k]])], g, 'Músculo'), escolha('rasc.bibEquip', 'Equipamento', eq, [['', 'Todos'], ['meus', 'Só os meus'], ...Object.entries(EQUIPAMENTOS)]),
    h('p.apoio', { key: 'n', role: 'status' }, h('strong', {}, pl(l.length, 'exercício', 'exercícios')), g ? ` de ${GRUPOS[g].toLowerCase()}` : ''),
    l.length ? h('ul.lista', { key: 'l' }, l.slice(0, n).map((e) => linha(miniatura(e.nome, e.tipo, e.grupo), e.nome, `${GRUPOS[e.grupo]} · ${EQUIPAMENTOS[e.equipamento] ?? NOME_TIPO[e.tipo]}${e.proprio ? ' · seu' : ''}`, 'verItem', e.id))) : vazio('busca', 'Nada encontrado', 'Mude os filtros ou crie um exercício seu.', b('botao', 'criarProprioDe', t.trim(), {}, icone('mais'), 'Criar exercício')),
    l.length > n && b('botao.botao--largo', 'verMais', 'bib', { key: 'mais' }, `Mostrar mais ${Math.min(30, l.length - n)}`));
};
/** Abre por item da biblioteca (p.item) ou por exercício do histórico (p.exId). */
paginas.exercicio = (p) => {
  const feitos = exerciciosTreinados(), doId = p.exId && (feitos.find((e) => e.id === p.exId) ?? [...E.fichas, ...E.sessoes].flatMap((x) => x.exercicios).find((e) => e.id === p.exId)), it = p.item ? acharPorId(p.item, E.exerciciosProprios) : doId && itemDe(doId);
  const nome = doId?.nome ?? it?.nome;
  if (!nome) return telaDe('exercicio', { estreita: true }, cab('Exercício'), vazio('livro', 'Não está mais aqui', 'Este exercício foi excluído.'));
  const tipo = doId?.tipo ?? it.tipo, m = musculos(doId ?? { ...it, dbId: it.id }), hist = feitos.find((e) => norm(e.nome) === norm(nome)), fig = nomeFigura(nome, tipo), niveis = Object.fromEntries([...m.secundarios.map((g) => [g, 0.4]), ...m.primarios.map((g) => [g, 1])]), rec = hist && recordes(E).find((r) => norm(r.nome) === norm(nome));
  const rm = hist && !porTempo(tipo) && evolucao1RM(E, hist.id).length > 0, medida = rm && ui.evo.medida === 'rm' ? 'rm' : 'carga', vezes = hist ? E.sessoes.filter((s) => s.series.some((x) => x.exId === hist.id || norm(x.nome) === norm(nome))) : [];
  return telaDe('exercicio-' + nome, { estreita: true }, cab(nome, { sub: EQUIPAMENTOS[it?.equipamento] ?? NOME_TIPO[tipo], ...(it?.proprio && { ic: 'editar', a: 'proprioEditar', v: it.id, rot: 'Editar exercício' }) }), fig && h('div.carta.vitrine', { key: 'fig' }, lugarFigura(fig, 'anda')),
    m.primarios.length > 0 && h('div.fichas-filtro.fichas-filtro--quebra', { key: 'et' }, nomesGrupos(m.primarios).map((x) => h('span.etiqueta.etiqueta--lima', { key: x }, x)), nomesGrupos(m.secundarios).map((x) => h('span.etiqueta', { key: x }, x))),
    it?.instrucoes?.length > 0 && h('section.carta', { key: 'como' }, cartaTopo('Como fazer'), h('ol.passos-lista', {}, it.instrucoes.map((t) => h('li', { key: t }, h('span', {}, t))))),
    m.primarios.length > 0 && h('section.carta.carta-mapa', { key: 'mapa' }, cartaTopo('Músculos', info('Como o mapa é estimado', 'mapa')), mapa({ niveis, vista: vistaDe(m.primarios), rotulo: `Músculos: ${nomesGrupos(m.primarios).join(', ')}` }), h('ul.legenda', {}, [...m.primarios, ...m.secundarios].slice(0, 6).map((g) => h('li', { key: g, class: niveis[g] < 1 ? 'fraco' : '' }, GRUPOS[g])))),
    hist ? [h('section.carta', { key: 'graf' }, cartaTopo('Evolução', medida === 'rm' ? info('O que é 1RM estimado', 'rm') : null), rm && segmentado('evoMedida', [['carga', 'Carga'], ['rm', '1RM estimado']], medida, 'Medida'), h('div.pilha-graf', {}, blocoGrafico(hist.id, medida, `b-${hist.id}-${medida}`))),
      rec && h('div.recorde', { key: 'rec' }, h('span.disco', {}, icone('trofeu')), h('div', {}, h('strong', {}, 'Melhor marca'), h('small', {}, fmtQuando(rec.em))), h('span.valor', {}, fmtSerie(rec, tipo, true))),
      h('div.secao', { key: 'sh' }, h('h2', {}, 'Histórico'), h('small', {}, pl(vezes.length, 'treino', 'treinos'))), h('ul.lista', { key: 'h' }, vezes.slice(0, ui.tudo.exh ?? 5).map((s) => { const x = porExercicio(s).find(({ ex }) => ex.id === hist.id || norm(ex.nome) === norm(nome)); return linha(s.letra, fmtQuando(s.inicio), x ? x.series.map((y) => fmtSerie(y, tipo, true)).join(', ') : '', 'abrirPagSessao', s.id, { fim: linhaValor(pl(x?.series.length ?? 0, 'série', 'séries')) }); })), vezes.length > (ui.tudo.exh ?? 5) && b('botao.botao--largo', 'verMais', 'exh', { key: 'mais' }, 'Mostrar mais')]
      : h('section.carta', { key: 'nunca' }, h('h2.carta-titulo', {}, 'Sem histórico'), h('p.apoio', {}, 'Quando você registrar séries deste exercício, a evolução aparece aqui.')),
    it && E.fichas.length > 0 && b('botao.botao--largo', 'porNaFicha', it.id, { key: 'por' }, icone('mais'), 'Pôr em uma ficha'), it?.proprio && b('botao.botao--perigo.botao--largo', 'folhaProprioExcluir', it.id, { key: 'del' }, icone('lixo'), 'Excluir exercício'));
};
folhas.porNaFicha = (f) => folha('Em qual ficha?', h('ul.lista', {}, E.fichas.map((x) => linha(x.letra, x.nome, x.exercicios.some((e) => norm(e.nome) === norm(acharPorId(f.id, E.exerciciosProprios).nome)) ? 'Já tem este exercício' : pl(x.exercicios.length, 'exercício', 'exercícios'), 'porNesta', `${x.id}|${f.id}`, { fim: icone('mais') }))));
folhas.proprioExcluir = (f) => { const x = acharPorId(f.id, E.exerciciosProprios), usado = E.fichas.filter((y) => y.exercicios.some((e) => e.dbId === f.id || norm(e.nome) === norm(x.nome))); return confirmar('Excluir este exercício?', usado.length ? `Ele sai da biblioteca, mas continua em ${usado.map((y) => `Treino ${y.letra}`).join(', ')} e no histórico.` : 'Ele sai da biblioteca. O histórico, se houver, continua.', 'Excluir exercício', 'proprioExcluir', f.id, 'Manter'); };
paginas.proprio = (p) => {
  const d = p.d;
  return telaDe('proprio', { estreita: true }, cab(p.id ? 'Editar exercício' : 'Criar exercício'), campo('proprio.nome', 'Nome', d.nome, { maxlength: 120, erro: p.erroNome }), escolha('proprio.tipo', 'Como você registra', d.tipo, Object.entries(NOME_TIPO)), escolha('proprio.equipamento', 'Equipamento', d.equipamento, [['', 'Não informar'], ...Object.entries(EQUIPAMENTOS)]),
    h('fieldset.campo', { key: 'p' }, h('legend.rotulo', {}, 'Músculo principal'), chips('proprioP', CHAVES_GRUPOS.map((k) => [k, GRUPOS[k]]), d.primarios, 'Músculo principal', true)), h('fieldset.campo', { key: 's' }, h('legend.rotulo', {}, 'Músculos secundários'), chips('proprioS', CHAVES_GRUPOS.map((k) => [k, GRUPOS[k]]), d.secundarios, 'Músculos secundários', true)),
    campo('proprio.instrucoes', 'Como fazer', d.instrucoes, { tipo: 'texto', placeholder: 'Um passo por linha. Opcional.' }), erroTxt(p.erro), b('botao.botao--lima.botao--largo', 'proprioSalvar', null, { key: 'ok' }, 'Salvar'));
};
campos.proprio = { input: (c, v) => { const p = topo(); p.d[c] = v; p.erro = p.erroNome = undefined; } };
const alternar = (c, outro, v) => { const d = topo().d; d[c] = d[c].includes(v) ? d[c].filter((x) => x !== v) : [...d[c], v]; d[outro] = d[outro].filter((x) => x !== v); };
const novo = (nome = '') => ({ nome, tipo: 'maquina', equipamento: '', primarios: ui.rasc.bibGrupo ? [ui.rasc.bibGrupo] : [], secundarios: [], instrucoes: '' });
Object.assign(acoes, {
  bibGrupo: (v) => { ui.rasc.bibGrupo = v ?? ''; delete ui.tudo.bib; },
  verItem: (v) => abrirPag('exercicio', { item: v }),
  verEx: (v) => { ui.folha = null; abrirPag('exercicio', BIBLIOTECA.some((x) => x.id === v) && !exerciciosTreinados().some((e) => e.id === v) ? { item: v } : { exId: v }); },
  proprioNovo: () => abrirPag('proprio', { d: novo() }), criarProprioDe: (v) => abrirPag('proprio', { d: novo(v ?? '') }),
  proprioEditar: (v) => { const x = acharPorId(v, E.exerciciosProprios); abrirPag('proprio', { id: v, d: { nome: x.nome, tipo: x.tipo, equipamento: x.equipamento ?? '', primarios: [...x.primarios], secundarios: [...x.secundarios], instrucoes: (x.instrucoes ?? []).join('\n') } }); },
  proprioP: (v) => alternar('primarios', 'secundarios', v), proprioS: (v) => alternar('secundarios', 'primarios', v),
  proprioSalvar: () => {
    const p = topo(), d = p.d;
    if (!d.nome.trim()) { p.erroNome = 'Dê um nome ao exercício.'; return; }
    if (!d.primarios.length) { p.erro = 'Escolha pelo menos um músculo principal.'; return; }
    let x;
    try { x = loja.salvarExercicioProprio({ ...(p.id && { id: p.id }), nome: d.nome, primarios: d.primarios, grupo: d.primarios[0], secundarios: d.secundarios, equipamento: d.equipamento || null, tipo: d.tipo, instrucoes: d.instrucoes.split('\n').map((t) => t.trim()).filter(Boolean) }); } catch (e) { p.erro = e.message; return; }
    voltar();
    if (topo()?.tipo === 'adicionar') { ui.rasc.addTexto = x.nome; ui.rasc.addGrupo = ''; const a = topo(); a.marcados = a.troca ? [x.id] : [...(a.marcados ?? []), x.id]; } else if (!p.id) abrirPag('exercicio', { item: x.id });
    avisar('Exercício salvo');
  },
  folhaProprioExcluir: (v) => abrirFolha('proprioExcluir', { id: v }),
  proprioExcluir: (v) => { const volta = recorte('exercicio', v); ui.folha = null; voltar(); loja.excluirExercicioProprio(v); avisar('Exercício excluído', { backup: volta }); },
  porNaFicha: (v) => abrirFolha('porNaFicha', { id: v }),
  porNesta: (v) => { const [fid, id] = v.split('|'), f = E.fichas.find((x) => x.id === fid), it = acharPorId(id, E.exerciciosProprios), tempo = porTempo(it.tipo); loja.salvarFicha({ ...f, exercicios: [...f.exercicios, { id: 'e' + agora().toString(36) + Math.random().toString(36).slice(2, 7), ...deBiblioteca(it), series: it.tipo === 'cardio' ? 1 : 3, reps: it.tipo === 'cardio' ? 1200 : tempo ? 45 : 12, repsMin: tempo ? null : 8, carga: null, descanso: E.ajustes.descansoPadrao, grupo: null, ajuste: '' }] }); ui.folha = null; avisar(`Adicionado ao Treino ${f.letra}`, { ficha: f }); },
});

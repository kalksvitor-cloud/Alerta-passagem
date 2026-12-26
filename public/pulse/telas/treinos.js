// Fichas: lista, modelos, editor de ficha e de exercício.
import { h, icone, b, miniatura } from '../motor.js';
import { blocos, normalizarNumero, fmtCarga, lerDuracao, treinoSugerido, MODELOS } from '../dados.js';
import { GRUPOS, CHAVES_GRUPOS, EQUIPAMENTOS, buscar, acharPorId } from '../biblioteca.js';
import {
  E, ui, loja, acoes, folhas, paginas, campos, agora, norm, provisorio, limitar, arred, pl, fmtMostrador, porTempo, zeroVale, NOME_TIPO, feitasDe, fichaDe, itemDe, musculos, gruposDaFicha, nomesGrupos,
  minutosFicha, resumoEx, abrirPag, voltar, editor, guardar, topo, abrirFolha, avisar, recorte, pedir, frase, DIAS,
} from '../estado.js';
import { cab, secao, linha, folha, opcao, campo, escolha, chave, erroTxt, nota, segmentado, chips, vazio, telaDe, disco } from './comum.js';
import { passar } from './sessao.js';
import { listaHistorico } from './historico.js';

export function telaTreinos() {
  const ver = ui.treinosVer === 'historico' ? 'historico' : 'fichas';
  return telaDe('treinos', {}, h('header.topo', { key: 'topo' }, h('h1.titulo', {}, 'Treinos'), b('redondo.redondo--lima', 'folha', 'novaFicha', { 'aria-label': 'Nova ficha' }, icone('mais'))),
    segmentado('treinosVer', [['fichas', 'Minhas fichas'], ['historico', 'Histórico']], ver, 'Ver'), ver === 'historico' ? listaHistorico() : fichas());
}
function fichas() {
  const sug = E.fichas.length ? treinoSugerido(E, new Date(agora())) : null;
  return [
    E.fichas.length ? h('div.fichas-lista', { key: 'fichas' }, E.fichas.map((f) => cartao(f, sug))) : vazio('treinos', 'Nenhuma ficha ainda', 'Crie a sua do zero ou comece por um modelo e troque o que quiser.', b('botao.botao--lima', 'novaFicha', null, {}, icone('mais'), 'Criar ficha')),
    E.fichas.length > 1 && h('div.centro', { key: 'ordem' }, b('elo', 'folha', 'ordem', {}, icone('trocar', 'icone--p'), 'Mudar a ordem das fichas')),
    secao('Criar por modelo'), h('div.modelos', { key: 'modelos' }, MODELOS.map((m) => b('modelo', 'verModelo', m.chave, { key: m.chave }, icone('copiar'), h('strong', {}, m.nome), h('small', {}, m.descricao)))),
    h('ul.lista', { key: 'bib' }, linha('livro', 'Biblioteca de exercícios', 'Instruções, músculos e seus próprios', 'abrirPag', 'biblioteca')),
  ];
}
function cartao(f, sug) {
  const s = f === sug || f.id === sug?.id, nomes = f.exercicios.map((e) => e.nome), t = minutosFicha(f), g = gruposDaFicha(f);
  const titulo = f.nome, aberto = E.ativa?.fichaId === f.id;
  return h('article.carta.ficha', { key: f.id, class: s ? 'ficha--sugerida' : '' }, h('div.ficha-topo', {}, h('span.ficha-letra', {}, f.letra), h('div', {}, h('h3', {}, titulo), h('small.apoio', {}, f.exercicios.length ? `${pl(f.exercicios.length, 'exercício', 'exercícios')} · ${t.medido ? '' : 'cerca de '}${t.min} min` : 'Sem exercícios ainda')),
    b('redondo', 'folhaFicha', f.id, { 'aria-label': `Opções da ficha ${f.letra}` }, icone('menu'))),
  h('p.exercicios', {}, nomes.length ? `${nomes.slice(0, 3).join(', ')}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''}` : 'Toque em Editar e adicione da biblioteca.'),
  (f.dias.length > 0 || (g.length > 0 && frase(nomesGrupos(g)).toLowerCase() !== f.nome.trim().toLowerCase())) && h('p.exercicios.ficha-dias', {}, [f.dias.length && f.dias.map((d) => DIAS[d].slice(0, 3)).join(', '), frase(nomesGrupos(g)).toLowerCase() !== f.nome.trim().toLowerCase() && frase(nomesGrupos(g))].filter(Boolean).join(' · ')),
  h('div.botoes', {}, b('botao.botao--p', 'editarFicha', f.id, {}, icone('editar', 'icone--p'), 'Editar'), aberto ? b('botao.botao--p.botao--lima', 'abrirSessao', null, {}, 'Continuar', icone('seta', 'icone--p')) : b('botao.botao--p', 'comecar', f.id, { class: s ? 'botao--lima' : 'botao--grafite', disabled: !f.exercicios.length || !!E.ativa }, 'Iniciar', icone('seta', 'icone--p'))));
}
folhas.novaFicha = () => folha('Nova ficha', h('div.lista', {}, opcao('editar', 'Começar do zero', 'Você escolhe cada exercício', 'novaFicha')), h('h3.carta-titulo', {}, 'Ou por modelo'), h('ul.lista', {}, MODELOS.map((m) => linha('copiar', m.nome, m.descricao, 'verModelo', m.chave))));
folhas.modelo = (f) => {
  const m = MODELOS.find((x) => x.chave === f.id);
  return folha(m.nome, h('p.apoio', {}, `${m.descricao} Suas fichas atuais continuam.`), m.fichas.map((x) => h('section.carta', { key: x.nome }, h('h3.carta-titulo', {}, x.nome), h('p.apoio', {}, x.exercicios.map((e) => e.nome).join(', ')))),
    nota('É um ponto de partida: ajuste séries, cargas e exercícios ao que você já faz ou ao que seu treinador indicou.'), b('botao.botao--lima.botao--largo', 'criarModelo', m.chave, {}, `Criar ${pl(m.fichas.length, 'ficha', 'fichas')}`));
};
folhas.ordem = () => folha('Ordem das fichas', h('p.apoio', {}, 'É a ordem do rodízio dos treinos.'), h('ul.lista', {}, E.fichas.map((f, i) => h('li.linha', { key: f.id }, disco(f.letra), h('span.linha-texto', {}, h('strong', {}, f.nome)), setas('moverFicha', `Treino ${f.letra}`, i, E.fichas.length)))), b('botao.botao--lima.botao--largo', 'fecharFolha', null, {}, 'Pronto'));
const setas = (acao, nome, i, n) => h('span.setas', {}, b('redondo', acao, `${i}:-1`, { 'aria-label': `Subir ${nome}`, disabled: i === 0 }, icone('subir')), b('redondo', acao, `${i}:1`, { 'aria-label': `Descer ${nome}`, disabled: i === n - 1 }, icone('descer')));

// ---------- editor da ficha ----------
export function fichaEmEdicao() {
  const ed = editor();
  return fichaDe(ed.id) ?? { id: ed.id, letra: ed.letra ?? letraLivre(), nome: '', dias: [], confirmar: false, exercicios: [] };
}
const letraLivre = () => { const usadas = new Set(E.fichas.map((f) => f.letra)); return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !usadas.has(l)) ?? 'A'; };
const salvarFicha = (f) => { const ed = editor(), s = loja.salvarFicha({ ...f, nome: f.nome || `Treino ${f.letra}` }); if (ed) ed.nova = false; return s; };
guardar.ficha = () => {
  const ed = editor();
  if (!ed || ed.nome === undefined) return;
  const nome = ed.nome.trim(), f = fichaEmEdicao();
  delete ed.nome;
  if (nome && nome !== f.nome) salvarFicha({ ...f, nome });
};
paginas.ficha = (p) => {
  const f = fichaEmEdicao(), exs = f.exercicios, elos = elosDe(exs), nova = !fichaDe(p.id);
  return telaDe('ficha-' + p.id, { estreita: true }, cab(nova ? 'Nova ficha' : 'Editar ficha', { sub: `Treino ${f.letra}`, ...(!nova && { ic: 'menu', a: 'folhaFicha', v: f.id, rot: 'Opções da ficha' }) }),
    f.confirmar && nota('Séries e repetições desta ficha ainda são provisórias. Confira e confirme.', { cls: 'nota--lima', acao: b('elo', 'confirmarFicha', null, {}, 'Confirmar') }),
    h('div.linha-campos', { key: 'nomes' }, campo('ficha.nome', 'Nome da ficha', p.nome ?? f.nome, { maxlength: 80, placeholder: 'Peito, ombros e tríceps' }), escolha('ficha.letra', 'Letra', f.letra, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => [l, l]))),
    h('fieldset.campo', { key: 'dias' }, h('legend.rotulo', {}, 'Dias fixos (opcional)'), h('div.dias-escolha', {}, [1, 2, 3, 4, 5, 6, 0].map((d) => b('chip', 'dia', d, { key: 'd' + d, 'aria-pressed': String(f.dias.includes(d)), 'aria-label': DIAS[d] }, DIAS[d][0]))), h('small', {}, f.dias.length ? 'Nesses dias, esta ficha é a sugerida.' : 'Sem dia marcado, os treinos seguem em rodízio.')),
    secao('Exercícios', String(exs.length)),
    exs.length ? h('ul.lista.lista-ordem', { key: 'exs', 'data-ordem': 'exercicios' }, exs.map((e, i) => {
      const m = musculos(e);
      return h('li', { key: e.id, 'data-i-ordem': i, class: elos[i] ? 'com-elo' : '' }, h('div.linha', {}, exs.length > 1 && h('span.arrasta', { 'aria-hidden': 'true' }, icone('arrastar')), b('linha-abrir', 'editarExercicio', e.id, { 'aria-label': `Editar ${e.nome}` }, miniatura(e.nome, e.tipo, m.primarios[0]), h('span.linha-texto', {}, h('strong', {}, e.nome), h('small', {}, resumoEx(e) + (e.carga ? ` · ${fmtCarga(e.carga)} kg` : '')))),
        b('redondo', 'folhaExercicio', e.id, { 'aria-label': `Opções de ${e.nome}` }, icone('menu'))), elos[i] && h('span.elo-marca', {}, icone('elo', 'icone--p'), 'Combinado, sem descanso entre eles'));
    })) : vazio('livro', 'Ficha vazia', 'Escolha os exercícios na biblioteca. Dá para mudar tudo depois.'),
    b('botao.botao--largo', 'adicionar', null, { key: 'add', class: exs.length ? '' : 'botao--lima' }, icone('mais'), 'Adicionar exercício'),
    exs.length > 0 && b('botao.botao--lima.botao--largo', 'salvarFichaBotao', null, { key: 'salvar' }, 'Salvar ficha'),
    h('p.apoio.centro', { key: 'auto' }, 'As mudanças são guardadas na hora.'));
};
folhas.exercicioFicha = (f) => {
  const exs = fichaEmEdicao().exercicios, i = exs.findIndex((e) => e.id === f.id), e = exs[i], elos = elosDe(exs);
  return folha(e.nome, h('div.lista', {}, opcao('editar', 'Editar', resumoEx(e), 'editarExercicio', e.id), itemDe(e) && opcao('livro', 'Ver detalhes', 'Instruções, músculos e histórico', 'verEx', e.id), opcao('trocar', 'Trocar por outro', 'Mantém séries e descanso', 'trocarNaFicha', e.id),
    i < exs.length - 1 && opcao('elo', elos[i] ? 'Separar do próximo' : 'Combinar com o próximo', elos[i] ? null : `Sem descanso entre este e ${exs[i + 1].nome}`, 'elo', e.id),
    i > 0 && opcao('subir', 'Mover para cima', null, 'moverExercicio', `${i}:-1`), i < exs.length - 1 && opcao('descer', 'Mover para baixo', null, 'moverExercicio', `${i}:1`)), b('botao.botao--perigo.botao--largo', 'removerExercicio', e.id, {}, icone('lixo'), 'Remover da ficha'));
};
/** Refaz os grupos a partir dos elos entre vizinhos: um combinado são exercícios seguidos com o mesmo grupo. */
function comElos(exs, elos) {
  const usados = new Set();
  let grupo = null;
  return exs.map((e, i) => {
    if (!(i > 0 && elos[i - 1])) {
      grupo = null;
      if (elos[i] && i < exs.length - 1) { grupo = e.grupo && !usados.has(e.grupo) ? e.grupo : 'g' + Math.random().toString(36).slice(2, 10); usados.add(grupo); }
    }
    return { ...e, grupo };
  });
}
const elosDe = (exs) => exs.map((e, i) => !!e.grupo && exs[i + 1]?.grupo === e.grupo);
/** Leva o bloco do item `i` para a posição do item `j`: mover não desfaz combinados. */
export function moverPara(i, j) {
  const f = fichaEmEdicao(), exs = [...f.exercicios];
  if (!exs[i] || !exs[j] || i === j) return;
  if (exs[i].grupo && exs[i].grupo === exs[j].grupo) exs.splice(j, 0, ...exs.splice(i, 1));
  else { const bl = blocos(exs), a = bl.findIndex((x) => x.includes(exs[i])), z = bl.findIndex((x) => x.includes(exs[j])); bl.splice(z, 0, ...bl.splice(a, 1)); exs.splice(0, exs.length, ...bl.flat()); }
  salvarFicha({ ...f, exercicios: exs });
}

// ---------- adicionar da biblioteca ----------
paginas.adicionar = (p) => {
  const t = ui.rasc.addTexto ?? '', g = ui.rasc.addGrupo ?? '', lista = buscar(t, { grupo: g || undefined, proprios: E.exerciciosProprios }), f = fichaEmEdicao(), ja = new Set(f.exercicios.map((e) => norm(e.nome))), marcados = p.marcados ?? [], n = ui.tudo.add ?? 40;
  return telaDe('adicionar', { estreita: true }, cab(p.troca ? 'Trocar exercício' : 'Adicionar exercícios', { sub: `Treino ${f.letra}` }),
    h('div.busca', { key: 'busca' }, icone('busca'), h('input.entrada', { type: 'search', 'data-i': 'rasc.addTexto', value: t, placeholder: 'Buscar exercício', 'aria-label': 'Buscar exercício', enterkeyhint: 'search', autocomplete: 'off' })),
    chips('addGrupo', [['', 'Todos'], ...CHAVES_GRUPOS.map((k) => [k, GRUPOS[k]])], g, 'Músculo'),
    lista.length ? h('ul.lista', { key: 'l' }, lista.slice(0, n).map((e) => linha(miniatura(e.nome, e.tipo, e.grupo), e.nome, `${GRUPOS[e.grupo]} · ${EQUIPAMENTOS[e.equipamento] ?? NOME_TIPO[e.tipo]}${ja.has(norm(e.nome)) ? ' · já na ficha' : ''}`, 'marcar', e.id, { fim: h('span.marca-bola', { class: marcados.includes(e.id) ? 'marcada' : '' }, marcados.includes(e.id) && icone('certo')) }))) : vazio('busca', 'Nada com esse nome', 'Você pode criar um exercício seu com esse nome.'),
    lista.length > n && b('botao.botao--largo', 'verMais', 'add', { key: 'mais' }, `Mostrar mais ${Math.min(40, lista.length - n)}`),
    t.trim() && !lista.some((e) => norm(e.nome) === norm(t)) && b('botao.botao--largo', 'criarProprioDe', t.trim(), { key: 'novo' }, icone('mais'), `Criar “${t.trim()}”`),
    marcados.length > 0 && h('div.rodape-fixo', { key: 'pe' }, b('botao.botao--lima.botao--gigante', 'adicionarMarcados', null, {}, p.troca ? 'Usar este' : `Adicionar ${pl(marcados.length, 'exercício', 'exercícios')}`)));
};

// ---------- editor de exercício ----------
/** "0:45", "1h05" ou só segundos. */
function lerTempo(t, zero) {
  const s = String(t ?? '').trim();
  if (/^\d{1,5}\s*s?$/.test(s)) return Number.parseInt(s, 10) || (zero ? 0 : null);
  return zero && /^0+:00$/.test(s) ? 0 : lerDuracao(s);
}
const contador = (i, rotulo, valor, op = {}) => h('div.campo', { key: i }, h('label', { for: 'c-' + i.replace(/\W/g, '-') }, rotulo), h('div.passador.passador--campo', {},
  b('passo', 'contar', `${i}:-1`, { 'aria-label': `Diminuir ${rotulo.toLowerCase()}` }, icone('menos')), h('input.passo-valor', { id: 'c-' + i.replace(/\W/g, '-'), 'data-i': i, value: valor ?? '', autocomplete: 'off', enterkeyhint: 'done', inputmode: op.modo ?? 'numeric', placeholder: op.vazio ?? '–' }), b('passo', 'contar', `${i}:1`, { 'aria-label': `Aumentar ${rotulo.toLowerCase()}` }, icone('mais'))), op.dica && h('small', {}, op.dica));
paginas.exercicioFicha = (p) => {
  const d = p.d, tempo = porTempo(d.tipo), exs = fichaEmEdicao().exercicios, i = exs.findIndex((e) => e.id === p.id), par = p.id ? exs[i + 1] ?? exs[i - 1] : exs.at(-1), proximo = p.id && exs[i + 1];
  const g = (c, rot) => h('fieldset.campo', { key: c }, h('legend.rotulo', {}, rot), chips('exMusculo' + (c === 'primarios' ? 'P' : 'S'), CHAVES_GRUPOS.map((k) => [k, GRUPOS[k]]), d[c], rot, true));
  return telaDe('ex-' + (p.id ?? 'novo'), { estreita: true }, cab(p.id ? d.nome || 'Exercício' : 'Novo exercício', { sub: d.primarios.length ? frase(nomesGrupos(d.primarios)) : null }),
    p.eraProvisorio && nota('Diga o nome do primeiro. Depois adicione o outro e ligue “Combinar”.', { cls: 'nota--lima' }),
    campo('ex.nome', 'Nome', d.nome, { maxlength: 120, erro: p.erroNome, placeholder: 'Nome do exercício' }),
    p.eraProvisorio && b('botao.botao--largo', 'trocarNaFicha', p.id, { key: 'bib' }, icone('livro'), 'Escolher da biblioteca'),
    escolha('ex.tipo', 'Como você registra', d.tipo, Object.entries(NOME_TIPO)),
    h('div.grade', { key: 'nums' }, d.tipo !== 'cardio' && contador('ex.series', 'Séries', d.series), contador('ex.descanso', 'Descanso (s)', d.descanso),
      tempo ? contador('ex.tempo', 'Tempo', d.tempo, { modo: 'text', dica: 'minutos:segundos' }) : [contador('ex.repsMin', 'Reps de', d.repsMin, { vazio: 'opcional' }), contador('ex.reps', d.repsMin ? 'Reps até' : 'Repetições', d.reps)],
      d.tipo !== 'cardio' && contador('ex.carga', d.tipo === 'corpo' || d.tipo === 'tempo' ? 'Carga extra (kg)' : 'Carga (kg)', d.carga, { modo: 'decimal' }), !tempo && contador('ex.alvoRir', 'Reserva (RIR)', d.alvoRir, { dica: 'Repetições que sobram' })),
    g('primarios', 'Músculo principal'), g('secundarios', 'Músculos secundários'),
    d.tipo !== 'cardio' && escolha('ex.equipamento', 'Equipamento', d.equipamento ?? '', [['', 'Não informar'], ...Object.entries(EQUIPAMENTOS)]),
    campo('ex.ajuste', 'Ajuste da máquina', d.ajuste, { maxlength: 200, placeholder: 'Banco no 4' }), campo('ex.obs', 'Observações', d.obs, { tipo: 'texto', maxlength: 500, placeholder: 'Pegada, ritmo, cuidado…' }),
    par && h('div.lista', { key: 'comb' }, chave('ex.combina', proximo || !p.id ? (p.id ? 'Combinar com o próximo' : 'Combinar com o anterior') : 'Combinar com o anterior', d.combina, `Sem descanso entre este e ${par.nome}`)),
    erroTxt(p.erro), b('botao.botao--lima.botao--largo', 'salvarExercicio', null, { key: 'ok' }, p.id ? 'Salvar' : `Adicionar ao treino ${fichaEmEdicao().letra}`), p.id && b('botao.botao--perigo.botao--largo', 'removerExercicio', p.id, { key: 'del' }, icone('lixo'), 'Remover da ficha'));
};
const formDe = (e, combina, eraProvisorio) => {
  const m = musculos(e);
  return { nome: eraProvisorio ? '' : e.nome, tipo: e.tipo, series: String(e.series), reps: porTempo(e.tipo) ? '12' : String(e.reps), repsMin: e.repsMin ? String(e.repsMin) : '', tempo: porTempo(e.tipo) ? fmtMostrador(e.reps) : '0:45', ajuste: e.ajuste ?? '', carga: e.carga === null ? '' : fmtCarga(e.carga), descanso: String(e.descanso),
    combina, primarios: m.primarios, secundarios: m.secundarios, obs: e.obs ?? '', equipamento: e.equipamento ?? itemDe(e)?.equipamento ?? '', alvoRir: e.alvoRir ?? '' };
};
function salvarExercicio() {
  const p = topo(), d = p.d, f = fichaEmEdicao();
  p.erro = p.erroNome = undefined;
  if (!d.nome.trim()) { p.erroNome = 'Dê um nome ao exercício.'; return; }
  const tempo = porTempo(d.tipo), segundos = tempo && lerTempo(d.tempo), descanso = lerTempo(d.descanso, true), rir = String(d.alvoRir).trim();
  if (tempo && !segundos) { p.erro = 'Escreva o tempo assim: 0:45 ou 20:00.'; return; }
  if (rir && !(/^\d+$/.test(rir) && Number(rir) <= 10)) { p.erro = 'Reserva: use um número de 0 a 10 ou deixe em branco.'; return; }
  let exs = [...f.exercicios], i = exs.findIndex((e) => e.id === p.id);
  const elos = elosDe(exs), velho = exs[i];
  // Músculos iguais aos deduzidos não são gravados: assim continuam seguindo a biblioteca.
  const deduz = musculos({ nome: d.nome, dbId: velho && norm(velho.nome) === norm(d.nome) ? velho.dbId : null, tipo: d.tipo, primarios: [], secundarios: [] }), igual = (a, z) => a.length === z.length && a.every((x) => z.includes(x)), mesmos = igual(d.primarios, deduz.primarios) && igual(d.secundarios, deduz.secundarios);
  const novo = { ...velho, nome: d.nome, tipo: d.tipo, series: d.tipo === 'cardio' ? 1 : d.series, reps: tempo ? segundos : /^\s*\d+\s*$/.test(d.reps) ? Number(d.reps) : d.reps, repsMin: tempo ? null : d.repsMin || null, carga: d.tipo === 'cardio' ? null : d.carga, descanso: descanso ?? d.descanso, ajuste: d.ajuste ?? '',
    primarios: mesmos ? [] : d.primarios, secundarios: mesmos ? [] : d.secundarios, obs: d.obs, equipamento: d.equipamento || null, alvoRir: rir && !tempo ? Number(rir) : null, ...(velho && norm(velho.nome) !== norm(d.nome) && { dbId: null }) };
  if (i >= 0) exs[i] = novo; else { i = exs.push(novo) - 1; elos.push(false); }
  if (i < exs.length - 1) elos[i] = d.combina; else if (i > 0) elos[i - 1] = d.combina;
  exs = comElos(exs, elos);
  try { salvarFicha({ ...f, exercicios: exs }); } catch (e) { p.erro = e.message; return; }
  voltar();
}
const novoId = () => 'e' + agora().toString(36) + Math.random().toString(36).slice(2, 8);
/** Item da biblioteca pronto para a ficha, com a última carga conhecida ficando por conta do histórico. */
function itemParaFicha(it, base) {
  const tempo = porTempo(it.tipo), mantem = base && porTempo(base.tipo) === tempo;
  return { id: novoId(), nome: it.nome, tipo: it.tipo, equipamento: it.equipamento ?? null, dbId: it.id, primarios: it.proprio ? it.primarios : [], secundarios: it.proprio ? it.secundarios : [], obs: '', series: it.tipo === 'cardio' ? 1 : base?.series ?? 3,
    reps: mantem ? base.reps : it.tipo === 'cardio' ? 1200 : tempo ? 45 : 12, repsMin: mantem ? base.repsMin : tempo ? null : 8, carga: null, descanso: base?.descanso ?? E.ajustes.descansoPadrao, grupo: base?.grupo ?? null, ajuste: '' };
}
export function abrirEditorFicha(id) {
  const f = fichaDe(id), a = E.ativa, prov = a?.fichaId === id && a.exercicios.find((e) => provisorio(e) && !feitasDe(a, e.id).length);
  if (prov && ui.definindo?.exId !== prov.id) ui.definindo = { fichaId: id, exId: prov.id, idsAntes: [...new Set([...f.exercicios, ...a.exercicios].map((e) => e.id))] };
  if (editor()?.id === id) { while (topo().tipo !== 'ficha') voltar(); ui.folha = null; return; }
  if (ui.aba !== 'treinos' || editor()) acoes.aba('treinos');
  ui.sessaoAberta = false;
  abrirPag('ficha', { id });
}
Object.assign(acoes, {
  treinosVer: (v) => { ui.treinosVer = v; },
  editarFicha: (v) => { ui.folha = null; abrirEditorFicha(v); },
  novaFicha: () => { acoes.aba('treinos'); abrirPag('ficha', { id: 'f' + novoId(), nova: true, letra: letraLivre() }); },
  duplicarFicha: (v) => { const f = loja.duplicarFicha(v); ui.folha = null; avisar(`Treino ${f.letra} criado como cópia`); },
  verModelo: (v) => abrirFolha('modelo', { id: v }),
  criarModelo: (v) => { const l = loja.criarPorModelo(v); ui.folha = null; ui.treinosVer = 'fichas'; avisar(`${pl(l.length, 'ficha criada', 'fichas criadas')}`, { fichasNovas: l.map((f) => f.id) }); },
  confirmarFicha: () => { guardar.ficha(); salvarFicha({ ...fichaEmEdicao(), confirmar: false }); avisar('Ficha confirmada'); },
  salvarFichaBotao: () => { guardar.ficha(); const f = fichaEmEdicao(); salvarFicha({ ...f, confirmar: false }); voltar(); avisar(`Treino ${f.letra} salvo`); },
  moverFicha: (v) => { const [i, d] = v.split(':').map(Number), ids = E.fichas.map((f) => f.id); if (!ids[i + d]) return; [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; loja.reordenarFichas(ids); },
  dia: (v) => { const f = fichaEmEdicao(), d = Number(v); salvarFicha({ ...f, dias: f.dias.includes(d) ? f.dias.filter((x) => x !== d) : [...f.dias, d] }); },
  excluirFicha: (v) => {
    const f = fichaDe(v), volta = recorte('ficha', v), ordem = E.fichas.map((x) => x.id);
    if (editor()?.id === v) { delete editor().nome; ui.pag = []; }
    ui.folha = null;
    loja.excluirFicha(v);
    avisar(`Treino ${f.letra} excluído`, { backup: volta, ordem });
  },
  folhaExercicio: (v) => { guardar.ficha(); abrirFolha('exercicioFicha', { id: v }); },
  moverExercicio: (v) => { const [i, d] = v.split(':').map(Number), exs = fichaEmEdicao().exercicios, bl = blocos(exs), k = bl.findIndex((x) => x.includes(exs[i])); const mesmo = exs[i].grupo && exs[i].grupo === exs[i + d]?.grupo; moverPara(i, mesmo ? i + d : exs.indexOf(bl[k + d]?.[0])); ui.folha = null; },
  elo: (v) => { const f = fichaEmEdicao(), i = f.exercicios.findIndex((e) => e.id === v), elos = elosDe(f.exercicios); elos[i] = !elos[i]; salvarFicha({ ...f, exercicios: comElos(f.exercicios, elos) }); ui.folha = null; },
  adicionar: () => { ui.rasc.addTexto = ''; ui.rasc.addGrupo = ''; delete ui.tudo.add; abrirPag('adicionar', { marcados: [] }); },
  trocarNaFicha: (v) => { ui.rasc.addTexto = ''; ui.rasc.addGrupo = musculos(fichaEmEdicao().exercicios.find((e) => e.id === v)).primarios[0] ?? ''; if (topo().tipo === 'exercicioFicha') voltar(); abrirPag('adicionar', { marcados: [], troca: v }); },
  addGrupo: (v) => { ui.rasc.addGrupo = v ?? ''; delete ui.tudo.add; },
  marcar: (v) => { const p = topo(), m = p.marcados ?? []; p.marcados = p.troca ? [v] : m.includes(v) ? m.filter((x) => x !== v) : [...m, v]; },
  adicionarMarcados: () => {
    const p = topo(), f = fichaEmEdicao(), itens = p.marcados.map((id) => acharPorId(id, E.exerciciosProprios)).filter(Boolean);
    let exs;
    if (p.troca) exs = f.exercicios.map((e) => (e.id === p.troca ? { ...itemParaFicha(itens[0], provisorio(e) ? { ...e, repsMin: 8 } : e), ...(provisorio(e) && { id: e.id }) } : e)); else exs = [...f.exercicios, ...itens.map((x) => itemParaFicha(x))];
    salvarFicha({ ...f, exercicios: exs });
    voltar();
    avisar(p.troca ? 'Exercício trocado' : `${pl(itens.length, 'exercício adicionado', 'exercícios adicionados')}`, { ficha: f });
  },
  editarExercicio: (v) => {
    guardar.ficha();
    const f = fichaEmEdicao(), i = f.exercicios.findIndex((e) => e.id === v), e = f.exercicios[i], elos = elosDe(f.exercicios), prov = provisorio(e);
    abrirPag('exercicioFicha', { id: v, eraProvisorio: prov, d: formDe(e, i < f.exercicios.length - 1 ? elos[i] : !!elos[i - 1], prov) });
  },
  exMusculoP: (v) => alternar('primarios', 'secundarios', v), exMusculoS: (v) => alternar('secundarios', 'primarios', v),
  salvarExercicio,
  removerExercicio: (v) => {
    const f = fichaEmEdicao(), i = f.exercicios.findIndex((e) => e.id === v), e = f.exercicios[i], elos = elosDe(f.exercicios);
    if (i > 0 && !elos[i]) elos[i - 1] = false; // tirar uma ponta solta o elo dela
    elos.splice(i, 1);
    salvarFicha({ ...f, exercicios: comElos(f.exercicios.filter((x) => x !== e), elos) });
    ui.folha = null;
    if (topo()?.tipo === 'exercicioFicha') voltar();
    avisar(`${e.nome} removido`, { ficha: f });
  },
  contar: (v) => {
    const k = v.lastIndexOf(':'), c = v.slice(3, k), dir = Number(v.slice(k + 1)), d = topo().d, n = normalizarNumero(d[c]);
    if (c === 'tempo') d.tempo = fmtMostrador(passar('reps', lerTempo(d.tempo) ?? 0, dir, d.tipo));
    else if (c === 'repsMin') { const x = n === null ? (dir > 0 ? 8 : 0) : n + dir; d.repsMin = x < 1 ? '' : String(Math.min(x, 999)); } else if (c === 'alvoRir') { const x = n === null ? (dir > 0 ? 2 : -1) : n + dir; d.alvoRir = x < 0 ? '' : String(Math.min(x, 10)); } else if (c === 'carga') {
      const x = n === null ? (dir > 0 ? (d.tipo === 'tempo' ? 1 : passar('carga', null, 1, d.tipo)) : null) : arred(n + dir * (E.ajustes.passoPorTipo[d.tipo] ?? 1));
      d.carga = x === null || x < 0 || (x === 0 && !zeroVale(d.tipo)) ? '' : fmtCarga(Math.min(x, 2000));
    } else { const [passo, min, max] = { series: [1, 1, 50], reps: [1, 1, 999], descanso: [15, 0, 3600] }[c]; d[c] = String(limitar((n ?? (Number.parseInt(d[c], 10) || min)) + dir * passo, min, max)); }
  },
});
function alternar(c, outro, v) { const d = topo().d; d[c] = d[c].includes(v) ? d[c].filter((x) => x !== v) : [...d[c], v]; d[outro] = d[outro].filter((x) => x !== v); }
let timerNome = null;
campos.ficha = {
  input: (c, v) => { if (c !== 'nome') return; const ed = editor(); ed.nome = v; clearTimeout(timerNome); if (v.trim()) timerNome = setTimeout(() => { if (editor()?.nome === v) { const f = fichaEmEdicao(); if (f.nome !== v.trim()) salvarFicha({ ...f, nome: v }); pedir(); } }, 700); },
  change: (c, v) => { clearTimeout(timerNome); if (c === 'nome') guardar.ficha(); else { guardar.ficha(); salvarFicha({ ...fichaEmEdicao(), letra: v }); } },
};
campos.ex = {
  input: (c, v) => { const p = topo(); if (c === 'combina' || c === 'tipo') return; p.d[c] = v; if (c === 'nome') p.erroNome = undefined; },
  change: (c, v) => { const d = topo().d; if (c === 'combina') d.combina = v; if (c === 'tipo') { if (v !== d.tipo && porTempo(v)) d.tempo = v === 'cardio' ? '20:00' : '0:45'; d.tipo = v; } },
};

import { h, icone, b, grafico } from '../motor.js';
import { fmtCarga, normalizarNumero, CAMPOS_MEDIDA, recordes } from '../dados.js';
import { progressoObjetivo } from '../analise.js';
import * as fotos from '../fotos.js';
import { E, ui, loja, acoes, folhas, paginas, campos, agora, arred, pl, fmtDia, fmtQuando, dataLocal, deDataLocal, abrirFolha, abrirPag, voltar, avisar, recorte, topo, pedir, exerciciosTreinados, norm } from '../estado.js';
import { cab, cartaTopo, elo, folha, campo, escolha, erroTxt, nota, vazio, segmentado, telaDe, confirmar, selo, trilho, linhaValor, linha } from './comum.js';

// ---------- fotos: a lista fica na memória; o arquivo, só no aparelho ----------
let lista = null, erroFotos = null, lendo = false;
const urls = new Map();
export async function lerFotos() {
  if (lendo) return;
  lendo = true;
  try { lista = await fotos.listar(); erroFotos = null; for (const f of lista) if (!urls.has(f.id)) urls.set(f.id, await fotos.url(f.id)); } catch (e) { lista ??= []; erroFotos = e.message; }
  lendo = false;
  pedir();
}
export const esquecerFotos = () => { lista = null; };
export const quantasFotos = () => lista?.length ?? 0;
export const garantirFotos = () => { if (lista === null) void lerFotos(); };

const PER = [['trim', '3 meses'], ['ano', '1 ano'], ['tudo', 'Tudo']], DIAS_PER = { trim: 92, ano: 366, tudo: Infinity };
const valorDe = (m, c) => (c === 'peso' ? m.peso : m.medidas[c]);
const unDe = (c) => (c === 'peso' ? 'kg' : 'cm');
const nomeDe = (c) => (c === 'peso' ? 'Peso' : CAMPOS_MEDIDA[c]);
paginas.corpo = () => {
  garantirFotos();
  const ms = E.medidas, com = ['peso', ...Object.keys(CAMPOS_MEDIDA)].filter((c) => ms.some((m) => valorDe(m, c) !== null)), c = com.includes(ui.corpoCampo) ? ui.corpoCampo : com[0], os = E.objetivos;
  return telaDe('corpo', {}, cab('Peso e medidas', { ic: 'mais', a: 'medidaNova', rot: 'Nova medida' }),
    com.length ? [graficoCorpo(ms, com, c), tabela(ms, com)] : vazio('corpo', 'Nenhuma medida ainda', 'Anote peso ou medidas de tempos em tempos para ver a tendência.', b('botao.botao--lima', 'medidaNova', null, {}, 'Anotar medida')),
    h('div.secao', { key: 's-fotos' }, h('h2', {}, 'Fotos'), lista?.length > 1 && elo('Comparar', 'abrirPag', 'comparar')), fotosGrade(), h('p.apoio', { key: 'priv' }, 'As fotos ficam só neste aparelho, sem local nem dados da câmera. Para levá-las a outro, use o backup com fotos.'),
    h('div.secao', { key: 's-obj' }, h('h2', {}, 'Objetivos'), elo('Novo', 'objetivoNovo', null, 'mais')), os.length ? os.map(objetivo) : vazio('alvo', 'Nenhum objetivo', 'Peso, medida, carga em um exercício ou treinos por semana: o progresso é calculado dos seus registros.'),
    ms.length > 0 && [h('div.secao', { key: 's-hist' }, h('h2', {}, 'Registros'), h('small', {}, String(ms.length))), h('ul.lista', { key: 'hist' }, ms.slice(0, ui.tudo.med ?? 6).map((m) => linha('peso', fmtQuando(m.em), resumoMedida(m), 'medidaEditar', m.id, { fim: linhaValor(m.peso !== null ? `${fmtCarga(m.peso)} kg` : '') }))), ms.length > (ui.tudo.med ?? 6) && b('botao.botao--largo', 'verMais', 'med', { key: 'mais' }, 'Mostrar mais')]);
};
const resumoMedida = (m) => { const l = Object.keys(CAMPOS_MEDIDA).filter((c) => m.medidas[c] !== null); return l.length ? l.slice(0, 2).map((c) => `${CAMPOS_MEDIDA[c]} ${fmtCarga(m.medidas[c])}`).join(' · ') + (l.length > 2 ? ` e mais ${l.length - 2}` : '') : m.nota || 'Só o peso'; };
function graficoCorpo(ms, com, c) {
  const desde = agora() - (DIAS_PER[ui.corpoPer] ?? 92) * 864e5, todos = ms.filter((m) => valorDe(m, c) !== null).sort((x, y) => x.em - y.em), l = todos.filter((m) => m.em >= desde), pts = l.length ? l : todos.slice(-1), u = valorDe(pts.at(-1), c), p = valorDe(pts[0], c), dif = arred(u - p, 1), un = unDe(c);
  return h('section.carta.larga', { key: 'graf' }, cartaTopo(nomeDe(c), fmtQuando(pts.at(-1).em)), h('div.valor-linha', {}, h('strong.valor-g', {}, fmtCarga(u), ' ', h('small', {}, un)), pts.length > 1 && selo(dif, `${dif > 0 ? '+' : '−'}${fmtCarga(Math.abs(dif))} ${un}`)),
    h('div.pilha', { key: 'op' }, com.length > 1 && escolha('ui.corpoCampo', 'Medida', c, com.map((k) => [k, nomeDe(k)])), segmentado('corpoPer', PER, ui.corpoPer, 'Período')),
    pts.length > 1 ? grafico({ tipo: 'linha', formato: 'n', descricao: `${nomeDe(c)}: de ${fmtCarga(p)} para ${fmtCarga(u)} ${un}`, pontos: pts.map((m) => { const d = new Date(m.em); return { valor: valorDe(m, c), rotulo: `${d.getDate()}/${d.getMonth() + 1}`, texto: `${fmtDia(m.em)}: ${fmtCarga(valorDe(m, c))} ${un}` }; }) }, `corpo-${c}-${ui.corpoPer}`) : h('p.apoio.graf-vazio', { key: 'um' }, 'Com mais um registro no período, a linha aparece.'));
}
function tabela(ms, com) {
  const l = com.filter((c) => c !== 'peso');
  return h('section.carta.estreita', { key: 'tab' }, cartaTopo('Medidas'), l.length ? h('table.tabela', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Medida'), h('th', { scope: 'col' }, 'Início'), h('th', { scope: 'col' }, 'Agora'))), h('tbody', {}, l.map((c) => { const v = ms.filter((m) => m.medidas[c] !== null); return h('tr', { key: c }, h('td', {}, CAMPOS_MEDIDA[c]), h('td', {}, `${fmtCarga(v.at(-1).medidas[c])} cm`), h('td', {}, `${fmtCarga(v[0].medidas[c])} cm`)); }))) : h('p.apoio', {}, 'Só o peso foi anotado. Toque em + para incluir cintura, braços e outras.'));
}
paginas.medida = (p) => {
  const d = p.d, c = (k, rot, un) => campo('medida.' + k, `${rot} (${un})`, d[k], { inputmode: 'decimal', placeholder: '–', erro: p.erros?.[k] });
  return telaDe('medida-' + (p.id ?? 'nova'), { estreita: true }, cab(p.id ? 'Editar medida' : 'Nova medida'), h('div.grade', { key: 'g0' }, campo('medida.data', 'Dia', d.data, { type: 'date', max: dataLocal(agora()), erro: p.erros?.data }), c('peso', 'Peso', 'kg')), h('p.apoio', { key: 'dica' }, 'Preencha só o que mediu. Meça sempre do mesmo jeito para comparar.'),
    h('div.grade', { key: 'g1' }, Object.entries(CAMPOS_MEDIDA).map(([k, rot]) => c(k, rot, 'cm'))), campo('medida.nota', 'Nota', d.nota, { tipo: 'texto', maxlength: 500, placeholder: 'Opcional' }), erroTxt(p.erro), b('botao.botao--lima.botao--largo', 'medidaSalvar', null, { key: 'ok' }, 'Salvar'), p.id && b('botao.botao--perigo.botao--largo', 'medidaExcluir', p.id, { key: 'del' }, icone('lixo'), 'Excluir registro'));
};
campos.medida = { input: (c, v) => { const p = topo(); p.d[c] = v; p.erro = undefined; if (p.erros) delete p.erros[c]; } };

function fotosGrade() {
  if (erroFotos) return nota(erroFotos, { ic: 'alerta', cls: 'nota--erro', key: 'f-erro' });
  return h('div.fotos', { key: 'fotos' }, h('label.foto.foto--nova.arquivo', { key: 'nova' }, icone('camera'), ui.rasc.lendoFoto ? 'Salvando…' : 'Adicionar', h('input', { type: 'file', accept: 'image/*', 'data-i': 'arquivo.foto', 'aria-label': 'Adicionar foto' })),
    (lista ?? []).map((f) => b('foto', 'fotoVer', f.id, { key: f.id, 'aria-label': `Foto de ${fmtDia(f.em)}, ${fotos.POSES[f.pose].toLowerCase()}` }, urls.get(f.id) && h('img', { src: urls.get(f.id), alt: '' }), h('span', {}, fmtDia(f.em)))));
}
/** Escolhida a foto, falta dizer o dia e a pose; o arquivo espera na memória. */
let aguardando = null;
export function novaFoto(arq) { if (!arq) return; aguardando = arq; abrirFolha('foto', { data: dataLocal(Math.min(arq.lastModified || agora(), agora())), pose: 'frente' }); }
folhas.foto = (f) => folha('Guardar foto', h('p.apoio', {}, 'Ela fica só neste aparelho.'), campo('folha.data', 'Dia da foto', f.data, { type: 'date', max: dataLocal(agora()) }), h('div.campo', {}, h('span.rotulo', {}, 'Pose'), segmentado('fotoPose', Object.entries(fotos.POSES), f.pose, 'Pose', true)), erroTxt(f.erro), b('botao.botao--lima.botao--largo', 'fotoSalvar', null, { disabled: !!f.salvando, 'aria-busy': f.salvando ? 'true' : null }, f.salvando ? 'Salvando…' : 'Guardar'));
folhas.fotoVer = (f) => { const x = lista?.find((y) => y.id === f.id); return x && folha(`${fotos.POSES[x.pose]}, ${fmtDia(x.em)}`, h('div.foto.foto--grande', {}, h('img', { src: urls.get(x.id), alt: `Foto de ${fmtDia(x.em)}` })), lista.length > 1 && b('botao.botao--largo', 'fotoComparar', x.id, {}, 'Comparar com outra'), b('botao.botao--perigo.botao--largo', 'folhaFotoExcluir', x.id, {}, icone('lixo'), 'Excluir foto')); };
folhas.fotoExcluir = (f) => confirmar('Excluir esta foto?', 'Ela será apagada deste aparelho. Não dá para desfazer.', 'Excluir foto', 'fotoExcluir', f.id, 'Manter');
paginas.comparar = () => {
  garantirFotos();
  const l = [...(lista ?? [])].reverse(), [a, z] = [l.find((f) => f.id === ui.compara[0]) ?? l[0], l.find((f) => f.id === ui.compara[1]) ?? l.at(-1)];
  if (l.length < 2) return telaDe('comparar', { estreita: true }, cab('Comparar fotos'), vazio('camera', 'Faltam fotos', 'Guarde pelo menos duas para comparar.'));
  const pesoEm = (em) => { const m = E.medidas.filter((x) => x.peso !== null && Math.abs(x.em - em) < 8 * 864e5).sort((x, y) => Math.abs(x.em - em) - Math.abs(y.em - em))[0]; return m ? `${fmtCarga(m.peso)} kg` : null; }, op = l.map((f) => [f.id, `${fmtDia(f.em)} · ${fotos.POSES[f.pose]}`]);
  return telaDe('comparar', { estreita: true }, cab('Comparar fotos', { sub: `${pl(Math.round(Math.abs(z.em - a.em) / 864e5), 'dia', 'dias')} entre elas` }), h('div.lado-a-lado', { key: 'l' }, [a, z].map((f, i) => h('div.pilha', { key: 'c' + i }, h('figure.foto', {}, urls.get(f.id) && h('img', { src: urls.get(f.id), alt: `Foto de ${fmtDia(f.em)}` }), h('figcaption', {}, fmtDia(f.em) + (pesoEm(f.em) ? ` · ${pesoEm(f.em)}` : ''))), escolha('compara.' + i, i ? 'Depois' : 'Antes', f.id, op)))));
};
campos.compara = { change: (c, v) => { const l = [...(lista ?? [])].reverse(), at = [ui.compara[0] ?? l[0]?.id, ui.compara[1] ?? l.at(-1)?.id]; at[Number(c)] = v; ui.compara = at; } };

// ---------- objetivos ----------
const TIPOS = { peso: 'Peso corporal', medida: 'Medida do corpo', carga: 'Carga em um exercício', frequencia: 'Treinos por semana', livre: 'Outro' }, UN = { peso: 'kg', medida: 'cm', carga: 'kg', frequencia: 'treinos', livre: '' };
const nomeObj = (o) => o.texto || (o.tipo === 'peso' ? `Chegar a ${fmtCarga(o.alvo)} kg` : o.tipo === 'medida' ? `${CAMPOS_MEDIDA[o.campo]} em ${fmtCarga(o.alvo)} cm` : o.tipo === 'carga' ? `${exObj(o)?.nome ?? 'Exercício'} com ${fmtCarga(o.alvo)} kg` : `${fmtCarga(o.alvo)} treinos por semana`);
const exObj = (o) => [...E.fichas.flatMap((f) => f.exercicios), ...exerciciosTreinados()].find((e) => e.id === o.exId);
function objetivo(o) {
  const p = progressoObjetivo(E, o, agora()), un = UN[o.tipo], v = (n) => `${fmtCarga(arred(n, 1))}${un && o.tipo !== 'frequencia' ? ` ${un}` : ''}`;
  return b('carta.objetivo', 'objetivoEditar', o.id, { key: o.id }, h('span.objetivo-topo', {}, h('strong', {}, nomeObj(o)), h('span.apoio', {}, o.concluido ? 'Concluído' : p.atingido ? 'Alcançado' : o.prazo ? `até ${fmtDia(o.prazo)}` : '')), p.fracao !== null && trilho(p.fracao),
    o.tipo !== 'livre' && h('span.extremos', {}, h('span', {}, o.inicial !== null ? v(o.inicial) : ''), h('span', {}, p.atual !== null ? `${v(p.atual)} agora` : 'Sem registro ainda'), h('span', {}, v(o.alvo))));
}
paginas.objetivo = (p) => {
  const d = p.d, exs = new Map(); for (const e of [...E.fichas.flatMap((f) => f.exercicios), ...exerciciosTreinados()]) if (!['tempo', 'cardio'].includes(e.tipo) && !exs.has(norm(e.nome))) exs.set(norm(e.nome), e);
  const op = [...exs.values()].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).map((e) => [e.id, e.nome]);
  return telaDe('objetivo', { estreita: true }, cab(p.id ? 'Editar objetivo' : 'Novo objetivo'), escolha('obj.tipo', 'O que você quer acompanhar', d.tipo, Object.entries(TIPOS)), d.tipo === 'medida' && escolha('obj.campo', 'Qual medida', d.campo, Object.entries(CAMPOS_MEDIDA)), d.tipo === 'carga' && (op.length ? escolha('obj.exId', 'Qual exercício', d.exId || op[0][0], op) : nota('Crie uma ficha com exercícios de carga primeiro.', { key: 'semex' })),
    campo('obj.texto', d.tipo === 'livre' ? 'Descreva o objetivo' : 'Nome (opcional)', d.texto, { maxlength: 120, placeholder: d.tipo === 'livre' ? 'Fazer 5 barras fixas' : 'Deixe em branco para usar o automático' }),
    d.tipo !== 'livre' && h('div.grade', { key: 'g' }, d.tipo !== 'frequencia' && campo('obj.inicial', `Partida (${UN[d.tipo]})`, d.inicial, { inputmode: 'decimal', placeholder: 'hoje' }), campo('obj.alvo', d.tipo === 'frequencia' ? 'Treinos por semana' : `Alvo (${UN[d.tipo]})`, d.alvo, { inputmode: 'decimal', placeholder: '–' })), campo('obj.prazo', 'Prazo (opcional)', d.prazo, { type: 'date' }),
    p.id && h('div.lista', { key: 'c' }, h('label.chave', {}, h('span', {}, 'Concluído'), h('input', { type: 'checkbox', role: 'switch', 'data-i': 'obj.concluido', checked: d.concluido }))), erroTxt(p.erro), b('botao.botao--lima.botao--largo', 'objetivoSalvar', null, { key: 'ok' }, 'Salvar'), p.id && b('botao.botao--perigo.botao--largo', 'objetivoExcluir', p.id, { key: 'del' }, icone('lixo'), 'Excluir objetivo'));
};
campos.obj = { input: (c, v) => { const p = topo(); if (c === 'concluido') return; p.d[c] = v; p.erro = undefined; }, change: (c, v) => { if (c === 'concluido') topo().d.concluido = v; } };
const partida = (d, exId) => { if (d.tipo === 'peso') return E.medidas.find((m) => m.peso !== null)?.peso ?? null; if (d.tipo === 'medida') return E.medidas.find((m) => m.medidas[d.campo] !== null)?.medidas[d.campo] ?? null; if (d.tipo === 'carga') return recordes(E).find((r) => r.exId === exId || norm(r.nome) === norm(exObj({ exId })?.nome))?.carga ?? null; return null; };
Object.assign(acoes, {
  medidaNova: () => abrirPag('medida', { d: { data: dataLocal(agora()), nota: '' } }, 'perfil'),
  medidaEditar: (v) => { const m = E.medidas.find((x) => x.id === v), t = (n) => (n === null ? '' : fmtCarga(n)); abrirPag('medida', { id: v, d: { data: dataLocal(m.em), peso: t(m.peso), nota: m.nota, ...Object.fromEntries(Object.keys(CAMPOS_MEDIDA).map((c) => [c, t(m.medidas[c])])) } }); },
  medidaSalvar: () => {
    const p = topo(), d = p.d, e = p.erros = {}, velha = p.id && E.medidas.find((m) => m.id === p.id), ler = (c, max) => { const t = String(d[c] ?? '').trim(); if (!t) return null; const n = normalizarNumero(t); if (!(n > 0 && n <= max)) e[c] = 'Confira este número.'; return n; };
    const em = velha && dataLocal(velha.em) === d.data ? velha.em : d.data === dataLocal(agora()) ? agora() : deDataLocal(d.data);
    if (!em) e.data = 'Diga o dia.'; else if (em > agora() + 6e4) e.data = 'Este dia ainda não chegou.';
    const peso = ler('peso', 400), medidas = Object.fromEntries(Object.keys(CAMPOS_MEDIDA).map((c) => [c, ler(c, 300)]));
    if (Object.keys(e).length) return;
    try { loja.salvarMedida({ ...(p.id && { id: p.id }), em, peso, medidas, nota: d.nota }); } catch (x) { p.erro = x.message; return; }
    voltar(); avisar('Medida salva');
  },
  medidaExcluir: (v) => { const volta = recorte('medida', v); voltar(); loja.excluirMedida(v); avisar('Registro excluído', { backup: volta }); },
  corpoPer: (v) => { ui.corpoPer = v; },
  fotoPose: (v) => { ui.folha.pose = v; },
  fotoSalvar: async () => {
    const f = ui.folha;
    if (!aguardando) { f.erro = 'Escolha a foto de novo.'; return; }
    f.salvando = true; pedir();
    try { await fotos.salvar(aguardando, { em: deDataLocal(f.data) ?? agora(), pose: f.pose }); aguardando = null; ui.folha = null; await lerFotos(); avisar('Foto guardada neste aparelho'); } catch (e) { f.salvando = false; f.erro = e.message; }
  },
  fotoVer: (v) => abrirFolha('fotoVer', { id: v }), folhaFotoExcluir: (v) => abrirFolha('fotoExcluir', { id: v }),
  fotoExcluir: async (v) => { ui.folha = null; try { await fotos.excluir(v); urls.delete(v); ui.compara = ui.compara.filter((x) => x !== v); await lerFotos(); avisar('Foto excluída'); } catch (e) { avisar(e.message); } },
  fotoComparar: (v) => { ui.compara = [v, lista.find((f) => f.id !== v)?.id]; const [a, z] = ui.compara.map((id) => lista.find((f) => f.id === id)); if (z && a.em > z.em) ui.compara.reverse(); abrirPag('comparar'); },
  objetivoNovo: () => abrirPag('objetivo', { d: { tipo: 'peso', campo: 'cintura', exId: '', texto: '', inicial: '', alvo: '', prazo: '', concluido: false } }, 'perfil'),
  objetivoEditar: (v) => { const o = E.objetivos.find((x) => x.id === v), t = (n) => (n === null ? '' : fmtCarga(n)); abrirPag('objetivo', { id: v, d: { tipo: o.tipo, campo: o.campo ?? 'cintura', exId: o.exId ?? '', texto: o.texto, inicial: t(o.inicial), alvo: t(o.alvo), prazo: o.prazo ? dataLocal(o.prazo) : '', concluido: o.concluido } }); },
  objetivoSalvar: () => {
    const p = topo(), d = p.d, num = (t) => (String(t ?? '').trim() ? normalizarNumero(t) : null), alvo = num(d.alvo), livre = d.tipo === 'livre';
    if (livre && !d.texto.trim()) { p.erro = 'Descreva o objetivo.'; return; }
    if (!livre && !(alvo > 0)) { p.erro = 'Diga o alvo em número.'; return; }
    if (String(d.inicial ?? '').trim() && num(d.inicial) === null) { p.erro = 'O ponto de partida precisa ser um número.'; return; }
    const exId = d.tipo === 'carga' ? d.exId || document.querySelector('[data-i="obj.exId"]')?.value : null;
    if (d.tipo === 'carga' && !exId) { p.erro = 'Escolha o exercício.'; return; }
    try { loja.salvarObjetivo({ ...(p.id && { id: p.id }), tipo: d.tipo, texto: d.texto.trim(), campo: d.tipo === 'medida' ? d.campo : null, exId, inicial: livre || d.tipo === 'frequencia' ? null : num(d.inicial) ?? partida(d, exId), alvo: livre ? null : alvo, prazo: d.prazo ? deDataLocal(d.prazo, '23:59') : null, concluido: d.concluido }); } catch (e) { p.erro = e.message; return; }
    voltar(); avisar('Objetivo salvo');
  },
  objetivoExcluir: (v) => { const volta = recorte('objetivo', v); voltar(); loja.excluirObjetivo(v); avisar('Objetivo excluído', { backup: volta }); },
});

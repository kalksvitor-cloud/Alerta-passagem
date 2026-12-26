import { h, icone, b, grafico, lugarFigura } from '../motor.js';
import { normalizarNumero, fmtCarga, fmtRitmo, fmtDuracao, fmtDistancia, lerDuracao, ritmo, recordesAtividade, evolucaoAtividade, resumoSemana } from '../dados.js';
import { lerArquivoBinario, TAMANHO_MAXIMO } from '../garmin.js';
import {
  E, ui, loja, acoes, folhas, paginas, campos, agora, pl, fmtMin, fmtMostrador, fmtDia, fmtQuando, fmtMil, dataLocal, horaLocal, deDataLocal, TIPOS_ATV, ATV, EXTRA, nomeAtv, kmDe, duracaoAtv, trocarAba, abrirPag, voltar, abrirFolha, travar, avisar, recorte, pedir, guardarUi, guardar, topo, tela, norm, DIAS, maiuscula,
} from '../estado.js';
import { cab, cartaTopo, cifra, linhaValor, linha, folha, campo, erroTxt, nota, vazio, segmentado, chips, telaDe, confirmar, progresso, selo } from './comum.js';
import { passador } from './sessao.js';

const FIGURA = { corrida: 'correr', esteira: 'esteira', caminhada: 'caminhada', bicicleta: 'bicicleta', trilha: 'trilha', escada: 'escada', natacao: 'natacao', eliptico: 'eliptico', outra: null };
const semRitmo = (t) => t === 'bicicleta' || t === 'escada' || t === 'outra' || t === 'eliptico';
/** Ritmo por km a pé, por 100 m na água e velocidade na bicicleta. */
export function passoDe(a) {
  const r = ritmo(a);
  if (!r) return null;
  if (a.tipo === 'natacao') return [fmtRitmo(Math.round(r / 10)), '/100 m'];
  if (a.tipo === 'bicicleta' || a.tipo === 'eliptico') return [fmtCarga(Math.round(36000 / r) / 10), 'km/h'];
  return [fmtRitmo(r), '/km'];
}
export const linhaAtv = (a) => linha(a.tipo, nomeAtv(a), [fmtQuando(a.inicio), fmtMostrador(a.duracao), a.fcMedia && `${a.fcMedia} bpm`, a.subida && a.tipo === 'trilha' && `${fmtMil(a.subida)} m de subida`].filter(Boolean).join(' · '), 'abrirAtv', a.id, { fim: linhaValor(a.distancia ? kmDe(a.distancia) : fmtMin(a.duracao), a.origem === 'garmin' ? 'Garmin' : a.distancia && passoDe(a)?.join(' ')) });

export function telaCardio() {
  const m = ui.modalidade, i = ATV[m] ?? ATV.corrida, curso = E.atividadeAtiva, r = resumoSemana(E, new Date(agora())), f = ui.rasc.atvFiltro ?? '', n = ui.tudo.atv ?? 10;
  const feitos = TIPOS_ATV.filter((t) => E.atividades.some((a) => a.tipo === t)), l = E.atividades.filter((a) => !f || a.tipo === f), aPe = E.atividades.filter((a) => a.inicio >= r.inicioSemana && a.distancia && !semRitmo(a.tipo) && a.tipo !== 'natacao'), km = aPe.reduce((t, a) => t + a.distancia, 0), rit = km ? aPe.reduce((t, a) => t + a.duracao, 0) / (km / 1000) : null;
  return telaDe('cardio', {}, h('header.topo', { key: 'topo' }, h('h1.titulo', {}, 'Cardio'), b('redondo.redondo--lima', 'atvNova', m, { 'aria-label': 'Anotar atividade já feita' }, icone('mais'))),
    curso ? b('carta.atalho', 'abrirAtividade', null, { key: 'curso' }, h('span.disco.disco--lima', {}, icone(curso.tipo)), h('span', {}, h('strong', {}, nomeAtv(curso)), h('small', {}, `${curso.pausas.at(-1)?.ate === null ? 'Pausada em' : 'Em andamento:'} ${fmtMostrador(duracaoAtv())}`)), icone('seta'))
      : [h('div.modalidades', { key: 'mods', role: 'group', 'aria-label': 'Modalidade' }, TIPOS_ATV.map((t) => b('modalidade', 'modalidade', t, { key: t, 'aria-pressed': String(t === m) }, icone(t), ATV[t].nome))),
        h('div.botoes', { key: 'agir' }, b('botao.botao--lima', 'atvInicio', m, {}, icone('tocar'), `Começar ${m === 'outra' ? 'atividade' : i.o}`))],
    E.atividades.length > 0 && h('div.grade.grade--3', { key: 'semana' }, cifra(null, fmtDistancia(r.distancia), null, 'km na semana'), cifra(null, fmtMin(r.duracao).replace(' min', ''), fmtMin(r.duracao).endsWith('min') ? 'min' : null, 'em movimento'), cifra(null, rit ? fmtRitmo(Math.round(rit)) : '–', null, 'min/km a pé')),
    E.atividades.length > 0 && evolucaoCartao(feitos),
    h('div.secao', { key: 'sec' }, h('h2', {}, 'Atividades'), b('elo', 'folha', 'importarAtv', {}, icone('enviar', 'icone--p'), 'Importar arquivo')),
    feitos.length > 1 && chips('atvFiltro', [['', 'Todas'], ...feitos.map((t) => [t, ATV[t].nome])], f, 'Tipo de atividade'),
    E.atividades.length ? h('ul.lista', { key: 'l' }, l.slice(0, n).map(linhaAtv)) : vazio('corrida', 'Nenhuma atividade ainda', 'Cronometre, anote uma que já fez ou importe do relógio.', b('botao', 'atvNova', m, {}, 'Anotar uma já feita')),
    l.length > n && b('botao.botao--largo', 'verMais', 'atv', { key: 'mais' }, 'Mostrar mais'));
}
function evolucaoCartao(feitos) {
  const t = feitos.includes(ui.esp) ? ui.esp : feitos[0], pts = evolucaoAtividade(E, t).slice(-30), temKm = pts.some((p) => p.distancia), bici = ['bicicleta', 'eliptico'].includes(t), nada = t === 'natacao', podeR = temKm && !['escada', 'outra'].includes(t);
  const med = ui.espMedida && ((ui.espMedida === 'ritmo' && podeR) || (ui.espMedida === 'distancia' && temKm) || ui.espMedida === 'duracao') ? ui.espMedida : temKm ? 'distancia' : 'duracao', rot = (em) => { const d = new Date(em); return `${d.getDate()}/${d.getMonth() + 1}`; };
  const nomeR = bici ? 'Velocidade' : 'Ritmo', val = (p) => (med === 'distancia' ? p.distancia : med === 'duracao' ? p.duracao : !p.ritmo ? null : bici ? Math.round(36000 / p.ritmo) / 10 : nada ? Math.round(p.ritmo / 10) : p.ritmo);
  const pontos = pts.map((p) => ({ valor: val(p) || null, rotulo: rot(p.em) })), rec = recordesAtividade(E, t), vivos = pontos.filter((p) => p.valor);
  return h('section.carta', { key: 'evo' }, cartaTopo(`Evolução: ${ATV[t].nome.toLowerCase()}`), feitos.length > 1 && chips('esp', feitos.map((k) => [k, ATV[k].nome]), t, 'Modalidade'),
    h('div.pilha', { key: 'seg' }, (temKm || podeR) && segmentado('espMedida', [temKm && ['distancia', 'Distância'], podeR && ['ritmo', nomeR], ['duracao', 'Duração']].filter(Boolean), med, 'Medida')),
    vivos.length > 1 ? grafico({ tipo: 'linha', altura: 170, formato: med === 'distancia' ? 'km' : med === 'duracao' ? 'duracao' : bici ? 'n' : 'ritmo', menor: med === 'ritmo' && !bici, descricao: `${med === 'ritmo' ? nomeR : med === 'distancia' ? 'Distância' : 'Duração'} das últimas ${vivos.length} atividades`, pontos }, `esp-${t}-${med}`) : h('p.apoio.graf-vazio', { key: 'pouco' }, 'Com mais uma atividade deste tipo, a linha aparece.'),
    med === 'ritmo' && !bici && vivos.length > 1 && h('p.apoio', { key: 'sobe' }, 'Quanto mais alto, mais rápido.'),
    (rec.maisLonge || rec.melhorRitmo) && h('ul.comparar', { key: 'rec' }, rec.maisLonge && h('li', { key: 'l' }, h('span', {}, 'Mais longa', h('small.apoio.bloco', {}, fmtQuando(rec.maisLonge.inicio))), h('strong', {}, kmDe(rec.maisLonge.distancia)), icone('trofeu')), rec.melhorRitmo && !['escada', 'outra'].includes(t) && h('li', { key: 'r' }, h('span', {}, bici ? 'Mais rápida' : 'Melhor ritmo', h('small.apoio.bloco', {}, fmtQuando(rec.melhorRitmo.inicio))), h('strong', {}, passoDe(rec.melhorRitmo).join(' ')), icone('trofeu'))));
}

// ---------- começar e cronometrar ----------
folhas.atvInicio = (f) => folha(ATV[f.id].nome, f.id === 'outra' && campo('folha.nome', 'Nome da atividade', f.nome, { maxlength: 120, placeholder: 'Futebol, remo, dança' }),
  h('div.campo', {}, h('span.rotulo', {}, 'Meta de tempo (opcional)'), chips('atvMeta', [['', 'Sem meta'], ['20', '20 min'], ['30', '30 min'], ['40', '40 min'], ['60', '1 h']], f.meta ?? '', 'Meta', true)),
  campo('folha.meta', 'Outra meta, em minutos', f.meta, { inputmode: 'numeric', placeholder: 'Ex.: 25' }), erroTxt(f.erro), b('botao.botao--lima.botao--gigante', 'comecarAtv', null, {}, 'Começar', icone('tocar')), b('botao.botao--largo', 'atvNova', f.id, {}, 'Já fiz, só anotar'));
export function telaAtividade(inert) {
  const at = E.atividadeAtiva, t = duracaoAtv(), pausada = at.pausas.at(-1)?.ate === null, i = ATV[at.tipo], m = fmtMostrador(t), falta = at.meta ? at.meta - t : null, fig = FIGURA[at.tipo];
  return h('main.sessao.sessao--cardio', { key: 'atividade', inert }, cab(nomeAtv(at), { sub: at.meta ? `Meta: ${fmtDuracao(at.meta)}` : 'Sem meta de tempo', volta: 'sairAtividade', voltaRot: 'Sair sem encerrar', ic: 'menu', a: 'folha', v: 'atvOpcoes', rot: 'Opções da atividade' }),
    h('div.palco', { key: 'palco' }, fig ? lugarFigura(fig, pausada ? 'pausada' : 'anda') : h('div.palco-nada', {}, icone(at.tipo, 'icone--gg'))),
    h('div.cronometro', { key: 'crono', role: 'timer', class: m.length >= 7 ? 'cronometro--longo' : '' }, m),
    h('p.cronometro-nota', { key: 'nota' }, pausada ? 'Pausado' : falta === null ? i.dica : falta > 0 ? `Faltam ${fmtMostrador(falta)} para a meta` : 'Meta cumprida'), at.meta && progresso(Math.min(1, t / at.meta), 'Meta de tempo'),
    h('div.botoes', { key: 'botoes' }, b('botao', 'pausarAtv', null, {}, icone(pausada ? 'tocar' : 'pausa'), pausada ? 'Voltar' : 'Pausar'), b('botao.botao--lima', 'terminarAtv', null, {}, 'Concluir', icone('certo'))));
}
export function telaAtividadeFim(inert) {
  const at = E.atividadeAtiva, d = ui.atv.d, i = ATV[at.tipo], x = EXTRA[i.extra];
  return h('main.tela.tela--estreita.tela--sem-barra', { key: 'atv-fim', inert }, cab(`Salvar ${i.o}`, { sub: nomeAtv(at), volta: 'voltarAtv', voltaRot: 'Voltar ao cronômetro' }), h('p.apoio', { key: 'dica' }, `${i.dica.replace(/\.$/, '')}. Só o tempo é obrigatório.`),
    h('div.carta', { key: 'v' }, h('div.cargas.cargas--soltas', {}, passador('duracao', d.duracao, 'atv', null, 'Tempo'), !i.semKm && passador('distancia', d.distancia ?? null, 'atv', null, 'Distância'))),
    h('div.grade', { key: 'ex' }, x && campo('atv.' + i.extra, x[1] ? `${x[0]} (${x[1]})` : x[0], d[i.extra], { inputmode: 'decimal', placeholder: 'opcional' }), campo('atv.fcMedia', 'FC média (bpm)', d.fcMedia, { inputmode: 'numeric', placeholder: 'opcional' })),
    campo('atv.nota', 'Como foi?', d.nota, { tipo: 'texto', maxlength: 1000, placeholder: 'Opcional' }), erroTxt(ui.atv.erro), b('botao.botao--lima.botao--gigante', 'salvarAtvFim', null, { key: 'ok' }, 'Salvar', icone('certo')), b('botao.botao--largo', 'voltarAtv', null, { key: 'volta' }, 'Voltar ao cronômetro'));
}
const NOME_REC = { maisLonge: 'Mais longa', melhorRitmo: 'Melhor ritmo' };
const cifrasAtv = (a) => {
  const p = passoDe(a), extra = EXTRA[ATV[a.tipo].extra], v = ATV[a.tipo].extra && a[ATV[a.tipo].extra];
  return h('div.grade', { key: 'cifras' }, a.distancia && cifra('distancia', fmtDistancia(a.distancia), 'km', 'Distância'), cifra('cronometro', fmtMostrador(a.duracao), null, 'Duração'), p && cifra('ritmo', p[0], p[1], a.tipo === 'bicicleta' || a.tipo === 'eliptico' ? 'Velocidade média' : 'Ritmo médio'), a.fcMedia && cifra('coracao', a.fcMedia, 'bpm', a.fcMax ? `FC média · máx. ${a.fcMax}` : 'FC média'),
    v ? cifra(a.tipo === 'trilha' ? 'trilha' : 'escada', fmtMil(v), extra[1], extra[0]) : a.subida ? cifra('trilha', fmtMil(a.subida), 'm', 'Subida acumulada') : null, a.calorias && cifra('fogo', fmtMil(a.calorias), 'kcal', 'Calorias (estimativa)'));
};
export function telaResumoAtv() {
  const r = ui.resumoAtv, a = E.atividades.find((x) => x.id === r.id), festa = agora() - r.em < 2500, valor = (x, n) => (x.tipo === 'maisLonge' ? kmDe(n) : passoDe({ tipo: a.tipo, distancia: 1000, duracao: n }).join(' '));
  return telaDe('resumo-atv', { estreita: true }, cab('Resumo', { volta: 'fecharResumo', voltaRot: 'Fechar' }), h('div.fim', { key: 'fim' }, lugarFigura('comemorar', festa ? 'anda' : 'parada'), r.recordes.length > 0 && h('div.festa-lugar', { key: 'festa', 'aria-hidden': 'true', festa: true }), h('h2.titulo', {}, `${maiuscula(ATV[a.tipo].o)} ${ATV[a.tipo].a === 'o' ? 'concluído' : 'concluída'}`), h('p', {}, `${nomeAtv(a)} · ${fmtDia(a.inicio)}`)),
    cifrasAtv(a), r.recordes.length > 0 && h('section', { key: 'recs' }, r.recordes.map((x) => h('div.recorde', { key: x.tipo }, h('span.disco', {}, icone('trofeu')), h('div', {}, h('strong', {}, NOME_REC[x.tipo]), h('small', {}, `Antes ${valor(x, x.anterior)}`)), h('span.valor', {}, valor(x, x.valor))))), anteriorCarta(a), b('botao.botao--lima.botao--largo', 'fecharResumo', null, { key: 'ok' }, 'Pronto'));
}
function anteriorCarta(a) {
  const z = E.atividades.find((x) => x.tipo === a.tipo && x.inicio < a.inicio && (a.tipo !== 'outra' || norm(x.nome) === norm(a.nome)));
  if (!z) return null;
  const dt = Math.round((a.duracao - z.duracao) / 60), dk = a.distancia && z.distancia ? Math.round((a.distancia - z.distancia) / 10) / 100 : null, s = (n) => (n > 0 ? '+' : '−');
  return h('section.carta', { key: 'ant' }, h('h2.carta-titulo', {}, `Comparado a ${fmtDia(z.inicio)}`), h('ul.comparar', {}, a.distancia && h('li', { key: 'k' }, h('span', {}, 'Distância'), h('strong', {}, kmDe(a.distancia)), dk !== null ? selo(dk, `${s(dk)}${fmtCarga(Math.abs(dk))} km`) : h('span')), h('li', { key: 't' }, h('span', {}, 'Duração'), h('strong', {}, fmtMostrador(a.duracao)), selo(dt, `${s(dt)}${Math.abs(dt)} min`)), passoDe(a) && passoDe(z) && h('li', { key: 'r' }, h('span', {}, 'Ritmo'), h('strong', {}, passoDe(a).join(' ')), h('small.apoio', {}, `antes ${passoDe(z)[0]}`))));
}
folhas.atvOpcoes = () => folha(nomeAtv(E.atividadeAtiva), h('p.apoio', {}, `${fmtMostrador(duracaoAtv())} no cronômetro.`), h('div.acoes', {}, b('botao.botao--lima.botao--largo', 'terminarAtv', null, {}, 'Concluir e salvar'), b('botao.botao--perigo.botao--largo', 'folha', 'atvDescartar', {}, icone('lixo'), 'Descartar atividade')));
folhas.atvDescartar = () => confirmar('Descartar esta atividade?', `O tempo de ${fmtMostrador(duracaoAtv())} será apagado.`, 'Descartar atividade', 'descartarAtv', null, 'Manter atividade');

// ---------- detalhe e formulário ----------
paginas.atividade = (p) => {
  const a = E.atividades.find((x) => x.id === p.id), d = new Date(a.inicio), rec = recordesAtividade(E, a.tipo), marcas = Object.keys(NOME_REC).filter((k) => rec[k]?.id === a.id && E.atividades.filter((x) => x.tipo === a.tipo && x.distancia).length > 1);
  return telaDe('atv-' + a.id, { estreita: true }, cab(nomeAtv(a), { sub: `${DIAS[d.getDay()]}, ${fmtDia(a.inicio)}, às ${horaLocal(a.inicio)}${a.origem === 'garmin' ? ' · Garmin' : ''}`, ic: 'editar', a: 'atvEditar', v: a.id, rot: 'Editar atividade' }), cifrasAtv(a),
    marcas.map((k) => h('div.recorde', { key: k }, h('span.disco', {}, icone('trofeu')), h('div', {}, h('strong', {}, k === 'maisLonge' ? 'Sua mais longa' : 'Seu melhor ritmo'), h('small', {}, `Entre ${ATV[a.tipo].nome.toLowerCase()} registradas`)), h('span.valor', {}, k === 'maisLonge' ? kmDe(a.distancia) : passoDe(a)[0]))), anteriorCarta(a), a.nota && h('section.carta', { key: 'nota' }, h('h2.carta-titulo', {}, 'Nota'), h('p', {}, a.nota)),
    b('botao.botao--largo', 'atvEditar', a.id, { key: 'ed' }, icone('editar'), 'Editar'), b('botao.botao--perigo.botao--largo', 'excluirAtv', a.id, { key: 'del' }, icone('lixo'), 'Excluir atividade'));
};
paginas.atvForm = (p) => {
  const d = p.d, i = ATV[d.tipo], x = EXTRA[i.extra], c = (k, rot, op) => campo('atv.' + k, rot, d[k], { ...op, erro: p.erros?.[k] });
  return telaDe('atv-form', { estreita: true }, cab(p.id ? 'Editar atividade' : 'Anotar atividade'), chips('atvTipo', TIPOS_ATV.map((t) => [t, ATV[t].nome]), d.tipo, 'Modalidade', true),
    c('nome', d.tipo === 'outra' ? 'Nome da atividade' : 'Nome (opcional)', { maxlength: 120, placeholder: i.nome }), h('div.grade', { key: 'g1' }, c('data', 'Dia', { type: 'date', max: dataLocal(agora()) }), c('hora', 'Começou às', { type: 'time' }), c('duracao', 'Duração', { placeholder: '31:12' }), !i.semKm && c('distancia', 'Distância (km)', { inputmode: 'decimal', placeholder: 'opcional' })),
    h('div.grade', { key: 'g2' }, x && c(i.extra, x[1] ? `${x[0]} (${x[1]})` : x[0], { inputmode: 'decimal', placeholder: 'opcional' }), c('fcMedia', 'FC média', { inputmode: 'numeric', placeholder: 'opcional' }), c('fcMax', 'FC máxima', { inputmode: 'numeric', placeholder: 'opcional' }), c('calorias', 'Calorias', { inputmode: 'numeric', placeholder: 'opcional' })),
    c('nota', 'Como foi?', { tipo: 'texto', maxlength: 1000, placeholder: 'Opcional' }), erroTxt(p.erro), b('botao.botao--lima.botao--largo', 'salvarAtvForm', null, { key: 'ok' }, 'Salvar'));
};
folhas.importarAtv = (f) => {
  const r = f.r;
  return folha('Importar arquivos', r ? h('div.pilha', { role: 'status', key: 'fim' }, r.novas > 0 && nota(`${pl(r.novas, 'atividade nova', 'atividades novas')}.`, { ic: 'certo', cls: 'nota--lima', key: 'n' }), r.repetidas > 0 && nota(r.repetidas === 1 ? '1 já estava aqui e não foi repetida.' : `${r.repetidas} já estavam aqui e não foram repetidas.`, { key: 'r' }), !r.novas && !r.repetidas && !r.erros.length && nota('Nenhuma atividade nos arquivos.', { key: 'z' }), r.erros.map((e, i) => nota(e, { ic: 'alerta', cls: 'nota--erro', key: 'e' + i })))
    : [h('p.apoio', {}, 'Aceita FIT, TCX, GPX e o ZIP que o Garmin Connect entrega.'), h('ol.passos-lista', {}, ['No computador, entre em connect.garmin.com e abra a atividade.', 'Na engrenagem, escolha Exportar arquivo (ou Exportar para TCX).', 'Mande o arquivo para o celular e escolha aqui. Pode ser mais de um.'].map((t) => h('li', {}, h('span', {}, t))))],
  h('label.botao.botao--lima.botao--largo.arquivo', { key: 'arq', 'aria-busy': f.lendo ? 'true' : null }, icone(f.lendo ? 'sincronizar' : 'enviar'), f.lendo ? 'Lendo…' : r ? 'Escolher mais' : 'Escolher arquivos', h('input', { type: 'file', multiple: true, accept: '.fit,.tcx,.gpx,.zip', 'data-i': 'arquivo.atividades', disabled: !!f.lendo, 'aria-label': 'Escolher arquivos FIT, TCX, GPX ou ZIP' })), r && b('botao.botao--largo', 'fecharFolha', null, {}, 'Pronto'));
};
export async function importarArquivos(arqs) {
  const f = ui.folha;
  if (!arqs.length || f?.tipo !== 'importarAtv') return;
  f.lendo = true; f.r = null; pedir();
  const lista = [], erros = [];
  for (const a of arqs) {
    try {
      if (a.size > TAMANHO_MAXIMO) throw new Error('grande demais: o limite é 25 MB.');
      const l = await lerArquivoBinario(await a.arrayBuffer(), a.name);
      lista.push(...l); for (const x of l.falhas ?? []) erros.push(`${a.name}: ${x}`);
    } catch (e) { erros.push(`${a.name}: ${e.message}`); }
  }
  let r = { novas: 0, repetidas: 0 };
  try { if (lista.length) r = loja.importarAtividades(lista); } catch (e) { erros.push(e.message); }
  f.lendo = false; f.r = { ...r, erros };
  pedir(); guardarUi();
}
const num = (t) => (t === '' || t === null || t === undefined ? null : t);
const extrasDe = (d, tipo) => { const c = ATV[tipo].extra; return { nota: d.nota ?? '', fcMedia: num(d.fcMedia), ...(c && { [c]: num(d[c]) }) }; };
Object.assign(acoes, {
  modalidade: (v) => { ui.modalidade = v; }, atvFiltro: (v) => { ui.rasc.atvFiltro = v ?? ''; delete ui.tudo.atv; }, esp: (v) => { ui.esp = v; }, espMedida: (v) => { ui.espMedida = v; },
  atvInicio: (v) => abrirFolha('atvInicio', { id: v, nome: '', meta: ui.metas[v] ?? '' }),
  atvMeta: (v) => { ui.folha.meta = v ?? ''; ui.folha.erro = undefined; },
  comecarAtv: () => {
    const f = ui.folha, t = String(f.meta ?? '').trim(), meta = t ? normalizarNumero(t) : null;
    if (f.id === 'outra' && !f.nome?.trim()) { f.erro = 'Dê um nome à atividade.'; return; }
    if (t && !(meta > 0 && meta <= 1440)) { f.erro = 'Meta: use minutos, de 1 a 1440, ou deixe em branco.'; return; }
    try { loja.comecarAtividade({ tipo: f.id, nome: f.id === 'outra' ? f.nome : undefined, meta: meta && Math.round(meta * 60) }); } catch (e) { f.erro = e.message; return; }
    ui.metas[f.id] = t;
    ui.atv = null;
    acoes.abrirAtividade();
  },
  abrirAtividade: () => { guardar.ficha(); trocarAba('cardio'); ui.atvAberta = true; ui.atv ??= { d: {} }; tela.tentar = true; travar(); },
  sairAtividade: () => trocarAba('cardio'),
  pausarAtv: () => { if (E.atividadeAtiva.pausas.at(-1)?.ate === null) loja.retomarAtividade(); else loja.pausarAtividade(); travar(400); },
  terminarAtv: () => {
    ui.folha = null;
    if (!ui.atv.fim) { // o relógio para aqui; voltar ao cronômetro retoma, se ele estava correndo
      const corria = E.atividadeAtiva.pausas.at(-1)?.ate !== null;
      loja.pausarAtividade();
      ui.atv = { ...ui.atv, fim: true, corria, d: { nota: '', ...ui.atv.d, duracao: Math.max(1, duracaoAtv()) } };
    }
    travar();
  },
  voltarAtv: () => { if (ui.atv.corria) loja.retomarAtividade(); ui.atv.fim = false; ui.atv.erro = undefined; travar(); },
  salvarAtvFim: () => {
    const t = E.atividadeAtiva.tipo, d = ui.atv.d;
    let r;
    try { r = loja.concluirAtividade({ ...extrasDe(d, t), duracao: d.duracao, distancia: ATV[t].semKm ? null : d.distancia ?? null }); } catch (e) { ui.atv.erro = e.message; return; }
    trocarAba('cardio');
    ui.resumoAtv = { id: r.atividade.id, recordes: r.recordes, em: agora() };
  },
  descartarAtv: () => { loja.descartarAtividade(); trocarAba('cardio'); avisar('Atividade descartada'); },
  atvNova: (v) => {
    const ini = agora() - 3600000, hoje = dataLocal(ini) === dataLocal(agora());
    abrirPag('atvForm', { d: { tipo: v ?? 'corrida', nome: '', data: dataLocal(agora()), hora: hoje ? horaLocal(ini) : '00:00', duracao: '', distancia: '', nota: '' } }, 'cardio');
  },
  atvTipo: (v) => { const p = topo(); p.d.tipo = v; p.erros = {}; },
  atvEditar: (v) => {
    const a = E.atividades.find((x) => x.id === v), t = (n) => (n === null || n === undefined ? '' : fmtCarga(n));
    abrirPag('atvForm', { id: v, d: { tipo: a.tipo, nome: a.nome === ATV[a.tipo].nome ? '' : a.nome, data: dataLocal(a.inicio), hora: horaLocal(a.inicio), duracao: fmtMostrador(a.duracao), distancia: a.distancia ? fmtCarga(a.distancia / 1000) : '', subida: t(a.subida), inclinacao: t(a.inclinacao), nivel: t(a.nivel), fcMedia: t(a.fcMedia), fcMax: t(a.fcMax), calorias: t(a.calorias), nota: a.nota } });
  },
  salvarAtvForm: () => {
    const p = topo(), d = p.d, duracao = lerDuracao(d.duracao), i = ATV[d.tipo], antigo = p.id && E.atividades.find((x) => x.id === p.id), e = p.erros = {};
    p.erro = undefined;
    let inicio = deDataLocal(d.data, d.hora);
    if (!inicio) e.data = 'Diga o dia e a hora.'; else if (inicio > agora()) e.data = 'Este horário ainda não chegou.';
    if (d.tipo === 'outra' && !d.nome.trim()) e.nome = 'Dê um nome à atividade.';
    if (!duracao) e.duracao = 'Escreva assim: 31:12 ou 1h05.';
    const km = i.semKm || !String(d.distancia).trim() ? null : normalizarNumero(d.distancia);
    if (!i.semKm && String(d.distancia).trim() && !(km > 0)) e.distancia = 'Em km, como 5,2.';
    if (Object.keys(e).length) return;
    // Trocar só o minuto digitado: os segundos originais continuam, e reimportar do Garmin não duplica.
    if (antigo && Math.floor(antigo.inicio / 60000) === Math.floor(inicio / 60000)) inicio = antigo.inicio;
    try {
      loja.salvarAtividade({ ...(p.id && { id: p.id }), tipo: d.tipo, nome: d.nome.trim(), inicio, duracao: antigo && fmtMostrador(antigo.duracao) === d.duracao ? antigo.duracao : duracao, distancia: km && Math.round(km * 1000), subida: null, inclinacao: null, nivel: null, fcMax: num(d.fcMax), calorias: num(d.calorias), ...extrasDe(d, d.tipo), ...(i.extra !== 'subida' && num(d.subida) && { subida: d.subida }) });
    } catch (x) { p.erro = x.message; return; }
    voltar();
    avisar(p.id ? 'Atividade salva' : 'Atividade anotada');
  },
  abrirAtv: (v) => { ui.folha = null; ui.resumoAtv = null; abrirPag('atividade', { id: v }, 'cardio'); },
  excluirAtv: (v) => { const volta = recorte('atividade', v); if (topo()?.tipo === 'atividade') voltar(); loja.excluirAtividade(v); avisar('Atividade excluída', { backup: volta }); },
});
campos.atv = { input: (c, v) => { const p = topo(); if (p?.tipo === 'atvForm' && !ui.atvAberta) { p.d[c] = v; if (p.erros) delete p.erros[c]; } else if (ui.atv) ui.atv.d[c] = v; } };

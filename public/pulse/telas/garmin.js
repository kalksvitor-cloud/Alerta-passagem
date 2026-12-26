// Página do Garmin: só mostra o que o relógio mandou. Campo null = o cartão não aparece.
import { h, icone, b, grafico, anelDe, sonoEmFases } from '../motor.js';
import { fmtCarga, fmtDistancia, fmtRitmo, NOME_ATIVIDADE } from '../dados.js';
import { explicar } from '../garmin-auto.js';
import { ARTIFACT, G, garmin, nuvem, ui, acoes, folhas, paginas, agora, pl, fmtMil, fmtMin, fmtMostrador, fmtDia, fmtQuando, horaLocal, deDataLocal, dois, abrirFolha, avisar, pedir, abrirPag, DIAS, maiuscula } from '../estado.js';
import { cab, secao, cartaTopo, cifra, linha, linhaValor, folha, nota, vazio, segmentado, telaDe } from './comum.js';

const diaMs = (d) => deDataLocal(d.dia);
/** O dia mais recente que tem este dado, com a data por escrito. */
export function diaRecente(campo) {
  const d = G.dias.filter((x) => x[campo] !== null && x[campo] !== undefined && diaMs(x) <= agora() + 864e5).sort((x, y) => (x.dia < y.dia ? 1 : -1))[0];
  return d ? { ...d, quando: fmtQuando(diaMs(d)) } : null;
}
const HRV = { BALANCED: 'Equilibrada', UNBALANCED: 'Desequilibrada', LOW: 'Baixa', POOR: 'Ruim' };
const CATEGORIAS = { BENCH_PRESS: 'Supino', CALF_RAISE: 'Panturrilha', CARDIO: 'Cardio', CARRY: 'Caminhada com carga', CHOP: 'Rotação', CORE: 'Core', CRUNCH: 'Abdominal', CURL: 'Rosca', DEADLIFT: 'Levantamento terra', FLYE: 'Crucifixo', HIP_RAISE: 'Elevação de quadril', HIP_STABILITY: 'Estabilidade de quadril', HIP_SWING: 'Balanço de quadril', HYPEREXTENSION: 'Extensão lombar', LATERAL_RAISE: 'Elevação lateral', LEG_CURL: 'Flexão de pernas', LEG_RAISE: 'Elevação de pernas', LUNGE: 'Avanço', OLYMPIC_LIFT: 'Levantamento olímpico', PLANK: 'Prancha', PLYO: 'Pliometria', PULL_UP: 'Puxada ou barra fixa', PUSH_UP: 'Flexão', ROW: 'Remada', SHOULDER_PRESS: 'Desenvolvimento', SHOULDER_STABILITY: 'Estabilidade de ombro', SHRUG: 'Encolhimento', SIT_UP: 'Abdominal completo', SQUAT: 'Agachamento', TOTAL_BODY: 'Corpo inteiro', TRICEPS_EXTENSION: 'Tríceps', WARM_UP: 'Aquecimento', UNKNOWN: 'Exercício não identificado' };
const nomeCat = (c) => CATEGORIAS[String(c ?? 'UNKNOWN').toUpperCase()] ?? maiuscula(String(c).replace(/_/g, ' ').toLowerCase());
export const nomeAtvGarmin = (a) => a.nome || (a.tipo === 'musculacao' ? 'Musculação' : NOME_ATIVIDADE[a.tipo]) || 'Atividade';
export const haQuanto = (ms) => { const m = Math.max(0, Math.round((agora() - ms) / 60000)); return m < 1 ? 'agora mesmo' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `em ${fmtDia(ms)}, ${horaLocal(ms)}`; };
export const garminApoio = () => (!G.ligado ? 'Passos, sono, HRV e atividades' : G.erro ? 'Precisa de atenção' : G.sucesso ? `Sincronizado ${haQuanto(G.sucesso)}` : 'Conectado');
const espera = () => Math.max(0, Math.ceil(((G.esperaAte ?? 0) - agora()) / 1000));

paginas.garmin = () => {
  const topoP = cab('Garmin', G.ligado ? { ic: 'info', a: 'abrirPag', v: 'garminChave', rot: 'Como funciona a chave' } : {});
  if (!G.ligado) return telaDe('garmin', { estreita: true }, topoP, boasVindas());
  const tem = G.dias.length > 0 || G.atividades.length > 0, per = ['hoje', '7', '30'].includes(ui.garPer) ? ui.garPer : 'hoje';
  return telaDe('garmin', {}, topoP, estadoCarta(), partesNota(),
    !tem ? ((G.buscando || G.pedindo) ? [h('div.osso', { key: 'o1' }), h('div.osso', { key: 'o2' })] : vazio('relogio', 'Nenhum dado chegou ainda', 'Depois que a chave estiver cadastrada e o relógio sincronizar com o celular, os dados aparecem aqui.', b('botao', 'abrirPag', 'garminChave', {}, 'Ver como cadastrar a chave')))
      : [G.dias.length > 0 && segmentado('garPer', [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias']], per, 'Período'), per === 'hoje' ? cartoesHoje() : cartoesPeriodo(Number(per)), atividades()],
    h('p.apoio.centro', { key: 'fonte' }, 'Dados lidos da sua conta Garmin pela API pessoal oficial. Calorias, VO2 e estresse são estimativas do relógio.'), h('div.centro', { key: 'off' }, b('elo.perigo-texto', 'folha', 'garminDesligar', {}, 'Parar de buscar neste aparelho')));
};
function boasVindas() {
  const semLogin = !ARTIFACT && !nuvem?.sessao();
  return [vazio('relogio', 'Seu relógio no PULSE', 'Passos, sono, HRV, frequência cardíaca e atividades, buscados sozinhos na sua conta Garmin.', semLogin ? b('botao.botao--lima', 'abrirPag', 'conta', {}, 'Entrar na conta') : b('botao.botao--lima', 'garminLigar', null, { 'aria-busy': G.buscando ? 'true' : null, disabled: G.buscando }, icone('sincronizar'), G.buscando ? 'Buscando…' : 'Buscar meus dados')),
    semLogin && nota('Os dados do relógio ficam na sua conta, protegidos por login. Entre para vê-los aqui.', { key: 'login' }), G.erro && nota(explicar(G.erro), { ic: 'alerta', cls: 'nota--erro', key: 'erro' }),
    h('ul.lista', { key: 'l' }, linha('chave', 'Como cadastrar a chave do Garmin', 'Só na primeira vez, com segurança', 'abrirPag', 'garminChave'), linha('enviar', 'Importar arquivos', 'FIT, TCX, GPX ou ZIP, sem chave', 'garminArquivo', null))];
}
function estadoCarta() {
  const oc = G.buscando || G.pedindo, s = espera(), erro = !!G.erro;
  return h('div.carta.sincronia', { key: 'estado' }, h('div', { role: 'status' }, h('strong', {}, h('i.ponto', { class: erro ? 'ponto--erro' : G.sucesso ? '' : 'ponto--quieto' }), G.pedindo ? 'Pedindo ao Garmin…' : G.buscando ? 'Buscando…' : erro ? 'Não atualizou' : G.sucesso ? 'Sincronizado' : 'Aguardando a primeira vez'),
    h('small', {}, G.sucesso ? `Última: ${haQuanto(G.sucesso)}. O serviço busca sozinho a cada hora.` : 'O serviço busca sozinho a cada hora, mesmo com o app fechado.')),
  b('botao.botao--p', 'garminSinc', null, { disabled: oc || s > 0, 'aria-busy': oc ? 'true' : null, 'aria-label': s > 0 ? `Sincronizar agora. Espere ${s} segundos` : 'Sincronizar agora' }, icone('sincronizar', 'icone--p'), oc ? 'Aguarde' : s > 0 ? `${Math.floor(s / 60)}:${dois(s % 60)}` : 'Atualizar'));
}
const NOME_PARTE = { atividades: 'Atividades', resumo: 'Resumo do dia', sono: 'Sono', hrv: 'HRV', vo2: 'VO2 máx.', peso: 'Peso' };
function partesNota() {
  const ruins = Object.entries(G.partes ?? {}).filter(([, v]) => v && v !== 'ok');
  return [G.erro && nota(explicar(G.erro), { ic: 'alerta', cls: 'nota--erro', key: 'g-erro', acao: ['sem_chave', 'chave_recusada', 'garmin_401', 'garmin_403'].includes(G.erro) ? b('elo', 'abrirPag', 'garminChave', {}, 'Resolver') : null }),
    !G.erro && ruins.length > 0 && nota(`${ruins.map(([k]) => NOME_PARTE[k] ?? k).join(', ')}: não vieram desta vez. ${explicar(ruins[0][1])}`, { key: 'g-partes' })];
}
const quandoTag = (d) => d.quando !== 'Hoje' && h('span.etiqueta', { key: 'q' }, d.quando);
function cartoesHoje() {
  const p = diaRecente('passos'), s = diaRecente('sono_seg'), v = diaRecente('hrv'), bt = diaRecente('bateria_max'), f = diaRecente('fc_repouso'), k = diaRecente('kcal_total'), o = diaRecente('vo2max'), e = diaRecente('estresse'), w = diaRecente('peso_kg'), sp = diaRecente('spo2'), re = diaRecente('respiracao'), an = diaRecente('andares');
  const int = diaRecente('min_moderados'), sub = (t, d) => (d.quando === 'Hoje' ? t : `${t} · ${d.quando.toLowerCase()}`);
  const cartas = [
    p && h('section.carta.anel-carta.meia', { key: 'passos' }, h('span.anel-meio', {}, anelDe(p.meta_passos ? p.passos / p.meta_passos : 0, 'anel--g'), icone('passos')), h('div', {}, h('small.apoio', {}, sub('Passos', p)), h('div.valor-g', {}, fmtMil(p.passos)), h('small.apoio', {}, [p.meta_passos && `${Math.round((p.passos / p.meta_passos) * 100)}% da meta de ${fmtMil(p.meta_passos)}`, p.distancia && `${fmtDistancia(p.distancia)} km`].filter(Boolean).join(' · ')))),
    s && h('section.carta.meia', { key: 'sono' }, cartaTopo('Sono', h('span.etiquetas', {}, quandoTag(s), s.sono_nota !== null && h('span.etiqueta', {}, `Nota ${s.sono_nota}`))), h('strong.valor-g', {}, fmtMin(s.sono_seg)), h('br'), s.sono_inicio && s.sono_fim && h('small.apoio', {}, `${horaLocal(s.sono_inicio)} a ${horaLocal(s.sono_fim)}`),
      (s.sono_profundo || s.sono_leve || s.sono_rem) && [sonoEmFases({ profundo: s.sono_profundo ?? 0, leve: s.sono_leve ?? 0, rem: s.sono_rem ?? 0, acordado: s.sono_acordado ?? 0 }), h('ul.fases-legenda', { key: 'leg' }, [['profundo', 'Profundo'], ['leve', 'Leve'], ['rem', 'REM'], ['acordado', 'Acordado']].filter(([c]) => s['sono_' + c] !== null).map(([c, t]) => h('li', { key: c }, h('i.fase', { class: 'fase--' + c }), t, h('strong', {}, fmtMin(s['sono_' + c])))))]),
    v && h('section.carta.meia', { key: 'hrv' }, cartaTopo('Variabilidade (HRV)', h('span.etiquetas', {}, HRV[v.hrv_status] && h('span.etiqueta', {}, HRV[v.hrv_status]))), h('strong.valor-g', {}, Math.round(v.hrv), ' ', h('small', {}, 'ms')), v.quando !== 'Hoje' && [h('br'), h('small.apoio', {}, v.quando)], serie('hrv', 7, { faixa: v.hrv_base_min && v.hrv_base_max ? { min: v.hrv_base_min, max: v.hrv_base_max } : undefined, un: 'ms', nome: 'HRV dos últimos 7 dias', altura: 160 }), v.hrv_base_min && v.hrv_base_max && h('p.graf-nota', {}, `Sua faixa de base: ${v.hrv_base_min} a ${v.hrv_base_max} ms`)),
    bt && h('section.carta.meia', { key: 'bat' }, cartaTopo('Body Battery', quandoTag(bt) || icone('bateria')), h('strong.valor-g', {}, bt.bateria_min ?? '–', ' ', h('small', {}, 'a'), ` ${bt.bateria_max}`), h('div.bateria', { style: { '--de': String(bt.bateria_min ?? 0), '--ate': String(bt.bateria_max) }, 'aria-hidden': 'true' }, h('i')), h('div.extremos', {}, h('span', {}, '0'), h('span', {}, '100'))),
  ];
  const cifras = [
    f && cifra('coracao', f.fc_repouso, 'bpm', sub('FC de repouso', f)), k && cifra('fogo', fmtMil(k.kcal_total), 'kcal', sub(k.kcal_ativas !== null ? `Gastas · ${fmtMil(k.kcal_ativas)} ativas` : 'Calorias gastas', k)), o && cifra('pulmao', fmtCarga(o.vo2max), null, sub(o.quando === 'Hoje' ? 'VO2 máx. estimado' : 'VO2 máx.', o)), e && cifra('estresse', e.estresse, null, sub('Estresse médio', e)),
    int && (int.min_moderados || int.min_vigorosos) ? cifra('cronometro', (int.min_moderados ?? 0) + (int.min_vigorosos ?? 0) * 2, 'min', sub('Minutos de intensidade', int)) : null, an && cifra('escada', fmtCarga(Math.round(an.andares)), null, sub('Andares', an)), w && cifra('peso', fmtCarga(Math.round(w.peso_kg * 10) / 10), 'kg', sub('Peso', w)), sp && cifra('oxigenio', sp.spo2, '%', sub('Oxigenação', sp)), re && cifra('pulmao', fmtCarga(re.respiracao), 'rpm', sub('Respiração', re)),
  ].filter(Boolean);
  return [cartas, cifras.length > 0 && h('div.grade.grade--garmin', { key: 'cifras' }, cifras)];
}
/** Um ponto por dia do período; dia sem medida fica em branco. */
function pontosDe(campo, n) {
  const hoje = new Date(agora()), mapa = new Map(G.dias.map((d) => [d.dia, d[campo]]));
  return Array.from({ length: n }, (_, i) => { const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - n + 1 + i, 12), v = mapa.get(`${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`); return { valor: v ?? null, rotulo: n <= 7 ? DIAS[d.getDay()].slice(0, 3) : `${d.getDate()}/${d.getMonth() + 1}`, dia: fmtDia(d.getTime()) }; });
}
function serie(campo, n, { un = '', nome, altura = 160, tipo = 'linha', faixa, meta, formato = 'n', texto } = {}) {
  const pts = pontosDe(campo, n).map(({ dia, ...p }) => ({ ...p, texto: p.valor === null ? undefined : `${dia}: ${texto ? texto(p.valor) : `${fmtMil(p.valor)}${un ? ` ${un}` : ''}`}` }));
  return pts.filter((p) => p.valor !== null).length > 1 && grafico({ tipo, altura, faixa, meta, formato, descricao: nome, pontos: pts }, `g-${campo}-${n}`);
}
const media = (campo, n) => { const l = pontosDe(campo, n).map((p) => p.valor).filter((x) => x !== null); return l.length ? { v: l.reduce((t, x) => t + x, 0) / l.length, n: l.length } : null; };
function cartoesPeriodo(n) {
  const meta = diaRecente('passos')?.meta_passos, base = diaRecente('hrv_base_min');
  const itens = [['passos', 'Passos por dia', (v) => fmtMil(Math.round(v)), '', { tipo: 'colunas', meta: meta || undefined, formato: 'volume' }], ['sono_seg', 'Sono por noite', (v) => fmtMin(v), '', { tipo: 'colunas', formato: 'horas', texto: fmtMin }], ['hrv', 'Variabilidade (HRV)', (v) => Math.round(v), 'ms', { un: 'ms', faixa: base?.hrv_base_max ? { min: base.hrv_base_min, max: base.hrv_base_max } : undefined }], ['fc_repouso', 'FC de repouso', (v) => Math.round(v), 'bpm', { un: 'bpm' }],
    ['kcal_total', 'Calorias gastas', (v) => fmtMil(Math.round(v)), 'kcal', { tipo: 'colunas', un: 'kcal', formato: 'volume' }], ['bateria_max', 'Body Battery, pico do dia', (v) => Math.round(v), '', {}], ['estresse', 'Estresse médio', (v) => Math.round(v), '', {}], ['vo2max', 'VO2 máx. estimado', (v) => fmtCarga(Math.round(v * 10) / 10), '', {}], ['peso_kg', 'Peso', (v) => fmtCarga(Math.round(v * 10) / 10), 'kg', { un: 'kg' }]];
  const l = itens.map(([c, t, f, un, op]) => { const m = media(c, n); return m && h('section.carta.meia', { key: c }, cartaTopo(t), h('strong.valor-g', {}, f(m.v), un && [' ', h('small', {}, un)]), h('br'), h('small.apoio', {}, `Média de ${pl(m.n, 'dia com medida', 'dias com medida')}`), serie(c, n, { ...op, nome: `${t}, últimos ${n} dias` }), c === 'hrv' && op.faixa && h('p.graf-nota', {}, `Sua faixa de base: ${op.faixa.min} a ${op.faixa.max} ms`)); }).filter(Boolean);
  return l.length ? l : vazio('relogio', 'Nada neste período', 'O relógio não mandou medidas nestes dias.');
}
function atividades() {
  const n = ui.tudo.gar ?? 8, l = G.atividades;
  return [secao('Atividades do relógio', l.length ? String(l.length) : null), l.length ? h('ul.lista', { key: 'atvs' }, l.slice(0, n).map((a) => linha(a.tipo === 'musculacao' ? 'treinos' : NOME_ATIVIDADE[a.tipo] ? a.tipo : 'outra', nomeAtvGarmin(a), [fmtQuando(a.inicio), a.duracao && fmtMostrador(Math.round(a.duracao)), a.fc_media && `${Math.round(a.fc_media)} bpm`].filter(Boolean).join(' · '), 'garminAtv', a.externo_id, { fim: linhaValor(a.distancia ? `${fmtDistancia(a.distancia)} km` : a.series ? pl(a.series, 'série', 'séries') : a.calorias ? `${fmtMil(a.calorias)} kcal` : '') })))
    : h('p.apoio', { key: 'sem' }, 'Nenhuma atividade veio do relógio ainda.'), l.length > n && b('botao.botao--largo', 'verMais', 'gar', { key: 'mais' }, 'Mostrar mais')];
}
paginas.garminAtv = (p) => {
  const a = G.atividades.find((x) => String(x.externo_id) === String(p.id));
  if (!a) return telaDe('garmin-atv', { estreita: true }, cab('Atividade'), vazio('relogio', 'Não está mais aqui', 'Atualize a página do Garmin para ler de novo.'));
  const forca = a.tipo === 'musculacao', d = new Date(a.inicio), rit = a.distancia && a.duracao ? a.duracao / (a.distancia / 1000) : null, exs = a.exercicios ?? [], um = (x) => Math.round(x * 10) / 10;
  return telaDe('garmin-atv', { estreita: true }, cab(nomeAtvGarmin(a), { sub: `${DIAS[d.getDay()]}, ${fmtDia(a.inicio)}, às ${horaLocal(a.inicio)}` }), h('div.grade', { key: 'c' },
    a.duracao && cifra('cronometro', fmtMostrador(Math.round(a.duracao)), null, 'Duração'), a.distancia && cifra('distancia', fmtDistancia(a.distancia), 'km', 'Distância'), rit && ['corrida', 'trilha', 'caminhada', 'esteira'].includes(a.tipo) && cifra('ritmo', fmtRitmo(Math.round(rit)), '/km', 'Ritmo médio'), a.fc_media && cifra('coracao', Math.round(a.fc_media), 'bpm', a.fc_max ? `FC média · máx. ${Math.round(a.fc_max)}` : 'FC média'), a.calorias && cifra('fogo', fmtMil(a.calorias), 'kcal', 'Calorias (estimativa)'),
    a.series && cifra('treinos', a.series, null, 'Séries'), a.reps && cifra('certo', fmtMil(a.reps), null, 'Repetições'), a.subida && cifra('trilha', fmtMil(a.subida), 'm', 'Subida'), a.cadencia && cifra('passos', Math.round(a.cadencia), 'ppm', 'Cadência'), a.efeito_aerobico && cifra('pulmao', fmtCarga(um(a.efeito_aerobico)), null, 'Efeito aeróbico (0 a 5)'), a.efeito_anaerobico && cifra('estresse', fmtCarga(um(a.efeito_anaerobico)), null, 'Efeito anaeróbico (0 a 5)'), a.carga_treino && cifra('peso', Math.round(a.carga_treino), null, 'Carga de treino')),
  forca && (exs.length ? [secao('Exercícios do relógio'), h('ul.lista', { key: 'exs' }, exs.map((x, i) => h('li.linha', { key: i }, h('span.linha-texto', {}, h('strong', {}, nomeCat(x.categoria)), h('small', {}, [x.series && pl(x.series, 'série', 'séries'), x.reps && pl(x.reps, 'repetição', 'repetições')].filter(Boolean).join(' · '))), x.peso_max_g ? linhaValor(`${fmtCarga(um(x.peso_max_g / 1000))} kg`, 'maior carga') : null)))] : h('p.apoio', { key: 'semex' }, 'O relógio não separou os exercícios deste treino.')),
  forca ? nota('A musculação do relógio aparece só aqui. Os treinos registrados no PULSE é que contam para volume, recordes e mapa.', { key: 'n' }) : h('p.apoio', { key: 'n' }, 'Esta atividade também entra na sua página de Cardio.'));
};

// ---------- a chave ----------
paginas.garminChave = () => telaDe('garmin-chave', { estreita: true }, cab('Chave do Garmin'),
  nota('A chave nunca é digitada no app. Ela fica guardada como segredo no Supabase, e só o serviço de sincronização consegue lê-la. Por isso funciona com o computador desligado.', { ic: 'chave', cls: 'nota--lima', key: 'seg' }),
  passos('Criar a chave', ['Abra developer.garmin.com, entre no programa da API pessoal (Personal API) e use a sua conta Garmin.', 'Leia e aceite os termos de uso pessoal.', 'Crie uma chave e copie. Ela costuma aparecer uma vez só.']),
  passos('Cadastrar no Supabase', ['Entre em supabase.com e abra o seu projeto.', 'No menu, vá em Edge Functions e depois em Secrets.', 'Crie um segredo com o nome exato GARMIN_API_KEY e cole a chave no valor.', 'Salve, volte aqui e toque em Atualizar.'], b('botao.botao--largo', 'copiarNome', 'GARMIN_API_KEY', {}, icone('copiar'), 'Copiar GARMIN_API_KEY')),
  passos('Trocar ou cancelar', ['No site do Garmin, crie outra chave.', 'No Supabase, edite GARMIN_API_KEY e cole a nova.', 'Confira se sincronizou e apague a antiga no site do Garmin.']),
  nota('Não envie a chave por mensagem, não cole em arquivos do projeto e não publique no GitHub. Se ela vazar, apague no site do Garmin na hora.', { ic: 'alerta', cls: 'nota--erro', key: 'av' }));
const passos = (t, l, mais) => h('section.carta', { key: t }, h('h2.carta-titulo', {}, t), h('ol.passos-lista', {}, l.map((x) => h('li', { key: x }, h('span', {}, x)))), mais);
folhas.garminDesligar = () => folha('Parar de buscar?', h('p.apoio', {}, 'Este aparelho deixa de ler os dados do Garmin. As atividades já importadas para o Cardio continuam. A chave no Supabase não é apagada.'), h('div.acoes', {}, b('botao.botao--perigo.botao--largo', 'garminDesligar', null, {}, 'Parar de buscar'), b('botao.botao--largo', 'fecharFolha', null, {}, 'Manter')));
Object.assign(acoes, {
  garPer: (v) => { ui.garPer = v; }, garminAtv: (v) => abrirPag('garminAtv', { id: v }),
  garminLigar: async () => { const r = await garmin.ligar(); if (r?.erro) avisar(explicar(r.erro)); else if (r?.novas) avisar(`${pl(r.novas, 'atividade nova', 'atividades novas')} no Cardio`); },
  garminSinc: async () => {
    if (espera() > 0 || G.pedindo) return;
    const r = await garmin.pedirSincronizacao();
    if (r.erro) avisar(explicar(r.erro)); else if (!r.pedido) avisar('Pedido recente demais. O Garmin aceita um a cada 5 minutos.'); else if (!r.concluido) avisar('Pedido feito. Os dados chegam em alguns minutos.'); else avisar(r.novas ? `${pl(r.novas, 'atividade nova', 'atividades novas')} no Cardio` : 'Tudo em dia com o Garmin');
  },
  garminDesligar: () => { garmin.desligar(); ui.folha = null; avisar('Garmin desligado neste aparelho'); pedir(); },
  garminArquivo: () => { acoes.aba('cardio'); ui.cardioVer = 'historico'; abrirFolha('importarAtv'); },
  copiarNome: async (v) => { try { await navigator.clipboard.writeText(v); avisar('Copiado'); } catch { avisar(`Não deu para copiar. Digite ${v}`); } },
});

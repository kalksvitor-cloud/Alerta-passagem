// O que todas as telas compartilham: loja, estado da tela (ui), navegação, avisos, textos e som.
// ui é JSON puro: vai para o localStorage e para o snapshot da página, e volta igual depois de recarregar.
import {
  criarLoja, fmtCarga, fmtRitmo, fmtDuracao, fmtDistancia, duracaoAtiva, sugestaoSerie, volume, NOME_ATIVIDADE,
} from './dados.js';
import { criarGarmin } from './garmin-auto.js';
import { criarNuvem } from './nuvem.js';
import { NUVEM } from './config.js';
import { GRUPOS, acharPorNome, acharPorId, musculosDoExercicio } from './biblioteca.js';

/** Dentro do claude.ai existe window.claude; fora dele o app é uma PWA com a própria conta. */
export const ARTIFACT = !!window.claude?.use;

// ---------- armazenamento e loja ----------
let ls = null;
try {
  ls = window.localStorage;
  ls.setItem('treino:teste', '1'); ls.removeItem('treino:teste');
} catch { ls = null; }
export let localOk = !!ls;
export const local = ls && {
  getItem: (k) => ls.getItem(k),
  setItem(k, v) { try { ls.setItem(k, v); localOk = true; } catch (e) { localOk = false; throw e; } },
};
export const loja = criarLoja({ local });
export let E = loja.estado();
loja.assinar((e) => { E = e; pedir(); });
export const relerLoja = () => { E = loja.estado(); };

export const nuvem = ARTIFACT ? null : criarNuvem({ ...NUVEM, local });
export const garmin = criarGarmin({ ...(ARTIFACT ? { mcp: () => window.claude.use('mcp') } : { nuvem }), local, loja });
export let G = garmin.estado();
garmin.assinar((g) => { G = g; pedir(); });

export let conexao = 'esperando'; // esperando | sem | conectada
export const definirConexao = (x) => { conexao = x; };

// ---------- estado da tela ----------
export const ABAS = ['inicio', 'treinos', 'evolucao', 'cardio', 'perfil'];
/** Páginas que abrem sozinhas pelo endereço (#perfil/garmin); as outras precisam de um item escolhido. */
export const PAGINAS_FIXAS = { garmin: 'perfil', garminChave: 'perfil', corpo: 'perfil', biblioteca: 'perfil', ajustes: 'perfil', backup: 'perfil', conta: 'perfil', frequencia: 'evolucao', dicas: 'evolucao', recordes: 'evolucao' };
const CHAVE_UI = 'treino:ui';
export const uiNova = () => ({
  aba: 'inicio', pag: [], rolagens: {}, sessaoAberta: false, s: null, folha: null, resumo: null, tudo: {}, rasc: {}, aviso: null, definindo: null, rolagem: 0, em: 0,
  atv: null, atvAberta: false, resumoAtv: null, metas: {}, mapaPer: 'semana', treinosVer: 'fichas', evoVer: 'resumo', cardioVer: 'comecar', evo: { per: 'semana', recuo: 0, mes: 0, exId: null, medida: 'carga' },
  hist: { grupo: '', exId: '', per: 'tudo' }, modalidade: 'corrida', esp: null, espMedida: null, garPer: 'hoje', corpoPer: 'trim', corpoCampo: 'peso', compara: [], login: false,
});
export let ui = uiNova();
/** O estado guardado pela versão antiga (abas hoje/treinos/evolucao/ajustes) ainda serve: treino, corrida e resumo abertos voltam. */
export function lerUi(x) {
  if (!x || typeof x !== 'object') return null;
  const aba = { hoje: 'inicio', ajustes: 'perfil' }[x.aba] ?? x.aba;
  if (!ABAS.includes(aba)) return null;
  const novo = { ...uiNova(), ...x, aba };
  if (!Array.isArray(x.pag)) {
    novo.folha = null; novo.pag = [];
    if (aba === 'treinos' && typeof x.editor?.id === 'string') novo.pag = [{ tipo: 'ficha', id: x.editor.id, nova: x.editor.nova, letra: x.editor.letra, nome: x.editor.nome }];
    if (x.aba === 'ajustes') novo.pag = [{ tipo: 'ajustes' }];
    novo.tudo = {}; novo.rasc = {}; novo.rolagem = 0;
  }
  const base = uiNova();
  for (const k of ['evo', 'hist', 'rolagens', 'metas', 'tudo', 'rasc']) novo[k] = { ...base[k], ...(typeof novo[k] === 'object' ? novo[k] : {}) };
  delete novo.editor;
  return novo;
}
export const definirUi = (x) => { ui = x; };
export const lerUiGuardada = () => { try { return JSON.parse(ls?.getItem(CHAVE_UI)); } catch { return null; } };
export const estadoTela = () => ({ ...ui, rolagem: window.scrollY, em: agora() });
let pronto = false;
export const aprontar = () => { pronto = true; };
export function guardarUi() {
  if (!pronto) return;
  try { ls?.setItem(CHAVE_UI, JSON.stringify(estadoTela())); } catch { /* segue sem guardar a posição */ }
}

let desenhar = () => {}, pedido = false;
export const aoDesenhar = (fn) => { desenhar = fn; };
export function pedir() {
  if (pedido) return;
  pedido = true;
  queueMicrotask(() => { pedido = false; if (pronto) desenhar(); });
}
/** Cada arquivo de tela registra aqui o que sabe fazer. */
export const acoes = {}, folhas = {}, paginas = {}, campos = {};

// ---------- utilidades e textos ----------
export const agora = () => Date.now();
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const provisorio = (e) => norm(e.nome) === 'exercicios combinados';
export const limitar = (n, a, b) => Math.min(b, Math.max(a, n));
export const arred = (n, c = 2) => Math.round(n * 10 ** c) / 10 ** c;
export const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const dois = (n) => String(n).padStart(2, '0');
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesmoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const dataLocal = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; };
export const horaLocal = (ms) => { const d = new Date(ms); return `${dois(d.getHours())}:${dois(d.getMinutes())}`; };
export const deDataLocal = (t, h = '12:00') => { const [a, m, d] = String(t).split('-').map(Number), [ho, mi] = h.split(':').map(Number); return a && m && d && !Number.isNaN(ho) ? new Date(a, m - 1, d, ho, mi || 0).getTime() : null; };
/** "23 jan"; com o ano quando não é o atual. */
export function fmtDia(ms) {
  const d = new Date(ms);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${d.getFullYear() !== new Date(agora()).getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}
/** "Hoje", "Ontem" ou "23 jan". */
export function fmtQuando(ms) {
  if (mesmoDia(ms, agora())) return 'Hoje';
  const o = new Date(agora()); o.setDate(o.getDate() - 1);
  return mesmoDia(ms, o) ? 'Ontem' : fmtDia(ms);
}
export const fmtFaixa = (de, ate) => { const a = new Date(de), z = new Date(ate); return a.getMonth() === z.getMonth() ? `${a.getDate()} a ${fmtDia(ate)}` : `${fmtDia(de)} a ${fmtDia(ate)}`; };
/** Minutos cheios: "58 min", "1h05". Entra em segundos. */
export function fmtMin(s) { const m = Math.max(0, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${dois(m % 60)}`; }
export const fmtRelogio = (s) => `${dois(Math.floor(s / 60))}:${dois(s % 60)}`;
export const fmtMil = (n) => { const [int, dec] = fmtCarga(Math.round(n * 10) / 10).split(','); return int.replace(/\B(?=(\d{3})+$)/g, '.') + (dec ? ',' + dec : ''); };
/** Segundos falados: "45 s", "1:30", "1h05". */
export const fmtSeg = (n) => (n < 60 ? `${n} s` : fmtDuracao(n));
/** Segundos no mostrador: "0:45", "31:12", "1:05:09". */
export const fmtMostrador = (n) => (n < 3600 ? fmtRitmo(n) : `${Math.floor(n / 3600)}:${dois(Math.floor((n % 3600) / 60))}:${dois(n % 60)}`);
export const porTempo = (tipo) => tipo === 'tempo' || tipo === 'cardio';
/** "42,5 kg × 12 reps"; no peso do corpo sem carga extra, só as repetições; por tempo, a duração. */
export function fmtSerie(s, tipo, curto) {
  if (tipo === 'cardio') return fmtSeg(s.reps) + (s.distancia ? ` · ${fmtDistancia(s.distancia)} km` : '');
  if (tipo === 'tempo') return fmtSeg(s.reps) + (s.carga ? ` · ${fmtCarga(s.carga)} kg` : '');
  if (s.carga === 0 && tipo !== 'anilhas') return `${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}`;
  return curto ? `${fmtCarga(s.carga)} × ${s.reps}` : `${fmtCarga(s.carga)} kg × ${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}`;
}
export const NOME_TIPO = { maquina: 'Máquina de pino ou polia', anilhas: 'Máquina com anilhas', halter: 'Halteres', barra: 'Barra', corpo: 'Peso do corpo', tempo: 'Por tempo', cardio: 'Cardio' };
export const TIPOS_PASSO = ['maquina', 'anilhas', 'halter', 'barra', 'corpo'];
export const zeroVale = (tipo) => tipo === 'corpo' || tipo === 'anilhas' || tipo === 'tempo';

export const feitasDe = (a, id) => a.series.filter((s) => s.exId === id);
export const reais = (exs) => exs.filter((e) => !provisorio(e));
export const totalSeries = (exs) => reais(exs).reduce((t, e) => t + (e.pulado ? 0 : e.series), 0);
export const fichaDe = (id) => E.fichas.find((f) => f.id === id);
export const alvoTxt = (e) => (porTempo(e.tipo) ? fmtSeg(e.reps) : e.repsMin ? `${e.repsMin} a ${e.reps}` : String(e.reps));
export const resumoEx = (e) => (provisorio(e) ? 'Falta dizer quais são' : e.tipo === 'cardio' ? `Cardio · ${fmtSeg(e.reps)}` : `${e.series} × ${alvoTxt(e)} · ${fmtSeg(e.descanso)}`);
/** "Peito, ombros e tríceps": só a primeira com maiúscula. */
export const frase = (l) => maiuscula(eAntes(l).toLowerCase());
export const eAntes = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] ?? '');

/** Exercício da biblioteca (ou próprio) por trás de um item de ficha ou treino. */
export const itemDe = (ex) => {
  const p = E.exerciciosProprios, igual = acharPorNome(ex.nome, p);
  return (igual && norm(igual.nome) === norm(ex.nome) ? igual : null) ?? acharPorId(ex.dbId, p) ?? igual;
};
export const musculos = (ex) => musculosDoExercicio(ex, E.exerciciosProprios);
export const nomesGrupos = (l) => l.map((g) => GRUPOS[g]);
/** Músculos da ficha, do mais ao menos presente. */
export function gruposDaFicha(f, n = 3) {
  const m = new Map();
  for (const e of reais(f.exercicios)) for (const g of musculos(e).primarios) m.set(g, (m.get(g) ?? 0) + e.series);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}
/** O ajuste vale para a ficha; no treino aberto aparece o mais novo. */
export const ajusteDe = (ex) => E.fichas.flatMap((f) => f.exercicios).find((e) => e.id === ex.id)?.ajuste ?? ex.ajuste ?? '';
/** Exercícios com histórico, do mais recente ao mais antigo, com o nome atual; o mesmo nome em duas fichas conta uma vez. */
export function exerciciosTreinados() {
  const nomes = new Map(E.fichas.flatMap((f) => f.exercicios).map((e) => [e.id, e.nome])), vistos = new Map();
  for (const s of E.sessoes) for (const { ex } of porExercicio(s)) {
    const nome = nomes.get(ex.id) ?? ex.nome;
    if (!vistos.has(norm(nome))) vistos.set(norm(nome), { ...ex, nome });
  }
  return [...vistos.values()];
}
export function porExercicio(s) {
  const m = new Map();
  for (const x of s.series) {
    if (!m.has(x.exId)) m.set(x.exId, { ex: s.exercicios.find((e) => e.id === x.exId) ?? { id: x.exId, nome: x.nome, tipo: 'maquina' }, series: [] });
    m.get(x.exId).series.push(x);
  }
  return [...m.values()];
}
/** Minutos da última vez; sem histórico, uma conta simples por séries e descansos. */
export function minutosFicha(f) {
  const u = E.sessoes.find((s) => s.fichaId === f.id);
  if (u && u.fim - u.inicio < 4 * 3600000 && u.series.length > 3) return { min: Math.round((u.fim - u.inicio) / 60000), medido: true };
  const s = reais(f.exercicios).reduce((t, e) => t + e.series * ((porTempo(e.tipo) ? e.reps : 40) + e.descanso), 0);
  return { min: Math.max(5, Math.round(s / 300) * 5), medido: false };
}
export const volumeDe = volume;
export const cargaAtual = (exId) => sugestaoSerie({ ...E, ativa: null }, exId, 0).carga;

// ---------- cardio ----------
export const TIPOS_ATV = ['corrida', 'esteira', 'caminhada', 'bicicleta', 'trilha', 'escada', 'natacao', 'eliptico', 'outra'];
export const ATV = {
  corrida: { nome: 'Corrida', o: 'corrida', a: 'a', dica: 'Veja a distância no relógio' },
  esteira: { nome: 'Esteira', o: 'esteira', a: 'a', dica: 'Veja a distância no painel da esteira', extra: 'inclinacao' },
  caminhada: { nome: 'Caminhada', o: 'caminhada', a: 'a', dica: 'Veja a distância no relógio' },
  bicicleta: { nome: 'Bicicleta', o: 'pedalada', a: 'a', dica: 'Veja a distância no painel ou no relógio' },
  trilha: { nome: 'Trilha', o: 'trilha', a: 'a', dica: 'Veja a distância no relógio', extra: 'subida' },
  escada: { nome: 'Escada', o: 'escada', a: 'a', dica: 'Confira o tempo e o nível', extra: 'nivel', semKm: true },
  natacao: { nome: 'Natação', o: 'natação', a: 'a', dica: 'Some as piscinas ou veja no relógio' },
  eliptico: { nome: 'Elíptico', o: 'elíptico', a: 'o', dica: 'Veja a distância no painel', extra: 'nivel' },
  outra: { nome: 'Outra', o: 'atividade', a: 'a', dica: 'Confira o tempo. O resto é opcional.' },
};
export const EXTRA = { inclinacao: ['Inclinação', '%', 0.5], subida: ['Subida acumulada', 'm', 10], nivel: ['Nível', '', 1] };
export const nomeAtv = (a) => a.nome || NOME_ATIVIDADE[a.tipo];
export const kmDe = (m) => `${fmtDistancia(m)} km`;

// ---------- navegação ----------
export const topo = () => ui.pag.at(-1) ?? null;
/** A ficha aberta para editar, esteja ela por cima ou por baixo de outra página. */
export const editor = () => ui.pag.find((p) => p.tipo === 'ficha') ?? null;
export const guardar = { ficha: () => {} }; // treinos.js põe aqui o que salva o nome digitado
export const rolar = { para: null };
function endereco() {
  const p = topo(), h = '#' + ui.aba + (p ? '/' + p.tipo : '');
  try { if (location.hash !== h) location.hash = h; } catch { /* a tela já trocou */ }
}
export function trocarAba(aba, manter) {
  if (!manter) guardar.ficha();
  if (!manter) { ui.pag = []; rolar.para = 0; }
  ui.aba = aba; ui.sessaoAberta = false; ui.atvAberta = false; ui.resumo = null; ui.resumoAtv = null; ui.folha = null;
  endereco();
}
export function abrirPag(tipo, dados = {}, aba) {
  guardar.ficha();
  if (aba && aba !== ui.aba) trocarAba(aba);
  const de = topo();
  if (de) de.rolagem = window.scrollY; else ui.rolagens[ui.aba] = window.scrollY;
  ui.resumo = null; ui.resumoAtv = null; ui.folha = null;
  ui.pag = [...ui.pag, { tipo, ...dados, ...(dados.d && { orig: JSON.stringify(dados.d) }) }];
  rolar.para = 0;
  endereco();
}
export function voltar() {
  guardar.ficha();
  ui.pag = ui.pag.slice(0, -1); ui.folha = null;
  rolar.para = topo()?.rolagem ?? ui.rolagens[ui.aba] ?? 0;
  endereco();
}
/** Voltar do navegador ou endereço digitado. */
export function seguirEndereco() {
  const [aba, tipo] = location.hash.slice(1).split('/');
  if (!ABAS.includes(aba) || (aba === ui.aba && (tipo ?? '') === (topo()?.tipo ?? ''))) return false;
  const i = aba === ui.aba ? ui.pag.findLastIndex((p) => p.tipo === tipo) : -1;
  if (aba === ui.aba && !ui.sessaoAberta && !ui.atvAberta && (!tipo || i >= 0)) { while (ui.pag.length > (tipo ? i + 1 : 0)) voltar(); return true; }
  trocarAba(aba);
  if (PAGINAS_FIXAS[tipo] === aba) abrirPag(tipo);
  return true;
}
export const abrirFolha = (tipo, dados = {}) => { ui.folha = { tipo, ...dados }; };
export function fecharFolha() {
  ui.folha = ui.folha?.volta ?? null;
  travar(400);
}

// ---------- toque duplo ----------
// Depois de cada troca do botão grande, toques por um instante são ignorados: o segundo toque de um
// toque duplo cairia no botão que acabou de aparecer no mesmo lugar.
let travaAte = 0;
export const travar = (ms = 700) => { travaAte = Math.max(travaAte, performance.now() + ms); };
export const travada = () => performance.now() < travaAte;

// ---------- avisos e desfazer ----------
let timerAviso = null;
export function avisar(texto, desfazer, mais) {
  ui.aviso = { texto, desfazer, ...mais, ate: agora() + (desfazer ? 9000 : 4500) };
  acompanharAviso();
}
export function acompanharAviso() { clearTimeout(timerAviso); if (ui.aviso) timerAviso = setTimeout(pedir, Math.max(0, ui.aviso.ate - agora()) + 50); }
/** Recorte do backup com um só item: importar devolve exatamente o que foi excluído. */
export function recorte(tipo, id) {
  const x = JSON.parse(loja.exportar()), lista = { ficha: 'fichas', sessao: 'sessoes', atividade: 'atividades', medida: 'medidas', objetivo: 'objetivos', exercicio: 'exerciciosProprios' }[tipo], chaveMeta = `${tipo}-${id}`;
  return JSON.stringify({ app: x.app, versao: x.versao, esquema: x.esquema, fichas: [], sessoes: [], atividades: [], ajustes: {}, [lista]: x[lista].filter((i) => i.id === id), meta: { [chaveMeta]: x.meta[chaveMeta] } });
}

// ---------- animação de entrada ----------
export const depoisDeDesenhar = [];
/** Classe de movimento: entra depois do desenho e sai ao terminar. */
export function animar(sel, classe) {
  depoisDeDesenhar.push(() => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.classList.remove(classe); void el.getBoundingClientRect(); el.classList.add(classe);
    setTimeout(() => el.classList.remove(classe), 700);
  });
}

// ---------- som e tela acesa ----------
let audio = null;
export const temSom = 'AudioContext' in window || 'webkitAudioContext' in window;
export function destravarSom() {
  try {
    if (!temSom) return;
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume()?.catch?.(() => {});
  } catch { audio = null; }
}
export function tocar() {
  if (!audio) return;
  try {
    [[0, 880], [0.18, 880], [0.36, 1320]].forEach(([quando, freq]) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quando;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.16);
    });
  } catch { /* sem som, a tela já avisa */ }
}
export const retomarSom = () => { if (audio && audio.state !== 'running') audio.resume()?.catch?.(() => {}); };
export const temTela = !!navigator.wakeLock?.request;
export const tela = { recusada: false, tentar: true };
let trava = null, pedindoTela = false;
export async function acertarTelaAcesa() {
  const quer = ((ui.sessaoAberta && !!E.ativa) || (ui.atvAberta && !!E.atividadeAtiva)) && E.ajustes.telaAcesa && document.visibilityState === 'visible';
  if (!quer) { const t = trava; trava = null; if (t) t.release().catch(() => {}); return; }
  if (!temTela || trava || pedindoTela || !tela.tentar) return;
  pedindoTela = true; tela.tentar = false;
  try {
    const t = await navigator.wakeLock.request('screen');
    tela.recusada = false; trava = t;
    t.addEventListener('release', () => { if (trava === t) { trava = null; tela.tentar = true; } });
  } catch { tela.recusada = true; }
  pedindoTela = false;
  pedir();
}

// ---------- situação do salvamento ----------
export function salvamento() {
  const { sync } = E;
  if (conexao === 'conectada') {
    if (sync === 'salvo') return localOk ? { curto: 'Salvo', longo: 'Salvo neste aparelho e na sua conta.' } : { curto: 'Salvo na conta', longo: 'Salvo na sua conta. Este navegador não deixa guardar uma cópia aqui.' };
    if (sync === 'salvando') return localOk ? { curto: 'Enviando…', longo: 'Salvo neste aparelho. Enviando para a sua conta…' } : { curto: 'Enviando…', longo: 'Enviando para a sua conta. Não feche ainda.' };
    return localOk ? { curto: 'Salvo só aqui', longo: 'Sem conexão com a conta. Tudo está salvo neste aparelho e será enviado depois.', erro: true }
      : { curto: 'Não salvo', longo: 'Sem conexão com a conta e sem espaço neste navegador. Exporte um backup antes de fechar.', erro: true, grave: true };
  }
  if (!localOk) {
    return conexao === 'esperando' ? { curto: 'Ainda não salvo', longo: 'Este navegador não guarda dados. Conectando à sua conta…', erro: true }
      : { curto: 'Não salvo', longo: 'Nada está sendo salvo: este navegador bloqueou o armazenamento. Exporte um backup antes de fechar.', erro: true, grave: true };
  }
  return conexao === 'esperando' ? { curto: 'Salvo neste aparelho', longo: 'Salvo neste aparelho. Conectando à sua conta…' }
    : { curto: 'Salvo neste aparelho', longo: 'Salvo só neste aparelho, sem conta conectada. Exporte um backup de vez em quando.' };
}

/** Entrega um arquivo à pessoa: no claude.ai pela permissão de downloads; fora dele por um link. */
export async function salvarArquivo(filename, data, tipo = 'application/json') {
  if (ARTIFACT) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) throw new Error('indisponível');
    await downloads.save({ filename, data });
    return;
  }
  const u = URL.createObjectURL(new Blob([data], { type: tipo })), a = document.createElement('a');
  a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export const duracaoAtv = () => (E.atividadeAtiva ? duracaoAtiva(E.atividadeAtiva, agora()) : 0);

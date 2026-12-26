// PULSE: monta as telas, liga os eventos e mantém a tela coerente com os dados.
// motor.js desenha; estado.js guarda o que as telas compartilham; telas/*.js têm cada página.
import { h, icone, b, porFilhos, acertarGraficos, tocarGrafico, aoFalharFigura, refazerMinis } from './motor.js';
import { adaptadorClaudeDb, descansoRestante, duracaoAtiva } from './dados.js';
import {
  ARTIFACT, E, G, ui, loja, nuvem, garmin, conexao, definirConexao, relerLoja, definirUi, uiNova, lerUi, lerUiGuardada, estadoTela, aprontar, guardarUi, aoDesenhar, pedir, acoes, folhas, paginas, campos, agora, mesmoDia, pl, fmtMin, fmtRelogio, fmtMostrador,
  ABAS, PAGINAS_FIXAS, topo, editor, trocarAba, abrirPag, voltar, seguirEndereco, rolar, guardar, abrirFolha, fecharFolha, travada, avisar, acompanharAviso, depoisDeDesenhar, destravarSom, retomarSom, tocar, tela, acertarTelaAcesa, reais, feitasDe, nomeAtv, duracaoAtv,
} from './estado.js';
import { folha } from './telas/comum.js';
import { telaInicio } from './telas/inicio.js';
import { telaTreinos, moverPara } from './telas/treinos.js';
import { telaSessao, arrumarSessao, acabarDescanso, terminarTempo, mostrarAtual, restoDescanso, serieExiste } from './telas/sessao.js';
import { telaResumo } from './telas/historico.js';
import { telaEvolucao } from './telas/evolucao.js';
import { telaCardio, telaAtividade, telaAtividadeFim, telaResumoAtv, importarArquivos } from './telas/cardio.js';
import { telaPerfil, telaLogin, importarTexto, ligar } from './telas/perfil.js';
import { novaFoto } from './telas/corpo.js';
import './telas/garmin.js';
import './telas/biblioteca.js';

const app = document.getElementById('app');
let iniciado = false, versaoNova = null;

// ---------- desenho ----------
const ABA = { inicio: ['Início', telaInicio], treinos: ['Treinos', telaTreinos], evolucao: ['Evolução', telaEvolucao], cardio: ['Cardio', telaCardio], perfil: ['Perfil', telaPerfil] };
function montar() {
  const f = ui.folha && folhas[ui.folha.tipo]?.(ui.folha), inerte = !!f;
  if (ui.login) { const t = telaLogin(); return [t, avisos(true)]; }
  if (ui.atvAberta) return [(ui.atv.fim ? telaAtividadeFim : telaAtividade)(inerte), f, avisos(true)];
  if (ui.sessaoAberta) return [telaSessao(inerte), f, avisos(true)];
  const p = topo(), main = ui.resumoAtv ? telaResumoAtv() : ui.resumo ? telaResumo() : p ? paginas[p.tipo](p) : ABA[ui.aba][1]();
  return [h('div.app', { key: 'app', inert: inerte }, h('nav.barra', { key: 'nav', 'aria-label': 'Principal' }, h('span.marca', {}, 'PULSE'), ABAS.map((a) => b('barra-item', 'aba', a, { key: a, 'aria-current': ui.aba === a ? 'page' : null }, icone(a), h('span', {}, ABA[a][0])))), main, andamento(p), avisos()), f, inerte && avisos()];
}
function andamento(p) {
  const a = E.ativa, at = E.atividadeAtiva;
  if (ui.resumo || ui.resumoAtv || ['adicionar'].includes(p?.tipo)) return null;
  if (a && (ui.aba !== 'inicio' || p)) {
    const ex = reais(a.exercicios), feitos = ex.filter((e) => feitasDe(a, e.id).length >= e.series).length, d = ui.s?.descanso;
    return b('andamento', 'abrirSessao', null, { key: 'and' }, h('span', {}, h('strong', {}, `Treino ${a.letra} em andamento`), h('small', {}, d ? `Descanso ${fmtRelogio(restoDescanso(d))}` : `${fmtMin((agora() - a.inicio) / 1000)} · ${feitos} de ${pl(ex.length, 'exercício', 'exercícios')}`)), icone('seta'));
  }
  if (at && (ui.aba !== 'cardio' || p) && ui.aba !== 'inicio') return b('andamento', 'abrirAtividade', null, { key: 'and' }, h('span', {}, h('strong', {}, nomeAtv(at)), h('small', {}, `${at.pausas.at(-1)?.ate === null ? 'Pausada em ' : ''}${fmtMostrador(duracaoAtv())}`)), icone('seta'));
  return null;
}
function avisos(noTopo) {
  const a = ui.aviso, l = [];
  if (versaoNova && !ui.sessaoAberta && !ui.atvAberta) l.push(h('div.aviso', { key: 'versao', role: 'status' }, h('span', {}, 'Há uma versão nova do PULSE'), b('botao', 'atualizarApp', null, {}, 'Atualizar')));
  if (a) l.push(h('div.aviso', { key: 'aviso', role: 'status' }, h('span', {}, a.texto), a.desfazer ? b('botao', 'desfazerAviso', null, {}, 'Desfazer') : b('redondo', 'fecharAviso', null, { 'aria-label': 'Fechar aviso' }, icone('fechar'))));
  return l.length > 0 && h('div.avisos', { key: 'avisos', class: noTopo ? 'avisos--topo' : '' }, l);
}
let folhaAntes = null, focoAntes = null, telaAntes = null, serieAntes = null;
function desenhar() {
  arrumar();
  let v;
  try { v = montar(); } catch (e) {
    // Um estado de tela antigo nunca pode impedir o app de abrir.
    console.error(e);
    definirUi({ ...uiNova(), semConta: ui.semConta }); arrumar(); v = montar();
  }
  const f = ui.folha ? ui.folha.tipo + (ui.folha.id ?? '') : null;
  if (f && !folhaAntes) focoAntes = document.activeElement;
  porFilhos(app, v.filter(Boolean), false);
  document.documentElement.classList.toggle('com-folha', !!f);
  if (f !== folhaAntes) {
    if (f) app.querySelector('.folha')?.focus({ preventScroll: true }); else if (focoAntes?.isConnected) focoAntes.focus({ preventScroll: true });
    folhaAntes = f;
  }
  const main = app.querySelector('main'), t = main?._v.key;
  if (t !== telaAntes) {
    if (telaAntes !== null) { main.classList.add('tela--entra'); window.scrollTo(0, rolar.para ?? 0); }
    telaAntes = t; serieAntes = null;
  }
  rolar.para = null;
  acertarGraficos(app);
  if (ui.sessaoAberta) { const s = `${ui.s.exId}|${E.ativa.series.length}|${ui.s.rpe}|${innerHeight}`; if (s !== serieAntes) { serieAntes = s; mostrarAtual(); } }
  for (const fn of depoisDeDesenhar.splice(0)) fn();
  acertarTema();
  void acertarTelaAcesa();
}
aoDesenhar(desenhar);
aoFalharFigura(pedir);
let temaAntes = null;
const escuro = matchMedia('(prefers-color-scheme: dark)');
function acertarTema() {
  const t = E.ajustes.tema, noite = t === 'escuro' || (t === 'sistema' && escuro.matches), k = t + noite;
  if (k === temaAntes) return;
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', noite ? '#121413' : '#F7F7F5');
  try { localStorage.setItem('pulse:tema', t); } catch { /* só a primeira pintura muda */ }
  if (temaAntes !== null) refazerMinis(app);
  temaAntes = k;
}
escuro.addEventListener?.('change', () => pedir());

/** Mantém ui coerente com os dados: o remoto pode mudar tudo a qualquer momento. */
const tem = (l, id) => l.some((x) => x.id === id);
const VALE = {
  ficha: (p) => p.nova || tem(E.fichas, p.id), adicionar: () => !!editor(), exercicioFicha: (p) => !!editor() && !!p.d && (!p.id || E.fichas.some((f) => tem(f.exercicios, p.id))), sessao: (p) => tem(E.sessoes, p.id), atividade: (p) => tem(E.atividades, p.id), atvForm: (p) => !!p.d && (!p.id || tem(E.atividades, p.id)),
  medida: (p) => !!p.d && (!p.id || tem(E.medidas, p.id)), objetivo: (p) => !!p.d && (!p.id || tem(E.objetivos, p.id)), proprio: (p) => !!p.d && (!p.id || tem(E.exerciciosProprios, p.id)), exercicio: (p) => !p.item || true,
};
const DE_SESSAO = ['lista', 'opcoes', 'trocar', 'finalizar', 'ajuste', 'como', 'obs', 'rir', 'carga', 'descanso'];
function arrumar() {
  const a = E.ativa;
  if (!a) { ui.s = null; ui.sessaoAberta = false; ui.definindo = null; } else arrumarSessao(a);
  const ruim = ui.pag.findIndex((p) => !Object.hasOwn(paginas, p.tipo) || (VALE[p.tipo] && !VALE[p.tipo](p)));
  if (ruim >= 0) ui.pag = ui.pag.slice(0, ruim);
  if (ui.resumo && !tem(E.sessoes, ui.resumo.sessaoId)) ui.resumo = null;
  if (ui.resumo) ui.resumo.recordes ??= [];
  if (ui.escolhida && (!tem(E.fichas, ui.escolhida.id) || !mesmoDia(ui.escolhida.em, agora()))) ui.escolhida = null;
  if (ui.aviso && agora() > ui.aviso.ate) ui.aviso = null;
  if (!E.atividadeAtiva) { ui.atvAberta = false; ui.atv = null; } else if (ui.atv) ui.atv.d ??= {};
  if (ui.atvAberta && !ui.atv) ui.atv = { d: {} };
  if (ui.resumoAtv && !tem(E.atividades, ui.resumoAtv.id)) ui.resumoAtv = null;
  if (!Object.hasOwn(ui, 'modalidade') || !ui.modalidade) ui.modalidade = 'corrida';
  const f = ui.folha;
  if (!f) return;
  if (!Object.hasOwn(folhas, f.tipo)) ui.folha = null;
  else if (DE_SESSAO.includes(f.tipo) && !ui.sessaoAberta) ui.folha = null;
  else if (f.tipo === 'descanso' && !ui.s.descanso) ui.folha = null;
  else if (f.tipo === 'descartar' && !a) ui.folha = null;
  else if (f.tipo === 'teclado' && (f.alvo === 'atv' ? !(ui.atvAberta && ui.atv) : f.alvo === 'serie' ? !serieExiste(f.volta?.id) : !ui.sessaoAberta)) ui.folha = null;
  else if (f.tipo === 'serie' && !serieExiste(f.id)) ui.folha = null;
  else if (f.tipo === 'ficha' && !tem(E.fichas, f.id)) ui.folha = null;
  else if (f.tipo === 'exercicioFicha' && !(editor() && E.fichas.some((x) => tem(x.exercicios, f.id)))) ui.folha = null;
  else if (f.tipo === 'excluirSessao' && !tem(E.sessoes, f.id)) ui.folha = null;
  else if (['atvOpcoes', 'atvDescartar'].includes(f.tipo) && !E.atividadeAtiva) ui.folha = null;
}

// ---------- relógio ----------
// O descanso é sempre "fim − agora": atrasos do timer não acumulam.
function pulso() {
  if (!iniciado) return;
  const s = ui.s, d = s?.descanso;
  if (d && d.resta === undefined && descansoRestante(d.fim, agora()) <= 0) acabarDescanso(false);
  const t = s?.tempo, ex = t && E.ativa?.exercicios.find((e) => e.id === t.exId);
  if (ex?.tipo === 'tempo' && ex.id === s.exId && t.pausas?.at(-1)?.ate !== null && duracaoAtiva(t, agora()) >= t.alvo) terminarTempo(t.alvo);
  const at = E.atividadeAtiva;
  if (at?.meta && ui.atv && !ui.atv.avisou && duracaoAtv() >= at.meta) { ui.atv.avisou = true; if (E.ajustes.som && duracaoAtv() < at.meta + 4 && document.visibilityState === 'visible') tocar(); }
  desenhar();
}
let batida = 0;
function bater() {
  if (document.visibilityState !== 'visible') return;
  batida++;
  const s = ui.s, perto = ui.sessaoAberta && (s?.descanso || s?.tempo), conta = s?.descanso || E.atividadeAtiva || ui.sessaoAberta || ui.resumo || ui.resumoAtv || ((G.esperaAte ?? 0) > agora() - 2000 && topo()?.tipo === 'garmin');
  if (perto || ui.atvAberta || (conta && batida % 4 === 0) || batida % 40 === 0) pulso();
}

// ---------- ações gerais ----------
/** Uma série removida só volta se for mais nova que a remoção. */
function comoNovo(texto) {
  const x = JSON.parse(texto), em = agora() + 1;
  for (const m of Object.values(x.meta)) { m.at = em; m.series = m.series?.map(() => em); }
  return JSON.stringify(x);
}
/** Sair de um formulário com mudanças pergunta antes. */
const mudou = () => { const p = topo(); return !!p?.orig && JSON.stringify(p.d) !== p.orig; };
folhas.sairForm = (f) => folha('Sair sem salvar?', h('p.apoio', {}, 'O que você mudou aqui ainda não foi salvo.'), h('div.acoes', {}, b('botao.botao--perigo.botao--largo', 'sairMesmo', `${f.acao}:${f.v ?? ''}`, {}, 'Descartar mudanças'), b('botao.botao--largo', 'fecharFolha', null, {}, 'Continuar editando')));
Object.assign(acoes, {
  aba: (v) => { if (mudou()) { abrirFolha('sairForm', { acao: 'aba', v }); return; } trocarAba(v); },
  voltar: () => { if (mudou()) { abrirFolha('sairForm', { acao: 'voltar' }); return; } voltar(); },
  sairMesmo: (v) => { const [a, x] = v.split(':'); ui.folha = null; if (a === 'aba') trocarAba(x); else voltar(); },
  folha: (v) => abrirFolha(v), explicar: (v) => abrirFolha('explicar', { id: v }), fecharFolha, fundo: fecharFolha, abrirPag: (v, dados) => { if (typeof dados === 'object' && dados && !(dados instanceof Element)) abrirPag(v, dados); else abrirPag(v, {}, PAGINAS_FIXAS[v]); ui.sessaoAberta = false; ui.atvAberta = false; },
  verMais: (v) => { const base = { bib: 30, add: 40, hist: 20, atv: 10, gar: 8, med: 6, exh: 5 }[v]; ui.tudo[v] = (Number(ui.tudo[v]) || base) + Math.max(20, base); },
  fecharAviso: () => { ui.aviso = null; },
  desfazerAviso: () => {
    const d = ui.aviso?.desfazer;
    ui.aviso = null;
    try {
      if (d?.backup) loja.importar(d.serie ? comoNovo(d.backup) : d.backup);
      if (d?.ordem) loja.reordenarFichas(d.ordem);
      if (d?.ficha) loja.salvarFicha(d.ficha);
      for (const id of d?.fichasNovas ?? []) loja.excluirFicha(id);
    } catch (e) { avisar(e.message); }
  },
  atualizarApp: () => { recarregar = true; versaoNova?.postMessage('assumir'); },
});
function executar(acao, v, el) {
  // Os − e + podem ser rápidos; o resto espera a troca de botão assentar.
  if (travada() && el?.closest('.sessao, .tela--sem-barra') && !el.closest('.passador, .topo, .avisos, .serie-faixa')) return;
  const r = acoes[acao]?.(v);
  if (r?.then) r.catch((e) => { console.warn(e); avisar('Não deu certo. Tente de novo.'); }).then(() => { pedir(); guardarUi(); });
  pedir(); guardarUi();
}

// ---------- eventos ----------
let ignorarClique = null, segurando = null;
app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || (el.dataset.a === 'fundo' && ev.target !== el)) return;
  if (ignorarClique === el) { ignorarClique = null; return; }
  ignorarClique = null;
  if (el.dataset.a === 'graf') { tocarGrafico(el, ev.clientX); return; }
  executar(el.dataset.a, el.dataset.v, el);
});
app.addEventListener('submit', (ev) => { ev.preventDefault(); if (ev.target.dataset.envio) { document.activeElement?.blur?.(); executar(ev.target.dataset.envio); } });
function soltar() { if (segurando) { clearTimeout(segurando.t); clearInterval(segurando.i); segurando = null; } }
app.addEventListener('pointerdown', (ev) => {
  soltar(); ignorarClique = null;
  const alca = ev.target.closest('.arrasta');
  if (alca && !ev.button) { arrastar(ev, alca); return; }
  const el = ev.target.closest('.passo');
  if (!el || ev.button) return;
  const s = segurando = {};
  s.t = setTimeout(() => {
    ignorarClique = el; // o toque longo já agiu: o clique que vem ao soltar não conta de novo
    const passo = () => { if (el.isConnected) executar(el.dataset.a, el.dataset.v, el); else soltar(); };
    passo();
    s.i = setInterval(passo, 90);
  }, 400);
});
for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, soltar);
app.addEventListener('pointerout', (ev) => { if (segurando && ev.target.closest('.passo') && !ev.relatedTarget?.closest?.('.passo')) soltar(); });
app.addEventListener('contextmenu', (ev) => { if (ev.target.closest('.passo, .arrasta')) ev.preventDefault(); });
/** Arrastar pela alça: o item segue o dedo e entra no lugar em que for solto. */
function arrastar(ev, alca) {
  const li = alca.closest('li'), ul = li.parentElement, itens = [...ul.children], de = itens.indexOf(li), y0 = ev.clientY, caixas = itens.map((x) => x.getBoundingClientRect()), linha = li.querySelector('.linha');
  let ate = de;
  ev.preventDefault();
  try { alca.setPointerCapture(ev.pointerId); } catch { /* segue sem captura */ }
  linha.classList.add('arrastando'); li.style.zIndex = 2; li.style.position = 'relative';
  const mover = (e) => {
    const dy = e.clientY - y0, meio = caixas[de].top + caixas[de].height / 2 + dy;
    li.style.transform = `translateY(${dy}px)`;
    ate = caixas.reduce((n, c, i) => (i < de && meio < c.top + c.height / 2 ? Math.min(n, i) : i > de && meio > c.top + c.height / 2 ? Math.max(n, i) : n), de);
    itens.forEach((x, i) => { if (x !== li) x.style.transform = i > de && i <= ate ? `translateY(${-caixas[de].height}px)` : i < de && i >= ate ? `translateY(${caixas[de].height}px)` : ''; });
  };
  const fim = (e) => {
    for (const [n, f] of [['pointermove', mover], ['pointerup', fim], ['pointercancel', fim]]) window.removeEventListener(n, f);
    linha.classList.remove('arrastando'); for (const x of itens) { x.style.transform = ''; x.style.zIndex = ''; x.style.position = ''; }
    if (e.type === 'pointerup' && ate !== de && editor()) { moverPara(de, ate); pedir(); }
  };
  for (const [n, f] of [['pointermove', mover], ['pointerup', fim], ['pointercancel', fim]]) window.addEventListener(n, f);
}
const partir = (i) => { const k = i.indexOf('.'); return [i.slice(0, k), i.slice(k + 1)]; };
const valorDe = (el) => (el.type === 'checkbox' ? el.checked : el.value);
campos.rasc = { input: (c, v) => { ui.rasc[c] = v; delete ui.tudo.bib; delete ui.tudo.add; } };
campos.ui = { change: (c, v) => { ui[c] = v; } };
app.addEventListener('input', (ev) => {
  const i = ev.target.dataset.i;
  if (!i || i.startsWith('arquivo.') || ev.target.type === 'checkbox') return; // a caixa só conta no change: redesenhar antes a desmarcaria
  const [g, c] = partir(i);
  campos[g]?.input?.(c, valorDe(ev.target));
  pedir(); guardarUi();
});
app.addEventListener('change', (ev) => {
  const i = ev.target.dataset.i;
  if (!i) return;
  const [g, c] = partir(i);
  if (g === 'arquivo') {
    const arqs = [...ev.target.files];
    ev.target.value = '';
    if (c === 'atividades') void importarArquivos(arqs); else if (c === 'foto') novaFoto(arqs[0]); else if (c === 'backup' && arqs[0]) arqs[0].text().then((t) => (ui.folha?.tipo === 'importar' ? importarTexto(t) : null), () => { if (ui.folha) ui.folha.erro = 'Não deu para ler este arquivo.'; }).then(pedir);
  } else campos[g]?.change?.(c, valorDe(ev.target));
  pedir(); guardarUi();
});
document.addEventListener('keydown', (ev) => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('g[role="button"]')) { ev.preventDefault(); executar(ev.target.dataset.a, ev.target.dataset.v, ev.target); return; }
  if (ev.key === 'Enter' && ev.target.matches?.('input') && !ev.target.form) { ev.target.blur(); return; }
  if (!ui.folha) return;
  if (ev.key === 'Escape') executar('fecharFolha');
  else if (ui.folha.tipo === 'teclado' && !ev.metaKey && !ev.ctrlKey) {
    const t = /^[0-9]$/.test(ev.key) ? ev.key : ev.key === ',' || ev.key === '.' ? ',' : ev.key === 'Backspace' ? 'apagar' : null;
    if (t) executar('tecla', t);
  }
});
window.addEventListener('hashchange', () => { if (iniciado && !ui.login && seguirEndereco()) { pedir(); guardarUi(); } });
let gestoTela = false;
document.addEventListener('pointerdown', () => {
  destravarSom();
  if (tela.recusada && !gestoTela) { gestoTela = true; tela.tentar = true; pedir(); } // alguns navegadores só aceitam após um toque
}, { capture: true, passive: true });
document.addEventListener('click', destravarSom, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { if (iniciado) guardar.ficha(); guardarUi(); return; }
  tela.tentar = true;
  retomarSom(); sincronizar(); pulso();
});
window.addEventListener('pagehide', guardarUi);
window.addEventListener('online', () => sincronizar());
window.addEventListener('resize', () => pedir());
let timerRolagem = null;
window.addEventListener('scroll', () => { clearTimeout(timerRolagem); timerRolagem = setTimeout(guardarUi, 250); }, { passive: true });

// ---------- conta ----------
const buscarGarmin = () => { if (G.ligado) void garmin.buscar(); };
let ligando = false;
async function conectarConta() {
  if (ligando || conexao === 'conectada') return;
  ligando = true;
  try {
    let adaptador = null;
    if (ARTIFACT) {
      definirConexao('esperando'); pedir();
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = await user?.id();
      adaptador = db && id ? adaptadorClaudeDb(db, id) : null;
    } else if (nuvem?.sessao()) adaptador = nuvem.adaptador();
    definirConexao(adaptador ? 'conectada' : 'sem');
    if (adaptador) loja.conectar(adaptador).catch((e) => console.warn('Sincronização:', e?.message)).then(buscarGarmin); // depois da conta: as exclusões já chegaram
  } catch { definirConexao('sem'); }
  ligando = false;
  relerLoja(); pedir();
}
function sincronizar() {
  if (conexao === 'conectada') loja.sincronizar().catch(() => {}).then(buscarGarmin); else void conectarConta();
}
ligar.conta = async (deNovo) => { if (deNovo && conexao === 'conectada') { await loja.sincronizar().catch(() => {}); return; } definirConexao('sem'); await conectarConta(); };
ligar.desligar = async () => { definirConexao('sem'); await loja.conectar(null).catch(() => {}); };
nuvem?.assinar((s) => { if (!s && conexao === 'conectada') { void ligar.desligar(); avisar('Sua sessão terminou. Entre de novo para sincronizar.'); } pedir(); });

// ---------- versão instalada (só fora do claude.ai) ----------
let recarregar = false;
async function registrarSw() {
  if (ARTIFACT || !('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recarregar) { recarregar = false; location.reload(); } });
  try {
    const r = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    const olhar = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { versaoNova = w; pedir(); } });
    if (r.waiting && navigator.serviceWorker.controller) { versaoNova = r.waiting; pedir(); }
    olhar(r.installing);
    r.addEventListener('updatefound', () => olhar(r.installing));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); });
  } catch { /* sem service worker o app continua, só não abre offline */ }
}

// ---------- partida ----------
function iniciar(vindo) {
  if (iniciado) return;
  const melhor = [vindo, lerUiGuardada()].map(lerUi).filter(Boolean).sort((x, y) => (y.em || 0) - (x.em || 0))[0];
  if (melhor) definirUi(melhor);
  for (const k of ['entrando', 'ocupado', 'lendoFoto', 'erroLogin']) delete ui.rasc[k];
  if (ui.folha) { delete ui.folha.lendo; delete ui.folha.salvando; if (ui.folha.tipo === 'foto') ui.folha = null; }
  ui.login = !!nuvem?.configurada && !nuvem.sessao() && !ui.semConta && !E.sessoes.length && !E.atividades.length && !E.ativa && !E.atividadeAtiva;
  iniciado = true;
  aprontar();
  if (location.hash.length > 1) seguirEndereco();
  desenhar();
  window.scrollTo(0, ui.rolagem || 0);
  if (editor()?.nome?.trim()) { guardar.ficha(); pedir(); }
  acompanharAviso();
  setInterval(bater, 250);
  void conectarConta();
  void registrarSw();
}
window.claude?.hot?.snapshot?.(estadoTela);
if (window.claude?.hot?.ready) {
  window.claude.hot.ready(iniciar);
  setTimeout(iniciar, 2000); // se ninguém responder, abre com o que está guardado aqui
} else iniciar(window.claude?.hot?.data);

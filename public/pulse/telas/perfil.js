import { h, icone, b } from '../motor.js';
import { fmtCarga } from '../dados.js';
import { csvSeries, csvAtividades, csvMedidas } from '../analise.js';
import * as fotos from '../fotos.js';
import { ARTIFACT, E, ui, loja, nuvem, acoes, folhas, paginas, campos, agora, pl, arred, limitar, dataLocal, fmtSeg, NOME_TIPO, TIPOS_PASSO, salvamento, salvarArquivo, avisar, abrirFolha, pedir, temSom, temTela, tela, destravarSom, tocar } from '../estado.js';
import { cab, secao, linha, folha, campo, chave, erroTxt, nota, segmentado, chips, telaDe, opcao } from './comum.js';
import { garminApoio } from './garmin.js';
import { esquecerFotos, garantirFotos, quantasFotos } from './corpo.js';

export function telaPerfil() {
  const nome = E.ajustes.nome.trim(), n = E.sessoes.length, s = nuvem?.sessao();
  return telaDe('perfil', { estreita: true }, h('h1.titulo', { key: 't' }, 'Perfil'), b('carta.perfil-topo', 'abrirPag', 'ajustes', { key: 'eu', 'aria-label': nome ? `${nome}. Editar` : 'Dizer o nome' }, h('span.avatar', {}, nome ? nome[0].toUpperCase() : icone('perfil', 'icone--g')), h('span.linha-texto', {}, h('strong', {}, nome || 'Como quer ser chamado?'), h('small', {}, n ? pl(n, 'treino registrado', 'treinos registrados') : 'Nenhum treino registrado ainda')), icone('avancar')),
    secao('Meus dados'), h('ul.lista', { key: 'l' }, linha('relogio', 'Garmin', garminApoio(), 'abrirPag', 'garmin'), linha('peso', 'Peso e medidas', 'Também fotos e objetivos', 'abrirPag', 'corpo'), linha('calendario', 'Histórico de treinos', n ? pl(n, 'treino feito', 'treinos feitos') : 'Ainda vazio', 'irHistorico'), linha('livro', 'Exercícios', 'Como fazer e criar os seus', 'abrirPag', 'biblioteca')),
    secao('Configurações'), h('ul.lista', { key: 'l2' }, linha('ajustes', 'Ajustes', 'Tema, descanso, metas e anilhas', 'abrirPag', 'ajustes'), !ARTIFACT && linha('perfil', 'Conta', s ? s.email : 'Entrar para sincronizar', 'abrirPag', 'conta'), linha('nuvem', 'Backup', 'Guardar ou trazer seus dados', 'abrirPag', 'backup')), h('p.apoio.estado-salvo', { key: 'salvo', role: 'status' }, icone(salvamento().erro ? 'nuvemFora' : 'nuvem', 'icone--p'), h('span', {}, salvamento().longo)));
}

// ---------- ajustes ----------
const contador = (c, rotulo, valor, apoio) => h('div.linha', { key: c }, h('span.linha-texto', {}, h('strong', {}, rotulo), apoio && h('small', {}, apoio)), h('div.passador.passador--mini', {}, b('passo', 'ajustar', `${c}:-1`, { 'aria-label': `Diminuir ${rotulo.toLowerCase()}` }, icone('menos')), h('output.passo-valor', {}, valor), b('passo', 'ajustar', `${c}:1`, { 'aria-label': `Aumentar ${rotulo.toLowerCase()}` }, icone('mais'))));
const ANILHAS = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const PASSOS = [0.5, 1, 1.25, 2, 2.5, 5, 10, 20];
paginas.ajustes = () => {
  const a = E.ajustes;
  return telaDe('ajustes', { estreita: true }, cab('Ajustes'), campo('aj.nome', 'Como quer ser chamado', ui.rasc['aj.nome'] ?? a.nome, { maxlength: 40, placeholder: 'Seu nome', autocomplete: 'given-name' }),
    h('div.campo', { key: 'tema' }, h('span.rotulo', {}, 'Tema'), segmentado('tema', [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Sistema']], a.tema, 'Tema', true)),
    secao('Treino'), h('div.lista', { key: 'l1' }, contador('metaSemana', 'Meta da semana', a.metaSemana ?? '–', a.metaSemana ? pl(a.metaSemana, 'treino por semana', 'treinos por semana') : 'Sem meta definida'), contador('descansoPadrao', 'Descanso padrão', fmtSeg(a.descansoPadrao), 'Para exercícios novos'), chave('aj.usarRpe', 'Registrar esforço (RPE)', a.usarRpe, 'De 6 a 10, opcional depois de cada série'), chave('aj.som', 'Som no fim do descanso', a.som, temSom ? 'Toca com o app aberto na tela' : 'Este navegador não toca sons', { disabled: !temSom }), chave('aj.telaAcesa', 'Manter a tela acesa', a.telaAcesa, !temTela ? 'Este navegador não permite' : tela.recusada ? 'O aparelho recusou agora. Bateria fraca costuma impedir.' : 'Durante o treino e o cardio', { disabled: !temTela })),
    secao('Equipamento'), h('div.lista', { key: 'l2' }, contador('barra', 'Peso da barra', `${fmtCarga(a.barra)} kg`, 'Entra no total da carga'), TIPOS_PASSO.map((t) => contador('passo.' + t, `Passo: ${t === 'corpo' ? 'carga extra' : NOME_TIPO[t].toLowerCase()}`, `${fmtCarga(a.passoPorTipo[t])} kg`))),
    h('fieldset.campo', { key: 'an' }, h('legend.rotulo', {}, 'Anilhas que sua academia tem'), chips('anilha', ANILHAS.map((p) => [p, `${fmtCarga(p)} kg`]), a.anilhas, 'Anilhas', true), h('small', {}, 'O app usa só estas para montar a barra.')));
};
campos.aj = {
  input: (c, v) => { if (c === 'nome') ui.rasc['aj.nome'] = v; },
  change: (c, v) => { if (c === 'nome') { loja.salvarAjustes({ nome: v.trim() }); delete ui.rasc['aj.nome']; return; } loja.salvarAjustes({ [c]: v }); if (c === 'som' && v) { destravarSom(); tocar(); } if (c === 'telaAcesa') tela.tentar = true; },
};

// ---------- backup ----------
let texto = null;
const dia = () => dataLocal(agora());
paginas.backup = () => {
  const s = salvamento(), oc = ui.rasc.ocupado;
  garantirFotos();
  return telaDe('backup', { estreita: true }, cab('Backup'), nota(s.longo, { ic: s.erro ? 'nuvemFora' : 'nuvem', key: 'sit' }),
    secao('Exportar'), h('div.lista', { key: 'e' }, opcao('baixar', 'Baixar backup', 'Arquivo JSON com tudo, menos fotos', 'baixar', 'json', { disabled: !!oc }), opcao('camera', 'Baixar backup com fotos', quantasFotos() ? `Inclui ${pl(quantasFotos(), 'foto', 'fotos')}. Guarde em lugar privado.` : 'Nenhuma foto guardada ainda', 'baixar', 'fotos', { disabled: !!oc }), opcao('copiar', 'Copiar como texto', 'Para colar em Notas ou em uma mensagem', 'folhaTexto')),
    secao('Planilhas'), h('div.lista', { key: 'c' }, opcao('treinos', 'Séries em CSV', pl(E.sessoes.reduce((t, x) => t + x.series.length, 0), 'série', 'séries'), 'baixar', 'series', { disabled: !!oc }), opcao('corrida', 'Cardio em CSV', pl(E.atividades.length, 'atividade', 'atividades'), 'baixar', 'atividades', { disabled: !!oc }), opcao('corpo', 'Medidas em CSV', pl(E.medidas.length, 'registro', 'registros'), 'baixar', 'medidas', { disabled: !!oc })),
    secao('Importar'), h('div.lista', { key: 'i' }, opcao('enviar', 'Importar backup', 'Completa seus dados atuais, sem apagar', 'folha', 'importar'), opcao('relogio', 'Importar atividades', 'FIT, TCX, GPX ou ZIP', 'garminArquivo')));
};
folhas.texto = (f) => { texto ??= JSON.stringify(JSON.parse(loja.exportar())); // em uma linha: colar fica rápido
  return folha('Backup em texto', h('p.apoio', {}, 'Copie tudo e guarde. Para recuperar, cole em Importar backup.'), h('textarea.entrada.texto-backup', { id: 'backup', readonly: true, 'aria-label': 'Texto do backup', value: texto }), f.msg && nota(f.msg, { ic: f.falha ? 'alerta' : 'certo', cls: f.falha ? 'nota--erro' : 'nota--lima' }), b('botao.botao--lima.botao--largo', 'copiarTexto', null, {}, icone('copiar'), 'Copiar tudo')); };
folhas.importar = (f) => folha('Importar backup', h('p.apoio', {}, 'Escolha o arquivo ou cole o texto. O que você já tem continua.'), h('label.botao.botao--lima.botao--largo.arquivo', {}, icone('enviar'), f.lendo ? 'Lendo…' : 'Escolher arquivo', h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', 'data-i': 'arquivo.backup', 'aria-label': 'Escolher arquivo de backup' })), campo('folha.texto', 'Ou cole o texto', f.texto, { tipo: 'texto', erro: f.erro, autocapitalize: 'off', spellcheck: 'false' }), b('botao.botao--largo', 'importar', null, { disabled: !!f.lendo }, 'Importar o texto'));
export async function importarTexto(t) {
  const f = ui.folha;
  if (!t?.trim()) { f.erro = 'Cole o texto do backup primeiro.'; return; }
  f.lendo = true; f.erro = undefined; pedir();
  try {
    const r = await fotos.restaurarCompleto(loja, t.trim());
    esquecerFotos(); ui.folha = null;
    const p = [[r.fichas, 'ficha', 'fichas'], [r.sessoes, 'treino', 'treinos'], [r.atividades, 'atividade', 'atividades'], [r.medidas, 'medida', 'medidas'], [r.objetivos, 'objetivo', 'objetivos'], [r.exerciciosProprios, 'exercício', 'exercícios'], [r.fotos?.novas, 'foto', 'fotos']].filter(([n]) => n).map((x) => pl(...x));
    avisar(p.length ? `Importado: ${p.join(', ')}` : 'O backup estava vazio');
  } catch (e) { f.erro = e.message; }
  f.lendo = false;
}

// ---------- conta ----------
paginas.conta = () => {
  const s = nuvem?.sessao();
  if (ARTIFACT) return telaDe('conta', { estreita: true }, cab('Conta'), nota(salvamento().longo, { ic: 'nuvem' }), h('p.apoio', { key: 'a' }, 'Aqui no Claude, os dados ficam guardados na sua conta do Claude.'));
  if (!nuvem?.configurada) return telaDe('conta', { estreita: true }, cab('Conta'), nota('Sincronização não configurada: cada aparelho guarda os próprios dados. Para levar a outro, use o backup.', { ic: 'nuvemFora' }), b('botao.botao--largo', 'abrirPag', 'backup', { key: 'b' }, 'Ir para o backup'));
  if (!s) return telaDe('conta', { estreita: true }, cab('Conta'), nota('Sem entrar, cada aparelho guarda só os próprios dados. Entre com o mesmo e-mail e senha do Nova para ter tudo no celular e no computador.', { ic: 'nuvemFora' }), formLogin());
  const g = salvamento();
  return telaDe('conta', { estreita: true }, cab('Conta'), h('div.carta.sincronia', { key: 's' }, h('div', { role: 'status' }, h('strong', {}, h('i.ponto', { class: g.erro ? 'ponto--erro' : '' }), g.curto), h('small', {}, g.longo)), b('botao.botao--p', 'sincConta', null, { 'aria-busy': E.sync === 'salvando' ? 'true' : null }, icone('sincronizar', 'icone--p'), 'Atualizar')),
    h('div.carta', { key: 'e' }, h('small.apoio', {}, 'Conectado como'), h('br'), h('strong', {}, s.email)), h('p.apoio', { key: 'f' }, 'As fotos de progresso não são sincronizadas: ficam só em cada aparelho.'), b('botao.botao--largo', 'folha', 'sair', { key: 'b' }, icone('sair'), 'Sair da conta'));
};
const formLogin = () => h('form.form-login', { key: 'login', 'data-envio': 'entrar', novalidate: true }, campo('login.email', 'E-mail', ui.rasc.email ?? '', { type: 'email', autocomplete: 'username', autocapitalize: 'off', inputmode: 'email' }), campo('login.senha', 'Senha', senha, { type: 'password', autocomplete: 'current-password' }), erroTxt(ui.rasc.erroLogin), h('button.botao.botao--lima.botao--gigante', { type: 'submit', disabled: !!ui.rasc.entrando }, ui.rasc.entrando ? 'Entrando…' : 'Entrar'));
/** A senha fica só na memória, nunca no estado salvo. */
let senha = '';
campos.login = { input: (c, v) => { if (c === 'senha') senha = v; else ui.rasc.email = v; ui.rasc.erroLogin = undefined; } };
export const telaLogin = () => h('main.login', { key: 'login' }, h('span.marca', {}, 'PULSE'), h('section.heroi', {}, h('h1', {}, 'Seu treino, em todo lugar.'), h('p', {}, 'Entre para sincronizar celular e computador.'), h('div.heroi-atleta', { 'aria-hidden': 'true' }, h('img', { src: './img/atleta.webp', alt: '' }))), formLogin(), b('botao.botao--nu.botao--largo', 'semConta', null, {}, 'Usar sem conta neste aparelho'), h('p.apoio.centro', {}, 'Sem conta, cada aparelho guarda só os próprios dados.'));
folhas.sair = () => folha('Sair da conta?', h('p.apoio', {}, 'O que está neste aparelho continua aqui, mas deixa de sincronizar.'), E.sync !== 'salvo' && nota('Ainda há mudanças que não foram enviadas.', { ic: 'alerta', cls: 'nota--erro' }), h('div.acoes', {}, b('botao.botao--perigo.botao--largo', 'sairConta', null, {}, 'Sair'), b('botao.botao--largo', 'fecharFolha', null, {}, 'Continuar conectado')));
export const ligar = { conta: async () => {}, desligar: async () => {} }; // app.js liga aqui a sincronização
Object.assign(acoes, {
  tema: (v) => { loja.salvarAjustes({ tema: v }); },
  anilha: (v) => { const p = Number(v), t = E.ajustes.anilhas; loja.salvarAjustes({ anilhas: t.includes(p) ? t.filter((x) => x !== p) : [...t, p] }); },
  ajustar: (v) => {
    const k = v.lastIndexOf(':'), c = v.slice(0, k), d = Number(v.slice(k + 1)), a = E.ajustes;
    if (c === 'metaSemana') { const n = (a.metaSemana ?? 0) + d; loja.salvarAjustes({ metaSemana: n < 1 ? null : Math.min(n, 14) }); } else if (c === 'descansoPadrao') loja.salvarAjustes({ descansoPadrao: limitar(a.descansoPadrao + d * 15, 0, 3600) }); else if (c === 'barra') loja.salvarAjustes({ barra: limitar(arred(a.barra + d), 0, 100) }); else { const t = c.slice(6), n = a.passoPorTipo[t]; loja.salvarAjustes({ passoPorTipo: { [t]: d > 0 ? PASSOS.find((p) => p > n) ?? n : PASSOS.findLast((p) => p < n) ?? n } }); }
  },
  baixar: async (v) => {
    ui.rasc.ocupado = true; pedir();
    try {
      if (v === 'json') await salvarArquivo(`pulse-${dia()}.json`, loja.exportar()); else if (v === 'fotos') await salvarArquivo(`pulse-com-fotos-${dia()}.json`, await fotos.backupCompleto(loja)); else await salvarArquivo(`pulse-${v}-${dia()}.csv`, { series: csvSeries, atividades: csvAtividades, medidas: csvMedidas }[v](E), 'text/csv;charset=utf-8');
      avisar('Arquivo pronto');
    } catch { avisar(v === 'json' ? 'O arquivo não foi salvo. Use Copiar como texto.' : 'O arquivo não foi salvo. Tente de novo.'); }
    ui.rasc.ocupado = false;
  },
  folhaTexto: () => { texto = null; abrirFolha('texto'); },
  copiarTexto: async () => { const f = ui.folha; try { await navigator.clipboard.writeText(texto); f.falha = false; f.msg = 'Copiado.'; } catch { const t = document.getElementById('backup'); t?.focus(); t?.setSelectionRange(0, t.value.length); f.falha = true; f.msg = 'Não deu para copiar sozinho. O texto está selecionado: use Copiar do aparelho.'; } },
  importar: () => importarTexto(ui.folha.texto),
  entrar: async () => {
    const email = (ui.rasc.email ?? '').trim();
    if (ui.rasc.entrando) return;
    if (!/^\S+@\S+\.\S+$/.test(email) || !senha) { ui.rasc.erroLogin = 'Escreva o e-mail e a senha.'; return; }
    ui.rasc.entrando = true; ui.rasc.erroLogin = undefined; pedir();
    try { await nuvem.entrar(email, senha); senha = ''; ui.login = false; ui.semConta = true; await ligar.conta(); avisar('Conta conectada'); } catch (e) { ui.rasc.erroLogin = e.message; }
    ui.rasc.entrando = false;
  },
  semConta: () => { ui.login = false; ui.semConta = true; senha = ''; },
  sairConta: async () => { ui.folha = null; try { await nuvem.sair(); } catch { /* sai deste aparelho de qualquer jeito */ } await ligar.desligar(); avisar('Você saiu da conta'); },
  sincConta: () => ligar.conta(true),
});

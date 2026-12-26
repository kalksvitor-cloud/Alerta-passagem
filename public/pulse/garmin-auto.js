// Fonte única dos dados do Garmin que o serviço garmin-treino guarda no Supabase do dono. O app só lê e pede sincronização;
// a chave do Garmin nunca passa por aqui.
//
//   criarGarmin({ mcp | nuvem, local, loja, agora }) -> { estado, assinar, ligar, desligar, buscar, pedirSincronizacao }
//     mcp:   objeto com callTool, promessa dele ou função que o devolve (artifact: () => window.claude.use('mcp'))
//     nuvem: o de nuvem.js (PWA)
//     loja:  se vier, as atividades novas entram nela com {automatico: true} (não duplica nem traz de volta as excluídas)
const CONECTOR = 'Supabase', PROJETO = 'whftrpqbsyqtxnocgcla';
export const CHAVE_AUTO = 'treino:garmin-auto', CHAVE_PAINEL = 'treino:garmin-painel';
const INTERVALO = 15 * 60000, DIAS = 365;
const PEDIDO = 'select treino.pedir_garmin() as dados';
const consulta = (dias) => `select treino.garmin_painel(${Math.min(1825, Math.max(1, Math.trunc(dias) || DIAS))}) as dados`;
const TIPOS = ['corrida', 'esteira', 'trilha', 'bicicleta', 'escada', 'outra', 'caminhada', 'natacao', 'eliptico', 'musculacao'];
const falha = (code, msg = code) => { throw Object.assign(new Error(msg), { code }); };
const ehObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// ---------- leitura ----------
/** A resposta do conector vem como texto, com o JSON entre marcas de "dado não confiável": aqui só se lê o JSON. */
function lerLinhas(payload) {
  let x = payload;
  if (typeof x === 'string' && x.trim().startsWith('{')) x = JSON.parse(x);
  if (ehObjeto(x) && typeof x.result === 'string') x = x.result;
  if (typeof x === 'string') {
    const m = /<untrusted-data-[\w-]+>\r?\n(\[[\s\S]*\])\r?\n<\/untrusted-data-/.exec(x);
    x = JSON.parse(m ? m[1] : x);
  }
  return Array.isArray(x) ? x[0]?.dados : ehObjeto(x) && 'dados' in x ? x.dados : x;
}
const num = (v) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null; };
const txt = (v, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const NUM_ATIVIDADE = ['inicio', 'duracao', 'distancia', 'subida', 'fc_media', 'fc_max', 'calorias', 'cadencia', 'efeito_aerobico', 'efeito_anaerobico', 'carga_treino', 'series', 'reps'];
const NUM_DIA = ['passos', 'meta_passos', 'distancia', 'andares', 'kcal_total', 'kcal_ativas', 'fc_repouso', 'fc_min', 'fc_max', 'estresse', 'bateria_min', 'bateria_max',
  'min_moderados', 'min_vigorosos', 'sono_seg', 'sono_profundo', 'sono_leve', 'sono_rem', 'sono_acordado', 'sono_nota', 'sono_inicio', 'sono_fim', 'hrv', 'hrv_semana',
  'hrv_base_min', 'hrv_base_max', 'vo2max', 'peso_kg', 'respiracao', 'spo2'];
const numeros = (o, campos) => Object.fromEntries(campos.map((k) => [k, num(o[k])]));
const COLUNAS_ANTIGAS = ['externo_id', 'tipo', 'nome', 'inicio', 'duracao', 'distancia', 'subida', 'fc_media', 'fc_max'];

function lerAtividade(a) {
  if (Array.isArray(a)) a = Object.fromEntries(COLUNAS_ANTIGAS.map((k, i) => [k, a[i]])); // formato da primeira versão do serviço
  if (!ehObjeto(a) || !txt(a.externo_id)) return null;
  const n = numeros(a, NUM_ATIVIDADE);
  if (!(n.inicio > 0) || !(n.duracao > 0)) return null;
  return {
    externo_id: txt(a.externo_id), tipo: TIPOS.includes(a.tipo) ? a.tipo : 'outra', chave: txt(a.chave, 60), nome: txt(a.nome), ...n,
    exercicios: Array.isArray(a.exercicios) && a.exercicios.length ? a.exercicios.filter(ehObjeto).slice(0, 60).map((e) => ({
      categoria: txt(e.categoria, 60), sub: txt(e.sub, 60), ...numeros(e, ['series', 'reps', 'peso_max_g', 'volume']),
    })) : null,
  };
}
const dentro = (v, min, max) => (v !== null && v >= min && v <= max ? Math.round(v) : null);
/** Atividade do Garmin -> Atividade do app, ou null se não couber (musculação fica só na página Garmin). */
export function paraAtividade(a) {
  const duracao = Math.max(1, Math.round(a.duracao));
  if (a.tipo === 'musculacao' || duracao > 7 * 86400) return null;
  return {
    tipo: a.tipo, nome: a.nome ?? undefined, inicio: Math.round(a.inicio), duracao, distancia: dentro(a.distancia, 1, 2000000), subida: dentro(a.subida, 0, 30000),
    inclinacao: null, nivel: null, fcMedia: dentro(a.fc_media, 20, 260), fcMax: dentro(a.fc_max, 20, 260), calorias: dentro(a.calorias, 1, 50000),
    nota: '', origem: 'garmin', externoId: a.externo_id,
  };
}
/** -> {sucesso, tentativa, erro, partes, atividades (prontas para a loja), painel: {atividades, dias}}; mais recente primeiro. */
export function lerResposta(payload) {
  const d = lerLinhas(payload);
  if (!ehObjeto(d) || !Array.isArray(d.atividades)) falha('resposta', 'resposta');
  const treinos = d.atividades.map(lerAtividade).filter(Boolean).sort((a, b) => b.inicio - a.inicio);
  const dias = (Array.isArray(d.dias) ? d.dias : []).filter((x) => ehObjeto(x) && /^\d{4}-\d\d-\d\d$/.test(x.dia))
    .map((x) => ({ dia: x.dia, ...numeros(x, NUM_DIA), hrv_status: txt(x.hrv_status, 40) })).sort((a, b) => (a.dia < b.dia ? 1 : -1));
  const e = ehObjeto(d.estado) ? d.estado : {};
  return {
    sucesso: num(e.sucesso), tentativa: num(e.tentativa), erro: txt(e.erro, 60),
    partes: Object.fromEntries(Object.entries(ehObjeto(e.partes) ? e.partes : {}).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.slice(0, 60)])),
    atividades: treinos.map(paraAtividade).filter(Boolean), painel: { atividades: treinos, dias },
  };
}
export async function buscarNoSupabase(mcp, dias = DIAS) {
  const r = await mcp.callTool(CONECTOR, 'execute_sql', { project_id: PROJETO, query: consulta(dias) });
  return lerResposta(r.payload);
}

/** Frase para a pessoa; `codigo` é o do conector, o da nuvem ou o que o serviço guardou. */
export function explicar(codigo) {
  if (codigo === 'sem_chave') return 'Falta colar a chave do Garmin no Supabase.';
  if (codigo === 'chave_recusada') return 'O Garmin recusou a chave. Ela pode ter vencido: crie outra e troque no Supabase.';
  if (['consent_required', 'not_granted', 'approval_required', 'cancelled'].includes(codigo)) return 'O acesso ao Supabase não foi permitido. Toque em Buscar agora para tentar de novo.';
  if (codigo === 'needs_reauth') return 'A conexão do Supabase no Claude venceu. Conecte de novo nas configurações do Claude.';
  if (['server_not_connected', 'server_not_found', 'selection_required', 'not_in_manifest', 'sem_mcp'].includes(codigo)) return 'Não achei a conexão do Supabase no Claude por aqui.';
  if (codigo === 'sem_login') return 'Entre na sua conta para ver os dados do Garmin.';
  if (codigo === 'offline') return 'Sem internet agora. Os dados mostrados são os da última leitura.';
  if (codigo === 'garmin_429') return 'O Garmin pediu para esperar um pouco. O serviço tenta de novo em até uma hora.';
  if (codigo === 'garmin_401' || codigo === 'garmin_403') return 'O Garmin não autorizou a leitura. Se continuar, crie outra chave e troque no Supabase.';
  if (/^garmin_|^sem_token$|^resposta_inesperada$/.test(codigo)) return 'O Garmin não respondeu direito. O serviço tenta de novo em até uma hora.';
  return 'Não consegui buscar agora. Tente de novo daqui a pouco.';
}

// ---------- fonte ----------
export function criarGarmin({ mcp = null, nuvem = null, local = null, loja = null, agora = () => Date.now(), esperar = (ms) => new Promise((r) => { setTimeout(r, ms); }) } = {}) {
  const ler = (k) => { try { const x = JSON.parse(local?.getItem(k) || 'null'); return ehObjeto(x) ? x : {}; } catch { return {}; } };
  const guardar = (k, v) => { try { local?.setItem(k, JSON.stringify(v)); } catch { /* vale até fechar */ } };
  const ouvintes = new Set();
  const g = ler(CHAVE_AUTO), p = ler(CHAVE_PAINEL);
  let e = {
    ligado: g.ligado === true, em: num(g.em) ?? 0, sucesso: num(g.sucesso), tentativa: num(g.tentativa), erro: txt(g.erro), partes: ehObjeto(g.partes) ? g.partes : {},
    esperaAte: num(g.esperaAte), buscando: false, pedindo: false, atividades: [], dias: [],
  };
  let temPainel = Array.isArray(p.atividades); // sem ele (primeira vez nesta versão), não espera os 15 min
  // O painel guardado passa pela mesma leitura: serve para abrir sem internet.
  try { if (Array.isArray(p.atividades)) { const r = lerResposta(JSON.stringify([{ dados: p }])).painel; e = { ...e, ...r }; } } catch { /* começa vazio */ }

  const estado = () => ({ ...e });
  function mudar(novo, painel = false) {
    e = { ...e, ...novo };
    const { ligado, em, sucesso, tentativa, erro, partes, esperaAte } = e;
    guardar(CHAVE_AUTO, { ligado, em, sucesso, tentativa, erro, partes, esperaAte });
    if (painel) temPainel = true;
    if (painel) guardar(CHAVE_PAINEL, { atividades: e.atividades, dias: e.dias });
    for (const fn of [...ouvintes]) { try { fn(estado()); } catch (x) { console.error(x); } }
  }
  const codigo = (x) => (typeof x?.code === 'string' ? x.code : 'falha');
  async function conector() {
    const m = typeof mcp?.callTool === 'function' ? mcp : typeof mcp === 'function' ? await mcp() : await mcp;
    return typeof m?.callTool === 'function' ? m : falha('sem_mcp');
  }
  const lerPainel = async (dias) => (nuvem ? lerResposta(await nuvem.rpc('treino_garmin_painel', { dias })) : buscarNoSupabase(await conector(), dias));

  let rodando = null;
  /**
   * Com `pedido`, a pessoa tocou no botão (e a busca automática fica ligada); sem ele, só roda se já estiver ligada e a
   * última leitura tiver mais de 15 min. Nunca rejeita: o erro fica em estado().erro. -> {novas, repetidas, erro, buscou}
   */
  function buscar({ pedido = false, dias = DIAS } = {}) {
    if (rodando) return rodando;
    const passou = agora() - e.em;
    if (!pedido && (!e.ligado || (temPainel && passou >= 0 && passou < INTERVALO))) return Promise.resolve({ novas: 0, repetidas: 0, erro: null, buscou: false });
    rodando = (async () => {
      mudar({ buscando: true });
      let r = { novas: 0, repetidas: 0 }, erro = null;
      try {
        const { sucesso, tentativa, partes, atividades, painel, erro: doServico } = await lerPainel(dias);
        erro = doServico;
        mudar({ ligado: true, sucesso, tentativa, partes, erro, ...painel }, true);
        // Uma a uma: uma linha estranha não impede as outras de entrar.
        if (loja && atividades.length) {
          try { r = loja.importarAtividades(atividades, { automatico: true }); } catch {
            for (const a of atividades) { try { const u = loja.importarAtividades([a], { automatico: true }); r.novas += u.novas; r.repetidas += u.repetidas; } catch { /* fica só na página Garmin */ } }
          }
        }
      } catch (x) { erro = codigo(x); }
      rodando = null;
      mudar({ em: agora(), erro, buscando: false });
      return { ...r, erro, buscou: true };
    })();
    return rodando;
  }
  /**
   * Pede ao serviço uma ida ao Garmin (no máximo uma a cada 5 min) e acompanha por cerca de 40 s até chegar.
   * -> {pedido, espera (s), concluido, novas, erro}
   */
  async function pedirSincronizacao() {
    if (e.pedindo) return { pedido: false, espera: 0, concluido: false, novas: 0, erro: null };
    mudar({ pedindo: true });
    try {
      const antes = e.tentativa;
      const r = nuvem ? lerLinhas(await nuvem.rpc('treino_pedir_garmin', {})) : lerLinhas((await (await conector()).callTool(CONECTOR, 'execute_sql', { project_id: PROJETO, query: PEDIDO })).payload);
      if (!ehObjeto(r) || typeof r.pedido !== 'boolean') falha('resposta');
      const espera = r.pedido ? 300 : Math.max(0, num(r.espera) ?? 0);
      mudar({ ligado: true, esperaAte: agora() + espera * 1000 });
      let novas = 0, erro = null, concluido = false;
      for (const s of r.pedido ? [5, 8, 12, 15] : [0]) {
        if (s) await esperar(s * 1000);
        if (rodando) await rodando; // uma leitura automática pode ter começado antes do pedido
        const b = await buscar({ pedido: true });
        novas += b.novas; erro = b.erro;
        concluido = r.pedido && e.tentativa !== null && e.tentativa !== antes;
        if (concluido) break;
      }
      mudar({ pedindo: false });
      return { pedido: r.pedido, espera, concluido, novas, erro };
    } catch (x) {
      const erro = codigo(x);
      mudar({ pedindo: false, erro });
      return { pedido: false, espera: 0, concluido: false, novas: 0, erro };
    }
  }
  return {
    estado, buscar, pedirSincronizacao,
    assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    ligar: () => buscar({ pedido: true }),
    desligar() { mudar({ ligado: false }); },
  };
}

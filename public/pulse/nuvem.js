// Conta e banco na PWA: login por e-mail e senha no Supabase do dono, direto por fetch, sem biblioteca.
//
//   criarNuvem({url, chave, local}) -> { configurada, entrar, sair, sessao, assinar, adaptador, rpc, fotos: null }
//   sessao()    -> {id, email} | null (síncrono)
//   adaptador() -> {listar, ler, gravar} para loja.conectar, como adaptadorClaudeDb
//   Erros têm `code`: 'sem_login', 'offline', 'credenciais', 'nao_configurada', 'servidor', 'limite'.
// `fotos` é null de propósito: as fotos de progresso ficam só no aparelho (fotos.js).
const CHAVE_LOCAL = 'treino:nuvem', FOLGA = 90, PAGINA = 1000;
const falha = (code, msg) => { throw Object.assign(new Error(msg), { code }); };

export function criarNuvem({ url = '', chave = '', local = null, buscar = (...a) => globalThis.fetch(...a), agora = () => Date.now(), limiteMs = 20000 } = {}) {
  const base = String(url).trim().replace(/\/+$/, '');
  const configurada = /^https:\/\//.test(base) && !!chave;
  const ouvintes = new Set();
  let memoria = null, soMemoria = false; // para quando o armazenamento local não funciona
  function ler() {
    let s = memoria;
    if (!soMemoria) try { const t = local?.getItem(CHAVE_LOCAL); if (t !== null && t !== undefined) s = t ? JSON.parse(t) : null; } catch { /* fica o da memória */ }
    return typeof s?.token === 'string' && typeof s.renovar === 'string' && s.id && s.url === base ? s : null;
  }
  function guardar(s) {
    const antes = sessao();
    memoria = s;
    try { local?.setItem(CHAVE_LOCAL, s ? JSON.stringify(s) : ''); soMemoria = !local; } catch { soMemoria = true; /* vale até fechar */ }
    if (antes?.id !== sessao()?.id) for (const fn of [...ouvintes]) { try { fn(sessao()); } catch (e) { console.error(e); } }
  }
  function sessao() { const s = ler(); return s ? { id: s.id, email: s.email } : null; }

  async function pedir(caminho, { metodo = 'GET', corpo, token, cabecalhos = {} } = {}) {
    if (!configurada) falha('nao_configurada', 'A conta na nuvem ainda não foi configurada.');
    const c = new AbortController(), t = setTimeout(() => c.abort(), limiteMs);
    try {
      const r = await buscar(base + caminho, {
        method: metodo, signal: c.signal, cache: 'no-store', credentials: 'omit',
        headers: { apikey: chave, ...(token && { Authorization: `Bearer ${token}` }), ...(corpo !== undefined && { 'Content-Type': 'application/json' }), ...cabecalhos },
        ...(corpo !== undefined && { body: JSON.stringify(corpo) }),
      });
      const texto = await r.text();
      let dado = null;
      try { dado = texto ? JSON.parse(texto) : null; } catch { if (r.ok) falha('servidor', 'O servidor deu uma resposta inesperada.'); }
      return { ok: r.ok, status: r.status, dado };
    } catch (e) {
      if (typeof e?.code === 'string') throw e;
      return falha('offline', 'Sem conexão com o servidor. Confira a internet e tente de novo.');
    } finally { clearTimeout(t); }
  }
  function montar(d) {
    if (!d?.access_token || !d.refresh_token || !d.user?.id) falha('servidor', 'O servidor deu uma resposta inesperada.');
    return { url: base, token: d.access_token, renovar: d.refresh_token, vence: Math.floor(agora() / 1000) + (Number(d.expires_in) || 3600), id: d.user.id, email: d.user.email ?? '' };
  }
  async function entrar(email, senha) {
    const e = String(email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) falha('credenciais', 'Confira o e-mail.');
    if (typeof senha !== 'string' || !senha) falha('credenciais', 'Digite a senha.');
    const r = await pedir('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email: e, password: senha } });
    if (r.status === 429) falha('limite', 'Muitas tentativas seguidas. Espere alguns minutos.');
    if (r.status === 400 || r.status === 401 || r.status === 422) falha('credenciais', r.dado?.error_code === 'email_not_confirmed' ? 'Confirme o e-mail antes de entrar.' : 'E-mail ou senha incorretos.');
    if (!r.ok) falha('servidor', 'O servidor não respondeu direito. Tente de novo daqui a pouco.');
    guardar(montar(r.dado));
    return sessao();
  }
  async function sair() {
    const s = ler();
    guardar(null); // primeiro aqui: sem internet também sai
    if (s) { try { await pedir('/auth/v1/logout?scope=local', { metodo: 'POST', token: s.token }); } catch { /* o token vence sozinho */ } }
  }

  let renovando = null; // o token de renovação só vale uma vez: nunca dois pedidos ao mesmo tempo
  function renovar(usado) {
    renovando ??= (async () => {
      const s = ler() ?? falha('sem_login', 'Entre na sua conta para sincronizar.');
      if (s.token !== usado) return s; // outra aba já renovou
      const r = await pedir('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', corpo: { refresh_token: s.renovar } });
      const atual = ler();
      if (atual?.renovar !== s.renovar) return atual ?? falha('sem_login', 'Você saiu da conta.'); // saiu, ou outra aba renovou, durante o pedido
      if (r.ok) { const novo = montar(r.dado); guardar(novo); return novo; }
      if (r.status === 429 || r.status >= 500) falha('servidor', 'O servidor não respondeu direito. Tente de novo daqui a pouco.');
      guardar(null);
      return falha('sem_login', 'Sua sessão terminou. Entre de novo.');
    })().finally(() => { renovando = null; });
    return renovando;
  }
  async function autenticado(caminho, opcoes, idEsperado) {
    let s = ler() ?? falha('sem_login', 'Entre na sua conta para sincronizar.');
    if (s.vence - FOLGA <= agora() / 1000) s = await renovar(s.token);
    const conferir = () => { if (idEsperado && s.id !== idEsperado) falha('sem_login', 'A conta mudou. Abra o app de novo.'); };
    conferir();
    let r = await pedir(caminho, { ...opcoes, token: s.token });
    if (r.status === 401) { s = await renovar(s.token); conferir(); r = await pedir(caminho, { ...opcoes, token: s.token }); }
    if (r.status === 401) falha('sem_login', 'Sua sessão terminou. Entre de novo.');
    if (r.status === 429) falha('limite', 'Muitos pedidos seguidos. Espere um pouco.');
    if (!r.ok) falha('servidor', 'O servidor não respondeu direito. Tente de novo daqui a pouco.');
    return r.dado;
  }

  function adaptador() {
    const { id: dono } = sessao() ?? falha('sem_login', 'Entre na sua conta para sincronizar.');
    const T = '/rest/v1/treino_docs';
    return {
      async listar() {
        const docs = [];
        // Continua até vir vazio: o servidor pode ter um limite por página menor que o pedido.
        for (let ultimo = null; ;) {
          const l = await autenticado(`${T}?select=id,doc&order=id.asc&limit=${PAGINA}${ultimo === null ? '' : `&id=gt.${encodeURIComponent(ultimo)}`}`, {}, dono);
          if (!Array.isArray(l)) falha('servidor', 'O servidor deu uma resposta inesperada.');
          if (!l.length) break;
          for (const x of l) docs.push({ id: x.id, dado: x.doc });
          if (l.at(-1).id === ultimo) falha('servidor', 'O servidor deu uma resposta inesperada.');
          ultimo = l.at(-1).id;
        }
        return { docs, confiavel: true };
      },
      async ler(id) {
        const l = await autenticado(`${T}?select=doc&id=eq.${encodeURIComponent(id)}&limit=1`, {}, dono);
        return l?.[0]?.doc ?? null;
      },
      async gravar(id, dado) {
        await autenticado(`${T}?on_conflict=user_id,id`, { metodo: 'POST', corpo: [{ id, doc: dado }], cabecalhos: { Prefer: 'resolution=merge-duplicates,return=minimal' } }, dono);
      },
    };
  }
  return {
    configurada, entrar, sair, sessao, adaptador, fotos: null,
    assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    rpc: (nome, args = {}) => (/^[a-z_][a-z0-9_]*$/.test(nome) ? autenticado(`/rest/v1/rpc/${nome}`, { metodo: 'POST', corpo: args }) : falha('servidor', 'Função inválida.')),
  };
}

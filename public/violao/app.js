/* Meu Violão — caderno de estudos. Sem dependências, sem servidor: tudo fica no aparelho. */
(function () {
  'use strict';

  // ================= Utilidades musicais =================
  const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const CROMATICA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BEMOIS = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };
  const CORDAS = ['E', 'A', 'D', 'G', 'B', 'E']; // da 6ª para a 1ª
  const CORDAS_PC = [4, 9, 2, 7, 11, 4];
  const CORDAS_MIDI = [40, 45, 50, 55, 59, 64];
  
  const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pcDe = (n) => (NAT[n[0]] + [...n.slice(1)].reduce((t, c) => t + (c === '#' ? 1 : -1), 0) + 12) % 12;
  const simb = (n) => n[0] + n.slice(1).replace(/#/g, '♯').replace(/b/g, '♭');
  // Cores fixas por nota (naturais fortes, sustenidos em tom claro)
  const COR_NAT = { C: '#e5484d', D: '#f2711c', E: '#d9a400', F: '#2fa45c', G: '#12a594', A: '#3e63dd', B: '#8e4ec6' };
  const corNota = (pc) => {
    const n = CROMATICA[pc];
    return n.length === 1 ? { bg: COR_NAT[n], fg: '#fff' } : { bg: COR_NAT[n[0]] + '40', fg: '#3b3950' };
  };
  const nomeNota = (n) => NOMES_NOTAS[n[0]] + (n[1] === '#' ? ' sustenido' : n[1] === 'b' ? ' bemol' : '');
  const raizDe = (id) => id.match(/^[A-G][#b]?/)[0];
  const cifra = (id) => (ACORDES[id].tipo === 'dim' ? simb(raizDe(id)) + '°' : simb(id));
  const TIPO_NOME = { maior: 'maior', menor: 'menor', dim: 'diminuto' };
  const nomeAcorde = (id) => nomeNota(raizDe(id)) + ' ' + TIPO_NOME[ACORDES[id].tipo];
  const nomeNotaPc = (pc) => {
    const n = CROMATICA[pc];
    return BEMOIS[n] ? `${simb(n)} / ${simb(BEMOIS[n])}` : simb(n);
  };

  // ================= Estado salvo no aparelho =================
  const CHAVE = 'meu-violao-v1';
  const estado = Object.assign({ recentes: [], aulas: {}, anotacoes: [] }, ler());
  // Remove do histórico acordes/aulas que não existem mais no conteúdo
  estado.recentes = estado.recentes.filter((r) => (r.tipo === 'acorde' ? ACORDES[r.id] : r.tipo === 'aula' ? AULAS.some((x) => x.id === r.id) : CAMPOS.some((x) => x.id === r.id)));
  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; } }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { toast('Não foi possível salvar no aparelho'); } }
  function registrarVisita(tipo, id, titulo, rota) {
    estado.recentes = estado.recentes.filter((r) => r.rota !== rota);
    estado.recentes.unshift({ tipo, id, titulo, rota, quando: Date.now() });
    estado.recentes = estado.recentes.slice(0, 8);
    salvar();
  }

  // ================= Ícones =================
  const ICONES = {
    inicio: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    acordes: 'M6 3h12v18H6zM6 8.5h12M6 14h12M10 3v18M14 3v18',
    campos: 'M3 20h4v-4h4v-4h4V8h4V4h2',
    braco: 'M3 5h18M3 9.67h18M3 14.33h18M3 19h18M8 3v18M15 3v18',
    estudar: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
    anotar: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
    voltar: 'M15 18l-6-6 6-6',
    seta: 'M9 18l6-6-6-6',
    check: 'M20 6 9 17l-5-5',
    dica: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
    alerta: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    notas: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    baixar: 'M12 3v12M7 10l5 5 5-5M5 21h14',
    subir: 'M12 15V3M7 8l5-5 5 5M5 21h14',
    reiniciar: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
    treino: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    metronomo: 'M9 3h6l4 18H5zM12 17l5-11M8 14h8',
    capo: 'M3 9h18v5H3zM6 14v7M10 14v7M14 14v7M18 14v7M6 3v6M10 3v6M14 3v6M18 3v6',
    tela: 'M12 3v1M12 20v1M4.2 4.2l.7.7M19.1 19.1l.7.7M3 12h1M20 12h1M4.2 19.8l.7-.7M19.1 4.9l.7-.7M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[n]}"/></svg>`;
  const icPausa = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>';
  const icPlay = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rotaAcorde = (id) => '#/acordes/' + encodeURIComponent(id);

  // ================= Diagrama de acorde (SVG), no estilo da apostila =================
  // ⊙ = fundamental · ○ = solta · ✕ = não tocar · nota de cada corda embaixo
  function svgAcorde(id, forma, opt) {
    opt = opt || {};
    const a = ACORDES[id];
    const { casas, dedos } = forma;
    const usadas = casas.filter((c) => c > 0);
    const base = forma.inicio || (usadas.length && Math.max(...usadas) > 5 ? Math.min(...usadas) : 1);
    const N = 5, x0 = 40, dx = 24, y0 = 44, dy = 38;
    const alt = y0 + N * dy + 30;
    const xs = (i) => x0 + i * dx;
    const ys = (casa) => y0 + (casa - base + 0.5) * dy;
    const raiz = pcDe(a.notas[0]);
    const grafia = {};
    a.notas.forEach((n) => (grafia[pcDe(n)] = n));
    // opt.semRaiz / opt.semNotas: usados só no treino, para não entregar a resposta
    const cordaRaiz = opt.semRaiz ? -1 : casas.findIndex((c, i) => c >= 0 && (CORDAS_PC[i] + c) % 12 === raiz);
    const roxo = '#6a4cf5';
    let s = `<svg viewBox="0 0 200 ${alt}" role="img" aria-label="${esc(opt.titulo || nomeAcorde(id))}" font-family="inherit">`;

    for (let k = 0; k <= N; k++) s += `<line x1="${x0}" x2="${xs(5)}" y1="${y0 + k * dy}" y2="${y0 + k * dy}" stroke="#cfcbe0" stroke-width="2"/>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${xs(i)}" x2="${xs(i)}" y1="${y0}" y2="${y0 + N * dy}" stroke="#8d8aa3" stroke-width="${(2.6 - i * 0.3).toFixed(1)}"/>`;
    if (base === 1) s += `<rect x="${x0 - 2}" y="${y0 - 6}" width="${dx * 5 + 4}" height="7" rx="2" fill="#2b2940"/>`;
    else s += `<text x="${x0 - 18}" y="${y0 + dy / 2 + 6}" text-anchor="end" font-size="17" font-weight="700" fill="#6b6a80">${base}</text>`;

    casas.forEach((c, i) => {
      const x = xs(i), y = 24;
      if (c < 0) s += `<path d="M${x - 6} ${y - 6}l12 12M${x + 6} ${y - 6}l-12 12" stroke="#a5a2b8" stroke-width="2.4" stroke-linecap="round"/>`;
      else if (c === 0 && i === cordaRaiz) s += `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${roxo}" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="3" fill="${roxo}"/>`;
      else if (c === 0) s += `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#6b6a80" stroke-width="2.2"/>`;
    });
    casas.forEach((c, i) => {
      if (c <= 0) return;
      const x = xs(i), y = ys(c), eRaiz = i === cordaRaiz;
      s += eRaiz
        ? `<circle cx="${x}" cy="${y}" r="12.5" fill="#fff" stroke="${roxo}" stroke-width="2.6"/>`
        : `<circle cx="${x}" cy="${y}" r="13" fill="${roxo}"/>`;
      if (dedos[i]) s += `<text x="${x}" y="${y + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="${eRaiz ? roxo : '#fff'}">${dedos[i]}</text>`;
    });
    if (!opt.semNotas) casas.forEach((c, i) => {
      if (c < 0) return;
      const n = grafia[(CORDAS_PC[i] + c) % 12];
      s += `<text x="${xs(i)}" y="${y0 + N * dy + 22}" text-anchor="middle" font-size="${n.length > 2 ? 10.5 : 13}" font-weight="700" fill="${i === cordaRaiz ? roxo : '#6b6a80'}">${simb(n)}</text>`;
    });
    return s + '</svg>';
  }

  // Formas de um acorde que aparecem na apostila (principal + desenhos diferentes nas páginas de campo)
  const itemCampo = (e) => (Array.isArray(e) ? { id: e[0], forma: e[1] } : { id: e, forma: ACORDES[e].forma });
  function formasDaApostila(id) {
    const vistas = [ACORDES[id].forma.casas.join()];
    const res = [];
    CAMPOS.forEach((c) => c.acordes.map(itemCampo).forEach((it) => {
      if (it.id !== id || vistas.includes(it.forma.casas.join())) return;
      vistas.push(it.forma.casas.join());
      res.push({ forma: it.forma, onde: 'Campo de ' + c.nome });
    }));
    return res;
  }

  // ================= Som (corda dedilhada sintetizada) =================
  let audio = null;
  const buffers = {};
  function ctx() {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function bufferCorda(midi) {
    if (buffers[midi]) return buffers[midi];
    const ac = ctx(), sr = ac.sampleRate, n = Math.floor(sr * 2.4);
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const per = Math.max(2, Math.round(sr / freq));
    const anel = new Float32Array(per);
    let ant = 0;
    for (let i = 0; i < per; i++) { const r = Math.random() * 2 - 1; anel[i] = (r + ant) / 2; ant = r; }
    const buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const perda = 0.996 - Math.max(0, midi - 50) * 0.0004;
    let p = 0;
    for (let i = 0; i < n; i++) {
      const v = anel[p], prox = anel[(p + 1) % per];
      anel[p] = perda * 0.5 * (v + prox);
      d[i] = v;
      p = (p + 1) % per;
    }
    return (buffers[midi] = buf);
  }
  function tocarNotas(midis, inicio, intervalo) {
    const ac = ctx();
    let t = ac.currentTime + 0.04 + (inicio || 0);
    midis.forEach((m) => {
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = bufferCorda(m);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.3);
      src.connect(g).connect(ac.destination);
      src.start(t);
      t += intervalo == null ? 0.045 : intervalo;
    });
  }
  function tocarForma(forma, inicio) {
    const midis = [];
    forma.casas.forEach((c, i) => { if (c >= 0) midis.push(CORDAS_MIDI[i] + c); });
    tocarNotas(midis, inicio);
  }
  function tocarSequencia(formas, passo) {
    formas.forEach((fo, k) => tocarForma(fo, k * (passo || 1.1)));
  }

  // ================= Roteamento =================
  const app = document.getElementById('app');
  const tituloEl = document.getElementById('titulo');
  const voltarEl = document.getElementById('voltar');
  const anotEl = document.getElementById('btn-anotacoes');

  function rotaAtual() {
    const h = location.hash.replace(/^#\/?/, '');
    const [caminho, qs] = h.split('?');
    const partes = caminho.split('/').filter(Boolean).map(decodeURIComponent);
    return { partes, q: new URLSearchParams(qs || '') };
  }

  const PAGINAS = { '': inicio, acordes: paginaAcordes, campos: paginaCampos, braco: paginaBraco, estudar: paginaEstudar, treino: paginaTreino, metronomo: paginaMetronomo, capo: paginaCapo, anotacoes: paginaAnotacoes };
  let limpeza = null;

  function render(manterRolagem) {
    if (limpeza) { limpeza(); limpeza = null; }
    const r = rotaAtual();
    const secao = r.partes[0] || '';
    const fn = PAGINAS[secao] || inicio;
    const info = fn(r) || {};
    tituloEl.textContent = info.titulo || 'Meu Violão';
    document.title = info.titulo ? info.titulo + ' · Meu Violão' : 'Meu Violão';
    voltarEl.hidden = !info.voltar;
    voltarEl.dataset.para = info.voltar || '';
    anotEl.classList.toggle('marcado', secao === 'anotacoes');
    const secMenu = ['treino', 'metronomo', 'capo'].includes(secao) ? 'estudar' : secao;
    document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.secao === secMenu));
    if (!manterRolagem) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', () => render(false));
  voltarEl.addEventListener('click', () => { location.hash = voltarEl.dataset.para; });
  window.addEventListener('scroll', () => document.querySelector('.topo').classList.toggle('rolou', window.scrollY > 4), { passive: true });

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
  }

  function quandoFoi(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'agora';
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
    if (s < 172800) return 'ontem';
    return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  // ================= INÍCIO =================
  function inicio() {
    const h = new Date().getHours();
    const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const feitas = AULAS.filter((a) => estado.aulas[a.id]).length;
    const proxima = AULAS.find((a) => !estado.aulas[a.id]);
    const ultima = estado.recentes[0];
    const duvidas = estado.anotacoes.filter((n) => n.tipo === 'duvida' && !n.resolvida).length;

    let destaque;
    if (ultima) {
      destaque = `<a class="destaque" href="${ultima.rota}"><small>Continue de onde parou</small><h3>${esc(ultima.titulo)}</h3><p>${tipoRecente(ultima.tipo)} · ${quandoFoi(ultima.quando)}</p>`;
    } else {
      const a = proxima || AULAS[0];
      destaque = `<a class="destaque" href="#/estudar/${a.id}"><small>Comece por aqui</small><h3>${esc(a.titulo)}</h3><p>${esc(a.resumo)}</p>`;
    }
    destaque += `<div class="barra-progresso" aria-label="Progresso nas aulas"><i style="width:${Math.round((feitas / AULAS.length) * 100)}%"></i></div><p style="margin-top:8px;font-size:13.5px">${feitas} de ${AULAS.length} aulas concluídas</p></a>`;

    const recentes = estado.recentes.slice(ultima ? 1 : 0, 6);
    app.innerHTML = `
      <div class="ola"><h2>${saud}!</h2><p>Seu caderno de estudos de violão.</p></div>
      ${destaque}
      ${duvidas ? `<a class="lista item" href="#/anotacoes?filtro=duvidas" style="display:flex"><div class="ic" style="background:var(--laranja-claro);color:var(--laranja)">${ic('alerta')}</div><div class="txt"><b>${duvidas} ${duvidas > 1 ? 'dúvidas' : 'dúvida'} para a próxima aula</b><span>Leve para o professor</span></div><span class="seta">${ic('seta')}</span></a>` : ''}
      <h3 class="secao">Conteúdos</h3>
      <div class="grade">
        ${atalho('#/acordes', 'acordes', '', 'Acordes', 'Maiores e menores naturais')}
        ${atalho('#/campos', 'campos', 'azul', 'Campos harmônicos', '7 tons, do Dó ao Si')}
        ${atalho('#/braco', 'braco', 'verde', 'Braço do violão', 'Encontre as notas')}
        ${atalho('#/estudar', 'estudar', 'laranja', 'Estudar', `${MODULOS.length} módulos · ${AULAS.length} aulas`)}
        ${atalho('#/treino', 'treino', 'azul', 'Treino', 'Memorize acordes e graus')}
        ${atalho('#/metronomo', 'metronomo', 'verde', 'Metrônomo', 'Tempo e troca de acordes')}
        ${atalho('#/capo', 'capo', 'laranja', 'Capotraste', 'Simulador e transposição')}
        ${atalho('#/anotacoes', 'anotar', '', 'Minhas anotações', estado.anotacoes.length ? `${estado.anotacoes.length} ${estado.anotacoes.length > 1 ? 'registros' : 'registro'}` : 'Dúvidas e observações')}
      </div>
      ${recentes.length ? `<h3 class="secao">Últimos estudos</h3><div class="lista">${recentes.map((r) => `
        <a class="item" href="${r.rota}"><div class="ic">${iconeRecente(r)}</div>
        <div class="txt"><b>${esc(r.titulo)}</b><span>${tipoRecente(r.tipo)} · ${quandoFoi(r.quando)}</span></div><span class="seta">${ic('seta')}</span></a>`).join('')}</div>` : ''}
    `;
    return { titulo: 'Meu Violão' };
  }
  function atalho(href, icone, cor, titulo, sub) {
    return `<a class="atalho" href="${href}"><div class="ic ${cor}">${ic(icone)}</div><div><b>${titulo}</b><br><span>${sub}</span></div></a>`;
  }
  const tipoRecente = (t) => ({ acorde: 'Acorde', campo: 'Campo harmônico', aula: 'Aula' }[t] || '');
  const iconeRecente = (r) => (r.tipo === 'acorde' ? esc(cifra(r.id)) : r.tipo === 'campo' ? esc(simb(r.id)) : ic('estudar'));

  // ================= ACORDES =================

  function miniAcorde(id, forma, rotulo) {
    return `<a class="mini-acorde" href="${rotaAcorde(id)}">${svgAcorde(id, forma || ACORDES[id].forma)}<b>${rotulo || ''}${cifra(id)}</b><small>${nomeAcorde(id)}</small></a>`;
  }

  function paginaAcordes(r) {
    const id = r.partes[1];
    if (id && ACORDES[id]) return detalheAcorde(id);
    app.innerHTML = `
      <p class="suave pequeno" style="margin:2px 4px 0">Desenhos conforme a apostila do professor. ⊙ marca a fundamental.</p>
      <nav class="atalhos-grupo" aria-label="Ir para o grupo">${GRUPOS_ACORDES.map((g, k) => `<button data-grupo="${k}">${['Maiores', 'Menores', 'Sustenidos', 'Diminutos'][k] || g.titulo}</button>`).join('')}</nav>
      ${GRUPOS_ACORDES.map((g, k) => `<h3 class="secao alvo-grupo" id="grupo-${k}">${g.titulo}</h3><div class="grade-acordes">${g.ids.map((i) => miniAcorde(i)).join('')}</div>`).join('')}
    `;
    app.querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => {
      document.getElementById('grupo-' + b.dataset.grupo).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    return { titulo: 'Acordes' };
  }

  // ---------- "Como montar": gerado a partir das casas e dedos da apostila ----------
  const NOME_DEDO = ['', 'indicador', 'médio', 'anelar', 'mínimo'];
  const nomeCorda = (i) => `${6 - i}ª corda (${NOMES_NOTAS[CORDAS[i]]})`;
  const raizDaForma = (id, forma) => forma.casas.findIndex((c, i) => c >= 0 && (CORDAS_PC[i] + c) % 12 === pcDe(ACORDES[id].notas[0]));
  const notaNaCorda = (id, i, c) => { const n = ACORDES[id].notas.find((x) => pcDe(x) === (CORDAS_PC[i] + c) % 12); return n ? simb(n) : '?'; };
  const listaCordas = (idx) => {
    const nums = idx.map((i) => 6 - i);
    const grupos = [];
    nums.forEach((n) => { const g = grupos[grupos.length - 1]; if (g && g[1] === n + 1) g[1] = n; else grupos.push([n, n]); });
    const txt = grupos.map(([a, b]) => (a === b ? `a ${a}ª` : a - b === 1 ? `a ${a}ª e a ${b}ª` : `da ${a}ª à ${b}ª`));
    return txt.length > 1 ? txt.slice(0, -1).join(', ') + ' e ' + txt[txt.length - 1] : txt[0];
  };

  function passosMontagem(id, forma) {
    const { casas, dedos } = forma;
    const r = raizDaForma(id, forma);
    const tocadas = casas.map((c, i) => i).filter((i) => casas[i] >= 0);
    const mudas = casas.map((c, i) => i).filter((i) => casas[i] < 0);
    const passos = [];
    passos.push(mudas.length
      ? `Cordas: toque ${listaCordas(tocadas)} corda. <b>Não toque</b> ${listaCordas(mudas)} (✕).`
      : 'Cordas: toque as <b>6 cordas</b>.');
    const baixo = r === tocadas[0] ? ' É a nota mais grave do acorde.' : '';
    passos.push(casas[r] === 0
      ? `Fundamental ⊙: a <b>${nomeCorda(r)} solta</b>, nota <b>${notaNaCorda(id, r, 0)}</b>.${baixo}`
      : `Comece pela fundamental ⊙: <b>dedo ${dedos[r]} (${NOME_DEDO[dedos[r]]})</b> na <b>casa ${casas[r]}</b> da ${nomeCorda(r)}, nota <b>${notaNaCorda(id, r, casas[r])}</b>.${baixo}`);
    tocadas.filter((i) => casas[i] > 0 && i !== r).sort((a, b) => dedos[a] - dedos[b]).forEach((i) => {
      passos.push(`<b>Dedo ${dedos[i]} (${NOME_DEDO[dedos[i]]})</b>: casa ${casas[i]} da ${nomeCorda(i)}, nota <b>${notaNaCorda(id, i, casas[i])}</b>.`);
    });
    const soltas = tocadas.filter((i) => casas[i] === 0 && i !== r);
    if (soltas.length) passos.push(`Deixe solta${soltas.length > 1 ? 's' : ''} ${listaCordas(soltas)} corda (${soltas.map((i) => notaNaCorda(id, i, 0)).join(', ')}).`);
    return passos;
  }

  // Par maior/menor com a mesma fundamental (ex.: E e Em), comparando as formações da apostila
  function comparacao(id) {
    const a = ACORDES[id];
    const par = a.tipo === 'maior' ? id + 'm' : a.tipo === 'menor' ? id.slice(0, -1) : null;
    if (!par || !ACORDES[par]) return '';
    const b = ACORDES[par];
    const fa = a.forma, fb = b.forma;
    const desc = (cid, fo, i) => (fo.casas[i] < 0 ? 'não toca' : fo.casas[i] === 0 ? `solta (${notaNaCorda(cid, i, 0)})` : `casa ${fo.casas[i]}, dedo ${fo.dedos[i]} (${notaNaCorda(cid, i, fo.casas[i])})`);
    const dif = [0, 1, 2, 3, 4, 5].filter((i) => fa.casas[i] !== fb.casas[i]);
    const soDedos = [0, 1, 2, 3, 4, 5].some((i) => fa.casas[i] === fb.casas[i] && fa.casas[i] > 0 && fa.dedos[i] !== fb.dedos[i]);
    const lista = (dif.length <= 3
      ? `<ul class="mudancas">${dif.map((i) => `<li><b>${6 - i}ª corda:</b> ${desc(id, fa, i)} → ${desc(par, fb, i)}</li>`).join('')}</ul>`
      : `<p>O desenho muda em ${dif.length} cordas. Compare os dois diagramas.</p>`)
      + (soDedos ? '<p class="suave pequeno" style="margin-top:8px">Na apostila, os outros dedos também trocam de lugar nas mesmas casas. Siga os números dos diagramas abaixo.</p>' : '');
    return `<h3 class="secao">Compare: ${cifra(id)} e ${cifra(par)}</h3>
      <div class="card conteudo">
        <p>Muda só a <b>terça</b>: ${simb(a.notas[1])} em ${cifra(id)} e ${simb(b.notas[1])} em ${cifra(par)}. A fundamental e a quinta continuam.</p>
        <p class="suave pequeno" style="margin-bottom:6px">De ${cifra(id)} para ${cifra(par)}:</p>
        ${lista}
      </div>
      <div class="acordes-aula">${miniAcorde(id)}${miniAcorde(par)}</div>`;
  }

  function detalheAcorde(id) {
    const a = ACORDES[id];
    const notasPc = {};
    a.notas.forEach((n) => (notasPc[pcDe(n)] = n));
    const funcoes = ['Fundamental', a.tipo === 'maior' ? 'Terça maior' : 'Terça menor', a.tipo === 'dim' ? 'Quinta diminuta' : 'Quinta'];

    const cordaRaiz = a.forma.casas.findIndex((c, i) => c >= 0 && (CORDAS_PC[i] + c) % 12 === pcDe(a.notas[0]));
    const linhas = a.forma.casas.map((c, i) => {
      const num = 6 - i;
      const nome = NOMES_NOTAS[CORDAS[i]];
      if (c < 0) return `<tr class="muda"><td class="num">${num}ª<small>${nome}</small></td><td class="acao">Não tocar</td><td class="nota">—</td></tr>`;
      const nota = notasPc[(CORDAS_PC[i] + c) % 12];
      const eRaiz = i === cordaRaiz;
      const acao = c === 0 ? 'Corda solta' : `<span class="dedo">${a.forma.dedos[i]}</span> <b>casa ${c}</b>`;
      return `<tr><td class="num">${num}ª<small>${nome}</small></td><td class="acao">${acao}</td><td class="nota">${simb(nota)}${eRaiz ? ' <span class="suave" title="Fundamental">⊙</span>' : ''}</td></tr>`;
    }).join('');

    const vars = formasDaApostila(id);
    const ondeAparece = CAMPOS.map((c) => {
      const k = c.acordes.map(itemCampo).findIndex((it) => it.id === id);
      return k >= 0 ? `<a class="item" href="#/campos/${c.id}"><div class="ic">${esc(GRAUS[k].romano)}</div><div class="txt"><b>${c.nome}</b><span>Grau ${GRAUS[k].romano} · ${GRAUS[k].nome}</span></div><span class="seta">${ic('seta')}</span></a>` : '';
    }).join('');

    const ordem = GRUPOS_ACORDES.flatMap((g) => g.ids);
    const k = ordem.indexOf(id);
    const ant = ordem[(k - 1 + ordem.length) % ordem.length], prox = ordem[(k + 1) % ordem.length];
    const notasBraco = a.notas.map((n) => CROMATICA[pcDe(n)]).join(',');

    app.innerHTML = `
      <div class="acorde-topo">
        <div><h2>${cifra(id)}</h2><p>${nomeAcorde(id)}</p></div>
        <span class="selo verde">✓ Apostila</span>
      </div>
      <div class="card">
        <div class="diagrama-grande">${svgAcorde(id, a.forma)}</div>
        <div class="botoes" style="margin-top:10px">
          <button class="btn" data-tocar>${icPlay} Ouvir</button>
          <a class="btn claro" href="#/braco?notas=${encodeURIComponent(notasBraco)}&titulo=${encodeURIComponent(cifra(id))}">${ic('braco')} No braço</a>
        </div>
      </div>

      <h3 class="secao">Como montar</h3>
      <ol class="passos card">${passosMontagem(id, a.forma).map((p) => `<li>${p}</li>`).join('')}</ol>
      <div class="dica">${ic('dica')}<div>Toque devagar, corda por corda: todas devem soar limpas${a.forma.casas.some((c) => c < 0) ? ' e as cordas com ✕ ficam em silêncio' : ''}.</div></div>

      <h3 class="secao">Notas do acorde</h3>
      <div class="notas-acorde">${a.notas.map((n, j) => `<div class="nota-bola">${simb(n)}<small>${funcoes[j]}</small></div>`).join('')}</div>

      <h3 class="secao">Corda por corda</h3>
      <div class="card" style="padding:6px 16px"><table class="cordas">${linhas}</table></div>
      <p class="suave pequeno" style="margin:-4px 4px 0">Dedos: 1 indicador · 2 médio · 3 anelar · 4 mínimo.</p>

      ${vars.length ? `<h3 class="secao">Outra forma na apostila</h3>
        <div class="variacoes">${vars.map((v, j) => `<button class="variacao" data-var="${j}">${svgAcorde(id, v.forma)}<b>${cifra(id)}</b><small>${v.onde} · toque para ouvir</small></button>`).join('')}</div>` : ''}

      ${comparacao(id)}

      ${ondeAparece ? `<h3 class="secao">Aparece nos campos harmônicos</h3><div class="lista">${ondeAparece}</div>` : ''}
      <a class="lista item" href="#/capo?forma=${encodeURIComponent(id)}" style="display:flex"><div class="ic" style="background:var(--laranja-claro);color:var(--laranja)">${ic('capo')}</div><div class="txt"><b>Usar com capotraste</b><span>Veja qual acorde soa em cada casa</span></div><span class="seta">${ic('seta')}</span></a>

      <div class="botoes" style="margin-top:22px">
        <a class="btn contorno" href="${rotaAcorde(ant)}">${ic('voltar')} ${cifra(ant)}</a>
        <a class="btn contorno" href="${rotaAcorde(prox)}">${cifra(prox)} ${ic('seta')}</a>
      </div>
      <a class="btn claro largo" style="margin-top:10px" href="#/anotacoes?assunto=${encodeURIComponent('Acorde ' + cifra(id))}&link=${encodeURIComponent(rotaAcorde(id))}">${ic('anotar')} Anotar sobre ${cifra(id)}</a>
    `;
    app.querySelector('[data-tocar]').addEventListener('click', () => tocarForma(a.forma));
    app.querySelectorAll('[data-var]').forEach((b) => b.addEventListener('click', () => tocarForma(vars[+b.dataset.var].forma)));
    registrarVisita('acorde', id, `${cifra(id)} · ${nomeAcorde(id)}`, rotaAcorde(id));
    return { titulo: nomeAcorde(id), voltar: '#/acordes' };
  }

  // ================= CAMPOS HARMÔNICOS =================
  function paginaCampos(r) {
    const campo = CAMPOS.find((c) => c.id === r.partes[1]) || CAMPOS.find((c) => c.id === estado.ultimoCampo) || CAMPOS[0];
    estado.ultimoCampo = campo.id;
    const funcaoCls = (f) => (f.startsWith('Sub') ? 'subdominante' : f.startsWith('Dom') ? 'dominante' : '');
    const itens = campo.acordes.map(itemCampo);
    const passos = ['T', 'T', 'S', 'T', 'T', 'T', 'S'];

    app.innerHTML = `
      <nav class="tons" aria-label="Escolha o tom">${CAMPOS.map((c) => `<a href="#/campos/${c.id}" class="${c.id === campo.id ? 'ativo' : ''}">${simb(c.id)}<small>${NOMES_NOTAS[c.id]}</small></a>`).join('')}</nav>

      <div class="card">
        <span class="selo azul">Tom de ${campo.nome}</span>
        <h2 style="font-size:24px;margin:10px 0 4px">Campo harmônico de ${campo.nome}</h2>
        <p class="suave pequeno">Os sete acordes nascem das notas da escala:</p>
        <div class="escala">${campo.escala.map((n, i) => `<div>${simb(n)}<small>${i + 1}º</small></div>`).join('')}</div>
        <div class="intervalos">${passos.slice(0, 6).map((p) => `<span>${p}</span>`).join('')}</div>
        <div class="botoes" style="margin-top:14px">
          <button class="btn mini" data-ouvir-campo>${icPlay} Ouvir o campo</button>
          <a class="btn mini claro" href="#/braco?notas=${encodeURIComponent(campo.escala.map((n) => CROMATICA[pcDe(n)]).join(','))}&titulo=${encodeURIComponent('Escala de ' + campo.nome)}">${ic('braco')} Escala no braço</a>
        </div>
      </div>
      ${campo.obs ? `<div class="aviso">${ic('alerta').replace('<svg', '<svg style="width:20px;height:20px;flex:none"')}<div>${campo.obs}</div></div>` : ''}

      <h3 class="secao">Os sete graus · desenhos da apostila</h3>
      <div class="legenda"><span><i style="background:var(--roxo)"></i>Tônica</span><span><i style="background:var(--azul)"></i>Subdominante</span><span><i style="background:var(--laranja)"></i>Dominante</span></div>
      <div class="graus">${itens.map((it, k) => `
        <a class="grau ${funcaoCls(GRAUS[k].funcao)}" href="${rotaAcorde(it.id)}">
          <span class="romano">${GRAUS[k].romano}</span>
          <b>${cifra(it.id)}</b><small>${nomeAcorde(it.id)}</small>
          ${svgAcorde(it.id, it.forma)}
          <small><b style="font-size:13px;color:var(--texto)">${GRAUS[k].nome}</b><br>${GRAUS[k].desc}</small>
        </a>`).join('')}</div>

      <h3 class="secao">Progressões dos louvores em ${simb(campo.id)}</h3>
      <div class="lista">${PROGRESSOES.map((p, j) => `
        <div class="item"><button class="btn-icone" data-prog="${j}" aria-label="Ouvir ${esc(p.nome)}" style="background:var(--roxo-claro);color:var(--roxo)">${icPlay}</button>
          <div class="txt"><b>${p.graus.map((g) => cifra(itens[g].id)).join(' · ')}</b><span>${esc(p.nome)} · ${p.graus.map((g) => GRAUS[g].romano).join(' – ')}</span></div>
          <a class="btn-icone" href="#/metronomo?modo=troca&campo=${campo.id}&graus=${p.graus.join(',')}" aria-label="Praticar ${esc(p.nome)} com metrônomo" style="color:var(--roxo)">${ic('metronomo')}</a></div>`).join('')}</div>

      <a class="btn claro largo" href="#/anotacoes?assunto=${encodeURIComponent('Campo de ' + campo.nome)}&link=${encodeURIComponent('#/campos/' + campo.id)}">${ic('anotar')} Anotar sobre este campo</a>
    `;
    app.querySelector('[data-ouvir-campo]').addEventListener('click', () => tocarSequencia(itens.map((it) => it.forma), 0.9));
    app.querySelectorAll('[data-prog]').forEach((b) => b.addEventListener('click', () => tocarSequencia(PROGRESSOES[+b.dataset.prog].graus.map((g) => itens[g].forma), 1.1)));
    registrarVisita('campo', campo.id, `Campo de ${campo.nome}`, '#/campos/' + campo.id);
    return { titulo: 'Campos harmônicos' };
  }

  // ================= BRAÇO DO VIOLÃO =================
  const braco = { sel: [], todas: false, bemol: false, modo: 'explorar', alvo: null, acertos: 0, total: 0, respondido: false };
  const MARCAS = [3, 5, 7, 9, 12];
  const CASAS = 12;

  function paginaBraco(r) {
    const vindas = (r.q.get('notas') || '').split(',').filter((n) => n in PC).map((n) => PC[n]);
    const tituloRota = r.q.get('titulo');
    if (vindas.length && braco.origem !== location.hash) { braco.sel = vindas; braco.origem = location.hash; braco.modo = 'explorar'; }
    if (r.q.get('modo') === 'desafio' && braco.origem !== location.hash) { braco.origem = location.hash; braco.modo = 'desafio'; braco.alvo = null; }
    desenharBraco(tituloRota);
    return { titulo: 'Braço do violão' };
  }

  function desenharBraco(tituloRota) {
    const nm = (pc) => simb(braco.bemol && BEMOIS[CROMATICA[pc]] ? BEMOIS[CROMATICA[pc]] : CROMATICA[pc]);
    const estilo = (pc) => { const c = corNota(pc); return `background:${c.bg};color:${c.fg}`; };
    const desafio = braco.modo === 'desafio';
    if (desafio && !braco.alvo) novoAlvo();

    let grade = '<div></div>' + CORDAS.map((n, i) => `<div class="rot-corda">${6 - i}ª<small>${simb(n)}</small></div>`).join('');
    for (let casa = 0; casa <= CASAS; casa++) {
      grade += `<div class="num-casa ${MARCAS.includes(casa) ? 'marca' : ''}">${casa === 0 ? '' : casa}</div>`;
      for (let i = 0; i < 6; i++) {
        const pc = (CORDAS_PC[i] + casa) % 12;
        let ponto = '';
        if (desafio) {
          const alvo = braco.alvo.corda === i && braco.alvo.casa === casa;
          if (alvo) ponto = `<span class="ponto on alvo">${braco.respondido ? nm(pc) : '?'}</span>`;
        } else if (braco.sel.includes(pc)) {
          ponto = `<span class="ponto on" style="${estilo(pc)}">${nm(pc)}</span>`;
        } else if (braco.todas) {
          ponto = `<span class="ponto on fantasma">${nm(pc)}</span>`;
        }
        grade += `<button class="casa c${6 - i} ${casa === 0 ? 'solta' : ''}" data-pc="${pc}" aria-label="${6 - i}ª corda, ${casa === 0 ? 'solta' : 'casa ' + casa}: ${nomeNotaPc(pc)}">${ponto}</button>`;
      }
    }

    const chips = CROMATICA.map((n, pc) => {
      const on = braco.sel.includes(pc);
      return `<button class="chip ${on ? 'cor' : ''}" data-nota="${pc}" style="${on ? estilo(pc) : ''}" aria-pressed="${on}">${nm(pc)}</button>`;
    }).join('');

    const info = braco.sel.length ? braco.sel.map((pc) => {
      const pos = [];
      for (let i = 0; i < 6; i++) for (let c = 0; c <= CASAS; c++) if ((CORDAS_PC[i] + c) % 12 === pc) pos.push(`${6 - i}ª ${c === 0 ? 'solta' : 'c. ' + c}`);
      const n = CROMATICA[pc];
      return `<div class="info-nota" style="margin-bottom:12px"><b class="nota-cor" style="${estilo(pc)}">${nm(pc)}</b> · ${nomeNota(n)}${BEMOIS[n] ? ' (ou ' + nomeNota(BEMOIS[n]) + ')' : ''}<div class="posicoes">${pos.map((p) => `<span>${p}</span>`).join('')}</div></div>`;
    }).join('') : '<p class="suave pequeno">Toque em uma nota acima ou em qualquer ponto do braço para ver todas as posições dela.</p>';

    app.innerHTML = `
      <div class="segmentado" style="margin-bottom:14px">
        <button data-modo="explorar" class="${!desafio ? 'ativo' : ''}">Explorar</button>
        <button data-modo="desafio" class="${desafio ? 'ativo' : ''}">Desafio</button>
      </div>
      ${desafio ? `
        <div class="card">
          <div class="placar"><div><b>Que nota é esta?</b><div class="suave pequeno">${6 - braco.alvo.corda}ª corda, ${braco.alvo.casa === 0 ? 'solta' : 'casa ' + braco.alvo.casa}</div></div>
          <span class="selo">${braco.acertos} / ${braco.total}</span></div>
          <div class="respostas">${CROMATICA.map((n, pc) => `<button data-resp="${pc}">${nm(pc)}</button>`).join('')}</div>
        </div>` : `
        ${tituloRota && braco.sel.length ? `<p style="margin:0 2px 10px"><span class="selo">${esc(tituloRota)}</span></p>` : ''}
        <div class="card" style="padding:14px">
          <div class="chips-notas">${chips}</div>
          <div class="botoes" style="margin-top:10px">
            <button class="btn mini contorno" data-bemol>${braco.bemol ? 'Ver com ♯' : 'Ver com ♭'}</button>
            <button class="btn mini contorno" data-todas>${braco.todas ? 'Ocultar notas' : 'Todas as notas'}</button>
            ${braco.sel.length ? '<button class="btn mini contorno" data-limpar>Limpar</button>' : ''}
          </div>
        </div>`}
      <div class="braco-wrap"><div class="braco">${grade}</div></div>
      ${desafio ? '' : `<div class="card">${info}</div>`}
    `;

    app.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { braco.modo = b.dataset.modo; braco.alvo = null; braco.respondido = false; desenharBraco(tituloRota); }));
    if (desafio) {
      app.querySelectorAll('[data-resp]').forEach((b) => b.addEventListener('click', () => responder(+b.dataset.resp, b, tituloRota)));
      return;
    }
    const alternar = (pc) => {
      braco.sel = braco.sel.includes(pc) ? braco.sel.filter((x) => x !== pc) : braco.sel.concat(pc);
      desenharBraco(tituloRota);
    };
    app.querySelectorAll('[data-nota]').forEach((b) => b.addEventListener('click', () => alternar(+b.dataset.nota)));
    app.querySelectorAll('.casa').forEach((b, k) => b.addEventListener('click', () => {
      const i = k % 6, casa = Math.floor(k / 6);
      tocarNotas([CORDAS_MIDI[i] + casa]);
      alternar(+b.dataset.pc);
    }));
    const t = app.querySelector('[data-todas]');
    if (t) t.addEventListener('click', () => { braco.todas = !braco.todas; desenharBraco(tituloRota); });
    app.querySelector('[data-bemol]').addEventListener('click', () => { braco.bemol = !braco.bemol; desenharBraco(tituloRota); });
    const l = app.querySelector('[data-limpar]');
    if (l) l.addEventListener('click', () => { braco.sel = []; desenharBraco(tituloRota); });
  }

  function novoAlvo() {
    let novo;
    do { novo = { corda: Math.floor(Math.random() * 6), casa: Math.floor(Math.random() * (CASAS + 1)) }; }
    while (braco.alvo && novo.corda === braco.alvo.corda && novo.casa === braco.alvo.casa);
    braco.alvo = novo;
    braco.respondido = false;
  }

  function responder(pc, botao, tituloRota) {
    if (braco.respondido) return;
    const certa = (CORDAS_PC[braco.alvo.corda] + braco.alvo.casa) % 12;
    braco.respondido = true;
    braco.total++;
    if (pc === certa) braco.acertos++;
    tocarNotas([CORDAS_MIDI[braco.alvo.corda] + braco.alvo.casa]);
    botao.classList.add(pc === certa ? 'certo' : 'errado');
    if (pc !== certa) app.querySelector(`[data-resp="${certa}"]`).classList.add('certo');
    const ponto = app.querySelector('.ponto.alvo');
    if (ponto) ponto.textContent = simb(braco.bemol && BEMOIS[CROMATICA[certa]] ? BEMOIS[CROMATICA[certa]] : CROMATICA[certa]);
    app.querySelector('.placar .selo').textContent = `${braco.acertos} / ${braco.total}`;
    const timer = setTimeout(() => { if (braco.modo === 'desafio' && rotaAtual().partes[0] === 'braco') { novoAlvo(); desenharBraco(tituloRota); } }, pc === certa ? 900 : 1800);
    limpeza = () => clearTimeout(timer);
  }

  // ================= ESTUDAR =================
  const moduloDe = (aulaId) => MODULOS.find((m) => m.aulas.includes(aulaId));
  const feitasNo = (m) => m.aulas.filter((id) => estado.aulas[id]).length;

  function paginaEstudar(r) {
    const aula = AULAS.find((a) => a.id === r.partes[1]);
    if (aula) return detalheAula(aula);
    const feitas = AULAS.filter((a) => estado.aulas[a.id]).length;
    const proxima = AULAS.find((a) => !estado.aulas[a.id]);
    app.innerHTML = `
      <div class="card">
        <b>${feitas} de ${AULAS.length} aulas concluídas</b>
        <div class="barra-progresso" style="background:var(--roxo-claro)"><i style="width:${(feitas / AULAS.length) * 100}%;background:var(--roxo)"></i></div>
        <p class="suave pequeno" style="margin-top:10px">Estude um módulo por vez: leia a aula, faça os exercícios e pratique.</p>
        ${proxima ? `<a class="btn largo" style="margin-top:12px" href="#/estudar/${proxima.id}">Continuar: ${esc(proxima.titulo)} ${ic('seta')}</a>` : ''}
      </div>
      <a class="lista item" href="#/treino" style="display:flex">
        <div class="ic" style="background:var(--azul-claro);color:var(--azul)">${ic('treino')}</div>
        <div class="txt"><b>Treino de memorização</b><span>Acordes, fundamentais e graus</span></div><span class="seta">${ic('seta')}</span>
      </a>
      ${MODULOS.map((m, mi) => {
        const n = feitasNo(m);
        return `<div class="modulo-cab"><div><span class="selo ${n === m.aulas.length ? 'verde' : ''}">Módulo ${mi + 1}${n === m.aulas.length ? ' · ✓' : ''}</span><h3>${esc(m.titulo)}</h3><p>${esc(m.desc)}</p></div><b class="modulo-cont">${n}/${m.aulas.length}</b></div>
        <div class="lista">${m.aulas.map((id) => { const a = AULAS.find((x) => x.id === id); const k = AULAS.indexOf(a); return `
          <a class="item" href="#/estudar/${a.id}">
            <div class="ic" ${estado.aulas[a.id] ? 'style="background:var(--verde-claro);color:var(--verde)"' : ''}>${estado.aulas[a.id] ? ic('check') : k + 1}</div>
            <div class="txt"><b>${esc(a.titulo)}</b><span>${esc(a.resumo)} · ${a.minutos} min</span></div>
            <span class="seta">${ic('seta')}</span>
          </a>`; }).join('')}
          <a class="item" href="${m.treino.rota}"><div class="ic" style="background:var(--azul-claro);color:var(--azul)">${ic('treino')}</div><div class="txt"><b>Praticar</b><span>${esc(m.treino.titulo)}</span></div><span class="seta">${ic('seta')}</span></a>
        </div>`;
      }).join('')}
    `;
    return { titulo: 'Estudar' };
  }

  function detalheAula(aula) {
    const k = AULAS.indexOf(aula);
    const prox = AULAS[k + 1];
    const mod = moduloDe(aula.id);
    const posMod = mod.aulas.indexOf(aula.id);
    const respostas = {};

    const blocos = aula.blocos.map((b) => {
      if (b.t === 'texto') return `<div class="card conteudo">${b.html}</div>`;
      if (b.t === 'dica') return `<div class="dica">${ic('dica')}<div>${b.html}</div></div>`;
      if (b.t === 'acordes') return `<div class="acordes-aula">${b.ids.map((id) => miniAcorde(id)).join('')}</div>`;
      if (b.t === 'campo') {
        const its = CAMPOS.find((c) => c.id === b.id).acordes.map(itemCampo);
        const gs = b.graus || its.map((_, g) => g);
        return `<div class="acordes-aula">${gs.map((g) => miniAcorde(its[g].id, its[g].forma, GRAUS[g].romano + ' · ')).join('')}</div>`;
      }
      if (b.t === 'notas') return `<div class="card">${b.titulo ? `<p class="suave pequeno centro" style="margin-bottom:10px">${esc(b.titulo)}</p>` : ''}<div class="fila-notas">${b.notas.map((n) => `<div class="nota-bola">${simb(n)}<small>${NOMES_NOTAS[n[0]]}${n[1] === '#' ? '♯' : ''}</small></div>`).join('')}</div></div>`;
      if (b.t === 'capo') return `<div class="card centro"><div class="braco-capo-solo">${svgBracoCapo(b.casa, null, null)}</div><p class="suave pequeno" style="margin-top:8px">${esc(b.legenda || '')}</p></div>`;
      if (b.t === 'capoex') return capoComparacao(b.forma, b.casa);
      if (b.t === 'capolista') return `<div class="capo-exemplos">${b.itens.map(([id, c]) => { const so = soando(id, c); return `<a href="#/capo?forma=${encodeURIComponent(id)}&casa=${c}"><span><b>${cifra(id)}</b> + capo ${c}</span><b class="soa">→ ${so.cifra}</b></a>`; }).join('')}</div>`;
      if (b.t === 'capoprog') return capoProgressao(b.campo, b.graus, b.casa);
      if (b.t === 'link') return `<a class="btn claro largo" style="margin-bottom:14px" href="${b.rota}">${ic('capo')} ${esc(b.titulo)}</a>`;
      if (b.t === 'braco') return `<a class="btn claro largo" style="margin-bottom:14px" href="#/braco?notas=${encodeURIComponent(b.notas.join(','))}&titulo=${encodeURIComponent(b.titulo)}">${ic('braco')} ${esc(b.titulo)}</a>`;
      return '';
    }).join('');

    const perguntas = aula.exercicios.map((e, q) => `
      <div class="card pergunta" data-q="${q}">
        <h4>${q + 1}. ${esc(e.p)}</h4>
        <div class="opcoes">${e.opcoes.map((o, j) => `<button data-op="${j}">${esc(o)}</button>`).join('')}</div>
        <div class="explica" hidden></div>
      </div>`).join('');

    app.innerHTML = `
      <div class="aula-cab">
        <span class="selo">${esc(mod.titulo)} · aula ${posMod + 1} de ${mod.aulas.length}</span> <span class="selo azul">${aula.minutos} min</span>
        <h2>${esc(aula.titulo)}</h2>
        <p class="suave">${esc(aula.resumo)}</p>
      </div>
      ${blocos}
      <h3 class="secao">Exercícios de revisão</h3>
      ${perguntas}
      <div class="card centro" id="resultado" hidden></div>
      <a class="praticar" href="${mod.treino.rota}"><div class="ic">${ic('treino')}</div><div><small>Pratique agora</small><b>${esc(mod.treino.titulo)}</b></div>${ic('seta')}</a>
      <div class="botoes" style="margin-top:6px">
        <button class="btn ${estado.aulas[aula.id] ? 'claro' : ''}" data-concluir>${estado.aulas[aula.id] ? ic('check') + ' Aula concluída' : 'Marcar como concluída'}</button>
        ${prox ? `<a class="btn contorno" href="#/estudar/${prox.id}">${moduloDe(prox.id) !== mod ? 'Próximo módulo' : 'Próxima aula'} ${ic('seta')}</a>` : ''}
      </div>
      <a class="btn claro largo" style="margin-top:10px" href="#/anotacoes?assunto=${encodeURIComponent('Aula: ' + aula.titulo)}&link=${encodeURIComponent('#/estudar/' + aula.id)}">${ic('anotar')} Anotar uma dúvida desta aula</a>
    `;

    app.querySelectorAll('.pergunta').forEach((card) => {
      const q = +card.dataset.q, e = aula.exercicios[q];
      card.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => {
        const j = +b.dataset.op;
        respostas[q] = j === e.certa;
        card.querySelectorAll('[data-op]').forEach((x) => {
          x.disabled = true;
          if (+x.dataset.op === e.certa) x.classList.add('certo');
        });
        if (j !== e.certa) b.classList.add('errado');
        const ex = card.querySelector('.explica');
        ex.hidden = false;
        ex.innerHTML = `${j === e.certa ? '<b style="color:var(--verde)">Certo!</b>' : '<b style="color:var(--vermelho)">Quase.</b>'} ${esc(e.explica)}`;
        if (Object.keys(respostas).length === aula.exercicios.length) {
          const acertos = Object.values(respostas).filter(Boolean).length;
          const res = document.getElementById('resultado');
          res.hidden = false;
          res.innerHTML = `<b style="font-size:20px">${acertos} de ${aula.exercicios.length} acertos</b><p class="suave pequeno" style="margin-top:6px">${acertos === aula.exercicios.length ? 'Excelente! Aula concluída.' : 'Releia os pontos que errou e tente de novo quando quiser.'}</p>`;
          if (acertos === aula.exercicios.length && !estado.aulas[aula.id]) concluir(true);
        }
      }));
    });
    function concluir(forcar) {
      estado.aulas[aula.id] = forcar ? true : !estado.aulas[aula.id];
      if (!estado.aulas[aula.id]) delete estado.aulas[aula.id];
      salvar();
      const b = app.querySelector('[data-concluir]');
      b.classList.toggle('claro', !!estado.aulas[aula.id]);
      b.innerHTML = estado.aulas[aula.id] ? ic('check') + ' Aula concluída' : 'Marcar como concluída';
      if (estado.aulas[aula.id]) toast('Aula concluída');
    }
    app.querySelector('[data-concluir]').addEventListener('click', () => concluir(false));
    registrarVisita('aula', aula.id, aula.titulo, '#/estudar/' + aula.id);
    return { titulo: 'Estudar', voltar: '#/estudar' };
  }

  // ================= TREINO DE MEMORIZAÇÃO =================
  // Três modos. Resultados e erros por item ficam salvos no aparelho;
  // itens errados aparecem com mais frequência (revisão espaçada simples).
  const MODOS = {
    acorde: { titulo: 'Qual é este acorde?', desc: 'Veja o desenho da apostila e escolha o nome.', icone: 'acordes' },
    fundamental: { titulo: 'Onde está a fundamental?', desc: 'Toque na corda da fundamental ⊙, a nota mais grave.', icone: 'notas' },
    grau: { titulo: 'Qual é o grau?', desc: 'Graus e acordes de cada campo harmônico.', icone: 'campos' },
    capo: { titulo: 'Qual acorde soa com o capo?', desc: 'Desenho + casa do capotraste = acorde que soa.', icone: 'capo' },
  };
  const NATURAIS = GRUPOS_ACORDES[0].ids.concat(GRUPOS_ACORDES[1].ids);
  const TODOS = GRUPOS_ACORDES.flatMap((g) => g.ids);
  if (!estado.treino) estado.treino = {};
  const tr = estado.treino;
  if (!tr.escopo) tr.escopo = 'naturais';
  if (!tr.tom) tr.tom = 'todos';
  const statsDe = (modo) => (tr[modo] = tr[modo] || { acertos: 0, total: 0, seq: 0, melhor: 0, itens: {} });
  const embaralhar = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sessao = { modo: null, q: null, ultimo: null, acertos: 0, total: 0 };

  function sortear(modo, chaves) {
    const st = statsDe(modo);
    const pesos = chaves.map((k) => { const it = st.itens[k] || { c: 0, e: 0 }; return k === sessao.ultimo ? 0 : Math.min(8, Math.max(0.6, 1 + it.e * 2 - it.c * 0.5)); });
    let r = Math.random() * pesos.reduce((t, p) => t + p, 0);
    for (let i = 0; i < chaves.length; i++) { r -= pesos[i]; if (r <= 0) return chaves[i]; }
    return chaves[chaves.length - 1];
  }

  function paraRevisar(modo) {
    const st = statsDe(modo);
    return Object.entries(st.itens).filter(([, v]) => v.e > v.c).sort((a, b) => (b[1].e - b[1].c) - (a[1].e - a[1].c)).slice(0, 6).map(([k]) => k);
  }
  const rotuloItem = (modo, k) => {
    if (modo === 'capo') { const [cid, c] = k.split(':'); return `${cifra(cid)} +${c}`; }
    if (modo !== 'grau') return cifra(k);
    const [cid, g] = k.split(':');
    return `${simb(cid)}: ${GRAUS[+g].romano}`;
  };

  function paginaTreino(r) {
    const modo = r.partes[1];
    if (MODOS[modo]) return telaQuiz(modo);
    app.innerHTML = `
      <p class="suave" style="margin:4px 4px 14px">Exercícios rápidos para fixar o que você estudou. O que você errar volta com mais frequência.</p>
      ${Object.entries(MODOS).map(([id, m]) => {
        const st = statsDe(id);
        const pct = st.total ? Math.round((st.acertos / st.total) * 100) : null;
        const rev = paraRevisar(id);
        return `<a class="card modo-treino" href="#/treino/${id}">
          <div class="ic">${ic(m.icone)}</div>
          <div class="txt"><b>${m.titulo}</b><span>${m.desc}</span>
            <div class="stats">${pct === null ? '<span>Ainda não treinado</span>' : `<span><b>${pct}%</b> de acertos</span><span>${st.total} respostas</span><span>Melhor sequência: <b>${st.melhor}</b></span>`}</div>
            ${rev.length ? `<div class="revisar">Revisar: ${rev.map((k) => `<span>${rotuloItem(id, k)}</span>`).join('')}</div>` : ''}
          </div>
        </a>`;
      }).join('')}
      <a class="lista item" href="#/metronomo?modo=troca" style="display:flex">
        <div class="ic" style="background:var(--roxo-claro);color:var(--roxo)">${ic('metronomo')}</div>
        <div class="txt"><b>Troca de acordes com metrônomo</b><span>Monte uma sequência e pratique no tempo</span></div><span class="seta">${ic('seta')}</span>
      </a>
      <a class="lista item" href="#/braco?modo=desafio" style="display:flex">
        <div class="ic" style="background:var(--verde-claro);color:var(--verde)">${ic('braco')}</div>
        <div class="txt"><b>Desafio das notas no braço</b><span>Que nota é esta casa?</span></div><span class="seta">${ic('seta')}</span>
      </a>
      ${Object.keys(MODOS).some((m) => statsDe(m).total) ? '<button class="btn contorno largo" data-zerar style="margin-top:6px">Zerar resultados do treino</button>' : ''}
    `;
    const z = app.querySelector('[data-zerar]');
    if (z) z.addEventListener('click', () => {
      if (!confirm('Apagar todos os resultados do treino?')) return;
      Object.keys(MODOS).forEach((m) => delete tr[m]);
      salvar(); paginaTreino(r); toast('Resultados zerados');
    });
    return { titulo: 'Treino', voltar: '#/estudar' };
  }

  function novaPergunta(modo) {
    if (modo === 'acorde' || modo === 'fundamental') {
      const pool = tr.escopo === 'todos' ? TODOS : NATURAIS;
      const id = sortear(modo, pool);
      if (modo === 'fundamental') return { chave: id, id };
      const a = ACORDES[id], raiz = raizDe(id);
      const outros = embaralhar(pool.filter((x) => x !== id))
        .map((x) => ({ x, p: (raizDe(x) === raiz ? 3 : 0) + (ACORDES[x].tipo === a.tipo ? 1 : 0) + Math.random() * 2 }))
        .sort((m, n) => n.p - m.p).slice(0, 3).map((o) => o.x);
      return { chave: id, id, opcoes: embaralhar([id].concat(outros)), certa: id };
    }
    if (modo === 'capo') return perguntaCapo();
    // grau
    const campos = tr.tom === 'todos' ? CAMPOS : CAMPOS.filter((c) => c.id === tr.tom);
    const chaves = campos.flatMap((c) => c.acordes.map((_, g) => `${c.id}:${g}`));
    const chave = sortear('grau', chaves);
    const [cid, gs] = chave.split(':'); const g = +gs;
    const campo = CAMPOS.find((c) => c.id === cid);
    const itens = campo.acordes.map(itemCampo);
    if (Math.random() < 0.5) {
      const outros = embaralhar(itens.map((_, k) => k).filter((k) => k !== g)).slice(0, 3);
      return { chave, campo, g, tipo: 'acorde', pergunta: `No campo de <b>${campo.nome}</b>, qual acorde é o grau <b>${GRAUS[g].romano}</b>?`,
        opcoes: embaralhar([g].concat(outros)).map((k) => ({ v: k, t: cifra(itens[k].id), s: nomeAcorde(itens[k].id) })), certa: g };
    }
    const outros = embaralhar(GRAUS.map((_, k) => k).filter((k) => k !== g)).slice(0, 3);
    return { chave, campo, g, tipo: 'romano', pergunta: `No campo de <b>${campo.nome}</b>, o acorde <b>${cifra(itens[g].id)}</b> é qual grau?`,
      opcoes: embaralhar([g].concat(outros)).map((k) => ({ v: k, t: GRAUS[k].romano, s: GRAUS[k].nome })), certa: g };
  }

  function telaQuiz(modo) {
    if (sessao.modo !== modo) Object.assign(sessao, { modo, q: null, ultimo: null, acertos: 0, total: 0 });
    if (!sessao.q) sessao.q = novaPergunta(modo);
    desenharQuiz(modo, null);
    requestAnimationFrame(mostrarRespostas);
    return { titulo: MODOS[modo].titulo, voltar: '#/treino' };
  }

  function desenharQuiz(modo, resposta) {
    const q = sessao.q, st = statsDe(modo);
    const respondida = resposta !== null;
    const acertou = respondida && resposta === (modo === 'fundamental' ? raizDaForma(q.id, ACORDES[q.id].forma) : q.certa);
    let corpo = '';

    if (modo === 'acorde') {
      const a = ACORDES[q.id];
      corpo = `<div class="card"><div class="diagrama-grande quiz">${svgAcorde(q.id, a.forma, { semNotas: !respondida, titulo: 'Acorde para identificar' })}</div></div>
        <div class="respostas-grandes">${q.opcoes.map((o) => `<button data-r="${o}" class="${respondida ? (o === q.certa ? 'certo' : o === resposta ? 'errado' : '') : ''}" ${respondida ? 'disabled' : ''}><b>${cifra(o)}</b><small>${nomeAcorde(o)}</small></button>`).join('')}</div>`;
    } else if (modo === 'fundamental') {
      const a = ACORDES[q.id];
      const raizI = raizDaForma(q.id, a.forma);
      corpo = `<div class="card card-quiz">
          <p class="centro" style="margin:0"><b style="font-size:26px">${cifra(q.id)}</b> <span class="suave">· ${nomeAcorde(q.id)}</span></p>
          <div class="diagrama-grande quiz fund">${svgAcorde(q.id, a.forma, { semNotas: !respondida, semRaiz: !respondida })}</div>
          <div class="cordas-resp-wrap"><div class="cordas-resp">${a.forma.casas.map((c, i) => `<button data-r="${i}" ${c < 0 || respondida ? 'disabled' : ''} class="${respondida ? (i === raizI ? 'certo' : i === resposta ? 'errado' : '') : ''}" aria-label="${6 - i}ª corda">${c < 0 ? '✕' : 6 - i + 'ª'}</button>`).join('')}</div></div>
          <p class="suave pequeno centro" style="margin-top:8px">Toque no botão embaixo da corda onde está a fundamental (a nota que dá nome ao acorde, no baixo).</p>
        </div>`;
    } else {
      corpo = `<div class="card pergunta-txt">${q.pergunta}</div>
        <div class="respostas-grandes">${q.opcoes.map((o) => `<button data-r="${o.v}" class="${respondida ? (o.v === q.certa ? 'certo' : o.v === resposta ? 'errado' : '') : ''}" ${respondida ? 'disabled' : ''}><b>${o.t}</b><small>${o.s}</small></button>`).join('')}</div>`;
    }

    let retorno = '';
    if (respondida) {
      let detalhe = '', idOuvir = null, formaOuvir = null;
      if (modo === 'acorde') { detalhe = `Este é <b>${cifra(q.id)}</b>, ${nomeAcorde(q.id)}.`; idOuvir = q.id; }
      else if (modo === 'fundamental') {
        const a = ACORDES[q.id], i = raizDaForma(q.id, a.forma);
        detalhe = `A fundamental de ${cifra(q.id)} é <b>${simb(a.notas[0])}</b>, na ${nomeCorda(i)}${a.forma.casas[i] === 0 ? ' solta' : ', casa ' + a.forma.casas[i]}.`;
        idOuvir = q.id;
      } else if (modo === 'capo') {
        const so = soando(q.id, q.casa);
        detalhe = `Desenho de <b>${cifra(q.id)}</b> com capo na casa <b>${q.casa}</b> soa <b>${so.cifra}</b> (${so.nome})${so.altCifra ? `, também escrito ${so.altCifra}` : ''}. ${explicaPassos(q.id, q.casa)}`;
        idOuvir = q.id; formaOuvir = formaComCapo(ACORDES[q.id].forma, q.casa);
      } else {
        const it = q.campo.acordes.map(itemCampo)[q.g];
        detalhe = `No campo de ${q.campo.nome}, o grau <b>${GRAUS[q.g].romano}</b> (${GRAUS[q.g].nome}) é <b>${cifra(it.id)}</b>.`;
        idOuvir = it.id; formaOuvir = it.forma;
      }
      retorno = `<div class="retorno ${acertou ? 'ok' : 'erro'}">
          <b>${acertou ? 'Certo!' : 'Ainda não.'}</b> ${detalhe}
          <div class="botoes" style="margin-top:12px">
            <button class="btn mini contorno" data-ouvir>${icPlay} Ouvir</button>
            <a class="btn mini contorno" href="${modo === 'grau' ? '#/campos/' + q.campo.id : modo === 'capo' ? `#/capo?forma=${encodeURIComponent(q.id)}&casa=${q.casa}` : rotaAcorde(idOuvir)}">${modo === 'grau' ? 'Ver o campo' : modo === 'capo' ? 'Ver no simulador' : 'Ver o acorde'}</a>
          </div>
        </div>
        <button class="btn largo" data-proxima style="margin-top:12px">Próxima ${ic('seta')}</button>`;
      setTimeout(() => {
        const b = app.querySelector('[data-ouvir]');
        if (b) b.addEventListener('click', () => tocarForma(formaOuvir || ACORDES[idOuvir].forma));
      });
    }

    const filtro = modo === 'grau'
      ? `<div class="chips-tons">${[['todos', 'Todos']].concat(CAMPOS.map((c) => [c.id, simb(c.id)])).map(([v, t]) => `<button data-tom="${v}" class="${tr.tom === v ? 'ativo' : ''}">${t}</button>`).join('')}</div>`
      : `<div class="segmentado"><button data-escopo="naturais" class="${tr.escopo === 'naturais' ? 'ativo' : ''}">Naturais (${NATURAIS.length})</button><button data-escopo="todos" class="${tr.escopo === 'todos' ? 'ativo' : ''}">Todos (${TODOS.length})</button></div>`;

    app.innerHTML = `
      ${filtro}
      <div class="placar-treino"><span>Nesta sessão: <b>${sessao.acertos}/${sessao.total}</b></span><span>Sequência: <b>${st.seq}</b></span></div>
      ${corpo}
      ${retorno}
    `;

    app.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => responderQuiz(modo, modo === 'acorde' || modo === 'capo' ? b.dataset.r : +b.dataset.r)));
    const prox = app.querySelector('[data-proxima]');
    if (prox) prox.addEventListener('click', () => { sessao.ultimo = sessao.q.chave; sessao.q = novaPergunta(modo); desenharQuiz(modo, null); window.scrollTo(0, 0); mostrarRespostas(); });
    app.querySelectorAll('[data-escopo]').forEach((b) => b.addEventListener('click', () => { tr.escopo = b.dataset.escopo; salvar(); sessao.q = novaPergunta(modo); desenharQuiz(modo, null); }));
    app.querySelectorAll('[data-tom]').forEach((b) => b.addEventListener('click', () => { tr.tom = b.dataset.tom; salvar(); sessao.q = novaPergunta(modo); desenharQuiz(modo, null); }));
  }

  // Em telas baixas, rola só o necessário para os botões de resposta ficarem acima do menu inferior
  function mostrarRespostas() {
    const alvo = app.querySelector('.cordas-resp-wrap, .respostas-grandes');
    const card = app.querySelector('.card');
    if (!alvo || !card) return;
    const menu = document.querySelector('.menu').getBoundingClientRect().height;
    const topo = document.querySelector('.topo').getBoundingClientRect().height;
    const falta = alvo.getBoundingClientRect().bottom - (innerHeight - menu - 8);
    if (falta > 0) window.scrollBy(0, Math.min(falta, card.getBoundingClientRect().top - topo - 8));
  }

  function responderQuiz(modo, resposta) {
    const q = sessao.q, st = statsDe(modo);
    const certa = modo === 'fundamental' ? raizDaForma(q.id, ACORDES[q.id].forma) : q.certa;
    const ok = resposta === certa;
    const it = st.itens[q.chave] || (st.itens[q.chave] = { c: 0, e: 0 });
    if (ok) { it.c++; st.acertos++; st.seq++; st.melhor = Math.max(st.melhor, st.seq); sessao.acertos++; }
    else { it.e++; st.seq = 0; }
    st.total++; sessao.total++;
    salvar();
    desenharQuiz(modo, resposta);
    if (ok && modo === 'capo') tocarForma(formaComCapo(ACORDES[q.id].forma, q.casa));
    else if (ok && modo !== 'grau') tocarForma(ACORDES[q.id].forma);
    const r = app.querySelector('.retorno');
    if (r) r.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ================= CAPOTRASTE E TRANSPOSIÇÃO =================
  // O desenho (acorde da apostila) não muda; cada casa do capo sobe o som um semitom.
  // Nomes do acorde que soa: grafia usual para cada tipo (ex.: D♭ maior, C♯m, F♯°), com a equivalente.
  const SOA_NOMES = {
    maior: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
    menor: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
    dim: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  };
  const ENARMONICO = { 'C#': 'Db', Db: 'C#', 'D#': 'Eb', Eb: 'D#', 'F#': 'Gb', Gb: 'F#', 'G#': 'Ab', Ab: 'G#', 'A#': 'Bb', Bb: 'A#' };
  const sufixoTipo = (tipo) => (tipo === 'menor' ? 'm' : tipo === 'dim' ? '°' : '');
  function soando(id, casa) {
    const a = ACORDES[id];
    const pc = (pcDe(raizDe(id)) + casa) % 12;
    const raiz = SOA_NOMES[a.tipo][pc];
    const alt = ENARMONICO[raiz];
    return { pc, tipo: a.tipo, raiz, cifra: simb(raiz) + sufixoTipo(a.tipo), altCifra: alt ? simb(alt) + sufixoTipo(a.tipo) : null,
      nome: nomeNota(raiz) + ' ' + TIPO_NOME[a.tipo] };
  }
  const formaComCapo = (forma, casa) => ({ casas: forma.casas.map((c) => (c < 0 ? c : c + casa)), dedos: forma.dedos });
  function explicaPassos(id, casa) {
    const r = pcDe(raizDe(id));
    const passos = [];
    for (let k = 0; k <= casa; k++) passos.push(simb(k === casa ? soando(id, casa).raiz : CROMATICA[(r + k) % 12]));
    passos[0] = simb(raizDe(id));
    return `Conte ${casa} ${casa === 1 ? 'casa' : 'casas'}: ${passos.join(' → ')}.`;
  }

  // Braço do violão (vertical) com o capotraste e, opcionalmente, o desenho do acorde a partir dele
  function svgBracoCapo(casa, id, forma) {
    const usadas = forma ? forma.casas.filter((c) => c > 0) : [];
    const ultima = Math.min(20, Math.max(12, casa + (usadas.length ? Math.max(...usadas) : 0) + 1));
    const x0 = 40, dx = 24, y0 = 34, h = 26;
    const xs = (i) => x0 + i * dx, alt = y0 + ultima * h + 10;
    const roxo = '#6a4cf5';
    let s = `<svg viewBox="0 0 200 ${alt}" role="img" aria-label="Braço com capotraste na casa ${casa}" font-family="inherit">`;
    s += `<rect x="${x0 - 9}" y="${y0}" width="${dx * 5 + 18}" height="${ultima * h}" rx="4" fill="#f6f1e7"/>`;
    [3, 5, 7, 9, 15, 17, 19].filter((n) => n <= ultima).forEach((n) => (s += `<circle cx="100" cy="${y0 + (n - 0.5) * h}" r="4.5" fill="#e6dccb"/>`));
    if (ultima >= 12) s += `<circle cx="86" cy="${y0 + 11.5 * h}" r="4.5" fill="#e6dccb"/><circle cx="114" cy="${y0 + 11.5 * h}" r="4.5" fill="#e6dccb"/>`;
    for (let k = 1; k <= ultima; k++) s += `<line x1="${x0 - 9}" x2="${xs(5) + 9}" y1="${y0 + k * h}" y2="${y0 + k * h}" stroke="#cfc4ae" stroke-width="2"/>`;
    s += `<rect x="${x0 - 11}" y="${y0 - 6}" width="${dx * 5 + 22}" height="7" rx="2" fill="#2b2940"/>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${xs(i)}" x2="${xs(i)}" y1="${y0}" y2="${y0 + ultima * h}" stroke="#a89f8c" stroke-width="${(2.4 - i * 0.28).toFixed(1)}"/>`;
    for (let k = 1; k <= ultima; k++) {
      const eCapo = k === casa;
      s += `<text x="${x0 - 15}" y="${y0 + (k - 0.5) * h + 4.5}" text-anchor="end" font-size="${eCapo ? 14 : 11}" font-weight="${eCapo ? 800 : 600}" fill="${eCapo ? roxo : '#b3afc4'}">${k}</text>`;
    }
    // desenho do acorde, contado a partir do capo
    if (forma) {
      const raiz = forma.casas.findIndex((c, i) => c >= 0 && (CORDAS_PC[i] + c) % 12 === pcDe(ACORDES[id].notas[0]));
      forma.casas.forEach((c, i) => {
        const x = xs(i), y = y0 + (casa - 0.82) * h;
        if (c < 0) s += `<path d="M${x - 4.5} ${y - 4.5}l9 9M${x + 4.5} ${y - 4.5}l-9 9" stroke="#a5a2b8" stroke-width="2.2" stroke-linecap="round"/>`;
        else if (c === 0) s += `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="${i === raiz ? roxo : '#6b6a80'}" stroke-width="2"/>${i === raiz ? `<circle cx="${x}" cy="${y}" r="2" fill="${roxo}"/>` : ''}`;
        if (c <= 0) return;
        const cy = y0 + (casa + c - 0.5) * h;
        s += i === raiz ? `<circle cx="${x}" cy="${cy}" r="10" fill="#fff" stroke="${roxo}" stroke-width="2.4"/>` : `<circle cx="${x}" cy="${cy}" r="10.5" fill="${roxo}"/>`;
        if (forma.dedos[i]) s += `<text x="${x}" y="${cy + 4.5}" text-anchor="middle" font-size="13" font-weight="800" fill="${i === raiz ? roxo : '#fff'}">${forma.dedos[i]}</text>`;
      });
    }
    // o capotraste: barra escura atravessando as 6 cordas, logo atrás do traste
    const yc = y0 + (casa - 0.3) * h;
    s += `<rect x="${x0 - 14}" y="${yc - 6}" width="${dx * 5 + 28}" height="12" rx="6" fill="#2b2940"/>`;
    s += `<rect x="${xs(5) + 12}" y="${yc - 9}" width="12" height="18" rx="4" fill="#d9730d"/>`;
    return s + '</svg>';
  }

  function capoComparacao(id, casa) {
    const so = soando(id, casa);
    return `<div class="card capo-comp">
        <div class="capo-lados">
          <div><p class="rotulo-campo">Acorde tocado</p><b class="capo-nome">${cifra(id)}</b><small>o desenho dos dedos</small>${svgAcorde(id, ACORDES[id].forma)}</div>
          <div><p class="rotulo-campo">No braço · capo ${casa}</p><b class="capo-nome soa">${so.cifra}</b><small>o acorde que soa</small><div class="braco-capo">${svgBracoCapo(casa, id, ACORDES[id].forma)}</div></div>
        </div>
        <p class="capo-frase">Você faz o desenho de <b>${cifra(id)}</b>, com capo na casa <b>${casa}</b>, e o violão soa <b class="soa">${so.cifra}</b> (${so.nome}).</p>
      </div>`;
  }

  function capoProgressao(cid, graus, casa) {
    const c = CAMPOS.find((x) => x.id === cid);
    const its = c.acordes.map(itemCampo);
    const tomSoa = soando(cid, casa);
    return `<div class="card capo-prog">
        <div class="linha-prog"><span class="rotulo-campo">Você toca</span>${graus.map((g) => `<b>${cifra(its[g].id)}</b>`).join('')}</div>
        <div class="linha-prog"><span class="rotulo-campo">Soa</span>${graus.map((g) => `<b class="soa">${soando(its[g].id, casa).cifra}</b>`).join('')}</div>
        <p class="suave pequeno" style="margin-top:10px">Tonalidade: desenhos de <b>${c.nome}</b> + capo na casa ${casa} = <b>${tomSoa.nome}</b>.</p>
      </div>`;
  }

  function paginaCapo(r) {
    const cs = estado.capo || (estado.capo = { forma: 'C', casa: 2 });
    const f = r.q.get('forma'), c = Number(r.q.get('casa'));
    if (f && ACORDES[f]) cs.forma = f;
    if (Number.isInteger(c) && c >= 1 && c <= 11) cs.casa = c;
    salvar();
    desenharCapo();
    return { titulo: 'Capotraste' };
  }

  function desenharCapo() {
    const cs = estado.capo, id = cs.forma, casa = cs.casa, a = ACORDES[id], so = soando(id, casa);
    const tom = a.tipo === 'dim'
      ? `<p>Acordes diminutos costumam aparecer de passagem e não definem o tom da música.</p>`
      : `<p>Se a música está em <b>${nomeAcorde(id)}</b> e você usa esses desenhos com o capo na casa <b>${casa}</b>, ela soa em <b>${so.nome}</b>${so.altCifra ? ` (escrito ${so.cifra}; também ${so.altCifra})` : ''}.</p>
         <p class="suave pequeno">Todos os outros acordes da música sobem os mesmos ${casa} ${casa === 1 ? 'semitom' : 'semitons'}.</p>`;
    app.innerHTML = `
      <div class="card">
        <p class="rotulo-campo">Acorde que você vai tocar (desenho)</p>
        <select id="capo-forma" class="campo-texto select-grande" aria-label="Acorde">
          ${GRUPOS_ACORDES.map((g) => `<optgroup label="${g.titulo}">${g.ids.map((i) => `<option value="${i}" ${i === id ? 'selected' : ''}>${cifra(i)} · ${nomeAcorde(i)}</option>`).join('')}</optgroup>`).join('')}
        </select>
        <p class="rotulo-campo" style="margin-top:16px">Casa do capotraste</p>
        <div class="bpm-linha">
          <button class="bpm-bt" data-casa="-1" aria-label="Uma casa abaixo" ${casa <= 1 ? 'disabled' : ''}>−</button>
          <div class="bpm-valor"><b>${casa}</b><small>CASA</small></div>
          <button class="bpm-bt" data-casa="1" aria-label="Uma casa acima" ${casa >= 11 ? 'disabled' : ''}>+</button>
        </div>
        <input type="range" class="faixa" id="capo-casa" min="1" max="11" value="${casa}" aria-label="Casa do capotraste">
      </div>

      <div class="capo-resultado">
        <span>Você toca</span><b>${cifra(id)}</b><span class="seta-res">→ soa</span><b class="soa">${so.cifra}</b>
        <small>${so.nome}${so.altCifra ? ` · também escrito ${so.altCifra}` : ''}</small>
      </div>
      <p class="suave pequeno centro" style="margin:-4px 8px 14px">${explicaPassos(id, casa)}</p>

      ${capoComparacao(id, casa)}
      <div class="botoes" style="margin-bottom:14px">
        <button class="btn contorno" data-ouvir-sem>${icPlay} Sem capo</button>
        <button class="btn" data-ouvir-com>${icPlay} Com capo ${casa}</button>
      </div>

      <h3 class="secao">Tonalidade resultante</h3>
      <div class="card conteudo">${tom}</div>

      <h3 class="secao">Casa por casa: desenho de ${cifra(id)}</h3>
      <div class="lista capo-tabela">${Array.from({ length: 11 }, (_, k) => { const n = k + 1, s2 = soando(id, n); return `
        <button class="item ${n === casa ? 'atual' : ''}" data-ir-casa="${n}"><div class="ic">${n}</div><div class="txt"><b>${s2.cifra}${s2.altCifra ? ` <span class="suave">/ ${s2.altCifra}</span>` : ''}</b><span>${s2.nome}</span></div></button>`; }).join('')}</div>

      <a class="lista item" href="#/treino/capo" style="display:flex"><div class="ic" style="background:var(--azul-claro);color:var(--azul)">${ic('treino')}</div><div class="txt"><b>Treinar</b><span>Qual acorde soa com o capo?</span></div><span class="seta">${ic('seta')}</span></a>
      <a class="lista item" href="#/estudar/capo-como" style="display:flex"><div class="ic">${ic('estudar')}</div><div class="txt"><b>Aula: desenho × som</b><span>A diferença entre acorde tocado e soado</span></div><span class="seta">${ic('seta')}</span></a>
    `;
    const mudar = (forma, novaCasa) => { estado.capo = { forma, casa: Math.max(1, Math.min(11, novaCasa)) }; salvar(); const y = scrollY; desenharCapo(); window.scrollTo(0, y); };
    app.querySelector('#capo-forma').addEventListener('change', (e) => mudar(e.target.value, casa));
    app.querySelectorAll('[data-casa]').forEach((b) => b.addEventListener('click', () => mudar(id, casa + Number(b.dataset.casa))));
    app.querySelector('#capo-casa').addEventListener('input', (e) => mudar(id, Number(e.target.value)));
    app.querySelectorAll('[data-ir-casa]').forEach((b) => b.addEventListener('click', () => { mudar(id, Number(b.dataset.irCasa)); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    app.querySelector('[data-ouvir-sem]').addEventListener('click', () => tocarForma(a.forma));
    app.querySelector('[data-ouvir-com]').addEventListener('click', () => tocarForma(formaComCapo(a.forma, casa)));
  }

  // Pergunta do treino: "qual acorde soa?" ou "em que casa vai o capo?"
  function perguntaCapo() {
    const pool = tr.escopo === 'todos' ? TODOS : NATURAIS;
    const chaves = pool.flatMap((id) => [1, 2, 3, 4, 5, 6, 7].map((c) => `${id}:${c}`));
    const chave = sortear('capo', chaves);
    const [id, cs] = chave.split(':'); const casa = +cs;
    const so = soando(id, casa);
    const desenho = `<div class="capo-pergunta-diag">${svgAcorde(id, ACORDES[id].forma)}</div>`;
    if (Math.random() < 0.65) {
      // distratores: esquecer o capo, contar uma casa a mais/a menos, duas a mais
      const cand = [casa + 1, casa - 1, 0, casa + 2, casa - 2].filter((c) => c >= 0 && c !== casa);
      const opc = [casa].concat(embaralhar(cand).slice(0, 3)); // deslocamentos diferentes (0 a 9) = acordes diferentes
      return { chave, id, casa, tipo: 'soa', certa: String(so.pc),
        pergunta: `${desenho}<p>Você faz o desenho de <b>${cifra(id)}</b> com o capotraste na <b>casa ${casa}</b>. Qual acorde <b>soa</b>?</p>`,
        opcoes: embaralhar(opc).map((c) => { const x = soando(id, c); return { v: String(x.pc), t: x.cifra, s: x.altCifra ? `ou ${x.altCifra}` : x.nome }; }) };
    }
    const opc = [casa].concat(embaralhar([casa - 1, casa + 1, casa + 2, casa - 2, casa + 3].filter((c) => c >= 1 && c <= 11)).slice(0, 3)).sort((x, y) => x - y);
    return { chave, id, casa, tipo: 'casa', certa: String(casa),
      pergunta: `${desenho}<p>A música pede <b>${so.cifra}</b> (${so.nome}). Você quer tocar com o desenho de <b>${cifra(id)}</b>. Em que <b>casa</b> vai o capotraste?</p>`,
      opcoes: opc.map((c) => ({ v: String(c), t: `Casa ${c}`, s: c === 1 ? '1 semitom' : `${c} semitons` })) };
  }

  // ================= METRÔNOMO =================
  // Cliques agendados no relógio do áudio (precisos mesmo se a tela travar um instante).
  // Modo "troca de acordes": mostra o acorde da vez e o próximo, trocando a cada N compassos.
  if (!estado.metronomo) estado.metronomo = {};
  const mt = Object.assign({ bpm: 70, compasso: 4, volume: 70, modo: 'livre', seq: [], porAcorde: 2, somAcorde: false, contagem: true }, estado.metronomo);
  estado.metronomo = mt;
  const BPM_MIN = 40, BPM_MAX = 200;
  const met = { tocando: false, timer: null, raf: null, proximo: 0, batida: 0, fila: [], ganho: null, osc: [] };
  // Item da sequência: { id, campo } (campo = usa o desenho da página daquele campo na apostila)
  const formaDoItem = (it) => {
    if (it.campo) { const c = CAMPOS.find((x) => x.id === it.campo); const e = c && c.acordes.map(itemCampo).find((x) => x.id === it.id); if (e) return e.forma; }
    return ACORDES[it.id].forma;
  };

  function paginaMetronomo(r) {
    const modo = r.q.get('modo');
    if (r.q.get('campo') && r.q.get('graus') && met.origem !== location.hash) {
      const c = CAMPOS.find((x) => x.id === r.q.get('campo'));
      const its = c ? c.acordes.map(itemCampo) : [];
      const seq = r.q.get('graus').split(',').map(Number).filter((g) => its[g]).map((g) => ({ id: its[g].id, campo: c.id }));
      if (seq.length) { mt.seq = seq; mt.modo = 'troca'; salvar(); }
    }
    if (modo && met.origem !== location.hash) { mt.modo = modo === 'troca' ? 'troca' : 'livre'; }
    met.origem = location.hash;
    reiniciarContagem();
    desenharMetronomo();
    limpeza = pararMetronomo;
    return { titulo: 'Metrônomo', voltar: null };
  }

  function salvarMt() { estado.metronomo = mt; salvar(); }
  const totalBatidasAcorde = () => mt.compasso * mt.porAcorde;

  function desenharMetronomo() {
    const troca = mt.modo === 'troca';
    const pontos = Array.from({ length: mt.compasso }, (_, k) => `<span class="tempo-ponto ${k === 0 ? 'forte' : ''}" data-tempo="${k}">${k + 1}</span>`).join('');
    app.innerHTML = `
      <div class="segmentado" style="margin-bottom:14px">
        <button data-mmodo="livre" class="${!troca ? 'ativo' : ''}">Metrônomo</button>
        <button data-mmodo="troca" class="${troca ? 'ativo' : ''}">Troca de acordes</button>
      </div>

      ${troca ? `<div class="card troca-palco" id="palco">${palcoTroca(-1)}</div>` : ''}

      <div class="card metro">
        <div class="tempos">${pontos}</div>
        <div class="bpm-linha">
          <button class="bpm-bt" data-bpm="-5" aria-label="Diminuir 5">−5</button>
          <button class="bpm-bt" data-bpm="-1" aria-label="Diminuir 1">−</button>
          <div class="bpm-valor"><b id="bpm">${mt.bpm}</b><small>BPM</small></div>
          <button class="bpm-bt" data-bpm="1" aria-label="Aumentar 1">+</button>
          <button class="bpm-bt" data-bpm="5" aria-label="Aumentar 5">+5</button>
        </div>
        <input type="range" class="faixa" id="bpm-faixa" min="${BPM_MIN}" max="${BPM_MAX}" value="${mt.bpm}" aria-label="Velocidade em BPM">
        <p class="centro suave pequeno" id="andamento">${nomeAndamento(mt.bpm)}</p>
        <div class="botoes" style="margin-top:6px">
          <button class="btn btn-play" data-play>${met.tocando ? icPausa + ' Pausar' : icPlay + ' Iniciar'}</button>
          <button class="btn contorno" data-reiniciar>${ic('reiniciar')} Reiniciar</button>
        </div>
      </div>

      <div class="card">
        <p class="rotulo-campo">Compasso</p>
        <div class="segmentado">${[2, 3, 4].map((n) => `<button data-compasso="${n}" class="${mt.compasso === n ? 'ativo' : ''}">${n}/4</button>`).join('')}</div>
        <p class="rotulo-campo" style="margin-top:16px">Volume <span class="suave" id="vol-txt">${mt.volume}%</span></p>
        <input type="range" class="faixa" id="volume" min="0" max="100" value="${mt.volume}" aria-label="Volume">
      </div>

      ${troca ? cardSequencia() : `<div class="dica">${ic('dica')}<div>Comece devagar (60 a 70 BPM) e só aumente quando tocar <b>limpo</b> por 1 minuto seguido. O tempo 1 de cada compasso tem som mais agudo.</div></div>`}
    `;
    ligarMetronomo();
  }

  function nomeAndamento(b) {
    return b < 60 ? 'Bem devagar' : b < 76 ? 'Devagar' : b < 108 ? 'Moderado' : b < 132 ? 'Rápido' : 'Muito rápido';
  }

  function palcoTroca(batidaTotal) {
    if (!mt.seq.length) return '<p class="centro suave" style="padding:20px 0">Escolha os acordes da sequência abaixo.</p>';
    const contando = batidaTotal < 0 && met.tocando;
    const k = batidaTotal < 0 ? 0 : Math.floor(batidaTotal / totalBatidasAcorde()) % mt.seq.length;
    const atual = mt.seq[k], prox = mt.seq[(k + 1) % mt.seq.length];
    const restam = batidaTotal < 0 ? -batidaTotal : totalBatidasAcorde() - (batidaTotal % totalBatidasAcorde());
    const noCompasso = met.tocando ? ((batidaTotal % mt.compasso) + mt.compasso) % mt.compasso : -1;
    return `
      <div class="palco-topo">
        <div><span class="selo ${contando ? 'laranja' : ''}">${contando ? 'Prepare-se' : 'Agora'}</span>
          <span class="suave pequeno">${met.tocando ? (contando ? `começa em ${restam}` : `troca em ${restam}`) : 'Toque em ▶'}</span></div>
        <div class="tempos mini">${Array.from({ length: mt.compasso }, (_, j) => `<span class="tempo-ponto ${j === 0 ? 'forte' : ''} ${j === noCompasso ? 'on' : ''}" data-tempo="${j}"></span>`).join('')}</div>
        <button class="bt-palco" data-alternar aria-label="${met.tocando ? 'Pausar' : 'Iniciar'}">${met.tocando ? icPausa : icPlay}</button>
      </div>
      <div class="palco">
        <div class="palco-atual"><b>${cifra(atual.id)}</b>${svgAcorde(atual.id, formaDoItem(atual))}</div>
        ${mt.seq.length > 1 ? `<div class="palco-prox"><small>Próximo</small><b>${cifra(prox.id)}</b>${svgAcorde(prox.id, formaDoItem(prox))}</div>` : ''}
      </div>
      <div class="palco-seq">${mt.seq.map((it, j) => `<span class="${j === k && !contando ? 'atual' : ''}">${cifra(it.id)}</span>`).join('')}</div>`;
  }

  function cardSequencia() {
    const grupos = [['Maiores', GRUPOS_ACORDES[0].ids], ['Menores', GRUPOS_ACORDES[1].ids], ['Outros da apostila', GRUPOS_ACORDES[2].ids.concat(GRUPOS_ACORDES[3].ids)]];
    const presets = [['G', [0, 4, 5, 3]], ['C', [0, 4, 5, 3]], ['D', [0, 3, 4, 0]], ['A', [0, 3, 4, 0]], ['C', [1, 4, 0]], ['E', [0, 3, 4, 0]]];
    return `
      <div class="card">
        <div class="seq-topo"><p class="rotulo-campo" style="margin:0">Sequência (${mt.seq.length}/8)</p>${mt.seq.length ? '<button class="btn mini contorno" data-limpar-seq>Limpar</button>' : ''}</div>
        <div class="seq-lista">${mt.seq.length ? mt.seq.map((it, j) => `<button class="seq-item" data-tirar="${j}" aria-label="Tirar ${cifra(it.id)}">${cifra(it.id)} <span>×</span></button>`).join('') : '<span class="suave pequeno">Toque nos acordes abaixo para montar a sequência.</span>'}</div>
        <p class="rotulo-campo" style="margin-top:16px">Compassos em cada acorde</p>
        <div class="segmentado">${[1, 2, 4].map((n) => `<button data-por="${n}" class="${mt.porAcorde === n ? 'ativo' : ''}">${n}</button>`).join('')}</div>
        <label class="opcao"><input type="checkbox" data-som-acorde ${mt.somAcorde ? 'checked' : ''}> Tocar o som do acorde na troca</label>
        <label class="opcao"><input type="checkbox" data-contagem ${mt.contagem ? 'checked' : ''}> Contar um compasso antes de começar</label>
      </div>

      <h3 class="secao">Progressões prontas</h3>
      <div class="presets">${presets.map(([cid, gs]) => {
        const c = CAMPOS.find((x) => x.id === cid); const its = c.acordes.map(itemCampo);
        return `<button data-preset="${cid}|${gs.join(',')}"><b>${gs.map((g) => cifra(its[g].id)).join(' · ')}</b><small>${c.nome} · ${gs.map((g) => GRAUS[g].romano).join('–')}</small></button>`;
      }).join('')}</div>

      <h3 class="secao">Adicionar acorde</h3>
      ${grupos.map(([t, ids]) => `<p class="rotulo-campo">${t}</p><div class="chips-acordes">${ids.map((id) => `<button data-add="${id}" ${mt.seq.length >= 8 ? 'disabled' : ''}>${cifra(id)}</button>`).join('')}</div>`).join('')}
      <p class="suave pequeno" style="margin-top:10px">Os diagramas são os da apostila. Nas progressões prontas, cada acorde usa o desenho da página daquele campo.</p>`;
  }

  function ligarMetronomo() {
    const q = (sel) => app.querySelector(sel);
    app.querySelectorAll('[data-mmodo]').forEach((b) => b.addEventListener('click', () => { mt.modo = b.dataset.mmodo; salvarMt(); reiniciarContagem(); desenharMetronomo(); }));
    app.querySelectorAll('[data-bpm]').forEach((b) => b.addEventListener('click', () => mudarBpm(mt.bpm + Number(b.dataset.bpm))));
    q('#bpm-faixa').addEventListener('input', (e) => mudarBpm(Number(e.target.value)));
    q('[data-play]').addEventListener('click', () => (met.tocando ? pausarMetronomo() : iniciarMetronomo()));
    const palco = q('#palco');
    if (palco) palco.addEventListener('click', (e) => { if (e.target.closest('[data-alternar]')) (met.tocando ? pausarMetronomo() : iniciarMetronomo()); });
    q('[data-reiniciar]').addEventListener('click', () => { const tocava = met.tocando; pararMetronomo(); reiniciarContagem(); desenharMetronomo(); if (tocava) iniciarMetronomo(); });
    app.querySelectorAll('[data-compasso]').forEach((b) => b.addEventListener('click', () => { mt.compasso = Number(b.dataset.compasso); salvarMt(); const tocava = met.tocando; pararMetronomo(); reiniciarContagem(); desenharMetronomo(); if (tocava) iniciarMetronomo(); }));
    q('#volume').addEventListener('input', (e) => { mt.volume = Number(e.target.value); q('#vol-txt').textContent = mt.volume + '%'; if (met.ganho) met.ganho.gain.value = (mt.volume / 100) * 0.9; salvarMt(); });
    if (mt.modo !== 'troca') return;
    const redesenhar = () => { salvarMt(); const tocava = met.tocando; pararMetronomo(); reiniciarContagem(); desenharMetronomo(); if (tocava && mt.seq.length) iniciarMetronomo(); };
    app.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => { if (mt.seq.length < 8) { mt.seq.push({ id: b.dataset.add, campo: null }); redesenhar(); } }));
    app.querySelectorAll('[data-tirar]').forEach((b) => b.addEventListener('click', () => { mt.seq.splice(Number(b.dataset.tirar), 1); redesenhar(); }));
    app.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      const [cid, gs] = b.dataset.preset.split('|'); const its = CAMPOS.find((x) => x.id === cid).acordes.map(itemCampo);
      mt.seq = gs.split(',').map((g) => ({ id: its[+g].id, campo: cid })); redesenhar(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    const lim = q('[data-limpar-seq]'); if (lim) lim.addEventListener('click', () => { mt.seq = []; redesenhar(); });
    app.querySelectorAll('[data-por]').forEach((b) => b.addEventListener('click', () => { mt.porAcorde = Number(b.dataset.por); redesenhar(); }));
    q('[data-som-acorde]').addEventListener('change', (e) => { mt.somAcorde = e.target.checked; salvarMt(); });
    q('[data-contagem]').addEventListener('change', (e) => { mt.contagem = e.target.checked; salvarMt(); });
  }

  function mudarBpm(v) {
    mt.bpm = Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(v)));
    const b = app.querySelector('#bpm'), f = app.querySelector('#bpm-faixa'), a = app.querySelector('#andamento');
    if (b) b.textContent = mt.bpm;
    if (f && Number(f.value) !== mt.bpm) f.value = mt.bpm;
    if (a) a.textContent = nomeAndamento(mt.bpm);
    salvarMt();
  }

  function reiniciarContagem() {
    met.batida = mt.modo === 'troca' && mt.contagem ? -mt.compasso : 0;
    met.fila = [];
  }

  function clique(t, forte) {
    const ac = ctx();
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = 'square';
    osc.frequency.value = forte ? 1760 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(forte ? 0.6 : 0.35, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g).connect(met.ganho);
    osc.start(t); osc.stop(t + 0.06);
    met.osc.push({ osc, t });
  }

  function agendar() {
    const ac = ctx();
    while (met.proximo < ac.currentTime + 0.12) {
      const b = met.batida;
      const noCompasso = ((b % mt.compasso) + mt.compasso) % mt.compasso;
      clique(met.proximo, noCompasso === 0);
      if (mt.modo === 'troca' && mt.somAcorde && mt.seq.length && b >= 0 && b % totalBatidasAcorde() === 0) {
        const it = mt.seq[Math.floor(b / totalBatidasAcorde()) % mt.seq.length];
        tocarForma(formaDoItem(it), met.proximo - ac.currentTime - 0.04);
      }
      met.fila.push({ b, t: met.proximo });
      met.osc = met.osc.filter((o) => o.t > ac.currentTime - 0.2);
      met.proximo += 60 / mt.bpm;
      met.batida++;
    }
  }

  function quadro() {
    const ac = ctx();
    while (met.fila.length && met.fila[0].t <= ac.currentTime + 0.01) mostrarBatida(met.fila.shift().b);
    met.raf = requestAnimationFrame(quadro);
  }

  function mostrarBatida(b) {
    const noCompasso = ((b % mt.compasso) + mt.compasso) % mt.compasso;
    app.querySelectorAll('.metro .tempo-ponto').forEach((p) => p.classList.toggle('on', Number(p.dataset.tempo) === noCompasso));
    const palco = app.querySelector('#palco');
    if (palco) {
      palco.innerHTML = palcoTroca(b); // atualiza a contagem "troca em N tempos"
      palco.classList.toggle('pulso', b >= 0 && b % totalBatidasAcorde() === 0);
    }
  }

  function iniciarMetronomo() {
    if (mt.modo === 'troca' && !mt.seq.length) { toast('Escolha pelo menos um acorde para a sequência'); return; }
    const ac = ctx();
    // iPhone (iOS 17+): toca mesmo com a chave do silencioso ligada
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* opcional */ }
    if (!met.ganho) { met.ganho = ac.createGain(); met.ganho.connect(ac.destination); }
    met.ganho.gain.value = (mt.volume / 100) * 0.9;
    if (!met.fila.length && met.batida === 0 && mt.modo === 'troca' && mt.contagem) met.batida = -mt.compasso;
    met.tocando = true;
    met.proximo = ac.currentTime + 0.08;
    met.fila = [];
    agendar();
    met.timer = setInterval(agendar, 25);
    met.raf = requestAnimationFrame(quadro);
    const bt = app.querySelector('[data-play]'); if (bt) bt.innerHTML = icPausa + ' Pausar';
    // na troca de acordes, deixa o acorde da vez à vista
    const palco = app.querySelector('#palco');
    if (palco) { palco.innerHTML = palcoTroca(met.batida); const topo = palco.getBoundingClientRect().top; if (topo < 60 || topo > innerHeight / 3) window.scrollTo({ top: Math.max(0, scrollY + topo - 76), behavior: 'smooth' }); }
  }

  function pausarMetronomo() {
    met.tocando = false;
    clearInterval(met.timer); cancelAnimationFrame(met.raf);
    // continua do mesmo ponto: volta a batida para a primeira ainda não mostrada
    if (met.fila.length) met.batida = met.fila[0].b;
    met.fila = [];
    // cancela cliques já agendados que ainda não tocaram
    const agora = audio ? audio.currentTime : 0;
    met.osc.forEach((o) => { if (o.t > agora) { try { o.osc.stop(0); } catch (e) { /* já parado */ } } });
    met.osc = [];
    const bt = app.querySelector('[data-play]'); if (bt) bt.innerHTML = icPlay + ' Iniciar';
    app.querySelectorAll('.tempo-ponto').forEach((p) => p.classList.remove('on'));
    const palco = app.querySelector('#palco'); if (palco && mt.seq.length) palco.innerHTML = palcoTroca(met.batida < 0 ? -1 : met.batida);
  }

  function pararMetronomo() {
    if (met.tocando) pausarMetronomo();
  }

  // ================= MINHAS ANOTAÇÕES =================
  const form = { tipo: 'duvida', texto: '', assunto: '', link: '', editando: null, filtro: 'todas' };

  function paginaAnotacoes(r) {
    const assunto = r.q.get('assunto');
    if (assunto && form.origem !== location.hash) {
      Object.assign(form, { assunto, link: r.q.get('link') || '', editando: null, texto: '', origem: location.hash });
    }
    const filtro = r.q.get('filtro');
    if (filtro && form.origemFiltro !== location.hash) { form.filtro = filtro; form.origemFiltro = location.hash; }
    desenharAnotacoes();
    return { titulo: 'Minhas anotações' };
  }

  function desenharAnotacoes() {
    const todas = estado.anotacoes.slice().sort((a, b) => b.criada - a.criada);
    const lista = todas.filter((n) => form.filtro === 'duvidas' ? n.tipo === 'duvida' && !n.resolvida : form.filtro === 'obs' ? n.tipo === 'obs' : true);
    const abertas = todas.filter((n) => n.tipo === 'duvida' && !n.resolvida).length;

    app.innerHTML = `
      <div class="card form-nota">
        <div class="segmentado">
          <button data-tipo="duvida" class="${form.tipo === 'duvida' ? 'ativo' : ''}">Dúvida</button>
          <button data-tipo="obs" class="${form.tipo === 'obs' ? 'ativo' : ''}">Observação</button>
        </div>
        ${form.assunto ? `<div class="assunto-tag"><span class="selo">${esc(form.assunto)}</span><button data-tirar-assunto aria-label="Remover assunto">×</button></div>` : ''}
        <textarea id="texto" placeholder="${form.tipo === 'duvida' ? 'O que você quer perguntar ao professor?' : 'Escreva uma observação da aula…'}">${esc(form.texto)}</textarea>
        <div class="botoes">
          <button class="btn" data-salvar>${form.editando ? 'Salvar alterações' : 'Salvar'}</button>
          ${form.editando ? '<button class="btn contorno" data-cancelar>Cancelar</button>' : ''}
        </div>
      </div>

      <div class="segmentado" style="margin:20px 0 14px">
        <button data-filtro="todas" class="${form.filtro === 'todas' ? 'ativo' : ''}">Todas</button>
        <button data-filtro="duvidas" class="${form.filtro === 'duvidas' ? 'ativo' : ''}">Dúvidas${abertas ? ' (' + abertas + ')' : ''}</button>
        <button data-filtro="obs" class="${form.filtro === 'obs' ? 'ativo' : ''}">Observações</button>
      </div>

      ${lista.length ? lista.map((n) => `
        <article class="nota-item ${n.resolvida ? 'resolvida' : ''}">
          <div class="nota-cab">
            ${n.tipo === 'duvida' ? `<span class="selo ${n.resolvida ? 'verde' : 'laranja'}">${n.resolvida ? '✓ Resolvida' : 'Dúvida'}</span>` : '<span class="selo azul">Observação</span>'}
            ${n.assunto ? (n.link ? `<a class="selo" href="${esc(n.link)}" style="text-decoration:none">${esc(n.assunto)}</a>` : `<span class="selo">${esc(n.assunto)}</span>`) : ''}
            <time>${new Date(n.criada).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</time>
          </div>
          <div class="nota-texto">${esc(n.texto)}</div>
          <div class="nota-acoes">
            ${n.tipo === 'duvida' ? `<button data-resolver="${n.id}">${n.resolvida ? 'Reabrir' : 'Marcar resolvida'}</button>` : ''}
            <button data-editar="${n.id}">Editar</button>
            <button class="apagar" data-apagar="${n.id}">Apagar</button>
          </div>
        </article>`).join('') : `<div class="vazio">${ic('anotar')}<p>${todas.length ? 'Nada neste filtro.' : 'Anote aqui as dúvidas para levar à aula e as observações do professor.'}</p></div>`}

      ${todas.length ? `<button class="btn contorno largo" data-exportar style="margin-top:8px">${ic('baixar')} Exportar anotações (.txt)</button>` : ''}

      ${cardSeusDados()}
    `;
    ligarSeusDados();

    const txt = app.querySelector('#texto');
    txt.addEventListener('input', () => (form.texto = txt.value));
    app.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', () => { form.tipo = b.dataset.tipo; desenharAnotacoes(); }));
    app.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { form.filtro = b.dataset.filtro; desenharAnotacoes(); }));
    const tirar = app.querySelector('[data-tirar-assunto]');
    if (tirar) tirar.addEventListener('click', () => { form.assunto = ''; form.link = ''; desenharAnotacoes(); });

    app.querySelector('[data-salvar]').addEventListener('click', () => {
      const texto = form.texto.trim();
      if (!texto) { txt.focus(); toast('Escreva algo antes de salvar'); return; }
      if (form.editando) {
        const n = estado.anotacoes.find((x) => x.id === form.editando);
        if (n) Object.assign(n, { texto, tipo: form.tipo, assunto: form.assunto, link: form.link });
        toast('Anotação atualizada');
      } else {
        estado.anotacoes.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tipo: form.tipo, texto, assunto: form.assunto, link: form.link, criada: Date.now(), resolvida: false });
        toast(form.tipo === 'duvida' ? 'Dúvida anotada' : 'Observação anotada');
      }
      salvar();
      Object.assign(form, { texto: '', assunto: '', link: '', editando: null });
      desenharAnotacoes();
    });
    const canc = app.querySelector('[data-cancelar]');
    if (canc) canc.addEventListener('click', () => { Object.assign(form, { texto: '', assunto: '', link: '', editando: null }); desenharAnotacoes(); });

    app.querySelectorAll('[data-resolver]').forEach((b) => b.addEventListener('click', () => {
      const n = estado.anotacoes.find((x) => x.id === b.dataset.resolver);
      n.resolvida = !n.resolvida; salvar(); desenharAnotacoes();
    }));
    app.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => {
      const n = estado.anotacoes.find((x) => x.id === b.dataset.editar);
      Object.assign(form, { editando: n.id, texto: n.texto, tipo: n.tipo, assunto: n.assunto || '', link: n.link || '' });
      desenharAnotacoes();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      app.querySelector('#texto').focus();
    }));
    app.querySelectorAll('[data-apagar]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('Apagar esta anotação?')) return;
      estado.anotacoes = estado.anotacoes.filter((x) => x.id !== b.dataset.apagar);
      salvar(); desenharAnotacoes(); toast('Anotação apagada');
    }));
    const exp = app.querySelector('[data-exportar]');
    if (exp) exp.addEventListener('click', exportar);
  }

  function exportar() {
    const linhas = estado.anotacoes.slice().sort((a, b) => a.criada - b.criada).map((n) => {
      const d = new Date(n.criada).toLocaleString('pt-BR');
      const tipo = n.tipo === 'duvida' ? (n.resolvida ? 'Dúvida (resolvida)' : 'Dúvida') : 'Observação';
      return `[${d}] ${tipo}${n.assunto ? ' — ' + n.assunto : ''}\n${n.texto}\n`;
    });
    const blob = new Blob(['Meu Violão — anotações\n\n' + linhas.join('\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'meu-violao-anotacoes.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ================= Seus dados: backup e armazenamento persistente =================
  const BACKUP_APP = 'meu-violao';
  const BACKUP_VERSAO = 1;
  const CHAVE_ANTES = CHAVE + '-antes-da-importacao';
  const MODOS_TREINO = ['acorde', 'fundamental', 'grau', 'capo'];

  const resumoDados = (d) => ({
    anotacoes: (d.anotacoes || []).length,
    aulas: Object.keys(d.aulas || {}).length,
    respostas: MODOS_TREINO.reduce((t, m) => t + ((d.treino && d.treino[m] && d.treino[m].total) || 0), 0),
  });
  const textoResumo = (r) => `${r.anotacoes} anotaç${r.anotacoes === 1 ? 'ão' : 'ões'}, ${r.aulas} aula${r.aulas === 1 ? '' : 's'} concluída${r.aulas === 1 ? '' : 's'}, ${r.respostas} resposta${r.respostas === 1 ? '' : 's'} no treino`;

  function lerCopiaAntes() { try { return JSON.parse(localStorage.getItem(CHAVE_ANTES)); } catch (e) { return null; } }

  function cardSeusDados() {
    const antes = lerCopiaAntes();
    return `<h3 class="secao">Seus dados</h3>
      <div class="card dados-card">
        <p>Anotações, progresso das aulas e resultados do treino ficam salvos <b>só neste aparelho</b>. Faça um backup de vez em quando e guarde o arquivo (Arquivos, iCloud Drive, e-mail).</p>
        <p class="suave pequeno">Último backup: <b>${estado.ultimoBackup ? new Date(estado.ultimoBackup).toLocaleDateString('pt-BR') : 'nunca'}</b> · Agora: ${textoResumo(resumoDados(estado))}.</p>
        <div class="botoes">
          <button class="btn" data-backup-exportar>${ic('baixar')} Exportar backup</button>
          <label class="btn contorno" for="arquivo-backup">${ic('subir')} Importar backup</label>
          <input type="file" id="arquivo-backup" accept=".json,application/json" hidden>
        </div>
        <div id="msg-backup" class="msg-backup" hidden></div>
        ${antes ? `<button class="btn mini contorno largo" data-desfazer style="margin-top:10px">Desfazer a importação de ${new Date(antes.guardadoEm).toLocaleDateString('pt-BR')}</button>` : ''}
        <div class="armazenamento">
          <div><b>Armazenamento permanente</b><span id="status-armaz">Verificando…</span></div>
          <button class="btn mini claro" data-persistir hidden>Pedir</button>
        </div>
      </div>`;
  }

  function ligarSeusDados() {
    app.querySelector('[data-backup-exportar]').addEventListener('click', exportarBackup);
    app.querySelector('#arquivo-backup').addEventListener('change', (e) => {
      const arq = e.target.files[0];
      e.target.value = '';
      if (arq) importarBackup(arq);
    });
    const desf = app.querySelector('[data-desfazer]');
    if (desf) desf.addEventListener('click', desfazerImportacao);
    app.querySelector('[data-persistir]').addEventListener('click', () => pedirPersistencia(true));
    mostrarStatusArmazenamento();
  }

  function mensagemBackup(texto, tipo) {
    const m = app.querySelector('#msg-backup');
    if (!m) return toast(texto);
    m.hidden = false;
    m.className = 'msg-backup ' + (tipo || '');
    m.textContent = texto;
  }

  async function salvarArquivo(nome, conteudo, tipo) {
    const blob = new Blob([conteudo], { type: tipo });
    // No celular, a folha de compartilhar permite salvar em Arquivos/iCloud; no computador, baixa direto.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
      const arquivo = new File([blob], nome, { type: tipo });
      if (navigator.canShare({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo], title: 'Backup do Meu Violão' }); return true; }
        catch (e) { if (e.name === 'AbortError') return false; }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return true;
  }

  async function exportarBackup() {
    const agora = new Date();
    const pacote = { app: BACKUP_APP, versao: BACKUP_VERSAO, exportadoEm: agora.toISOString(), dados: JSON.parse(JSON.stringify(estado)) };
    const nome = `meu-violao-backup-${agora.toISOString().slice(0, 10)}.json`;
    const ok = await salvarArquivo(nome, JSON.stringify(pacote, null, 2), 'application/json');
    if (!ok) return;
    estado.ultimoBackup = agora.getTime();
    salvar();
    desenharAnotacoes();
    mensagemBackup(`Backup criado: ${nome}. Guarde este arquivo em um lugar seguro.`, 'ok');
  }

  // Valida o arquivo inteiro e devolve dados limpos. Nada é gravado aqui.
  function validarBackup(texto) {
    const falha = (erro) => ({ ok: false, erro });
    let obj;
    try { obj = JSON.parse(texto); } catch (e) { return falha('O arquivo não é um backup válido (não é JSON).'); }
    const ehObjeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const num = (v) => typeof v === 'number' && isFinite(v) && v >= 0;
    if (!ehObjeto(obj) || obj.app !== BACKUP_APP) return falha('Este arquivo não é um backup do Meu Violão.');
    if (typeof obj.versao !== 'number' || obj.versao > BACKUP_VERSAO) return falha('Este backup foi feito por uma versão mais nova do app.');
    const d = obj.dados;
    if (!ehObjeto(d)) return falha('O backup está incompleto: faltam os dados.');

    const limpo = { recentes: [], aulas: {}, anotacoes: [] };
    if (d.anotacoes !== undefined && !Array.isArray(d.anotacoes)) return falha('As anotações do backup estão em formato inválido.');
    for (const [k, n] of (d.anotacoes || []).entries()) {
      if (!ehObjeto(n) || typeof n.texto !== 'string' || !n.texto.trim() || n.texto.length > 20000 || !['duvida', 'obs'].includes(n.tipo) || !num(n.criada)) {
        return falha(`A anotação nº ${k + 1} do backup está danificada. Nada foi importado.`);
      }
      limpo.anotacoes.push({
        id: typeof n.id === 'string' && n.id ? n.id.slice(0, 40) : Date.now().toString(36) + k,
        tipo: n.tipo, texto: n.texto,
        assunto: typeof n.assunto === 'string' ? n.assunto.slice(0, 200) : '',
        link: typeof n.link === 'string' && /^#\/[\w\-/%?=&.]*$/.test(n.link) ? n.link : '',
        criada: n.criada, resolvida: n.resolvida === true,
      });
    }
    if (d.aulas !== undefined && !ehObjeto(d.aulas)) return falha('O progresso das aulas do backup está em formato inválido.');
    Object.keys(d.aulas || {}).forEach((id) => { if (d.aulas[id] === true && AULAS.some((a) => a.id === id)) limpo.aulas[id] = true; });
    if (Array.isArray(d.recentes)) {
      limpo.recentes = d.recentes.filter((r) => ehObjeto(r) && ['acorde', 'campo', 'aula'].includes(r.tipo) && typeof r.id === 'string' && typeof r.titulo === 'string'
        && typeof r.rota === 'string' && /^#\/[\w\-/%?=&.]*$/.test(r.rota) && num(r.quando)).slice(0, 8);
    }
    if (d.treino !== undefined) {
      if (!ehObjeto(d.treino)) return falha('Os resultados do treino do backup estão em formato inválido.');
      const t = {};
      for (const m of MODOS_TREINO) {
        const st = d.treino[m];
        if (st === undefined) continue;
        if (!ehObjeto(st) || !['acertos', 'total', 'seq', 'melhor'].every((c) => num(st[c])) || st.acertos > st.total || !ehObjeto(st.itens || {})) {
          return falha('Os resultados do treino do backup estão danificados. Nada foi importado.');
        }
        const itens = {};
        Object.entries(st.itens || {}).forEach(([k, v]) => { if (ehObjeto(v) && num(v.c) && num(v.e)) itens[String(k).slice(0, 40)] = { c: v.c, e: v.e }; });
        t[m] = { acertos: st.acertos, total: st.total, seq: st.seq, melhor: st.melhor, itens };
      }
      t.escopo = ['naturais', 'todos'].includes(d.treino.escopo) ? d.treino.escopo : 'naturais';
      t.tom = d.treino.tom === 'todos' || CAMPOS.some((c) => c.id === d.treino.tom) ? d.treino.tom : 'todos';
      limpo.treino = t;
    }
    if (d.metronomo !== undefined) {
      const m = d.metronomo;
      if (!ehObjeto(m)) return falha('As configurações do metrônomo do backup estão em formato inválido.');
      const lm = {};
      if (Number.isInteger(m.bpm) && m.bpm >= 40 && m.bpm <= 200) lm.bpm = m.bpm;
      if ([2, 3, 4].includes(m.compasso)) lm.compasso = m.compasso;
      if (Number.isInteger(m.volume) && m.volume >= 0 && m.volume <= 100) lm.volume = m.volume;
      if (['livre', 'troca'].includes(m.modo)) lm.modo = m.modo;
      if ([1, 2, 4].includes(m.porAcorde)) lm.porAcorde = m.porAcorde;
      if (typeof m.somAcorde === 'boolean') lm.somAcorde = m.somAcorde;
      if (typeof m.contagem === 'boolean') lm.contagem = m.contagem;
      if (Array.isArray(m.seq)) lm.seq = m.seq.filter((it) => ehObjeto(it) && ACORDES[it.id] && (it.campo === null || CAMPOS.some((c) => c.id === it.campo))).slice(0, 8).map((it) => ({ id: it.id, campo: it.campo }));
      limpo.metronomo = lm;
    }
    if (ehObjeto(d.capo) && ACORDES[d.capo.forma] && Number.isInteger(d.capo.casa) && d.capo.casa >= 1 && d.capo.casa <= 11) limpo.capo = { forma: d.capo.forma, casa: d.capo.casa };
    if (CAMPOS.some((c) => c.id === d.ultimoCampo)) limpo.ultimoCampo = d.ultimoCampo;
    if (typeof d.telaAcesa === 'boolean') limpo.telaAcesa = d.telaAcesa;
    if (num(d.ultimoBackup)) limpo.ultimoBackup = d.ultimoBackup;
    return { ok: true, dados: limpo, exportadoEm: Date.parse(obj.exportadoEm) || null };
  }

  function importarBackup(arquivo) {
    if (arquivo.size > 5 * 1024 * 1024) return mensagemBackup('Arquivo grande demais para ser um backup do Meu Violão. Nada foi alterado.', 'erro');
    const leitor = new FileReader();
    leitor.onerror = () => mensagemBackup('Não foi possível ler o arquivo. Nada foi alterado.', 'erro');
    leitor.onload = () => {
      const v = validarBackup(String(leitor.result));
      if (!v.ok) return mensagemBackup(v.erro + ' Seus dados atuais continuam iguais.', 'erro');
      const quando = v.exportadoEm ? new Date(v.exportadoEm).toLocaleString('pt-BR') : 'data desconhecida';
      const ok = confirm(`Importar o backup de ${quando}?\n\nNo backup: ${textoResumo(resumoDados(v.dados))}.\nNo aparelho agora: ${textoResumo(resumoDados(estado))}.\n\nOs dados atuais serão SUBSTITUÍDOS pelos do backup. Uma cópia dos dados atuais fica guardada e você pode desfazer depois.`);
      if (!ok) return mensagemBackup('Importação cancelada. Nada foi alterado.', '');
      const atual = localStorage.getItem(CHAVE) || JSON.stringify(estado);
      try {
        localStorage.setItem(CHAVE_ANTES, JSON.stringify({ guardadoEm: Date.now(), dados: JSON.parse(atual) }));
        localStorage.setItem(CHAVE, JSON.stringify(v.dados));
      } catch (e) {
        try { localStorage.setItem(CHAVE, atual); } catch (e2) { /* mantém o que havia */ }
        return mensagemBackup('Não houve espaço para importar. Seus dados atuais continuam iguais.', 'erro');
      }
      sessionStorage.setItem('meu-violao-aviso', 'Backup importado com sucesso');
      location.hash = '#/anotacoes';
      location.reload();
    };
    leitor.readAsText(arquivo);
  }

  function desfazerImportacao() {
    const antes = lerCopiaAntes();
    if (!antes || !antes.dados) return;
    if (!confirm('Voltar aos dados que existiam antes da última importação? Os dados atuais serão substituídos.')) return;
    localStorage.setItem(CHAVE, JSON.stringify(antes.dados));
    localStorage.removeItem(CHAVE_ANTES);
    sessionStorage.setItem('meu-violao-aviso', 'Importação desfeita');
    location.reload();
  }

  const temPersist = () => !!(navigator.storage && navigator.storage.persist && navigator.storage.persisted);
  async function mostrarStatusArmazenamento() {
    const el = app.querySelector('#status-armaz'), bt = app.querySelector('[data-persistir]');
    if (!el) return;
    if (!temPersist()) { el.innerHTML = '<i class="st cinza"></i>Este navegador não oferece essa opção. Faça backups.'; return; }
    const ativo = await navigator.storage.persisted();
    el.innerHTML = ativo
      ? '<i class="st verde"></i>Ativado: o navegador não apaga seus dados sozinho.'
      : '<i class="st laranja"></i>Não garantido: o navegador pode apagar os dados se faltar espaço.';
    bt.hidden = ativo;
  }
  async function pedirPersistencia(avisar) {
    if (!temPersist()) { if (avisar) toast('Este navegador não oferece armazenamento permanente'); return; }
    if (await navigator.storage.persisted()) { if (avisar) toast('O armazenamento permanente já está ativado'); return mostrarStatusArmazenamento(); }
    let aceito = false;
    try { aceito = await navigator.storage.persist(); } catch (e) { aceito = false; }
    estado.persistPedidoEm = Date.now();
    salvar();
    if (avisar) toast(aceito ? 'Pedido aceito: seus dados ficam protegidos de limpeza automática' : 'Pedido recusado pelo navegador. Seus dados continuam salvos; faça backups');
    mostrarStatusArmazenamento();
  }

  // ================= Tela acesa (Wake Lock do navegador) =================
  const telaEl = document.getElementById('btn-tela');
  let travaTela = null;
  function atualizarBotaoTela() {
    telaEl.classList.toggle('marcado', !!estado.telaAcesa);
    telaEl.setAttribute('aria-pressed', String(!!estado.telaAcesa));
    telaEl.setAttribute('aria-label', estado.telaAcesa ? 'Tela acesa: ligado' : 'Manter a tela acesa');
  }
  async function pedirTela(avisar) {
    if (travaTela) return;
    try {
      travaTela = await navigator.wakeLock.request('screen');
      travaTela.addEventListener('release', () => { travaTela = null; });
      if (avisar) toast('A tela vai ficar acesa enquanto o app estiver aberto');
    } catch (e) {
      if (avisar) { estado.telaAcesa = false; salvar(); atualizarBotaoTela(); toast('Este aparelho não permitiu manter a tela acesa'); }
    }
  }
  if ('wakeLock' in navigator) {
    telaEl.hidden = false;
    atualizarBotaoTela();
    telaEl.addEventListener('click', () => {
      estado.telaAcesa = !estado.telaAcesa;
      salvar();
      atualizarBotaoTela();
      if (estado.telaAcesa) pedirTela(true);
      else { if (travaTela) travaTela.release(); travaTela = null; toast('A tela volta a apagar normalmente'); }
    });
    // O navegador solta a trava quando o app sai da tela; pede de novo ao voltar.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && estado.telaAcesa) pedirTela(false); });
    if (estado.telaAcesa) { pedirTela(false); document.addEventListener('pointerdown', () => estado.telaAcesa && pedirTela(false), { once: true }); }
  }

  // ================= Início =================
  render(false);
  const aviso = sessionStorage.getItem('meu-violao-aviso');
  if (aviso) { sessionStorage.removeItem('meu-violao-aviso'); toast(aviso); }
  // Pede armazenamento permanente uma vez, em silêncio; o resultado aparece em Anotações > Seus dados.
  if (temPersist() && !estado.persistPedidoEm) setTimeout(() => pedirPersistencia(false), 1500);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();

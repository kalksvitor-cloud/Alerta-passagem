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
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[n]}"/></svg>`;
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
    const cordaRaiz = casas.findIndex((c, i) => c >= 0 && (CORDAS_PC[i] + c) % 12 === raiz);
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
    casas.forEach((c, i) => {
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

  const PAGINAS = { '': inicio, acordes: paginaAcordes, campos: paginaCampos, braco: paginaBraco, estudar: paginaEstudar, anotacoes: paginaAnotacoes };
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
    document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.secao === secao));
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
        ${atalho('#/estudar', 'estudar', 'laranja', 'Estudar', `${AULAS.length} aulas com exercícios`)}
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
      ${GRUPOS_ACORDES.map((g) => `<h3 class="secao">${g.titulo}</h3><div class="grade-acordes">${g.ids.map((i) => miniAcorde(i)).join('')}</div>`).join('')}
    `;
    return { titulo: 'Acordes' };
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

      <h3 class="secao">Notas do acorde</h3>
      <div class="notas-acorde">${a.notas.map((n, j) => `<div class="nota-bola">${simb(n)}<small>${funcoes[j]}</small></div>`).join('')}</div>

      <h3 class="secao">Corda por corda</h3>
      <div class="card" style="padding:6px 16px"><table class="cordas">${linhas}</table></div>
      <p class="suave pequeno" style="margin:-4px 4px 0">Dedos: 1 indicador · 2 médio · 3 anelar · 4 mínimo.</p>

      ${vars.length ? `<h3 class="secao">Outra forma na apostila</h3>
        <div class="variacoes">${vars.map((v, j) => `<button class="variacao" data-var="${j}">${svgAcorde(id, v.forma)}<b>${cifra(id)}</b><small>${v.onde} · toque para ouvir</small></button>`).join('')}</div>` : ''}

      ${ondeAparece ? `<h3 class="secao">Aparece nos campos harmônicos</h3><div class="lista">${ondeAparece}</div>` : ''}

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
          <div class="txt"><b>${p.graus.map((g) => cifra(itens[g].id)).join(' · ')}</b><span>${esc(p.nome)} · ${p.graus.map((g) => GRAUS[g].romano).join(' – ')}</span></div></div>`).join('')}</div>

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
            <button class="btn mini contorno" data-bemol>${braco.bemol ? 'Usar ♯' : 'Usar ♭'}</button>
            <button class="btn mini contorno" data-todas>${braco.todas ? 'Ocultar outras notas' : 'Mostrar todas as notas'}</button>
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
  function paginaEstudar(r) {
    const aula = AULAS.find((a) => a.id === r.partes[1]);
    if (aula) return detalheAula(aula);
    const feitas = AULAS.filter((a) => estado.aulas[a.id]).length;
    app.innerHTML = `
      <div class="card">
        <b>${feitas} de ${AULAS.length} aulas concluídas</b>
        <div class="barra-progresso" style="background:var(--roxo-claro)"><i style="width:${(feitas / AULAS.length) * 100}%;background:var(--roxo)"></i></div>
        <p class="suave pequeno" style="margin-top:10px">Aulas curtas para revisar o que foi visto em sala: explicação, exemplo no violão e exercícios.</p>
      </div>
      <div class="lista">${AULAS.map((a, k) => `
        <a class="item" href="#/estudar/${a.id}">
          <div class="ic" ${estado.aulas[a.id] ? 'style="background:var(--verde-claro);color:var(--verde)"' : ''}>${estado.aulas[a.id] ? ic('check') : k + 1}</div>
          <div class="txt"><b>${esc(a.titulo)}</b><span>${esc(a.resumo)} · ${a.minutos} min</span></div>
          <span class="seta">${ic('seta')}</span>
        </a>`).join('')}</div>
    `;
    return { titulo: 'Estudar' };
  }

  function detalheAula(aula) {
    const k = AULAS.indexOf(aula);
    const prox = AULAS[k + 1];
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
        <span class="selo">Aula ${k + 1} · ${aula.minutos} min</span>
        <h2>${esc(aula.titulo)}</h2>
        <p class="suave">${esc(aula.resumo)}</p>
      </div>
      ${blocos}
      <h3 class="secao">Exercícios de revisão</h3>
      ${perguntas}
      <div class="card centro" id="resultado" hidden></div>
      <div class="botoes" style="margin-top:6px">
        <button class="btn ${estado.aulas[aula.id] ? 'claro' : ''}" data-concluir>${estado.aulas[aula.id] ? ic('check') + ' Aula concluída' : 'Marcar como concluída'}</button>
        ${prox ? `<a class="btn contorno" href="#/estudar/${prox.id}">Próxima aula ${ic('seta')}</a>` : ''}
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

      ${todas.length ? `<button class="btn contorno largo" data-exportar style="margin-top:8px">${ic('baixar')} Exportar anotações (.txt)</button>
        <p class="suave pequeno centro" style="margin-top:8px">As anotações ficam salvas só neste aparelho.</p>` : ''}
    `;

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

  // ================= Início =================
  render(false);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();

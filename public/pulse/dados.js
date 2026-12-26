// Dados do app de treino. Sem DOM: roda na página e no Node.
//
// Ideia central: cada ficha, sessão, os ajustes e a ordem das fichas são um "documento" próprio, com
// carimbo `at`. Toda mudança é gravada localmente antes de a função retornar; o remoto vem depois.
// Excluir deixa uma marca (`del`), para que o item não volte de outro aparelho.
//
// Detalhes que o contrato deixa em aberto:
//   ultimaVez        -> {sessaoId, em, series:[{carga,reps,em}]} | null
//   sugestaoSerie    -> {carga, reps}; indice começa em 0; carga null = ainda desconhecida
//   recordes         -> [{exId, nome, carga, reps, em}], mais recente primeiro
//   frequencia       -> da semana mais antiga à atual; inicioSemana = ms da segunda-feira, 0h local
//   anilhasPorLado   -> sobra = kg totais (dois lados) que faltam montar; negativa se carga < barra.
//                       Para o tipo 'anilhas', passar barra = 0.
//   finalizar        -> {sessao, duracaoMs, series, volume, exercicios, recordes, descartada}
//                       sem nenhuma série, a sessão é descartada em vez de virar histórico vazio
//   trocarExercicio  -> se já havia séries do antigo, ele continua na lista (só com as feitas) e o novo entra depois
//   definirExercicios(exId, lista) -> extra: no treino aberto, troca um item sem séries por vários (item provisório de combinados)
//   ajustarMaquina(exId, texto) -> extra: guarda Exercicio.ajuste na ficha e no treino aberto, sem mexer em `confirmar`
//   blocos(exercicios)        -> extra: [[ex], [ex, ex]]; combinados (mesmo grupo, consecutivos) juntos
//   proximaSerie(sessao,exId) -> extra: depois de concluir uma série de exId, {exId|null, descansar, descanso}
//   loja.sincronizar          -> extra: relê o remoto e envia pendências (ao voltar ao app / ficar online)
//   importarAtividades        -> {novas, repetidas} em quantidade; com {automatico:true} não traz de volta as excluídas
//   concluirAtividade         -> {atividade, recordes:[{tipo:'maisLonge'|'melhorRitmo', valor, anterior}], anterior|null}
//   recordesAtividade         -> {maisLonge, melhorRitmo}: a Atividade (com `ritmo` junto) ou null
//   recordesAtividade/evolucaoAtividade aceitam um tipo ou uma lista: ['corrida', 'esteira']
//   resumoSemana              -> {inicioSemana, treinos, series, volume, atividades, distancia(m), duracao(s),
//                                dias:[7 x {em, treinos:[letra], atividades:[tipo]}]}; duracao e distancia são das atividades
//   lerDuracao                -> "31:12", "1:02:03", "2h48", "30 min", "45 s"; número sem unidade é ambíguo: null
//   recordes/evolucao         -> 'tempo' e 'cardio' comparam duração (reps = segundos); recordes traz também `tipo`
//   Campos do PULSE (opcionais): guardados só quando preenchidos; estado() sempre os devolve, com o padrão.
//   API completa e formatos: CONTRATO-PULSE.md, "Decisões de dados".
// Ações inválidas lançam Error com mensagem em pt-BR. Exercício diferente deve ter id diferente:
// o histórico segue o id, e ids diferentes com o mesmo nome contam como o mesmo exercício.

import { BIBLIOTECA, CHAVES_GRUPOS, GRUPOS, acharPorId, musculosDoExercicio as musculosDe } from './biblioteca.js';

const VERSAO = 1;
// Marca de quem conhece os campos do PULSE. Um documento sem ela, mais novo que o daqui, veio de um aparelho com o
// app antigo, que joga fora o que não conhece: ao mesclar, os campos novos são trazidos de volta (ver `herdar`).
const ESQUEMA = 2;
const PREFIXO = 'treino:v1:';
const TIPOS_CARGA = ['barra', 'anilhas', 'maquina', 'halter', 'corpo'];
const TIPOS = [...TIPOS_CARGA, 'tempo', 'cardio'];
const porTempo = (tipo) => tipo === 'tempo' || tipo === 'cardio';
const NOME_ATIVIDADE = Object.freeze({
  corrida: 'Corrida na rua', esteira: 'Corrida na esteira', trilha: 'Trilha', bicicleta: 'Bicicleta', escada: 'Escada', outra: 'Atividade',
  caminhada: 'Caminhada', natacao: 'Natação', eliptico: 'Elíptico',
});
const ID_OK = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export const AJUSTES_PADRAO = Object.freeze({
  descansoPadrao: 90, barra: 20, anilhas: Object.freeze([25, 20, 15, 10, 5, 2.5, 1.25]),
  passoPorTipo: Object.freeze({ barra: 2.5, anilhas: 5, maquina: 5, halter: 1, corpo: 1 }),
  som: true, telaAcesa: true, nome: '', tema: 'claro', metaSemana: null, usarRpe: false,
});
export { GRUPOS, NOME_ATIVIDADE };
/** Músculos de um exercício de ficha ou treino; sem músculos próprios, infere pela biblioteca. */
export const musculosDoExercicio = (ex, estado) => musculosDe(ex, estado?.exerciciosProprios);
export const CAMPOS_MEDIDA = Object.freeze({
  cintura: 'Cintura', peito: 'Peito', quadril: 'Quadril', bracoD: 'Braço direito', bracoE: 'Braço esquerdo', coxaD: 'Coxa direita', coxaE: 'Coxa esquerda',
  panturrilha: 'Panturrilha', ombros: 'Ombros', pescoco: 'Pescoço',
});
export const TIPOS_OBJETIVO = Object.freeze(['peso', 'medida', 'carga', 'frequencia', 'livre']);

// ---------- utilidades ----------
const copiar = (x) => JSON.parse(JSON.stringify(x));
const arred = (n, casas = 2) => Number(Math.round(Number(n + 'e' + casas)) + 'e-' + casas) || 0;
const erro = (msg) => { throw new Error(msg); };
const ehObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const normNome = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** JSON com chaves ordenadas: o remoto pode devolver as chaves em outra ordem. */
function canonico(x) {
  if (Array.isArray(x)) return '[' + x.map((v) => canonico(v ?? null)).join(',') + ']';
  if (ehObjeto(x)) {
    return '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort()
      .map((k) => JSON.stringify(k) + ':' + canonico(x[k])).join(',') + '}';
  }
  return JSON.stringify(x) ?? 'null';
}

/** Id curto e estável a partir de um texto: dois aparelhos que importam o mesmo arquivo geram o mesmo id. */
function idDe(texto) {
  let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x9e3779b9;
  for (let i = 0; i < texto.length; i++) {
    const n = texto.charCodeAt(i);
    a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); c = Math.imul(c ^ n ^ (a >>> 16), 2246822519);
  }
  return 'g' + [a, b, c].map((x) => ((x ^ (x >>> 15)) >>> 0).toString(16).padStart(8, '0')).join('');
}

function novoId() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) {
    return 'i' + Array.from(c.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

// ---------- números ----------
export function normalizarNumero(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/kg\s*$/i, '').replace(/\s/g, '');
  if (s.includes(',') && s.includes('.')) {
    if (!/^\d{1,3}(\.\d{3})+,\d*$/.test(s)) return null; // só 1.250,5
    s = s.replace(/\./g, '');
  }
  s = s.replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function fmtCarga(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  return String(arred(n)).replace('.', ',');
}

export function volume(sessao) {
  const tempo = new Set((sessao?.exercicios ?? []).filter((e) => porTempo(e.tipo)).map((e) => e.id));
  return arred((sessao?.series ?? []).reduce((t, s) => t + (tempo.has(s.exId) ? 0 : s.carga * s.reps), 0));
}

const dois = (n) => String(n).padStart(2, '0');
export function fmtRitmo(s) {
  if (!Number.isFinite(s) || s < 0) return '';
  const n = Math.round(s);
  return `${Math.floor(n / 60)}:${dois(n % 60)}`;
}
export function fmtDuracao(s) {
  if (!Number.isFinite(s) || s < 0) return '';
  const n = Math.round(s);
  return n < 3600 ? fmtRitmo(n) : `${Math.floor(n / 3600)}h${dois(Math.floor((n % 3600) / 60))}`;
}
/** Metros -> quilômetros, com uma ou duas casas: 5200 -> "5,2"; 5250 -> "5,25"; 5000 -> "5,0". */
export function fmtDistancia(m) {
  if (typeof m !== 'number' || !Number.isFinite(m)) return '';
  return (m / 1000).toFixed(2).replace(/0$/, '').replace('.', ',');
}
export function lerDuracao(texto) {
  if (typeof texto !== 'string' || texto.length > 20) return null;
  const t = texto.toLowerCase().replace(/\s/g, '');
  const c = /^(?:(\d{1,3}):)?(\d{1,4}):(\d{2})$/.exec(t) ?? /^(\d{1,3})h(\d{1,2})()$/.exec(t)
    ?? /^(?=\d)(?:(\d{1,3})h)?(?:(\d{1,4})(?:min|m))?(?:(\d{1,5})s)?$/.exec(t);
  if (!c) return null;
  const [h, m, s] = c.slice(1).map((x) => Number(x || 0));
  if ((c[1] && m > 59) || ((c[1] || c[2]) && s > 59)) return null;
  return (h * 60 + m) * 60 + s || null;
}
/** Segundos por km, ou null sem distância. */
export function ritmo(a) {
  return a?.distancia > 0 && a.duracao > 0 ? arred(a.duracao / (a.distancia / 1000), 1) : null;
}
/** Sempre calculado pelos horários guardados, nunca por contagem: fechar o app não atrapalha. */
export function duracaoAtiva(ativa, agoraMs) {
  if (!ativa || !Number.isFinite(agoraMs)) return 0;
  const parado = ativa.pausas.reduce((t, p) => t + Math.max(0, (p.ate ?? Math.max(agoraMs, p.de)) - p.de), 0);
  const aberta = ativa.pausas.at(-1);
  const ate = aberta && aberta.ate === null ? Math.max(agoraMs, aberta.de) : agoraMs;
  return Math.max(0, Math.floor((ate - ativa.inicio - parado) / 1000));
}

export function descansoRestante(fimMs, agoraMs) {
  if (!Number.isFinite(fimMs) || !Number.isFinite(agoraMs)) return 0;
  return Math.max(0, Math.ceil((fimMs - agoraMs) / 1000));
}

const mdc = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };

export function anilhasPorLado(carga, barra, anilhas) {
  if (!Number.isFinite(carga)) return { lado: [], sobra: 0 };
  // Conta em gramas inteiros, para 1,25 e afins não acumularem erro.
  const total = Math.round(carga * 1000) - Math.round((barra || 0) * 1000);
  if (total <= 0) return { lado: [], sobra: total / 1000 || 0 };
  const pesos = [...new Set((anilhas ?? []).map((a) => Math.round(a * 1000)))].filter((a) => a > 0).sort((a, b) => b - a);
  const alvo = Math.floor(total / 2);
  let lado = [];
  let falta = alvo;
  for (const p of pesos) while (falta >= p) { lado.push(p); falta -= p; }
  // Pegar sempre a maior pode falhar em conjuntos incompletos (20 e 15 para 30): procura a melhor combinação.
  if (falta > 0 && pesos.length) {
    const g = pesos.reduce(mdc);
    const n = Math.floor(alvo / g);
    if (n <= 100000) {
      const qtd = new Array(n + 1).fill(Infinity);
      const usada = new Array(n + 1).fill(0);
      qtd[0] = 0;
      for (let i = 1; i <= n; i++) for (const p of pesos) {
        const k = i - p / g;
        if (k >= 0 && qtd[k] + 1 < qtd[i]) { qtd[i] = qtd[k] + 1; usada[i] = p; }
      }
      let i = n;
      while (qtd[i] === Infinity) i--;
      if (i * g > alvo - falta) {
        lado = [];
        for (; i > 0; i -= usada[i] / g) lado.push(usada[i]);
        lado.sort((a, b) => b - a);
      }
    }
  }
  const montado = lado.reduce((t, p) => t + p, 0);
  return { lado: lado.map((p) => p / 1000), sobra: (total - 2 * montado) / 1000 };
}

// ---------- consultas ----------
// O mesmo exercício pode ter ids diferentes em fichas diferentes; a identidade é o nome atual do id.
// Séries por tempo não se misturam com as de carga, mesmo que o tipo do exercício tenha mudado.
const classe = (tipo) => (porTempo(tipo) ? tipo : 'carga');
export function criarChave(estado) {
  const conhecidos = new Map();
  const por = (exs) => { for (const e of exs ?? []) if (!conhecidos.has(e.id)) conhecidos.set(e.id, e); };
  for (const f of estado.fichas ?? []) por(f.exercicios);
  por(estado.ativa?.exercicios);
  for (const s of estado.sessoes ?? []) por(s.exercicios);
  return {
    ex: (exId) => `${classe(conhecidos.get(exId)?.tipo)}|${normNome(conhecidos.get(exId)?.nome ?? exId)}`,
    serie: (sessao, x) => {
      const tipo = sessao?.exercicios?.find((e) => e.id === x.exId)?.tipo ?? conhecidos.get(x.exId)?.tipo;
      return `${classe(tipo)}|${normNome(conhecidos.get(x.exId)?.nome ?? x.nome)}`;
    },
    achar: (exId) => conhecidos.get(exId),
  };
}
const tipoNa = (sessao, x) => sessao.exercicios?.find((e) => e.id === x.exId)?.tipo;
const comDistancia = (x) => ({ ...(x.distancia !== undefined && { distancia: x.distancia }), ...(x.rpe !== undefined && { rpe: x.rpe }) });

const melhorQue = (a, b, tipo) => {
  if (!b) return true;
  const [p, q] = porTempo(tipo) ? ['reps', 'carga'] : ['carga', 'reps'];
  return a[p] > b[p] || (a[p] === b[p] && a[q] > b[q]);
};
/** Melhor série de cada exercício da sessão: Map chave -> {serie, tipo}. */
function melhoresDa(sessao, chave, mapa = new Map()) {
  for (const x of sessao.series) {
    const k = chave.serie(sessao, x), tipo = tipoNa(sessao, x);
    if (melhorQue(x, mapa.get(k)?.serie, tipo)) mapa.set(k, { serie: x, tipo });
  }
  return mapa;
}

export function ultimaVez(estado, exId) {
  const chave = criarChave(estado);
  const alvo = chave.ex(exId);
  for (const s of estado.sessoes ?? []) {
    const series = s.series.filter((x) => chave.serie(s, x) === alvo);
    if (series.length) return { sessaoId: s.id, em: s.fim ?? s.inicio, series: series.map((x) => ({ carga: x.carga, reps: x.reps, em: x.em, ...comDistancia(x) })) };
  }
  return null;
}

/** Repete a última vez. Se a carga já mudou neste treino, mantém a carga nova nas séries seguintes. */
export function sugestaoSerie(estado, exId, indice = 0) {
  const chave = criarChave(estado);
  const alvo = chave.ex(exId);
  const antes = ultimaVez(estado, exId)?.series ?? [];
  const feitas = (estado.ativa?.series ?? []).filter((x) => chave.serie(estado.ativa, x) === alvo);
  const ex = [estado.ativa, ...(estado.fichas ?? [])].flatMap((f) => f?.exercicios ?? []).find((e) => e.id === exId);
  const naUltima = (i) => antes[Math.min(Math.max(i, 0), antes.length - 1)];
  const iAnterior = Math.min(indice, feitas.length) - 1;
  const anterior = feitas[iAnterior];
  const base = naUltima(indice);
  if (base) {
    const mudou = anterior && anterior.carga !== naUltima(iAnterior).carga;
    return { carga: mudou ? anterior.carga : base.carga, reps: base.reps };
  }
  if (anterior) return { carga: anterior.carga, reps: anterior.reps };
  return { carga: ex?.carga ?? (ex?.tipo === 'corpo' || porTempo(ex?.tipo) ? 0 : null), reps: Number.parseInt(ex?.reps, 10) || 12 };
}

const alvoReps = (reps) => {
  if (typeof reps === 'number') return reps;
  const n = String(reps ?? '').match(/\d{1,3}/g); // "8-12" -> 12
  return n ? Number(n.at(-1)) : null;
};
/** Só sugere; quem decide a carga é o usuário. */
export function sugestaoCarga(estado, exId) {
  const chave = criarChave(estado);
  const ex = [...(estado.fichas ?? []), estado.ativa].flatMap((f) => f?.exercicios ?? []).find((e) => e.id === exId) ?? chave.achar(exId);
  if (!ex || ex.tipo === 'corpo' || porTempo(ex.tipo)) return null;
  const alvo = chave.ex(exId), maximo = alvoReps(ex.reps);
  if (!maximo) return null;
  const vezes = [];
  for (const s of estado.sessoes ?? []) {
    const series = s.series.filter((x) => chave.serie(s, x) === alvo);
    if (!series.length) continue;
    // Um exercício trocado no meio guarda como previstas só as feitas; por isso vale também o plano atual.
    const previstas = Math.max(ex.series, ...s.exercicios.filter((e) => series.some((x) => x.exId === e.id)).map((e) => e.series));
    vezes.push({ series, previstas });
    if (vezes.length === 2) break;
  }
  if (vezes.length < 2) return null;
  const de = vezes[0].series[0].carga;
  const completa = (v) => v.series.length >= v.previstas && v.series.every((x) => x.carga === de && x.reps >= maximo);
  if (de <= 0 || !vezes.every(completa)) return null;
  const passo = estado.ajustes?.passoPorTipo?.[ex.tipo] ?? AJUSTES_PADRAO.passoPorTipo[ex.tipo];
  return { de, para: arred(de + passo), motivo: `Você completou todas as séries de ${maximo} com ${fmtCarga(de)} kg nas duas últimas vezes.` };
}

export function recordes(estado) {
  const chave = criarChave(estado);
  const melhores = new Map();
  for (const s of [...(estado.sessoes ?? [])].reverse()) melhoresDa(s, chave, melhores);
  return [...melhores.values()].map(({ serie: x, tipo }) => ({
    exId: x.exId, nome: x.nome, carga: x.carga, reps: x.reps, em: x.em, ...comDistancia(x), tipo,
  })).sort((a, b) => b.em - a.em);
}

/** Um ponto por sessão: a melhor série daquele dia, em ordem cronológica. */
export function evolucao(estado, exId) {
  const chave = criarChave(estado);
  const alvo = chave.ex(exId);
  const pontos = [];
  for (const s of estado.sessoes ?? []) {
    const x = melhoresDa(s, chave).get(alvo)?.serie;
    if (x) pontos.push({ em: x.em, carga: x.carga, reps: x.reps, ...comDistancia(x) });
  }
  return pontos.sort((a, b) => a.em - b.em);
}

const doTipoAtividade = (estado, tipo) => (estado.atividades ?? []).filter((a) => [tipo].flat().includes(a.tipo));
export function recordesAtividade(estado, tipo) {
  let maisLonge = null, melhorRitmo = null;
  for (const a of doTipoAtividade(estado, tipo).map((x) => ({ ...x, ritmo: ritmo(x) })).sort((x, y) => x.inicio - y.inicio)) {
    if (!a.distancia) continue;
    if (!maisLonge || a.distancia > maisLonge.distancia) maisLonge = a;
    if (a.distancia >= 1000 && a.ritmo && (!melhorRitmo || a.ritmo < melhorRitmo.ritmo)) melhorRitmo = a;
  }
  return { maisLonge, melhorRitmo };
}
export function evolucaoAtividade(estado, tipo) {
  return doTipoAtividade(estado, tipo).map((a) => ({ em: a.inicio, distancia: a.distancia, duracao: a.duracao, ritmo: ritmo(a) })).sort((a, b) => a.em - b.em);
}
export function resumoSemana(estado, data = new Date()) {
  const d = new Date(data);
  const segunda = d.getDate() - ((d.getDay() + 6) % 7);
  const dia = (i) => new Date(d.getFullYear(), d.getMonth(), segunda + i).getTime();
  const na = (x, i, n = 1) => x.inicio >= dia(i) && x.inicio < dia(i + n);
  const treinos = (estado.sessoes ?? []).filter((s) => s.series.length);
  const atividades = estado.atividades ?? [];
  const ts = treinos.filter((s) => na(s, 0, 7)), as = atividades.filter((a) => na(a, 0, 7));
  const soma = (l, f) => arred(l.reduce((t, x) => t + f(x), 0));
  return {
    inicioSemana: dia(0), treinos: ts.length, series: soma(ts, (s) => s.series.length), volume: soma(ts, volume),
    atividades: as.length, distancia: soma(as, (a) => a.distancia ?? 0), duracao: soma(as, (a) => a.duracao),
    dias: Array.from({ length: 7 }, (_, i) => ({
      em: dia(i), treinos: ts.filter((s) => na(s, i)).map((s) => s.letra).reverse(), atividades: as.filter((a) => na(a, i)).map((a) => a.tipo).reverse(),
    })),
  };
}

export function frequencia(estado, semanas, data = new Date()) {
  const d = new Date(data);
  const recuo = (d.getDay() + 6) % 7;
  // new Date(ano, mês, dia) resolve virada de ano e horário de verão.
  const inicio = (i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - recuo - 7 * i).getTime();
  const saida = [];
  for (let i = semanas - 1; i >= 0; i--) {
    const de = inicio(i), ate = inicio(i - 1);
    saida.push({ inicioSemana: de, total: (estado.sessoes ?? []).filter((s) => s.series.length && s.inicio >= de && s.inicio < ate).length });
  }
  return saida;
}

/** Rodízio: a ficha seguinte à última finalizada. Se o usuário marcou dias, a ficha de hoje tem preferência. */
export function treinoSugerido(estado, data = new Date()) {
  const comEx = (estado.fichas ?? []).filter((f) => f.exercicios.length);
  const fichas = comEx.length ? comEx : estado.fichas ?? [];
  if (!fichas.length) return null;
  const d = new Date(data);
  const posicao = (s) => {
    const i = fichas.findIndex((f) => f.id === s.fichaId);
    return i >= 0 ? i : fichas.findIndex((f) => f.letra === s.letra);
  };
  const ultima = (estado.sessoes ?? []).find((s) => posicao(s) >= 0);
  const desde = ultima ? posicao(ultima) + 1 : 0;
  const fila = fichas.map((_, i) => fichas[(desde + i) % fichas.length]);
  const deHoje = (estado.sessoes ?? []).filter((s) => new Date(s.inicio).toDateString() === d.toDateString());
  const feitas = new Set(deHoje.map((s) => fichas[posicao(s)]?.id));
  return fila.find((f) => f.dias.includes(d.getDay()) && !feitas.has(f.id)) ?? fila[0];
}

export function blocos(exercicios) {
  const saida = [];
  for (const e of exercicios ?? []) {
    const ultimo = saida.at(-1);
    if (e.grupo && ultimo?.[0].grupo === e.grupo) ultimo.push(e); else saida.push([e]);
  }
  return saida;
}

/** Combinados: alterna sem descanso e só descansa depois do último do grupo. */
export function proximaSerie(sessao, exId) {
  const falta = (e) => !e.pulado && sessao.series.filter((s) => s.exId === e.id).length < e.series;
  const lista = blocos(sessao.exercicios);
  const b = lista.findIndex((bl) => bl.some((e) => e.id === exId));
  if (b < 0) return { exId: null, descansar: false, descanso: 0 };
  const i = lista[b].findIndex((e) => e.id === exId);
  const par = lista[b].slice(i + 1).find(falta);
  if (par) return { exId: par.id, descansar: false, descanso: 0 };
  const prox = [...lista[b], ...lista.slice(b + 1).flat(), ...lista.slice(0, b).flat()].find(falta);
  return prox ? { exId: prox.id, descansar: true, descanso: lista[b][i].descanso } : { exId: null, descansar: false, descanso: 0 };
}

// ---------- validação (usada ao salvar, ao importar e ao ler o que estava guardado) ----------
function vTexto(v, campo, max = 120) {
  if (typeof v !== 'string') erro(`${campo}: texto inválido.`);
  const s = v.trim();
  if (!s) erro(`${campo}: preencha o nome.`);
  if (s.length > max) erro(`${campo}: use até ${max} caracteres.`);
  return s;
}
function vId(v, campo, gerar) {
  if (v === undefined || v === null || v === '') return gerar ? novoId() : erro(`${campo}: falta o identificador.`);
  if (typeof v !== 'string' || !ID_OK.test(v)) erro(`${campo}: identificador inválido.`);
  return v;
}
function vNumero(v, campo, min, max, inteiro = false) {
  const n = normalizarNumero(v);
  if (n === null || n < min || n > max || (inteiro && !Number.isInteger(n))) {
    erro(`${campo}: use um número${inteiro ? ' inteiro' : ''} de ${fmtCarga(min)} a ${fmtCarga(max)}.`);
  }
  return inteiro ? n : arred(n);
}
function vTempo(v, campo) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) erro(`${campo}: data inválida.`);
  return v;
}
function vLista(v, campo, max) {
  if (!Array.isArray(v)) erro(`${campo}: lista inválida.`);
  if (v.length > max) erro(`${campo}: máximo de ${max} itens.`);
  return v;
}
function semRepetir(itens, campo) {
  if (new Set(itens.map((i) => i.id)).size !== itens.length) erro(`${campo}: há itens repetidos.`);
  return itens;
}
const vCarga = (v) => vNumero(v, 'Carga', 0, 2000);
const SEG_MAX = 7 * 86400;
const vSegundos = (v, campo = 'Tempo') => vNumero(v, `${campo} (segundos)`, 1, SEG_MAX, true);
const vReps = (v, tipo) => (porTempo(tipo) ? vSegundos(v) : vNumero(v, 'Repetições', 1, 999, true));
const nulo = (v) => v === null || v === undefined || v === '';
const vDistancia = (v) => (nulo(v) ? null : vNumero(v, 'Distância (metros)', 0, 2000000) || null);
/** Ao registrar: carga zero só faz sentido no peso do corpo ou na máquina sem anilhas. */
function vCargaFeita(v, tipo) {
  if (tipo === 'cardio') return 0;
  if (tipo === 'tempo') return nulo(v) ? 0 : vCarga(v); // carga é peso extra, opcional
  if (v === null || v === undefined || v === '') erro('Informe a carga.');
  const n = vCarga(v);
  if (n === 0 && tipo !== 'corpo' && tipo !== 'anilhas') erro('Informe a carga: ela precisa ser maior que zero.');
  return n;
}

const opcionalTexto = (v, campo, max) => (nulo(v) || (typeof v === 'string' && !v.trim()) ? '' : vTexto(v, campo, max));
function vGrupos(v, campo) {
  const l = [...new Set(vLista(v ?? [], `${campo}, músculos`, 14))];
  if (l.some((g) => !CHAVES_GRUPOS.includes(g))) erro(`${campo}: grupo muscular inválido.`);
  return l;
}
/** RPE de 5 a 10, de meio em meio. `rir` (repetições em reserva) é outra forma de dizer o mesmo: RPE = 10 - RIR. */
function vEsforco({ rpe, rir }) {
  if (nulo(rpe) && nulo(rir)) return {};
  const n = nulo(rpe) ? 10 - vNumero(rir, 'Repetições em reserva', 0, 5) : vNumero(rpe, 'Esforço (RPE)', 5, 10);
  return Number.isInteger(n * 2) ? { rpe: n } : erro('Esforço (RPE): use de meio em meio ponto, de 5 a 10.');
}

function vExercicio(e, descansoPadrao = 90) {
  if (!ehObjeto(e)) erro('Exercício inválido.');
  const nome = vTexto(e.nome, 'Exercício');
  const tempo = porTempo(e.tipo);
  const faixa = !tempo && typeof e.reps === 'string' && normalizarNumero(e.reps) === null; // "8-12", "falha"
  const tipo = e.tipo ?? 'maquina';
  if (!TIPOS.includes(tipo)) erro(`${nome}: tipo inválido.`);
  const reps = faixa ? vTexto(e.reps, `${nome}, repetições`, 20)
    : tempo ? vSegundos(e.reps ?? (tipo === 'tempo' ? 30 : 1200), `${nome}, tempo`)
      : vNumero(e.reps ?? 12, `${nome}, repetições`, 1, 999, true);
  const equipamento = opcionalTexto(e.equipamento, `${nome}, equipamento`, 40), obs = opcionalTexto(e.obs, `${nome}, observação`, 500);
  const primarios = vGrupos(e.primarios, nome), secundarios = vGrupos(e.secundarios, nome).filter((g) => !primarios.includes(g));
  const minimo = tempo || faixa || nulo(e.repsMin) ? null : vNumero(e.repsMin, `${nome}, repetições mínimas`, 1, 999, true);
  if (minimo > reps) erro(`${nome}: o mínimo de repetições é maior que o máximo.`);
  return {
    id: vId(e.id, nome, true), nome,
    series: tipo === 'cardio' ? 1 : vNumero(e.series ?? 3, `${nome}, séries`, 1, 50, true),
    reps, repsMin: minimo === reps ? null : minimo,
    carga: tipo === 'cardio' || nulo(e.carga) ? null : vNumero(e.carga, `${nome}, carga`, 0, 2000),
    descanso: vNumero(e.descanso ?? descansoPadrao, `${nome}, descanso`, 0, 3600, true),
    tipo,
    grupo: nulo(e.grupo) ? null : vTexto(e.grupo, `${nome}, grupo`, 40),
    ajuste: nulo(e.ajuste) || (typeof e.ajuste === 'string' && !e.ajuste.trim()) ? '' : vTexto(e.ajuste, `${nome}, ajuste`, 200),
    // Do PULSE: só quando preenchidos, para o que já estava guardado continuar idêntico.
    ...(primarios.length && { primarios }), ...(secundarios.length && { secundarios }), ...(obs && { obs }), ...(equipamento && { equipamento }),
    ...(!nulo(e.alvoRir) && { alvoRir: vNumero(e.alvoRir, `${nome}, repetições em reserva`, 0, 10, true) }),
    ...(!nulo(e.dbId) && { dbId: vId(e.dbId, nome) }),
  };
}
const vExercicios = (l, dp, naSessao = false) => semRepetir(vLista(l ?? [], 'Exercícios', 60).map((e) => ({ ...vExercicio(e, dp), ...(naSessao && e.pulado === true && { pulado: true }) })), 'Exercícios');
const EXTRAS_EX = ['primarios', 'secundarios', 'obs', 'equipamento', 'alvoRir', 'dbId'];
const verExercicio = (e) => ({ primarios: [], secundarios: [], obs: '', equipamento: null, alvoRir: null, dbId: null, ...copiar(e) });

function vFicha(f, descansoPadrao) {
  if (!ehObjeto(f)) erro('Ficha inválida.');
  const letra = vTexto(f.letra, 'Letra da ficha', 4);
  const dias = vLista(f.dias ?? [], 'Dias da ficha', 7);
  if (dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) erro('Dias da ficha: valor inválido.');
  return {
    id: vId(f.id, 'Ficha', true), letra,
    nome: typeof f.nome === 'string' && f.nome.trim() ? vTexto(f.nome, 'Ficha') : `Treino ${letra}`,
    dias: [...new Set(dias)].sort(), confirmar: f.confirmar === true,
    exercicios: vExercicios(f.exercicios, descansoPadrao),
  };
}

function vSessao(s) {
  if (!ehObjeto(s)) erro('Sessão inválida.');
  const inicio = vTempo(s.inicio, 'Sessão');
  const fim = s.fim === null || s.fim === undefined ? null : vTempo(s.fim, 'Sessão');
  if (fim !== null && fim < inicio) erro('Sessão: o fim é anterior ao início.');
  const exercicios = vExercicios(s.exercicios, 90, true);
  const nota = opcionalTexto(s.nota, 'Nota', 1000);
  const tipos = new Map(exercicios.map((e) => [e.id, e.tipo]));
  return {
    id: vId(s.id, 'Sessão'), fichaId: vId(s.fichaId, 'Sessão'),
    letra: vTexto(s.letra, 'Sessão', 4), nome: vTexto(s.nome, 'Sessão'),
    inicio, fim, exercicios, ...(nota && { nota }),
    series: semRepetir(vLista(s.series, 'Séries', 500).map((x) => {
      if (!ehObjeto(x)) erro('Série inválida.');
      return {
        id: vId(x.id, 'Série'), exId: vId(x.exId, 'Série'), nome: vTexto(x.nome, 'Série'),
        carga: vCarga(x.carga), reps: vReps(x.reps, tipos.get(x.exId)), em: vTempo(x.em, 'Série'),
        ...(tipos.get(x.exId) === 'cardio' && { distancia: vDistancia(x.distancia) }),
        ...vEsforco({ rpe: x.rpe }),
      };
    }), 'Séries'),
  };
}

function vTipoAtividade(t) {
  return typeof t === 'string' && Object.hasOwn(NOME_ATIVIDADE, t) ? t : erro('Tipo de atividade inválido.');
}
function vAtividade(a) {
  if (!ehObjeto(a)) erro('Atividade inválida.');
  const tipo = vTipoAtividade(a.tipo);
  const opcional = (v, campo, min, max, inteiro) => (nulo(v) ? null : vNumero(v, campo, min, max, inteiro));
  const origem = a.origem ?? 'manual';
  if (origem !== 'manual' && origem !== 'garmin') erro('Atividade: origem inválida.');
  return {
    id: vId(a.id, 'Atividade', true), tipo,
    nome: typeof a.nome === 'string' && a.nome.trim() ? vTexto(a.nome, 'Atividade') : NOME_ATIVIDADE[tipo],
    inicio: vTempo(a.inicio, 'Atividade'), duracao: vSegundos(a.duracao, 'Duração'), distancia: vDistancia(a.distancia),
    subida: opcional(a.subida, 'Subida (metros)', 0, 30000), inclinacao: opcional(a.inclinacao, 'Inclinação', 0, 100),
    nivel: opcional(a.nivel, 'Nível', 0, 100),
    fcMedia: opcional(a.fcMedia, 'Frequência cardíaca média', 20, 260, true), fcMax: opcional(a.fcMax, 'Frequência cardíaca máxima', 20, 260, true),
    nota: nulo(a.nota) || (typeof a.nota === 'string' && !a.nota.trim()) ? '' : vTexto(a.nota, 'Nota', 1000),
    origem, externoId: nulo(a.externoId) ? null : vTexto(a.externoId, 'Atividade', 120),
    ...(!nulo(a.calorias) && { calorias: vNumero(a.calorias, 'Calorias', 1, 50000, true) }),
  };
}
function vAberta(a) {
  if (!ehObjeto(a)) erro('Atividade inválida.');
  const tipo = vTipoAtividade(a.tipo);
  const inicio = vTempo(a.inicio, 'Atividade');
  const pausas = vLista(a.pausas ?? [], 'Pausas', 5000).map((p) => ({ de: vTempo(p?.de, 'Pausa'), ate: nulo(p?.ate) ? null : vTempo(p.ate, 'Pausa') }));
  pausas.forEach((p, i) => {
    if (p.de < (pausas[i - 1]?.ate ?? inicio) || (p.ate === null ? i < pausas.length - 1 : p.ate < p.de)) erro('Pausas em ordem inválida.');
  });
  return {
    tipo, nome: typeof a.nome === 'string' && a.nome.trim() ? vTexto(a.nome, 'Atividade') : NOME_ATIVIDADE[tipo],
    inicio, meta: nulo(a.meta) ? null : vSegundos(a.meta, 'Meta'), pausas,
  };
}

const verAtividade = (a) => ({ ...copiar(a), calorias: a.calorias ?? null });

// ---------- corpo, objetivos e exercícios próprios ----------
function vMedida(m) {
  if (!ehObjeto(m)) erro('Medida inválida.');
  if (!nulo(m.medidas) && !ehObjeto(m.medidas)) erro('Medidas: valor inválido.');
  const medidas = {};
  for (const [k, v] of Object.entries(m.medidas ?? {})) {
    if (!Object.hasOwn(CAMPOS_MEDIDA, k)) erro('Medidas: campo desconhecido.');
    if (!nulo(v)) medidas[k] = vNumero(v, `${CAMPOS_MEDIDA[k]} (cm)`, 10, 300);
  }
  const peso = nulo(m.peso) ? null : vNumero(m.peso, 'Peso (kg)', 20, 400);
  if (peso === null && !Object.keys(medidas).length) erro('Informe o peso ou pelo menos uma medida.');
  return { id: vId(m.id, 'Medida', true), em: vTempo(m.em, 'Medida'), peso, medidas, nota: opcionalTexto(m.nota, 'Nota', 1000) };
}
const verMedida = (m) => ({ ...copiar(m), medidas: { ...Object.fromEntries(Object.keys(CAMPOS_MEDIDA).map((k) => [k, null])), ...m.medidas } });
function vObjetivo(o) {
  if (!ehObjeto(o)) erro('Objetivo inválido.');
  if (!TIPOS_OBJETIVO.includes(o.tipo)) erro('Objetivo: tipo inválido.');
  const { tipo } = o;
  const faixa = { peso: [20, 400], medida: [10, 300], carga: [0.25, 2000], frequencia: [1, 14, true], livre: [0, 1e6] }[tipo];
  const n = (v, campo, min = faixa[0]) => (nulo(v) ? null : vNumero(v, `Objetivo, ${campo}`, min, faixa[1], faixa[2]));
  const alvo = n(o.alvo, 'alvo');
  const texto = opcionalTexto(o.texto, 'Objetivo', 200);
  if (tipo === 'livre' ? !texto : alvo === null) erro(tipo === 'livre' ? 'Escreva o seu objetivo.' : 'Informe o alvo do objetivo.');
  if (tipo === 'medida' && !(typeof o.campo === 'string' && Object.hasOwn(CAMPOS_MEDIDA, o.campo))) erro('Escolha qual medida acompanhar.');
  return {
    id: vId(o.id, 'Objetivo', true), tipo, texto,
    campo: tipo === 'medida' ? o.campo : null,
    exId: tipo === 'carga' ? vId(nulo(o.exId) ? erro('Escolha o exercício do objetivo.') : o.exId, 'Objetivo') : null,
    inicial: n(o.inicial, 'valor inicial', tipo === 'carga' || tipo === 'frequencia' ? 0 : undefined), alvo,
    prazo: nulo(o.prazo) ? null : vTempo(o.prazo, 'Prazo'), concluido: o.concluido === true, criadoEm: vTempo(o.criadoEm, 'Objetivo'),
  };
}
function vProprio(e) {
  if (!ehObjeto(e)) erro('Exercício inválido.');
  const nome = vTexto(e.nome, 'Exercício');
  const primarios = vGrupos(e.primarios?.length ? e.primarios : [e.grupo].filter(Boolean), nome);
  if (!primarios.length) erro(`${nome}: escolha o músculo principal.`);
  const tipo = e.tipo ?? 'maquina';
  if (!TIPOS.includes(tipo)) erro(`${nome}: tipo inválido.`);
  return {
    id: vId(e.id, nome, true), nome, apelidos: vLista(e.apelidos ?? [], `${nome}, apelidos`, 20).map((a) => vTexto(a, `${nome}, apelido`)),
    grupo: e.grupo && primarios.includes(e.grupo) ? e.grupo : primarios[0], primarios, secundarios: vGrupos(e.secundarios, nome).filter((g) => !primarios.includes(g)),
    equipamento: opcionalTexto(e.equipamento, `${nome}, equipamento`, 40) || null, tipo, figura: null,
    instrucoes: vLista(e.instrucoes ?? [], `${nome}, instruções`, 10).filter((t) => typeof t !== 'string' || t.trim()).map((t) => vTexto(t, `${nome}, instrução`, 500)),
    proprio: true,
  };
}

const VALIDAR_AJUSTE = {
  descansoPadrao: (v) => vNumero(v, 'Descanso padrão', 0, 3600, true),
  barra: (v) => vNumero(v, 'Barra', 0, 100),
  anilhas: (v) => [...new Set(vLista(v, 'Anilhas', 30).map((a) => vNumero(a, 'Anilha', 0.1, 100)))].sort((a, b) => b - a),
  passoPorTipo: (v) => {
    if (!ehObjeto(v)) erro('Passo da carga: valor inválido.');
    return Object.fromEntries(TIPOS_CARGA.filter((t) => v[t] !== undefined).map((t) => [t, vNumero(v[t], 'Passo da carga', 0.25, 50)]));
  },
  som: (v) => (typeof v === 'boolean' ? v : erro('Som: valor inválido.')),
  telaAcesa: (v) => (typeof v === 'boolean' ? v : erro('Tela acesa: valor inválido.')),
  nome: (v) => opcionalTexto(v, 'Nome', 40),
  tema: (v) => (['claro', 'escuro', 'sistema'].includes(v) ? v : erro('Tema: valor inválido.')),
  metaSemana: (v) => (nulo(v) ? null : vNumero(v, 'Meta da semana', 1, 14, true)),
  usarRpe: (v) => (typeof v === 'boolean' ? v : erro('Esforço por série: valor inválido.')),
};
function vAjustes(a) {
  if (!ehObjeto(a)) erro('Ajustes inválidos.');
  const saida = {};
  for (const [k, validar] of Object.entries(VALIDAR_AJUSTE)) if (a[k] !== undefined) saida[k] = validar(a[k]);
  return saida;
}

// ---------- documentos ----------
// {v, tipo, id, at, del} ou {v, tipo, id, at, dado, ...}
//   ficha:   + criada, inicial (true enquanto for a ficha inicial intocada)
//   sessao:  séries com `at` próprio; rem = [{id, at}] das séries removidas
//   ajustes: dado = {campo: {v, at}}, só os campos que o usuário mudou
//   ordem:   dado = {ids}
//   atividade: dado, quando concluída; enquanto cronometra, `aberta` = {tipo, nome, inicio, meta, pausas}
//   medida, objetivo, exercicio (próprio): dado; o app antigo não os conhece e não toca neles
// `esq` = ESQUEMA nos documentos gravados pelo PULSE. `ref` na exclusão de uma atividade do Garmin = {inicio, duracao},
// para a busca automática reconhecê-la mesmo se vier com outro identificador.
// `cega` (só local): mudança feita sobre a ficha inicial antes de saber o que havia no remoto.
const COM_ID = ['ficha', 'sessao', 'atividade', 'medida', 'objetivo', 'exercicio'];
const SIMPLES = { medida: vMedida, objetivo: vObjetivo, exercicio: vProprio };
const chaveDe = (tipo, id) => (COM_ID.includes(tipo) ? `${tipo}-${id}` : tipo);

const vRef = (r) => (Number.isFinite(r?.inicio) && Number.isFinite(r?.duracao) ? { inicio: r.inicio, duracao: r.duracao } : null);
/** Valida e normaliza um documento guardado; null se ilegível. */
function lerDoc(chave, bruto) {
  try {
    if (!ehObjeto(bruto) || bruto.v !== VERSAO || chaveDe(bruto.tipo, bruto.id) !== chave) return null;
    const { tipo, id } = bruto;
    const doc = { v: VERSAO, tipo, id, at: vTempo(bruto.at, 'Documento') };
    if (bruto.cega) doc.cega = true;
    if (bruto.esq === ESQUEMA) doc.esq = ESQUEMA;
    if (COM_ID.includes(tipo)) {
      vId(id, 'Documento');
      if (bruto.del) return { ...doc, del: true, ...(vRef(bruto.ref) && { ref: vRef(bruto.ref) }) };
    }
    if (tipo === 'ficha') {
      doc.dado = vFicha({ ...bruto.dado, id });
      doc.criada = vTempo(bruto.criada ?? 0, 'Ficha');
      if (bruto.inicial) doc.inicial = true;
    } else if (tipo === 'sessao') {
      doc.dado = vSessao({ ...bruto.dado, id });
      doc.dado.series.forEach((s, i) => { s.at = vTempo(bruto.dado.series[i].at ?? 0, 'Série'); });
      doc.rem = (bruto.rem ?? []).map((r) => ({ id: vId(r.id, 'Série'), at: vTempo(r.at, 'Série') }));
    } else if (tipo === 'ajustes') {
      doc.dado = {};
      for (const [k, validar] of Object.entries(VALIDAR_AJUSTE)) {
        const c = bruto.dado[k];
        if (c) doc.dado[k] = { v: validar(c.v), at: vTempo(c.at, 'Ajustes') };
      }
    } else if (tipo === 'atividade') {
      if (bruto.aberta) doc.aberta = vAberta(bruto.aberta);
      else doc.dado = vAtividade({ ...bruto.dado, id });
    } else if (tipo === 'ordem') {
      doc.dado = { ids: bruto.dado.ids.map((i) => vId(i, 'Ordem')) };
    } else if (Object.hasOwn(SIMPLES, tipo)) doc.dado = SIMPLES[tipo]({ ...bruto.dado, id });
    else return null;
    return doc;
  } catch { return null; }
}

const pegar = (o, campos) => Object.fromEntries(campos.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
/** `novo` foi gravado pelo app antigo sobre um documento do PULSE: devolve os campos que ele descartou. */
function herdar(novo, velho) {
  if (novo.esq || !velho.esq || !novo.dado || !velho.dado) return novo;
  const dado = { ...novo.dado };
  if (dado.exercicios) {
    const antes = new Map(velho.dado.exercicios.map((e) => [e.id, e]));
    // Mesmo id com outro nome = outro exercício: músculos e observação já não servem.
    dado.exercicios = dado.exercicios.map((e) => { const o = antes.get(e.id); return o && normNome(o.nome) === normNome(e.nome) ? { ...pegar(o, [...EXTRAS_EX, 'pulado']), ...e } : e; });
  }
  if (dado.series) {
    const antes = new Map(velho.dado.series.map((s) => [s.id, s]));
    dado.series = dado.series.map((s) => ({ ...pegar(antes.get(s.id), ['rpe']), ...s }));
  }
  return { ...novo, esq: ESQUEMA, dado: { ...pegar(velho.dado, ['nota', 'calorias']), ...dado } };
}
/** Mescla sem depender de quem veio primeiro: mesclar(a,b) equivale a mesclar(b,a). */
function mesclar(a, b) {
  const ca = canonico(a), cb = canonico(b);
  if (ca === cb) return a;
  const aVence = a.at !== b.at ? a.at > b.at : !!a.del !== !!b.del ? !!a.del : ca > cb;
  const velho = aVence ? b : a;
  const novo = herdar(aVence ? a : b, velho);
  if (novo.del || velho.del || novo.tipo === 'ficha' || Object.hasOwn(SIMPLES, novo.tipo)) return novo;
  // Concluída não reabre, mesmo que outro aparelho tenha mexido no cronômetro depois.
  if (novo.tipo === 'atividade') return novo.aberta && velho.dado ? { ...velho, at: novo.at } : novo;

  if (novo.tipo === 'ajustes') {
    const dado = { ...velho.dado };
    for (const [k, c] of Object.entries(novo.dado)) if (!dado[k] || c.at >= dado[k].at) dado[k] = c;
    return { ...novo, dado };
  }
  if (novo.tipo === 'ordem') return { ...novo, dado: { ids: [...new Set([...novo.dado.ids, ...velho.dado.ids])] } };

  // Sessão: une as séries dos dois lados; ninguém perde série por ter gravado antes.
  const rem = new Map();
  for (const r of [...novo.rem, ...velho.rem]) rem.set(r.id, Math.max(r.at, rem.get(r.id) ?? 0));
  const series = new Map();
  for (const s of [...novo.dado.series, ...velho.dado.series]) {
    const o = series.get(s.id);
    if (!o || s.at > o.at) series.set(s.id, s);
  }
  const vivas = [...series.values()].filter((s) => !(rem.get(s.id) >= s.at)).sort((x, y) => x.em - y.em || (x.id < y.id ? -1 : 1));
  const tem = new Set(novo.dado.exercicios.map((e) => e.id));
  const extras = velho.dado.exercicios.filter((e) => !tem.has(e.id) && vivas.some((s) => s.exId === e.id));
  const fins = [novo.dado.fim, velho.dado.fim].filter((f) => f !== null);
  return {
    ...novo,
    dado: { ...novo.dado, fim: fins.length ? Math.max(...fins) : null, exercicios: [...novo.dado.exercicios, ...extras], series: vivas },
    rem: [...rem].map(([id, at]) => ({ id, at })).sort((x, y) => (x.id < y.id ? -1 : 1)),
  };
}

// ---------- fichas iniciais (programa "Hipertrofia") ----------
// Só os nomes são conhecidos; séries, repetições e descanso são provisórios (confirmar = true).
const INICIAIS = [
  ['A', 'Pernas', [
    ['Cadeira Extensora'], ['Leg Press 45 Pés Afastados', 'anilhas'], ['Agachamento Hack', 'anilhas'], ['Mesa Flexora'],
    ['Cadeira Flexora'], ['Adução de Quadril Máquina'], ['Panturrilha Sentado Máquina']]],
  ['B', 'Peito, ombros e tríceps', [
    ['Crucifixo Máquina'], ['Supino Máquina Inclinado (Pegada Pronada)'], ['Crossover Polia Alta'],
    ['Desenvolvimento Máquina (Pegada Pronada)'], ['Elevação Lateral com Halteres', 'halter'],
    ['Tríceps na Polia Barra W'], ['Tríceps Francês na Polia com Corda']]],
  ['C', 'Costas e bíceps', [
    ['Puxada Neutra Triângulo'], ['Puxada Articulada Aberta', 'anilhas'],
    ['Remada Unilateral Halteres, Pegada Neutra (Serrote)', 'halter'], ['Remada Máquina (Pegada Pronada)'],
    ['Rosca Direta na Polia Baixa com Corda'], ['Exercícios combinados']]],
];
const fichasIniciais = () => INICIAIS.map(([letra, nome, exs], i) => {
  const id = `hipertrofia-${letra}`;
  const exercicios = exs.map(([n, tipo = 'maquina'], j) => ({
    id: `${id}${j + 1}`, nome: n, series: 3, reps: 12, carga: null, descanso: 90, tipo, grupo: null, repsMin: null, ajuste: '',
  }));
  // at = 1: perde para qualquer versão tocada pelo usuário.
  return { v: VERSAO, tipo: 'ficha', id, at: 1, criada: i + 1, inicial: true, dado: { id, letra, nome, dias: [], confirmar: true, exercicios } };
});
const CHAVES_INICIAIS = fichasIniciais().map((d) => chaveDe('ficha', d.id));

// ---------- modelos ----------
// [id na biblioteca, séries, repetições mínimas, máximas (segundos no tipo tempo), descanso]. Pontos de partida, sem carga.
const M = (id, series = 3, repsMin = 8, reps = 12, descanso = 90) => ({ dbId: id, series, repsMin, reps, descanso });
const PEITO_TRI = [M('supino-reto-barra', 4, 6, 10, 120), M('supino-inclinado-halteres'), M('crossover-polia-alta', 3, 10, 15, 60), M('triceps-polia-barra-w', 3, 10, 12, 60), M('triceps-frances-corda', 3, 10, 12, 60)];
const COSTAS_BI = [M('puxada-frontal-aberta', 4, 8, 12), M('remada-baixa'), M('remada-serrote'), M('face-pull', 3, 12, 15, 60), M('rosca-direta-barra', 3, 8, 12, 60), M('rosca-martelo', 3, 10, 12, 60)];
const PERNAS = [M('agachamento-livre', 4, 6, 10, 150), M('leg-press-45', 3, 8, 12, 120), M('cadeira-extensora', 3, 10, 15, 60), M('stiff-barra', 3, 8, 12), M('mesa-flexora', 3, 10, 12, 60), M('panturrilha-em-pe', 4, 10, 15, 60)];
const OMBROS_ABD = [M('desenvolvimento-halteres', 4), M('elevacao-lateral-halteres', 4, 10, 15, 60), M('crucifixo-inverso-maquina', 3, 12, 15, 60), M('encolhimento-halteres', 3, 10, 15, 60), M('prancha', 3, null, 40, 60), M('abdominal-crunch', 3, 12, 20, 60)];
const PUSH = [M('supino-reto-barra', 4, 6, 10, 120), M('supino-inclinado-halteres'), M('desenvolvimento-halteres'), M('elevacao-lateral-halteres', 3, 10, 15, 60), M('triceps-polia-barra-w', 3, 10, 12, 60)];
const SUPERIOR = [M('supino-reto-barra', 4, 6, 10, 120), M('puxada-frontal-aberta', 4), M('desenvolvimento-halteres'), M('remada-baixa'), M('rosca-direta-barra', 3, 8, 12, 60), M('triceps-polia-barra-w', 3, 10, 12, 60)];
export const MODELOS = Object.freeze([
  { chave: 'abc', nome: 'ABC', descricao: 'Três treinos: peito e tríceps, costas e bíceps, pernas e ombros.', fichas: [['Peito e tríceps', PEITO_TRI], ['Costas e bíceps', COSTAS_BI], ['Pernas e ombros', [...PERNAS.slice(0, 5), M('desenvolvimento-halteres'), M('elevacao-lateral-halteres', 3, 10, 15, 60)]]] },
  { chave: 'abcd', nome: 'ABCD', descricao: 'Quatro treinos, com um dia para ombros e abdômen.', fichas: [['Peito e tríceps', PEITO_TRI], ['Costas e bíceps', COSTAS_BI], ['Pernas', PERNAS], ['Ombros e abdômen', OMBROS_ABD]] },
  { chave: 'ppl', nome: 'Empurrar, puxar e pernas', descricao: 'Três treinos divididos pelo tipo de movimento (push, pull, legs).', fichas: [['Empurrar', PUSH], ['Puxar', COSTAS_BI], ['Pernas', PERNAS]] },
  { chave: 'upper-lower', nome: 'Superior e inferior', descricao: 'Dois treinos alternados: parte de cima e parte de baixo.', fichas: [['Superior', SUPERIOR], ['Inferior', [...PERNAS, M('prancha', 3, null, 40, 60)]]] },
  { chave: 'full-body', nome: 'Corpo inteiro', descricao: 'Dois treinos alternados que passam pelo corpo todo.', fichas: [
    ['Corpo inteiro 1', [M('agachamento-livre', 3, 6, 10, 150), M('supino-reto-barra', 3, 6, 10, 120), M('remada-baixa'), M('desenvolvimento-halteres'), M('mesa-flexora', 3, 10, 12, 60), M('prancha', 3, null, 40, 60)]],
    ['Corpo inteiro 2', [M('leg-press-45', 3, 8, 12, 120), M('puxada-frontal-aberta'), M('supino-inclinado-halteres'), M('stiff-halteres'), M('elevacao-lateral-halteres', 3, 10, 15, 60), M('panturrilha-em-pe', 3, 10, 15, 60)]]] },
].map((m) => ({ ...m, fichas: m.fichas.map(([nome, l]) => ({ nome, exercicios: l.map((e) => { const x = BIBLIOTECA.find((b) => b.id === e.dbId); return { ...e, nome: x.nome, tipo: x.tipo, equipamento: x.equipamento }; }) })) })));

// ---------- loja ----------
export function criarLoja({ local = null, remoto = null, agora = () => Date.now(), limiteMs = 20000, esperaMs = 2000 } = {}) {
  const docs = new Map();
  const ouvintes = new Set();
  const gravados = new Map();    // chave -> último texto que esta loja leu/gravou localmente
  const naoGravados = new Set(); // falharam no localStorage; tentados de novo a cada gravação
  let ativaId = null;

  // --- armazenamento local ---
  const lerLocal = (k) => { try { return local?.getItem(PREFIXO + k) ?? null; } catch { return null; } };
  const porLocal = (k, v) => { try { if (!local) return false; local.setItem(PREFIXO + k, v); return true; } catch { return false; } };
  const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
  function lerIndice() {
    const juntos = ['indice', 'indice2'].flatMap((k) => { const l = parse(lerLocal(k)); return Array.isArray(l) ? l : []; });
    return new Set(juntos.filter((k) => typeof k === 'string'));
  }
  function porIndice(ind) {
    const t = JSON.stringify([...ind]);
    const ok = porLocal('indice', t);
    return porLocal('indice2', t) && ok;
  }
  function gravarUm(chave) {
    // Outra aba pode ter gravado o mesmo documento: mescla em vez de sobrescrever.
    const atual = lerLocal('d:' + chave);
    if (atual && atual !== gravados.get(chave)) {
      const outro = lerDoc(chave, parse(atual));
      if (outro) docs.set(chave, mesclar(docs.get(chave), outro));
    }
    const texto = canonico(docs.get(chave));
    const ind = lerIndice();
    const okInd = ind.has(chave) || porIndice(ind.add(chave)); // índice antes: chave sem documento é inofensiva
    if (porLocal('d:' + chave, texto) && okInd) { gravados.set(chave, texto); naoGravados.delete(chave); } else naoGravados.add(chave);
  }
  function gravarLocal(chaves) {
    for (const c of new Set([...chaves, ...naoGravados])) if (docs.has(c)) gravarUm(c);
  }
  function esquecer(chave) {
    docs.delete(chave); naoGravados.delete(chave); gravados.delete(chave);
    const ind = lerIndice();
    ind.delete(chave);
    porIndice(ind);
    porLocal('d:' + chave, '');
  }
  for (const chave of lerIndice()) {
    const texto = lerLocal('d:' + chave);
    if (!texto) continue;
    const doc = lerDoc(chave, parse(texto));
    if (doc) { docs.set(chave, doc); gravados.set(chave, texto); } else porLocal('danificado:' + chave, texto);
  }
  ativaId = lerLocal('ativa');

  // --- leitura ---
  const doTipo = (tipo) => [...docs.values()].filter((d) => d.tipo === tipo);
  const vivos = (tipo) => doTipo(tipo).filter((d) => !d.del);
  // Sem nenhuma ficha guardada (nem excluída), mostra as iniciais sem gravá-las.
  const soIniciais = () => doTipo('ficha').length === 0;
  function fichasOrdenadas() {
    if (soIniciais()) return fichasIniciais();
    const ids = docs.get('ordem')?.dado.ids ?? [];
    const pos = (d) => { const i = ids.indexOf(d.id); return i < 0 ? ids.length : i; };
    return vivos('ficha').sort((a, b) => pos(a) - pos(b) || a.criada - b.criada || (a.id < b.id ? -1 : 1));
  }
  function docAtiva() {
    const abertas = vivos('sessao').filter((d) => d.dado.fim === null);
    return abertas.find((d) => d.id === ativaId) ?? abertas.sort((a, b) => b.dado.inicio - a.dado.inicio || (a.id < b.id ? 1 : -1))[0] ?? null;
  }
  function docCronometro() {
    return vivos('atividade').filter((d) => d.aberta).sort((a, b) => b.aberta.inicio - a.aberta.inicio || (a.id < b.id ? 1 : -1))[0] ?? null;
  }
  const atividades = () => vivos('atividade').filter((d) => d.dado).map((d) => verAtividade(d.dado)).sort((a, b) => b.inicio - a.inicio || (a.id < b.id ? 1 : -1));
  const dadosDe = (tipo) => vivos(tipo).map((d) => copiar(d.dado));
  const proprios = () => dadosDe('exercicio').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const verFicha = (f) => ({ ...copiar(f), exercicios: f.exercicios.map(verExercicio) });
  const vistas = new WeakMap();
  const verSessao = (d) => { const s = { nota: '', ...copiar(d.dado) }; s.exercicios = s.exercicios.map(verExercicio); for (const x of s.series) delete x.at; return s; };
  const verSessaoFinal = (d) => { if (!vistas.has(d)) vistas.set(d, verSessao(d)); return vistas.get(d); };
  function ajustes() {
    const a = copiar(AJUSTES_PADRAO);
    for (const [k, c] of Object.entries(docs.get('ajustes')?.dado ?? {})) a[k] = ehObjeto(c.v) ? { ...a[k], ...c.v } : copiar(c.v);
    return a;
  }
  function estado() {
    const at = docAtiva();
    const cron = docCronometro();
    return {
      fichas: fichasOrdenadas().map((d) => verFicha(d.dado)),
      sessoes: vivos('sessao').filter((d) => d.dado.fim !== null).map(verSessaoFinal).sort((a, b) => b.inicio - a.inicio || (a.id < b.id ? 1 : -1)),
      ativa: at ? verSessao(at) : null,
      atividades: atividades(),
      atividadeAtiva: cron ? copiar(cron.aberta) : null,
      medidas: dadosDe('medida').map(verMedida).sort((a, b) => b.em - a.em || (a.id < b.id ? 1 : -1)),
      objetivos: dadosDe('objetivo').sort((a, b) => a.concluido - b.concluido || a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : 1)),
      exerciciosProprios: proprios(),
      ajustes: ajustes(),
      sync: situacao(),
    };
  }
  function avisar() {
    if (!ouvintes.size) return;
    const e = estado();
    for (const fn of [...ouvintes]) { try { fn(e); } catch (x) { console.error(x); } }
  }

  // --- escrita ---
  /** Grava localmente (síncrono), avisa a tela e só então o remoto trabalha. */
  const aplicar = (...novos) => aplicarDocs(novos.map((d) => (d.inicial || d.tipo === 'ordem' ? d : { ...d, esq: ESQUEMA })));
  function aplicarDocs(novos) {
    for (const d of novos) docs.set(chaveDe(d.tipo, d.id), d);
    gravarLocal(novos.map((d) => chaveDe(d.tipo, d.id)));
    if (remoto) void sincronizarPendentes();
    ultimaSituacao = situacao();
    avisar();
  }
  // Sempre à frente da versão conhecida, mesmo com o relógio atrasado.
  const carimbo = (doc) => Math.max(agora(), (doc?.at ?? 0) + 1);
  const marca = (tipo, id, velho = docs.get(chaveDe(tipo, id))) => ({ v: VERSAO, tipo, id, at: carimbo(velho), del: true, ...(velho?.dado?.origem === 'garmin' && { ref: vRef(velho.dado) }), ...cegueira(velho) });
  const adotarIniciais = () => (soIniciais() ? fichasIniciais() : []);
  const cegueira = (velho) => (velho?.cega || (velho?.inicial && !vistos.has(chaveDe(velho.tipo, velho.id))) ? { cega: true } : {});
  const mudarSessao = (doc, dado, extra) => ({ ...doc, ...extra, dado: { ...doc.dado, ...dado }, at: carimbo(doc) });
  const exigirAtiva = () => docAtiva() ?? erro('Nenhum treino em andamento.');
  const exigirEx = (doc, exId) => doc.dado.exercicios.find((e) => e.id === exId) ?? erro('Exercício não encontrado neste treino.');
  function acharSerie(id) {
    const a = docAtiva();
    return [...(a ? [a] : []), ...vivos('sessao')].find((d) => d.dado.series.some((s) => s.id === id)) ?? erro('Série não encontrada.');
  }

  function letraLivre(mais = []) {
    const usadas = new Set([...fichasOrdenadas().map((d) => d.dado.letra), ...mais]);
    return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !usadas.has(l)) ?? 'X';
  }
  /** Fichas sempre novas, ao lado das que já existem. */
  function criarFichas(lista) {
    const base = adotarIniciais(), letras = [], t = agora();
    const novas = lista.map((f, i) => {
      const letra = letraLivre(letras), id = novoId();
      letras.push(letra);
      const dado = vFicha({ ...f, id, letra, dias: [], confirmar: false, exercicios: f.exercicios.map((e) => ({ ...e, id: novoId() })) }, ajustes().descansoPadrao);
      return { v: VERSAO, tipo: 'ficha', id, at: t, criada: t + i, dado };
    });
    aplicar(...base, ...novas);
    return novas.map((d) => verFicha(d.dado));
  }
  function duplicarFicha(id) {
    const { dado } = fichasOrdenadas().find((d) => d.id === id) ?? erro('Ficha não encontrada.');
    return criarFichas([{ ...dado, nome: `${dado.nome.slice(0, 110)} (cópia)` }])[0];
  }
  function criarPorModelo(chave) {
    return criarFichas((MODELOS.find((m) => m.chave === chave) ?? erro('Modelo não encontrado.')).fichas);
  }
  /** Salvar é confirmar: tira o aviso `confirmar` mesmo que nada mais tenha mudado. */
  function salvarFicha(f) {
    if (!ehObjeto(f)) erro('Ficha inválida.');
    const letra = typeof f.letra === 'string' && f.letra.trim() ? f.letra : letraLivre();
    const dado = vFicha({ ...f, letra, confirmar: false }, ajustes().descansoPadrao);
    const base = adotarIniciais();
    const velho = base.find((d) => d.id === dado.id) ?? docs.get(chaveDe('ficha', dado.id));
    if (velho && !velho.del && canonico(velho.dado) === canonico(dado)) return verFicha(dado); // nada mudou
    const doc = { v: VERSAO, tipo: 'ficha', id: dado.id, at: carimbo(velho), criada: velho?.criada ?? agora(), dado, ...cegueira(velho) };
    aplicar(...base.filter((d) => d.id !== dado.id), doc);
    return verFicha(dado);
  }
  function excluirFicha(id) {
    const velho = fichasOrdenadas().find((d) => d.id === id);
    if (velho) aplicar(...adotarIniciais().filter((d) => d.id !== id), marca('ficha', id, velho));
  }
  function reordenarFichas(ids) {
    const atuais = fichasOrdenadas().map((d) => d.id);
    const novos = [...new Set(vLista(ids, 'Ordem', 1000).filter((i) => atuais.includes(i)))];
    const final = [...novos, ...atuais.filter((i) => !novos.includes(i))];
    if (canonico(final) === canonico(atuais)) return;
    const velho = docs.get('ordem');
    const cega = velho ? !!velho.cega : !listado;
    aplicar(...adotarIniciais(), { v: VERSAO, tipo: 'ordem', id: 'ordem', at: carimbo(velho), dado: { ids: final }, ...(cega && { cega }) });
  }
  function salvarAjustes(parcial) {
    const atuais = ajustes();
    const novos = vAjustes(parcial);
    if (novos.passoPorTipo) novos.passoPorTipo = { ...atuais.passoPorTipo, ...novos.passoPorTipo };
    const velho = docs.get('ajustes');
    const at = carimbo(velho);
    const mudou = Object.entries(novos).filter(([k, v]) => canonico(v) !== canonico(atuais[k]));
    if (!mudou.length) return;
    aplicar({ v: VERSAO, tipo: 'ajustes', id: 'ajustes', at, dado: { ...velho?.dado, ...Object.fromEntries(mudou.map(([k, v]) => [k, { v, at }])) } });
  }

  function comecar(fichaId) {
    const aberta = docAtiva();
    if (aberta) {
      if (aberta.dado.fichaId === fichaId) return verSessao(aberta);
      erro('Já existe um treino em andamento. Finalize ou descarte antes de começar outro.');
    }
    const ficha = fichasOrdenadas().find((d) => d.id === fichaId) ?? erro('Ficha não encontrada.');
    if (!ficha.dado.exercicios.length) erro('Adicione um exercício a esta ficha antes de começar.');
    const { letra, nome, exercicios } = ficha.dado;
    const id = novoId(), t = agora();
    const doc = {
      v: VERSAO, tipo: 'sessao', id, at: t, rem: [],
      dado: { id, fichaId, letra, nome, inicio: t, fim: null, exercicios: copiar(exercicios), series: [] },
    };
    ativaId = id;
    porLocal('ativa', id);
    aplicar(...adotarIniciais(), doc);
    return verSessao(doc);
  }
  const comPulo = (doc, exId, sim) => doc.dado.exercicios.map((e) => { if (e.id !== exId) return e; const { pulado, ...r } = e; return sim ? { ...r, pulado: true } : r; });
  /** Mais uma série prevista para este exercício, só neste treino. Devolve o novo total. */
  function adicionarSerie(exId) {
    const doc = exigirAtiva(), ex = exigirEx(doc, exId);
    if (ex.tipo === 'cardio') erro('Cardio tem uma série só.');
    const feitas = doc.dado.series.filter((s) => s.exId === exId).length;
    const series = vNumero(Math.max(ex.series, feitas) + 1, 'Séries', 1, 50, true);
    aplicar(mudarSessao(doc, { exercicios: comPulo(doc, exId, false).map((e) => (e.id === exId ? { ...e, series } : e)) }));
    return series;
  }
  /** Pulado sai da fila deste treino (proximaSerie); as séries já feitas ficam. Registrar uma série desfaz o pulo. */
  function pularExercicio(exId, sim = true) {
    const doc = exigirAtiva();
    if (!!exigirEx(doc, exId).pulado !== !!sim) aplicar(mudarSessao(doc, { exercicios: comPulo(doc, exId, !!sim) }));
  }
  function editarSessao(id, { nota } = {}) {
    const doc = docs.get(chaveDe('sessao', id));
    if (!doc || doc.del) erro('Treino não encontrado.');
    if (nota !== undefined && opcionalTexto(nota, 'Nota', 1000) !== (doc.dado.nota ?? '')) aplicar(mudarSessao(doc, comNota(doc, nota)));
    return verSessao(docs.get(chaveDe('sessao', id)));
  }
  const comNota = (doc, nota) => (nota === undefined ? {} : { nota: opcionalTexto(nota, 'Nota', 1000) || undefined });
  function concluirSerie(exId, { carga, reps, distancia, rpe, rir } = {}) {
    const doc = exigirAtiva();
    const ex = exigirEx(doc, exId);
    const serie = { id: novoId(), exId, nome: ex.nome, carga: vCargaFeita(carga, ex.tipo), reps: vReps(reps, ex.tipo), em: agora(), ...(ex.tipo === 'cardio' && { distancia: vDistancia(distancia) }), ...vEsforco({ rpe, rir }) };
    aplicar(mudarSessao(doc, { series: [...doc.dado.series, { ...serie, at: carimbo(doc) }], ...(ex.pulado && { exercicios: comPulo(doc, exId, false) }) }));
    return serie;
  }
  function editarSerie(id, { carga, reps, distancia, rpe, rir } = {}) {
    const doc = acharSerie(id);
    const s = doc.dado.series.find((x) => x.id === id);
    const tipo = doc.dado.exercicios.find((e) => e.id === s.exId)?.tipo;
    const nova = {
      ...s, carga: carga === undefined ? s.carga : vCargaFeita(carga, tipo),
      reps: reps === undefined ? s.reps : vReps(reps, tipo), at: carimbo(doc),
      ...(tipo === 'cardio' && distancia !== undefined && { distancia: vDistancia(distancia) }),
    };
    if (rpe !== undefined || rir !== undefined) { delete nova.rpe; Object.assign(nova, vEsforco({ rpe, rir })); }
    aplicar(mudarSessao(doc, { series: doc.dado.series.map((x) => (x.id === id ? nova : x)) }));
    const { at, ...limpa } = nova;
    return limpa;
  }
  function removerSerie(id) {
    const doc = acharSerie(id);
    aplicar(mudarSessao(doc, { series: doc.dado.series.filter((s) => s.id !== id) }, { rem: [...doc.rem, { id, at: carimbo(doc) }] }));
  }
  function trocarExercicio(exId, novo) {
    const doc = exigirAtiva();
    const antigo = exigirEx(doc, exId);
    if (!ehObjeto(novo)) erro('Exercício inválido.');
    const feitas = doc.dado.series.filter((s) => s.exId === exId).length;
    const livre = novo.id && !doc.dado.exercicios.some((e) => e.id === novo.id);
    // 12 repetições não viram 12 segundos: o alvo só é herdado entre exercícios da mesma natureza.
    const herda = novo.reps === undefined && classe(novo.tipo ?? antigo.tipo) === classe(antigo.tipo);
    const ex = vExercicio({
      ...(herda && { reps: antigo.reps, repsMin: antigo.repsMin }), descanso: antigo.descanso, tipo: antigo.tipo, ...novo, grupo: antigo.grupo,
      series: novo.series ?? Math.max(1, antigo.series - feitas), id: livre ? novo.id : novoId(),
    });
    const exercicios = doc.dado.exercicios.flatMap((e) => (e.id !== exId ? [e] : feitas ? [{ ...e, series: feitas }, ex] : [ex]));
    aplicar(mudarSessao(doc, { exercicios }));
    return verExercicio(ex);
  }
  /** Anota o ajuste da máquina na ficha e no treino aberto, sem dar a ficha por conferida. */
  function ajustarMaquina(exId, ajuste) {
    const mudar = (exs) => exs.map((e) => (e.id === exId ? { ...vExercicio({ ...e, ajuste }), ...(e.pulado && { pulado: true }) } : e));
    const tem = (d) => d?.dado.exercicios.some((e) => e.id === exId);
    const ativa = docAtiva(), base = adotarIniciais();
    const alvos = (base.length ? base : vivos('ficha')).filter(tem);
    if (!alvos.length && !tem(ativa)) erro('Exercício não encontrado.');
    const novas = alvos.map(({ inicial, ...v }) => ({ ...v, ...cegueira({ ...v, inicial }), at: carimbo(v), dado: { ...v.dado, exercicios: mudar(v.dado.exercicios) } }));
    aplicar(...base.filter((d) => !alvos.includes(d)), ...novas, ...(tem(ativa) ? [mudarSessao(ativa, { exercicios: mudar(ativa.dado.exercicios) })] : []));
  }
  /** Um item ainda sem série vira os exercícios que o usuário definiu (nenhum = sai do treino). */
  function definirExercicios(exId, lista) {
    const doc = exigirAtiva();
    exigirEx(doc, exId);
    if (doc.dado.series.some((s) => s.exId === exId)) erro('Este exercício já tem séries registradas.');
    const outros = doc.dado.exercicios.filter((e) => e.id !== exId);
    const novos = vExercicios(lista).filter((n) => !outros.some((e) => e.id === n.id));
    if (!novos.length && !outros.length) erro('O treino precisa de pelo menos um exercício.');
    aplicar(mudarSessao(doc, { exercicios: doc.dado.exercicios.flatMap((e) => (e.id === exId ? novos : [e])) }));
    return novos.map(verExercicio);
  }
  function finalizar({ nota } = {}) {
    const doc = exigirAtiva();
    const antes = estado();
    const chave = criarChave(antes);
    const fim = Math.max(agora(), doc.dado.inicio);
    const final = mudarSessao(doc, { fim, ...comNota(doc, nota) });
    const sessao = verSessao(final);
    const descartada = sessao.series.length === 0;
    // Recorde só existe se havia marca anterior para bater.
    const marcas = new Map();
    for (const s of antes.sessoes) melhoresDa(s, chave, marcas);
    const batidos = [...melhoresDa(sessao, chave)].filter(([k, m]) => marcas.has(k) && melhorQue(m.serie, marcas.get(k).serie, m.tipo))
      .map(([k, { serie: x, tipo }]) => ({
        exId: x.exId, nome: x.nome, carga: x.carga, reps: x.reps, em: x.em, ...comDistancia(x), tipo,
        anterior: { carga: marcas.get(k).serie.carga, reps: marcas.get(k).serie.reps },
      }));
    aplicar(descartada ? marca('sessao', doc.id) : final);
    return {
      sessao, duracaoMs: fim - sessao.inicio, series: sessao.series.length, volume: volume(sessao),
      exercicios: new Set(sessao.series.map((s) => s.exId)).size, recordes: batidos, descartada,
    };
  }
  function descartar() { const d = docAtiva(); if (d) aplicar(marca('sessao', d.id)); }
  function excluirSessao(id) { const d = docs.get(chaveDe('sessao', id)); if (d && !d.del) aplicar(marca('sessao', id)); }

  // --- atividades (não entram no rodízio dos treinos) ---
  const docAtividade = (dado, at) => ({ v: VERSAO, tipo: 'atividade', id: dado.id, at, dado });
  const exigirCronometro = () => docCronometro() ?? erro('Nenhuma atividade em andamento.');
  function mudarCronometro(doc, aberta) {
    aplicar({ ...doc, aberta, at: carimbo(doc) });
    return copiar(aberta);
  }
  function comecarAtividade({ tipo, nome, meta } = {}) {
    if (docCronometro()) erro('Já existe uma atividade em andamento. Conclua ou descarte antes de começar outra.');
    const t = agora();
    const aberta = vAberta({ tipo, nome, meta, inicio: t, pausas: [] });
    aplicar({ v: VERSAO, tipo: 'atividade', id: novoId(), at: t, aberta });
    return copiar(aberta);
  }
  function pausarAtividade() {
    const doc = exigirCronometro(), { pausas, inicio } = doc.aberta;
    if (pausas.at(-1)?.ate === null) return copiar(doc.aberta);
    const de = Math.max(agora(), pausas.at(-1)?.ate ?? inicio);
    return mudarCronometro(doc, { ...doc.aberta, pausas: [...pausas, { de, ate: null }] });
  }
  function retomarAtividade() {
    const doc = exigirCronometro(), { pausas } = doc.aberta, ultima = pausas.at(-1);
    if (!ultima || ultima.ate !== null) return copiar(doc.aberta);
    return mudarCronometro(doc, { ...doc.aberta, pausas: [...pausas.slice(0, -1), { de: ultima.de, ate: Math.max(agora(), ultima.de) }] });
  }
  function descartarAtividade() { const d = docCronometro(); if (d) aplicar(marca('atividade', d.id)); }
  function concluirAtividade(dados = {}) {
    const doc = exigirCronometro();
    const { tipo, nome, inicio } = doc.aberta;
    const { id, tipo: _t, inicio: _i, origem, externoId, ...campos } = dados ?? {};
    const duracao = nulo(campos.duracao) ? Math.max(1, duracaoAtiva(doc.aberta, agora())) : campos.duracao;
    const atividade = vAtividade({ ...campos, nome: campos.nome ?? nome, duracao, id: doc.id, tipo, inicio });
    // "Outra" reúne coisas diferentes: só compara as de mesmo nome.
    const comparaveis = atividades().filter((a) => a.tipo === tipo && (tipo !== 'outra' || normNome(a.nome) === normNome(atividade.nome)));
    const marcas = recordesAtividade({ atividades: comparaveis }, tipo);
    const novas = recordesAtividade({ atividades: [...comparaveis, atividade] }, tipo);
    const batidos = [['maisLonge', 'distancia'], ['melhorRitmo', 'ritmo']]
      .filter(([k]) => marcas[k] && novas[k].id === atividade.id)
      .map(([k, campo]) => ({ tipo: k, valor: novas[k][campo], anterior: marcas[k][campo] }));
    aplicar(docAtividade(atividade, carimbo(doc)));
    return { atividade: verAtividade(atividade), recordes: batidos, anterior: comparaveis.find((a) => a.inicio < inicio) ?? null };
  }
  /** Cria (sem id) ou edita; ao editar, os campos ausentes ficam como estavam. */
  function salvarAtividade(a) {
    if (!ehObjeto(a)) erro('Atividade inválida.');
    const velho = a.id ? docs.get(chaveDe('atividade', a.id)) : null;
    if (velho?.aberta) erro('Esta atividade ainda está em andamento.');
    const dado = vAtividade({ ...velho?.dado, ...a });
    if (dado.inicio > agora() + 300000) erro('A data da atividade está no futuro.');
    if (velho?.dado && canonico(velho.dado) === canonico(dado)) return verAtividade(dado);
    aplicar(docAtividade(dado, carimbo(velho)));
    return verAtividade(dado);
  }
  function excluirAtividade(id) { const d = docs.get(chaveDe('atividade', id)); if (d && !d.del) aplicar(marca('atividade', id)); }
  // O que a pessoa anota à mão pode ter um nome vizinho do que o relógio usa.
  const FAMILIAS = [['corrida', 'esteira', 'trilha'], ['caminhada', 'trilha', 'esteira'], ['outra', 'natacao', 'eliptico']];
  const parentes = (a, b) => a === b || FAMILIAS.some((f) => f.includes(a) && f.includes(b));
  function importarAtividades(lista, { automatico = false } = {}) {
    const entrada = vLista(lista, 'Atividades', 20000).map((a) => {
      const dado = vAtividade({ ...a, id: null });
      return dado.externoId ? { ...dado, id: idDe(`${dado.origem}|${dado.externoId}`) } : dado;
    });
    const temos = atividades();
    const comum = (a, b) => Math.min(a.inicio + a.duracao * 1000, b.inicio + b.duracao * 1000) - Math.max(a.inicio, b.inicio);
    // O relógio não grava duas atividades juntas: se passam da metade em comum, é a mesma, mesmo com outro tipo
    // (o TCX diz só "Running"; a busca automática diz esteira, trilha...).
    const mesma = (a, b) => comum(a, b) > Math.min(a.duracao, b.duracao) * 500;
    const repetida = (n) => temos.some((a) => a.id === n.id || (n.externoId && a.externoId === n.externoId && a.origem === n.origem)
      || (a.origem === 'garmin' && n.origem === 'garmin'
        ? mesma(a, n) || (a.tipo === n.tipo && comum(a, n) > 0) // a mesma corrida em TCX e em GPX
        : parentes(a.tipo, n.tipo) && Math.abs(a.inicio - n.inicio) < 300000));
    const novas = [];
    // Na busca automática, o que a pessoa excluiu continua excluído; escolher o arquivo de novo traz de volta.
    const apagadas = automatico ? doTipo('atividade').filter((d) => d.del) : [];
    const excluida = (n) => apagadas.some((d) => d.id === n.id || (d.ref && n.origem === 'garmin' && mesma(d.ref, n)));
    for (const n of entrada) if (!excluida(n) && !repetida(n)) { temos.push(n); novas.push(n); }
    // Na busca automática, o carimbo mínimo: se outro aparelho já editou ou excluiu esta atividade, a versão dele vence.
    if (novas.length) aplicar(...novas.map((n) => docAtividade(n, automatico ? 1 : carimbo(docs.get(chaveDe('atividade', n.id))))));
    return { novas: novas.length, repetidas: entrada.length - novas.length };
  }

  // --- corpo, objetivos e exercícios próprios ---
  function salvarSimples(tipo, dado) {
    const chave = chaveDe(tipo, dado.id), velho = docs.get(chave);
    if (!velho?.dado || canonico(velho.dado) !== canonico(dado)) aplicar({ v: VERSAO, tipo, id: dado.id, at: carimbo(velho), dado });
    return copiar(dado);
  }
  const anterior = (tipo, x) => (ehObjeto(x) && x.id ? docs.get(chaveDe(tipo, x.id))?.dado : null) ?? {};
  const excluirSimples = (tipo) => (id) => { const d = docs.get(chaveDe(tipo, id)); if (d && !d.del) aplicar(marca(tipo, id)); };
  /** Cria (sem id) ou edita. Ao editar, o que não vier fica como estava; medida null apaga aquela medida. */
  function salvarMedida(m) {
    if (!ehObjeto(m)) erro('Medida inválida.');
    const velho = anterior('medida', m);
    const dado = vMedida({ ...velho, ...m, em: m.em ?? velho.em ?? agora(), medidas: ehObjeto(m.medidas ?? {}) ? { ...velho.medidas, ...m.medidas } : m.medidas });
    if (dado.em > agora() + 300000) erro('A data da medida está no futuro.');
    return verMedida(salvarSimples('medida', dado));
  }
  function salvarObjetivo(o) {
    if (!ehObjeto(o)) erro('Objetivo inválido.');
    return salvarSimples('objetivo', vObjetivo({ criadoEm: agora(), ...anterior('objetivo', o), ...o }));
  }
  function salvarExercicioProprio(e) {
    if (!ehObjeto(e)) erro('Exercício inválido.');
    const dado = vProprio({ ...anterior('exercicio', e), ...e });
    if (acharPorId(dado.id)) erro('Este exercício é da biblioteca. Salve o seu com outro nome.');
    if (proprios().some((x) => x.id !== dado.id && normNome(x.nome) === normNome(dado.nome))) erro('Você já tem um exercício com este nome.');
    return salvarSimples('exercicio', dado);
  }

  // --- backup ---
  const LISTAS = { medidas: 'medida', objetivos: 'objetivo', exerciciosProprios: 'exercicio' };
  function exportar() {
    const fichas = fichasOrdenadas();
    const sessoes = vivos('sessao'); // inclui a que está em andamento
    const ativs = vivos('atividade').filter((d) => d.dado);
    const cron = docCronometro();
    const aj = docs.get('ajustes');
    const meta = {};
    const simples = Object.fromEntries(Object.entries(LISTAS).map(([nome, tipo]) => [nome, vivos(tipo).map((d) => { meta[chaveDe(tipo, d.id)] = { at: d.at }; return d.dado; })]));
    for (const d of ativs) meta[chaveDe('atividade', d.id)] = { at: d.at };
    for (const d of fichas) meta[chaveDe('ficha', d.id)] = { at: d.at, criada: d.criada, inicial: d.inicial };
    for (const d of sessoes) meta[chaveDe('sessao', d.id)] = { at: d.at, series: d.dado.series.map((s) => s.at), rem: d.rem };
    if (aj) meta.ajustes = { at: aj.at, campos: Object.fromEntries(Object.entries(aj.dado).map(([c, x]) => [c, x.at])) };
    return JSON.stringify({
      app: 'treino', versao: VERSAO, esquema: ESQUEMA, exportadoEm: agora(),
      fichas: fichas.map((d) => d.dado), sessoes: sessoes.map((d) => ({ ...d.dado, series: d.dado.series.map(({ at, ...s }) => s) })),
      atividades: ativs.map((d) => d.dado), atividadeAtiva: cron ? { id: cron.id, ...cron.aberta } : null,
      ...simples,
      ajustes: Object.fromEntries(Object.entries(aj?.dado ?? {}).map(([k, c]) => [k, c.v])),
      meta,
    }, null, 2);
  }
  function importar(texto) {
    let b;
    try { b = JSON.parse(texto); } catch { erro('Este texto não é um backup válido.'); }
    if (!ehObjeto(b) || b.app !== 'treino') erro('Este arquivo não é um backup do app de treino.');
    if (b.versao !== VERSAO) erro('Este backup é de outra versão do app.');
    const meta = ehObjeto(b.meta) ? b.meta : {};
    const fichas = semRepetir(vLista(b.fichas ?? [], 'Fichas', 200).map((f) => vFicha(f)), 'Fichas');
    const sessoes = semRepetir(vLista(b.sessoes ?? [], 'Sessões', 20000).map(vSessao), 'Sessões');
    const ativs = semRepetir(vLista(b.atividades ?? [], 'Atividades', 20000).map(vAtividade), 'Atividades');
    const cron = b.atividadeAtiva ? { id: vId(b.atividadeAtiva.id, 'Atividade'), aberta: vAberta(b.atividadeAtiva) } : null;
    const simples = Object.entries(LISTAS).map(([nome, tipo]) => [tipo, semRepetir(vLista(b[nome] ?? [], 'Backup', 20000).map((x) => SIMPLES[tipo](x)), 'Backup')]);
    const aj = vAjustes(b.ajustes ?? {});
    if (!simples.some(([, l]) => l.length) && !fichas.length && !sessoes.length && !ativs.length && !cron && !Object.keys(aj).length) erro('Este backup está vazio.');

    // Tudo é montado e conferido antes de tocar no que está guardado.
    const t = agora();
    const novoBackup = b.esquema === ESQUEMA; // um backup antigo não conhece os campos novos: não os apaga
    const novos = new Map();
    const juntar = (tipo, id, at, resto) => {
      const chave = chaveDe(tipo, id);
      const existente = novos.get(chave) ?? docs.get(chave);
      let doc = lerDoc(chave, { v: VERSAO, tipo, id, at: at ?? t, ...(novoBackup && { esq: ESQUEMA }), ...resto }) ?? erro('Backup danificado: dados de controle inválidos.');
      if (existente?.del) doc = { ...doc, at: carimbo(existente) }; // quem importa quer de volta o que excluiu
      else if (existente) doc = mesclar(existente, doc);
      novos.set(chave, doc);
    };
    // Fichas novas entram ao lado das iniciais; um backup que já traz as iniciais é o conjunto completo.
    if (fichas.length && !fichas.some((f) => CHAVES_INICIAIS.includes(chaveDe('ficha', f.id)))) {
      for (const d of adotarIniciais()) novos.set(chaveDe('ficha', d.id), d);
    }
    fichas.forEach((f, i) => {
      const m = meta[chaveDe('ficha', f.id)];
      juntar('ficha', f.id, m?.at, { dado: f, criada: m?.criada ?? t + i, inicial: m?.inicial });
    });
    let abertaId = docAtiva()?.id ?? null;
    for (const s of sessoes) {
      const m = meta[chaveDe('sessao', s.id)];
      let { fim } = s;
      if (fim === null && abertaId && abertaId !== s.id) { // só um treino em andamento por vez
        if (!s.series.length) continue;
        fim = Math.max(s.inicio, ...s.series.map((x) => x.em));
      } else if (fim === null) abertaId = s.id;
      const series = s.series.map((x, i) => ({ ...x, at: m?.series?.[i] ?? m?.at ?? t }));
      juntar('sessao', s.id, m?.at, { dado: { ...s, fim, series }, rem: m?.rem });
    }
    for (const a of ativs) juntar('atividade', a.id, meta[chaveDe('atividade', a.id)]?.at, { dado: a });
    for (const [tipo, l] of simples) for (const x of l) juntar(tipo, x.id, meta[chaveDe(tipo, x.id)]?.at, { dado: x });
    // O cronômetro do backup só volta se aqui não houver outro nem a atividade já concluída ou descartada.
    if (cron && !docCronometro() && !docs.has(chaveDe('atividade', cron.id)) && !novos.has(chaveDe('atividade', cron.id))) {
      juntar('atividade', cron.id, t, { aberta: cron.aberta });
    }
    if (Object.keys(aj).length) {
      const m = meta.ajustes;
      juntar('ajustes', 'ajustes', m?.at, { dado: Object.fromEntries(Object.entries(aj).map(([k, v]) => [k, { v, at: m?.campos?.[k] ?? t }])) });
    }
    if (fichas.length > 1 && !docs.has('ordem')) juntar('ordem', 'ordem', t, { dado: { ids: fichas.map((f) => f.id) }, cega: !listado });
    aplicarDocs([...novos.values()]);
    return { fichas: fichas.length, sessoes: sessoes.length, atividades: ativs.length, ...Object.fromEntries(simples.map(([tipo, l]) => [Object.keys(LISTAS).find((k) => LISTAS[k] === tipo), l.length])) };
  }

  // --- sincronização ---
  let vistos = new Map();   // chave -> conteúdo que o remoto tem, até onde sabemos
  const emVoo = new Map();  // chave -> gravação ainda sem resposta
  let listado = false, epoca = 0, rodando = null, falhou = false, tentativas = 0, timer = null;

  function pendentes() {
    const at = docAtiva();
    const atual = at && chaveDe('sessao', at.id);
    return [...docs].filter(([k, d]) => vistos.get(k) !== canonico(d)).map(([k]) => k)
      .sort((a, b) => (b === atual) - (a === atual)); // o treino em andamento vai primeiro
  }
  function situacao() {
    if (!remoto) return !local || naoGravados.size ? 'erro' : 'local';
    if (falhou) return 'erro';
    return rodando || !listado || pendentes().length ? 'salvando' : 'salvo';
  }
  let ultimaSituacao = situacao();
  function avisarSync() {
    const s = situacao();
    if (s !== ultimaSituacao) { ultimaSituacao = s; avisar(); }
  }
  function comLimite(p) {
    let t;
    const limite = new Promise((_, no) => { t = setTimeout(() => no(new Error('O servidor demorou a responder.')), limiteMs); });
    return Promise.race([p, limite]).finally(() => clearTimeout(t));
  }
  /** Junta uma versão remota à daqui. Devolve true se algo mudou aqui. */
  function receber(chave, bruto) {
    const r = lerDoc(chave, bruto);
    if (!r) return false;
    vistos.set(chave, canonico(r));
    const meu = docs.get(chave);
    const mudadas = [chave];
    let junto = r;
    if (meu && !meu.inicial) { // ficha inicial intocada sempre cede ao remoto
      if (meu.cega && !r.inicial) {
        // Editou a inicial aqui sem saber que já havia uma versão própria no remoto: a de lá fica,
        // e a daqui vira uma cópia, para não perder nenhuma das duas.
        if (meu.tipo === 'ficha' && !meu.del && canonico(meu.dado) !== canonico(r.dado)) {
          const { cega, ...resto } = meu;
          const id = novoId();
          const copia = { ...resto, id, criada: agora(), dado: { ...meu.dado, id, nome: `${meu.dado.nome.slice(0, 110)} (cópia)` } };
          docs.set(chaveDe('ficha', id), copia);
          mudadas.push(chaveDe('ficha', id));
        }
      } else {
        const { cega, ...resto } = meu;
        junto = mesclar(resto, r);
      }
    }
    if (meu && canonico(meu) === canonico(junto)) return false;
    docs.set(chave, junto);
    gravarLocal(mudadas);
    return true;
  }
  function acertarIniciais(lista) {
    const la = new Map(lista.map((d) => [d.id, lerDoc(d.id, d.dado)]));
    const fichas = [...la.values()].filter((d) => d?.tipo === 'ficha');
    if (!fichas.length) return;
    if (CHAVES_INICIAIS.some((k) => la.has(k))) {
      // Outro aparelho pode ter parado no meio do envio: completa o trio.
      for (const d of fichasIniciais()) {
        const k = chaveDe('ficha', d.id);
        if (!la.has(k) && !docs.has(k)) { docs.set(k, d); gravarLocal([k]); }
      }
    } else if (fichas.some((d) => !d.del)) {
      // O remoto tem outras fichas e nunca adotou as iniciais: as intocadas daqui saem de cena.
      for (const d of vivos('ficha')) if (d.inicial) esquecer(chaveDe('ficha', d.id));
    }
  }
  async function listar(r, ep) {
    const { docs: lista, confiavel } = await comLimite(r.listar());
    if (ep !== epoca) return;
    let mudou = false;
    if (confiavel) {
      const antes = docs.size;
      acertarIniciais(lista);
      mudou = docs.size !== antes;
      vistos = new Map();
    }
    for (const d of lista) mudou = receber(d.id, d.dado) || mudou;
    if (mudou) avisar();
    // Cache não prova o que existe no servidor: não enviar nada com base nele.
    if (!confiavel) throw new Error('Sem confirmação do servidor.');
    listado = true;
  }
  async function enviar(r, ep, chave) {
    if (emVoo.has(chave)) throw new Error('Gravação anterior ainda sem resposta.');
    // set substitui o documento inteiro: ler antes evita apagar o que outro aparelho gravou.
    const la = await comLimite(r.ler(chave));
    if (ep !== epoca) return;
    if (la) { if (receber(chave, la)) avisar(); } else vistos.delete(chave);
    let doc = docs.get(chave);
    if (doc?.cega) { // já conferido com o remoto
      const { cega, ...resto } = doc;
      doc = resto;
      docs.set(chave, doc);
      gravarLocal([chave]);
    }
    const texto = doc && canonico(doc);
    if (!doc || vistos.get(chave) === texto) return;
    let expirou = false;
    const gravacao = Promise.resolve(r.gravar(chave, JSON.parse(texto)));
    emVoo.set(chave, gravacao);
    gravacao.catch(() => {}).then(() => {
      emVoo.delete(chave);
      if (expirou) { vistos.delete(chave); void sincronizarPendentes(); }
    });
    try { await comLimite(gravacao); } catch (e) { expirou = emVoo.has(chave); if (ep === epoca) vistos.delete(chave); throw e; }
    if (ep === epoca) vistos.set(chave, texto);
  }
  async function rodar(ep) {
    const r = remoto;
    let falha = null;
    try {
      while (ep === epoca && !falha) {
        // Antes de subir algo baseado nas iniciais, confere de novo o que há no remoto.
        const estreia = pendentes().some((k) => (docs.get(k).inicial || docs.get(k).cega) && !vistos.has(k));
        if (!listado || estreia) await listar(r, ep);
        if (ep !== epoca) return;
        const fila = pendentes();
        if (!fila.length) break;
        for (let i = 0; i < fila.length && ep === epoca; i += 4) {
          const res = await Promise.allSettled(fila.slice(i, i + 4).map((k) => enviar(r, ep, k)));
          falha ??= res.find((x) => x.status === 'rejected')?.reason ?? null;
        }
      }
    } catch (e) { falha = e; }
    if (ep !== epoca) return;
    rodando = null;
    falhou = !!falha;
    if (falha) {
      const espera = Math.min(60000, esperaMs * 2 ** Math.min(tentativas++, 10));
      timer = setTimeout(() => void sincronizarPendentes(), espera);
      timer.unref?.();
    } else tentativas = 0;
    avisarSync();
  }
  function sincronizarPendentes() {
    if (!remoto) return Promise.resolve();
    if (rodando) return rodando; // a rodada atual repete até não sobrar pendência
    clearTimeout(timer);
    const ep = epoca;
    rodando = Promise.resolve().then(() => rodar(ep));
    return rodando;
  }
  async function sincronizar() {
    if (naoGravados.size) gravarLocal([]);
    if (rodando) await rodando;
    listado = false;
    const p = sincronizarPendentes();
    avisarSync();
    await p;
  }
  async function conectar(novo) {
    epoca++;
    clearTimeout(timer);
    remoto = novo ?? null;
    vistos = new Map();
    listado = false; falhou = false; tentativas = 0; rodando = null;
    const p = sincronizarPendentes();
    avisarSync();
    await p;
  }

  return {
    estado,
    assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    /** O estado local já está disponível desde criarLoja; aqui só se espera o remoto, se houver. */
    async iniciar() { if (remoto) await sincronizar(); },
    conectar, sincronizar,
    salvarFicha, duplicarFicha, criarPorModelo, excluirFicha, reordenarFichas, salvarAjustes,
    comecar, concluirSerie, editarSerie, removerSerie, trocarExercicio, definirExercicios, ajustarMaquina, finalizar, descartar, excluirSessao,
    adicionarSerie, pularExercicio, editarSessao,
    salvarMedida, excluirMedida: excluirSimples('medida'), salvarObjetivo, excluirObjetivo: excluirSimples('objetivo'),
    salvarExercicioProprio, excluirExercicioProprio: excluirSimples('exercicio'),
    comecarAtividade, pausarAtividade, retomarAtividade, descartarAtividade, concluirAtividade,
    salvarAtividade, excluirAtividade, importarAtividades,
    exportar, importar,
  };
}

/** Banco da página -> {listar, ler, gravar}. Um documento por ficha/sessão/atividade em data/users/<userId>. */
export function adaptadorClaudeDb(db, userId) {
  if (typeof userId !== 'string' || !userId || userId.includes('/')) erro('Usuário inválido.');
  const base = `data/users/${userId}`;
  return {
    async listar() {
      const r = await db.collection(base).get();
      return { docs: r.docs.map((s) => ({ id: s.id, dado: copiar(s.data()) })), confiavel: r.metadata?.fromCache !== true };
    },
    async ler(id) {
      const s = await db.doc(`${base}/${id}`).get();
      return s.exists ? copiar(s.data()) : null;
    },
    async gravar(id, dado) { await db.doc(`${base}/${id}`).set(dado); },
  };
}

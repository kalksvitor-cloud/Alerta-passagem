// Treinador por regras locais: sem rede e sem inteligência artificial. Puro.
//
//   dicas(estado, agora, garmin?) -> [{id, tipo, titulo, texto, base, acao|null}], a mais útil primeiro (no máximo 8)
//     garmin: criarGarmin().estado() (usa só `dias`); acao: {rotulo, tipo: 'exercicio'|'grupo'|'meta'|'garmin', valor}
//
// Cada dica só aparece com dados suficientes e diz em `base` os números que a sustentam. São sugestões para a pessoa
// avaliar: nada de diagnóstico, promessa ou mudança grande.
import { criarChave, fmtCarga, fmtDuracao, frequencia, sugestaoCarga, volume, evolucao } from './dados.js';
import { GRUPOS } from './biblioteca.js';
import { distribuicao, evolucao1RM } from './analise.js';

const DIA = 86400000;
const n1 = (n) => fmtCarga(Math.round(n * 10) / 10);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const GRUPOS_BASE = ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'quadriceps', 'posteriores', 'gluteos', 'panturrilhas', 'abdomen'];
const diaLocal = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const recuar = (ms, dias) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dias).getTime(); };

/** Um id por exercício diferente (o mesmo nome em duas fichas conta uma vez), entre os feitos nos últimos 60 dias. */
function exerciciosRecentes(estado, agora) {
  const chave = criarChave(estado), vistos = new Map();
  for (const s of estado.sessoes ?? []) {
    if (s.inicio < agora - 60 * DIA) continue;
    for (const x of s.series) { const k = chave.serie(s, x); if (!vistos.has(k) && k === chave.ex(x.exId)) vistos.set(k, { exId: x.exId, nome: chave.achar(x.exId)?.nome ?? x.nome, tipo: chave.achar(x.exId)?.tipo }); }
  }
  return [...vistos.values()];
}
const ver = (exId) => ({ rotulo: 'Ver exercício', tipo: 'exercicio', valor: exId });

function deExercicios(estado, agora) {
  const recordes = [], cargas = [], subindo = [], parados = [];
  const naFicha = new Set((estado.fichas ?? []).flatMap((f) => f.exercicios.map((e) => e.id)));
  for (const { exId, nome, tipo } of exerciciosRecentes(estado, agora)) {
    const pontos = evolucao(estado, exId);
    // Recorde: a melhor série dos últimos 7 dias passa tudo o que veio antes, com pelo menos dois treinos de base.
    const novos = pontos.filter((p) => p.em >= agora - 7 * DIA), antes = pontos.filter((p) => p.em < agora - 7 * DIA);
    const tempo = tipo === 'tempo' || tipo === 'cardio', campo = tempo || tipo === 'corpo' ? 'reps' : 'carga';
    if (novos.length && antes.length >= 2) {
      const topo = (l) => l.reduce((a, b) => (b[campo] > a[campo] ? b : a)), a = topo(novos), b = topo(antes);
      // Repetições só se comparam com a mesma carga extra.
      if (a[campo] > b[campo] && (campo === 'carga' || a.carga >= b.carga)) {
        const f = (p) => (campo === 'carga' ? `${fmtCarga(p.carga)} kg` : tempo ? fmtDuracao(p.reps) : plural(p.reps, 'repetição', 'repetições'));
        recordes.push({ id: `recorde-${exId}`, tipo: 'recorde', titulo: `Recorde em ${nome}`, texto: `Você chegou a ${f(a)}. A melhor marca anterior era ${f(b)}.`, base: `${plural(pontos.length, 'treino registrado', 'treinos registrados')} deste exercício.`, acao: ver(exId), em: a.em });
        continue;
      }
    }
    const s = naFicha.has(exId) ? sugestaoCarga(estado, exId) : null;
    if (s && pontos.at(-1)?.em >= agora - 21 * DIA) {
      cargas.push({ id: `carga-${exId}`, tipo: 'progresso', titulo: `Pronto para subir em ${nome}`, texto: `Considere testar ${fmtCarga(s.para)} kg na próxima vez, se a execução continuar boa. Se não encaixar, volte para ${fmtCarga(s.de)} kg.`, base: s.motivo, acao: ver(exId) });
      continue;
    }
    const rm = evolucao1RM(estado, exId).filter((p) => p.em >= agora - 70 * DIA);
    if (rm.length < 6 || rm.at(-1).em - rm[0].em < 21 * DIA) continue;
    const velho = Math.max(...rm.slice(0, -3).map((p) => p.umRM)), novo = Math.max(...rm.slice(-3).map((p) => p.umRM)), inicio = media(rm.slice(0, 3).map((p) => p.umRM)), fim = media(rm.slice(-3).map((p) => p.umRM));
    const semanas = Math.max(1, Math.round((rm.at(-1).em - rm[0].em) / (7 * DIA)));
    if (novo <= velho && fim < inicio * 1.02) {
      parados.push({ id: `estagnado-${exId}`, tipo: 'estagnado', titulo: `${nome} está no mesmo nível`, texto: 'Considere variar as repetições, aumentar um pouco o descanso ou fazer uma semana mais leve antes de tentar subir de novo.', base: `Máximo estimado perto de ${n1(fim)} kg nos últimos ${rm.length} treinos, em ${plural(semanas, 'semana', 'semanas')}.`, acao: ver(exId), semanas });
    } else if (fim >= inicio * 1.05) {
      subindo.push({ id: `progresso-${exId}`, tipo: 'progresso', titulo: `Você está evoluindo em ${nome}`, texto: 'O ritmo atual está funcionando. Considere manter o plano por mais algumas semanas.', base: `Máximo estimado de ${n1(inicio)} para ${n1(fim)} kg em ${plural(semanas, 'semana', 'semanas')}.`, acao: ver(exId), ganho: fim / inicio });
    }
  }
  const limpar = (l, n) => l.slice(0, n).map(({ em, semanas, ganho, ...d }) => d);
  return {
    recordes: limpar(recordes.sort((a, b) => b.em - a.em), 2), cargas: limpar(cargas, 2),
    subindo: limpar(subindo.sort((a, b) => b.ganho - a.ganho), 1), parados: limpar(parados.sort((a, b) => b.semanas - a.semanas), 1),
  };
}

/** Grupos com poucas séries por semana nas últimas 4 semanas completas de registro. */
function poucoTreinado(estado, agora) {
  const de = recuar(agora, 27), sessoes = (estado.sessoes ?? []).filter((s) => s.series.length);
  const antiga = sessoes.at(-1);
  if (!antiga || antiga.inicio > de || sessoes.filter((s) => s.inicio >= de && s.inicio <= agora).length < 6) return [];
  const d = distribuicao(estado, { de, ate: agora + 1 });
  // Com muitos exercícios sem músculo conhecido, a conta não é confiável.
  if (!d.totalSeries || d.semGrupo / d.totalSeries > 0.2) return [];
  const fracos = GRUPOS_BASE.map((g) => [g, d.grupos[g].series / 4]).filter(([, n]) => n < 4).sort((a, b) => a[1] - b[1]).slice(0, 3);
  if (!fracos.length) return [];
  const nomes = fracos.map(([g]) => GRUPOS[g]), lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0];
  return [{
    id: `pouco-${fracos.map(([g]) => g).join('-')}`, tipo: 'pouco-treinado', titulo: `Pouco registro em ${lista}`,
    texto: 'Se for um objetivo seu, considere incluir um exercício ou uma ou duas séries a mais por semana.',
    base: `Séries por semana nas últimas 4 semanas (estimativa): ${fracos.map(([g, n]) => `${GRUPOS[g]} ${n1(n)}`).join(', ')}.`, acao: { rotulo: 'Ver exercícios', tipo: 'grupo', valor: fracos[0][0] },
  }];
}

function deFrequencia(estado, agora) {
  const semanas = frequencia(estado, 9, agora), feitos = semanas.at(-1).total, meta = estado.ajustes?.metaSemana ?? null;
  if (meta) {
    if (feitos >= meta) return [{ id: 'meta-feita', tipo: 'frequencia', titulo: 'Meta da semana cumprida', texto: 'Considere usar os próximos dias para descansar ou fazer algo leve.', base: `${plural(feitos, 'treino', 'treinos')} nesta semana; a meta é ${meta}.`, acao: null }];
    const faltam = meta - feitos, dias = 7 - ((new Date(agora).getDay() + 6) % 7);
    // No domingo não adianta cobrar três treinos: só fala quando ainda dá.
    if (faltam > dias) return [];
    return [{ id: 'meta-falta', tipo: 'frequencia', titulo: faltam === 1 ? 'Falta 1 treino para a meta' : `Faltam ${faltam} treinos para a meta`, texto: `A semana ainda tem ${plural(dias, 'dia', 'dias')}, contando hoje.`, base: `${plural(feitos, 'treino', 'treinos')} nesta semana; a meta é ${meta}.`, acao: null }];
  }
  // Sem meta: compara as 4 últimas semanas completas com as 4 anteriores, se já havia registro em todas.
  const antiga = (estado.sessoes ?? []).filter((s) => s.series.length).at(-1);
  if (!antiga || antiga.inicio >= semanas[1].inicioSemana) return [];
  const antes = media(semanas.slice(0, 4).map((s) => s.total)), depois = media(semanas.slice(4, 8).map((s) => s.total));
  if (antes < 1.5 || depois > antes * 0.7) return [];
  return [{ id: 'frequencia-caiu', tipo: 'frequencia', titulo: 'Menos treinos que no mês anterior', texto: 'Se a rotina apertou, considere uma meta semanal menor e fácil de manter.', base: `Média de ${n1(depois)} por semana nas últimas 4 semanas; antes era ${n1(antes)}.`, acao: { rotulo: 'Definir meta', tipo: 'meta', valor: null } }];
}

/** Só com dado de hoje ou ontem, e sempre em comparação com o próprio histórico. */
function deRecuperacao(garmin, agora) {
  const dias = (garmin?.dias ?? []).filter((d) => d.dia <= diaLocal(agora)), hoje = diaLocal(agora), ontem = diaLocal(recuar(agora, 1)), saida = [];
  const base = (campo, menos) => dias.filter((d) => d.dia < menos && d.dia >= diaLocal(recuar(agora, 30)) && d[campo] !== null).map((d) => d[campo]);
  const sono = dias.find((d) => d.dia === hoje && d.sono_seg);
  const outras = sono ? base('sono_seg', hoje) : [];
  if (sono && sono.sono_seg < 6 * 3600 && outras.length >= 7 && sono.sono_seg < media(outras) * 0.85) {
    saida.push({ id: 'sono', tipo: 'recuperacao', titulo: 'Noite mais curta que o normal', texto: 'Considere um treino mais leve hoje ou descansos maiores entre as séries, conforme você se sentir.', base: `${fmtDuracao(sono.sono_seg)} de sono; sua média recente é ${fmtDuracao(media(outras))}.`, acao: { rotulo: 'Ver Garmin', tipo: 'garmin', valor: null } });
  }
  const fc = dias.find((d) => (d.dia === hoje || d.dia === ontem) && d.fc_repouso), fcs = fc ? base('fc_repouso', fc.dia) : [];
  const hrv = dias.find((d) => (d.dia === hoje || d.dia === ontem) && d.hrv && d.hrv_base_min);
  if (fc && fcs.length >= 10 && fc.fc_repouso >= media(fcs) + 7) {
    saida.push({ id: 'fc-repouso', tipo: 'recuperacao', titulo: 'Frequência de repouso acima do seu normal', texto: 'Isso pode acontecer por cansaço, calor ou noite ruim. Considere pegar leve e observar como você se sente.', base: `${Math.round(fc.fc_repouso)} bpm; sua média recente é ${Math.round(media(fcs))} bpm.`, acao: { rotulo: 'Ver Garmin', tipo: 'garmin', valor: null } });
  } else if (hrv && hrv.hrv < hrv.hrv_base_min) {
    saida.push({ id: 'hrv', tipo: 'recuperacao', titulo: 'HRV abaixo da sua faixa', texto: 'Considere um treino mais leve hoje e observe a tendência dos próximos dias. Um dia só diz pouco.', base: `${Math.round(hrv.hrv)} ms; a sua faixa no Garmin começa em ${Math.round(hrv.hrv_base_min)} ms.`, acao: { rotulo: 'Ver Garmin', tipo: 'garmin', valor: null } });
  }
  return saida.slice(0, 1);
}

/** Volume da semana em curso muito acima do habitual. */
function deVolume(estado, agora) {
  const de = recuar(agora, 6), sessoes = (estado.sessoes ?? []).filter((s) => s.series.length), antiga = sessoes.at(-1);
  if (!antiga || antiga.inicio > recuar(agora, 34)) return [];
  const no = (a, b) => sessoes.filter((s) => s.inicio >= a && s.inicio < b).reduce((t, s) => t + volume(s), 0);
  const atual = no(de, agora + 1), antes = no(recuar(agora, 34), de) / 4;
  if (!antes || atual < antes * 1.6 || sessoes.filter((s) => s.inicio >= recuar(agora, 34) && s.inicio < de).length < 6) return [];
  return [{ id: 'volume-alto', tipo: 'recuperacao', titulo: 'Semana bem mais pesada que o normal', texto: 'Considere não aumentar mais nada nos próximos dias e reservar um dia de descanso.', base: `${Math.round(atual).toLocaleString('pt-BR')} kg em 7 dias; sua média recente é ${Math.round(antes).toLocaleString('pt-BR')} kg por semana.`, acao: null }];
}

export function dicas(estado, agora = Date.now(), garmin = null) {
  const t = new Date(agora).getTime(), ex = deExercicios(estado, t), rec = deRecuperacao(garmin, t);
  return [...rec, ...(rec.length ? [] : deVolume(estado, t)), ...ex.recordes, ...ex.cargas, ...deFrequencia(estado, t), ...ex.parados, ...poucoTreinado(estado, t), ...ex.subindo].slice(0, 8);
}

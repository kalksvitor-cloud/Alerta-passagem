// PULSE: sincroniza os dados da API pessoal oficial da Garmin com o esquema `treino`.
// Autenticacao propria: so aceita o segredo aleatorio do Vault, usado pelo agendador e pelo pedido manual. Nunca devolve dados.
import postgres from 'npm:postgres@3.4.7';
import { atividades, dia, entrar, parte } from './garmin-api.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 20 });
const responder = (status: number, corpo: unknown) => Response.json(corpo, { status });
async function igual(a: string, b: string) {
  const c = new TextEncoder();
  const [x, y] = (await Promise.all([a, b].map((t) => crypto.subtle.digest('SHA-256', c.encode(t))))).map((h) => new Uint8Array(h));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const codigo = (e: unknown) => { const m = String((e as Error)?.message ?? ''); return /^(sem_chave|chave_recusada|sem_token|resposta_inesperada|garmin_\d{3})$/.test(m) ? m : 'falha'; };

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return responder(405, { estado: 'metodo' });
  const recebido = req.headers.get('x-treino-segredo') ?? '';
  if (recebido.length !== 64) return responder(401, { estado: 'nao_autorizado' });
  try {
    const [s] = await sql`select decrypted_secret as v from vault.decrypted_secrets where name = 'treino_garmin_segredo'`;
    if (!s?.v || !(await igual(recebido, s.v))) return responder(401, { estado: 'nao_autorizado' });
  } catch (_e) { return responder(500, { estado: 'banco' }); }

  const partes: Record<string, string> = {}, totais: Record<string, number> = {};
  try {
    const chave = (Deno.env.get('GARMIN_API_KEY') ?? '').trim();
    if (!chave) throw new Error('sem_chave');
    const [e] = await sql`select partes_ok from treino.garmin_estado where id = 1`;
    const feitas = e?.partes_ok ?? {}, agora = Date.now(), ate = dia(agora);
    const ler = await entrar(chave);
    // Um pedido por vez, para respeitar a API. Cada parte falha sozinha; 429 encerra a rodada.
    for (const nome of ['atividades', 'resumo', 'sono', 'hrv', 'vo2', 'peso']) {
      try {
        const nova = !feitas[nome]; // primeira vez busca o historico
        if (nome === 'atividades') {
          const lista = await atividades(ler, dia(agora - (nova ? 1825 : 21) * 864e5), dia(agora + 864e5));
          totais[nome] = lista.length;
          if (lista.length) await sql`insert into treino.garmin_treinos ${sql(lista.map((a: any) => ({ ...a, exercicios: a.exercicios ? sql.json(a.exercicios) : null })))}
            on conflict (externo_id) do update set tipo = excluded.tipo, chave = excluded.chave, nome = excluded.nome, duracao = excluded.duracao, distancia = excluded.distancia, subida = excluded.subida,
              fc_media = excluded.fc_media, fc_max = excluded.fc_max, calorias = excluded.calorias, cadencia = excluded.cadencia, efeito_aerobico = excluded.efeito_aerobico, efeito_anaerobico = excluded.efeito_anaerobico,
              carga_treino = excluded.carga_treino, series = excluded.series, reps = excluded.reps, exercicios = excluded.exercicios, atualizado_em = now()`;
          // Tabela lida pela versao anterior do app; sai quando ninguem mais a usar.
          await sql`insert into treino.garmin_atividades (externo_id, tipo, nome, inicio, duracao, distancia, subida, fc_media, fc_max)
            select externo_id, case tipo when 'caminhada' then 'trilha' when 'natacao' then 'outra' when 'eliptico' then 'outra' else tipo end, nome, inicio, duracao, distancia, subida, fc_media, fc_max
            from treino.garmin_treinos where tipo <> 'musculacao' on conflict (externo_id) do nothing`;
        } else {
          const historico = nome === 'resumo' || nome === 'peso' ? 349 : 111;
          const linhas = await parte(ler, nome, dia(agora - (nova ? historico : 5) * 864e5), ate);
          totais[nome] = linhas.length;
          if (linhas.length) {
            const unicas = [...new Map(linhas.map((l: any) => [l.dia, l])).values()] as any[], cols = Object.keys(unicas[0]).filter((c) => c !== 'dia');
            // O dia parcial pode vir vazio: nunca trocar um valor ja lido por nulo.
            const troca = cols.map((c) => sql`${sql(c)} = coalesce(excluded.${sql(c)}, garmin_dias.${sql(c)})`).reduce((a: any, b: any) => sql`${a}, ${b}`);
            await sql`insert into treino.garmin_dias ${sql(unicas)} on conflict (dia) do update set ${troca}, atualizado_em = now()`;
          }
        }
        partes[nome] = 'ok';
      } catch (err) {
        partes[nome] = codigo(err);
        console.error('garmin-treino', nome, partes[nome], partes[nome] === 'falha' ? String((err as Error)?.message).slice(0, 200) : '');
        if (partes[nome] === 'garmin_429') break;
      }
    }
    const erro = partes.atividades === 'ok' ? null : partes.atividades, ok = Object.fromEntries(Object.entries(partes).filter(([, v]) => v === 'ok').map(([k]) => [k, true]));
    await sql`update treino.garmin_estado set tentativa_em = now(), sucesso_em = case when ${erro}::text is null then now() else sucesso_em end, erro = ${erro}, partes = ${sql.json(partes)}, partes_ok = partes_ok || ${sql.json(ok)} where id = 1`;
    return responder(erro ? 502 : 200, { estado: erro ?? 'ok', partes, totais });
  } catch (err) {
    const c = codigo(err);
    console.error('garmin-treino', c);
    try { await sql`update treino.garmin_estado set tentativa_em = now(), erro = ${c} where id = 1`; } catch (_e) { /* o proximo horario tenta de novo */ }
    return responder(c === 'sem_chave' ? 200 : 502, { estado: c });
  }
});

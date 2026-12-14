# Nexora People — guia para agentes

Sistema de RH para os 41 postos da Rede Flex (BH, Contagem, Betim, Nova Lima, Itaúna, Juatuba): **Quadro de vagas**, **Contratação inteligente**, **Vale-transporte**. Só esses 3 módulos (não é ERP).

## Comandos
- `npm run dev` · `npm run build` · `npm test` (vitest, 30 testes) · `npm run test:e2e` (Playwright, sobe servidor próprio)
- `npm run transit:update` — baixa GTFS oficial BHTRANS e gera `data/transit/` (obrigatório antes de usar)
- `npm run seed:demo` — dados FICTÍCIOS (is_demo=true); `npm run demo:clear -- --sim` remove; `npm run backup`
- `npm run postos:import -- data/postos-rede-flex.csv [--sim]` — 41 postos reais (sem `--sim` só valida)

## Mapa
- `src/lib/transit/` — rede GTFS (`network.ts`), roteador RAPTOR (`raptor.ts`), política VT + tarifas (`policy.ts`), ida/volta por turno (`planner.ts`). Puro, sem banco.
- `src/lib/services/` — regras de negócio com transações: `board.ts` (postos/vagas/admissão/desligamento/transferência), `hiring.ts` (motor de encaminhamento), `vt.ts` (escalas e créditos), `importer.ts`, `geocode.ts` (Nominatim + cache), `settings.ts` (config + audit).
- `src/app/actions.ts` — todas as server actions; permissões checadas no servidor via `requireUser(can.*)`.
- `src/components/` — UI cliente. Design tokens em `src/app/globals.css` (`@utility`, Tailwind v4).
- Banco: `src/lib/db/schema.sql` (idempotente). PGlite em dev/testes; `DATABASE_URL` → PostgreSQL/Supabase.

## Regras invioláveis
- Nunca inventar rotas, tarifas ou endpoints. Sem dado oficial → status `pending`/revisão manual.
- Não usar roteamento automotivo nem distância em linha reta como prova de compatibilidade.
- Motor determinístico; nunca rejeita candidato automaticamente (RH decide, exceções registradas).
- Dinheiro sempre em centavos inteiros. Sem dados pessoais em logs/audit_log.
- Leia `PROJECT_STATE.md` e `DECISIONS.md` antes de mudanças estruturais.

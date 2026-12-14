# Nexora People

Quadro de vagas, contratação inteligente e vale-transporte para a rede de 40 postos (Belo Horizonte).

## Rodar localmente
```bash
npm install
npm run transit:update        # baixa o GTFS oficial BHTRANS (~50 MB) e gera o índice de rotas
npm run seed:demo             # opcional: dados FICTÍCIOS de demonstração (imprime a senha dos usuários demo)
npm run demo:clear -- --sim   # remove os dados fictícios (sem --sim só mostra o que seria removido)
npm run postos:import -- data/postos-rede-flex.csv --sim   # carrega os 41 postos reais (sem --sim só valida)
npm run dev                   # http://localhost:3000
```
Sem seed, o primeiro administrador é criado a partir de `ADMIN_EMAIL` e `ADMIN_PASSWORD` (ver `.env.example`).

## Testes
`npm test` (unitários e integração) · `npm run test:e2e` (fluxos críticos no navegador).

## Implantação
- Requer processo Node persistente (rede de transporte em memória; medido ~460 MB RAM com o banco embarcado — use servidor com 1 GB). Não usar funções serverless.
- Banco: PostgreSQL (Supabase gratuito atende ao piloto) via `DATABASE_URL`; backups com `npm run backup` (pg_dump).
- Atualizar transporte: `npm run transit:update` (mensal ou quando a PBH publicar novo GTFS) e reiniciar.
- Fontes e licenças: `docs/TRANSPORTE_FONTES.md`.

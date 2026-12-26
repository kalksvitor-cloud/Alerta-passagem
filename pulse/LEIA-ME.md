# PULSE

App pessoal de treino, cardio e evolução. É um site estático instalável (PWA), sem etapa de build.

- **App:** `public/pulse/`, servido pela Vercel em `/pulse/`.
- **Dados:** ficam no aparelho e, com login, no Supabase (tabela `treino_docs`, só o dono lê). Fotos ficam só no aparelho. Nada disso vem para este repositório.
- **Garmin:** `pulse/servico-garmin/` é a cópia da função que roda no Supabase e usa a API pessoal oficial. A chave é o segredo `GARMIN_API_KEY`, guardado só no Supabase. Nunca a coloque aqui, no site ou em conversa.
- **Trocar a chave do Garmin:** Supabase → Edge Functions → Secrets → `GARMIN_API_KEY` → cole a nova e salve.

## Mudar o app

1. Edite em `public/pulse/`.
2. Rode `node pulse/sw-lista.mjs public/pulse`. Sem isso, quem já instalou não recebe a mudança.
3. Rode `pulse/testar.sh` (ou `pulse/testar.sh --rapido`, sem os testes de tela).
4. Envie para a `main`: a Vercel publica sozinha.

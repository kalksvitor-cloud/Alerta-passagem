# Meu Violão 🎸

Caderno digital de estudos de violão. Fica em `public/violao/` e é um site estático:
sem login, sem servidor, sem dependências. Progresso e anotações ficam salvos no próprio aparelho.

- **No ar:** depois do deploy da Vercel, abra `https://SEU-SITE.vercel.app/violao/`.
- **No celular:** abra o endereço e use "Adicionar à tela de início" para usar como aplicativo (funciona offline).
- **No computador:** `cd public/violao && python3 -m http.server` e abra http://localhost:8000.

## Arquivos

| Arquivo | O que é |
|---|---|
| `dados.js` | **Conteúdo**: acordes, campos harmônicos e aulas. É aqui que se confere com a apostila. |
| `app.js` | Telas e funcionamento |
| `estilo.css` | Visual |
| `sw.js`, `manifest.json`, `icone.svg` | Instalar como app e funcionar sem internet |

## Conferir os acordes com a apostila

As formações em `dados.js` são as tradicionais e aparecem com o selo **"Conferir na apostila"**.
Para cada acorde, ajuste `casas`, `dedos` e `pestana` conforme o material do professor e marque
`origem: 'apostila'` — o selo vira **"✓ Apostila"**.

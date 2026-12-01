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

## Acordes

Os acordes e os campos harmônicos foram transcritos da apostila do professor
("Acordes e escalas simples", 9 páginas), com os mesmos desenhos, dedos, cordas abafadas, ⊙ na fundamental
e a casa inicial de cada diagrama. Quando a página de um campo traz um desenho diferente do mesmo
acorde (ex.: G no campo de Dó), o app mostra o desenho daquela página.

Dois pontos estão como na apostila, com um aviso no app:
- Campo de Fá: o 4º grau aparece como **A#** (mesmo som de B♭).
- Campo de Sol: o 7º grau aparece como **Fdim**; pela teoria seria F♯dim. Confirmar com o professor.

Para corrigir algo, edite `public/violao/dados.js` (formato explicado no topo do arquivo).

# PULSE: guia para o front

`prototipo.html` é o markup de referência: abra `prototipo.html#<tela>` (sem hash = índice; `?tema=escuro`) e copie de `T.<tela>` no script. Os números dele são exemplos e não vão para o app.

## Arquivos
| Arquivo | Uso |
|---|---|
| `pulse.css` | único CSS. Aposenta `estilo.css`, `v2.css`, `app-v2.css` e `DESIGN-V2.md` |
| `icones.js` | `ICONES[nome]` (conteúdo do svg) e `icone(nome, classe)` (svg pronto, `.icone`; tamanhos `.icone--p`, `.icone--g`) |
| `mapa.js` | `mapa({niveis, vista, interativo, corte, rotulo})`, `GRUPOS_FRENTE`, `GRUPOS_COSTAS` |
| `figuras.js` + `figuras/` | mesma API de antes, 33 figuras |
| `graficos.js` | `linha`, `colunas`, `anel`, `fasesSono` (extra ao contrato) |
| `img/atleta.webp`, `img/supino.webp` | recortes da referência, fundo transparente |

Todos devolvem texto de SVG/HTML. O que vem de fora passa por escape em `rotulo`, `descricao`, `rotulo`/`texto` dos pontos; o resto é responsabilidade de quem monta a tela.

Fonte: `https://fonts.googleapis.com/css2?family=Figtree:wght@400..900&display=swap`. Offline cai em `-apple-system`.
Tema: `<html data-tema="claro|escuro|sistema">`. Atualize também `<meta name="theme-color">`: `#F7F7F5` ou `#121413`.

## Tokens
`--fundo --carta --carta-2 (cinza) --carta-3 --linha --linha-forte --tinta --tinta-2 (apoio) --tinta-3 (só dica e ícone) --grafite --lima (ações, com --sobre-lima) --lima-viva (barras, gráficos) --lima-media --lima-clara (fundos) --verde (texto verde) --perigo --perigo-fundo --trilho`. Raios 20/14/10, margem 16 (32 no computador), barra 62 px.
Regra: lima nunca é cor de texto sobre claro; use `--verde`. Valor de progresso vai em `style="--parte:0.31"` (0 a 1).

## Casca
```html
<div class="app">
  <nav class="barra"><span class="marca">PULSE</span>
    <a class="barra-item" data-v="inicio" aria-current="page"><svg…/><span>Início</span></a>…</nav>
  <main class="tela tela--entra">…</main>
  <button class="andamento">…</button>            <!-- treino/cardio em curso -->
  <div class="avisos"><div class="aviso" role="status"><span>…</span><button class="botao">Desfazer</button></div></div>
</div>
```
A mesma `nav` vira barra lateral em >= 900 px. `.tela--estreita` para formulários e detalhe. No computador a `.tela` tem 12 colunas: `.larga` (7), `.estreita` (5), `.meia` (6); sem classe ocupa tudo. `.coluna` agrupa cartões e some no celular (`display: contents`). Só ponha `tela--entra` quando a tela muda, não a cada redesenho.
`.sessao` e `.login` ficam fora de `.app`. Na sessão, use `.avisos avisos--topo` para não cobrir o botão.

## Componentes
- Cabeçalho: `.topo` (título + ação) ou `.topo.topo--volta` (três filhos: voltar, `div > h1 + small`, ação ou `<span>`).
- Botões: `.botao` + `--lima --grafite --perigo --nu --p --largo --gigante`; `.redondo` 44 px (`--lima`, `--carta`). Ocupado: `aria-busy="true"` gira o ícone. Lado a lado: `.botoes`.
- Cartões: `.carta`, `.carta-topo`, `.cifra` em `.grade` ou `.grade--3`, `.valor-g`, `.recorde`.
- Variação: `.variacao` (subiu), `--menos`, `--igual`, `--nua`; sempre com ícone `subir`/`descer`/`igual`. Sem base de comparação, não mostre.
- Listas: `.lista > li > button.linha` com `.disco` ou `.miniatura`, `.linha-texto > strong + small`, `.linha-valor`. Ao arrastar: `.arrastando`.
- Formulário: `.campo > label + .entrada`; erro: `aria-invalid="true"` + `<span class="erro">`. `.chave` (input `role="switch"`), `.segmentado` (`aria-selected`/`aria-checked`), `.chip[aria-pressed]`, `.busca`.
- Folha: `.cortina > section.folha[role=dialog]`; teclado: `.visor` + `.teclado > .tecla`.
- Estados: `.vazio` (`--erro`), `.nota` (`--erro`, `--lima`), `.osso` (carregando), `.dica` (treinador).

## Início
`.heroi`: `.heroi-sobre`, `h2` (até 2 linhas), `p`, botão e `.heroi-atleta > img`. Sem treino: `.heroi--sem-foto` ou outro texto no mesmo cartão. Semana: `ol.semana > li.dia` com `.feito` e/ou `.hoje`, e `aria-label` completo. Mapa: `.carta.carta-mapa` com `corte: 'tronco'` e `.legenda` (`.fraco` = secundário). Pernas não aparecem no corte tronco: se algum músculo aceso for de perna, use `corte: 'inteiro'`.

## Sessão
Filhos diretos de `.sessao`, nesta ordem: `.topo--volta`, `.progresso`, `.palco`, (`.sugestao`), `.serie-faixa`, `.registro` (`.anterior`, `.cargas`, (`.rpe`), `ol.series`), `.botao--gigante`.
- A altura é a da janela e não rola: a figura e a lista cedem. O botão nunca sai da tela. Role a `.series` para a `.serie.atual` ficar visível (`scrollIntoView({block:'nearest'})`).
- Medido: figura de 311 px em 390x844 e 162 px em 360x640 (139 com sugestão). Mostre no máximo um extra por vez (sugestão ou RPE). Notas e ajuste do banco vão em `.palco-chips > .etiqueta`, sobre a figura.
- `.serie`: `.feita`, `.atual`, `.pulada`. Descanso: `anel(parte)`; para animar, mude só `style.setProperty('--parte', x)`. Fim do descanso: `.serie-faixa.acabou`. Sem descanso, esconda anel e pausa.
- Sem carga (corpo, tempo): `.cargas.cargas--um`. Número com 5 ou mais caracteres: `.passo-valor--longo`.
- Cardio: `.sessao.sessao--cardio` com `.palco`, `.cronometro` (`--longo` a partir de 1 h), `.cronometro-nota`, `.progresso` (só com meta), `.botoes`.

## Mapa
`niveis` 0..1 por grupo; 0 fica cinza. Interativo: ouça `click` e Enter/Espaço em `[data-a="musculo"]`; `aria-pressed="true"` contorna o escolhido. Frente: sem glúteos, posteriores e lombar; costas: sem peito, bíceps, abdômen e quadríceps. Cada `mapa()` tem uns 107 KB de texto (imagem embutida): não ponha em listas nem refaça a cada segundo; para mudar só a cor, altere `style.opacity` de `.mapa-cor`.

## Figuras
`figura(nome, {estado: 'anda'|'pausada'|'parada'})`, `figuraDoExercicio(nome, tipo)`, `carregar(nome)`, `festa()`. Troque só a classe `figura--…` para não reiniciar o movimento. O lugar precisa de altura definida (`.palco`, `.vitrine` 260 px, `.miniatura` 60 px). Se um arquivo falhar, `document` emite `figura-falhou` e a tela segue sem ela.
- Novas: `natacao`, `eliptico` e `supino-barra` (imagem da referência, parada, peitoral em lima que pulsa de leve). `supino-barra` só vale para supino reto com tipo `barra`; os outros supinos livres continuam em `generica`.
- `generica` (corpo parado, sem músculo aceso) cobre o que não tem figura: nesses casos prefira mostrar o `mapa()` com os músculos do exercício no lugar.

## Gráficos
`linha(pontos, {largura: el.clientWidth, altura, formato, zero, faixa: {min, max}, descricao})`, com `pontos = [{valor|null, rotulo, texto}]`; `null` abre lacuna, sem dado devolve `''` (mostre `.vazio`). `colunas(pontos, {meta})`: abaixo da meta fica em lima clara. Redesenhe ao mudar a largura. O texto da `descricao` deve dizer a conclusão, para leitor de tela.

## Garmin
Campo `null` = não mostre o cartão. Sono: `fasesSono({profundo, leve, rem, acordado})` + `.fases-legenda`. HRV: `linha` com `faixa` + `.graf-nota`. Body Battery: `.bateria` com `--de` e `--ate` (0 a 100, sem %). Passos: `anel(p, {classe: 'anel--g'})` em `.anel-meio`. Estado: `.sincronia` com `.ponto` (`--erro`, `--quieto`).

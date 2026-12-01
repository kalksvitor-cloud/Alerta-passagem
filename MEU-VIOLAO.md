# Meu Violão 🎸

Caderno digital de estudos de violão. Fica em `public/violao/` e é um site estático:
sem login, sem servidor, sem dependências. Progresso e anotações ficam salvos no próprio aparelho.

- **No ar:** depois do deploy da Vercel, abra `https://SEU-SITE.vercel.app/violao/`.
- **No celular:** abra o endereço e use "Adicionar à tela de início" para usar como aplicativo (funciona offline).
- **No computador:** `cd public/violao && python3 -m http.server` e abra http://localhost:8000.

## Arquivos

| Arquivo | O que é |
|---|---|
| `dados.js` | **Conteúdo**: acordes, campos harmônicos, aulas e módulos. É aqui que se confere com a apostila. |
| `app.js` | Telas e funcionamento |
| `estilo.css` | Visual |
| `sw.js`, `manifest.json`, `icone.svg`, `icone-180/192/512.png` | Instalar como app (ícone PNG do iPhone) e funcionar sem internet |

## Acordes

Os acordes e os campos harmônicos foram transcritos da apostila do professor
("Acordes e escalas simples", 9 páginas), com os mesmos desenhos, dedos, cordas abafadas, ⊙ na fundamental
e a casa inicial de cada diagrama. Quando a página de um campo traz um desenho diferente do mesmo
acorde (ex.: G no campo de Dó), o app mostra o desenho daquela página.

Dois pontos estão como na apostila, com um aviso no app:
- Campo de Fá: o 4º grau aparece como **A#** (mesmo som de B♭).
- Campo de Sol: o 7º grau aparece como **Fdim**; pela teoria seria F♯dim. Confirmar com o professor.

Para corrigir algo, edite `public/violao/dados.js` (formato explicado no topo do arquivo).

## Como o app está organizado

| Tela | O que tem |
|---|---|
| **Início** | Continuar de onde parou, dúvidas abertas para a próxima aula, atalhos e últimos estudos. |
| **Acordes** | Os 27 acordes da apostila. A barra fixa no topo (Maiores · Menores · Sustenidos · Diminutos) leva direto a cada grupo. |
| **Acorde** | Diagrama grande, **Como montar** (passo a passo), notas do acorde, corda por corda, outra forma na apostila, **Compare** maior × menor e em quais campos aparece. |
| **Campos** | Os 7 tons, com escala, os sete graus (desenhos da apostila), funções e progressões dos louvores. |
| **Braço** | Braço na vertical, notas com cor fixa, ♯/♭ e o desafio "que nota é esta?". |
| **Estudar** | 11 aulas em **4 módulos**: Fundamentos, Acordes, Campo harmônico e Capotraste e Transposição. Cada aula termina com **Pratique agora**. |
| **Treino** | Memorização em 3 modos (ver abaixo). Acesso pelo Início ou por Estudar. |
| **Anotações** | Ícone de lápis no topo: dúvidas e observações, com exportação em .txt. |
| **Capotraste** | Simulador: escolha o desenho e a casa do capo (1 a 11) e veja o acorde que soa, a tonalidade resultante e o braço com o capo. Acesso pelo Início, pelas aulas e pela tela de cada acorde. |
| **Metrônomo** | Metrônomo e treino de troca de acordes. Acesso pelo Início, pelo Treino e pelo ícone ao lado de cada progressão nos Campos. |

### Como montar
Os passos de cada acorde são **gerados automaticamente a partir das casas e dedos da apostila**
(nada é digitado à mão): quais cordas tocar e quais abafar, onde está a fundamental ⊙, cada dedo
com casa, corda e nota, e as cordas soltas. O bloco **Compare** mostra o que muda entre o maior e o
menor da mesma nota (ex.: E → Em), também calculado a partir das formações da apostila.

### Treino de memorização
- **Qual é este acorde?** O diagrama da apostila aparece sem os nomes das notas e você escolhe o acorde.
- **Onde está a fundamental?** O diagrama aparece sem o ⊙ e você toca no botão embaixo da corda certa.
- **Qual é o grau?** Perguntas como "No campo de Sol, qual acorde é o vi?" e "Em Ré, F♯m é qual grau?".
  Dá para treinar todos os tons ou um só.

Nos dois primeiros modos dá para escolher só os 14 acordes naturais ou todos os 27.
Os resultados (acertos, sequência, itens errados) ficam salvos no aparelho. O que você erra volta
com mais frequência e aparece em **Revisar**. Há um botão para zerar os resultados.

### Metrônomo
- **BPM de 40 a 200:** botões −5, −1, +1, +5 e controle deslizante. Em telas muito estreitas os
  botões ±5 ficam escondidos e o controle deslizante cobre o ajuste.
- **Iniciar, Pausar** (continua do mesmo ponto) e **Reiniciar** (volta ao tempo 1).
- **Compasso 2/4, 3/4 e 4/4.** O tempo 1 tem som mais agudo e bolinha roxa; os demais, azul.
- **Volume** próprio do metrônomo.
- Os cliques são agendados no relógio de áudio do navegador, então o tempo fica preciso.
  Nos testes, 120 BPM deu intervalo médio de 500 ms.
- BPM, compasso, volume e a sequência ficam salvos no aparelho e entram no backup.
- Funciona sem internet. Não usa microfone.

**Troca de acordes:** monte uma sequência de até 8 acordes (ou use uma progressão pronta),
escolha quantos compassos em cada acorde (1, 2 ou 4) e toque em Iniciar. A tela mostra o acorde
da vez em destaque, o próximo ao lado e quantos tempos faltam para trocar. Opcionais: um compasso
de contagem antes de começar e o som do acorde em cada troca. Os diagramas são os da apostila;
nas progressões prontas e nos atalhos dos Campos, cada acorde usa o desenho da página daquele campo.

O metrônomo para ao sair da tela. No iPhone com iOS 17 ou mais novo ele toca mesmo com a chave do
silencioso ligada; em versões anteriores, desligue o modo silencioso para ouvir.

### Capotraste e Transposição (módulo 4)
- **3 aulas:** *O que é o capotraste* (para que serve, como colocar, casa = semitom, com desenho
  do braço), *Desenho × som* (acorde **tocado** = forma dos dedos; acorde **soado** = som real, com
  exemplos visuais C→D e Em→F♯m) e *Capotraste na prática* (exemplos C+2=D, G+2=A, E+1=F, Am+3=Cm…,
  uma progressão transposta e o caminho inverso).
- **Simulador** (`#/capo`): desenho da apostila + casa do capo → acorde que soa, explicação passo a
  passo ("Conte 2 casas: C → C♯ → D"), o braço com o capo e o desenho a partir dele, ouvir sem e com
  capo, tonalidade resultante e a tabela casa por casa.
- **Treino:** "Qual acorde soa com o capo?" e "Em que casa vai o capo?", com resultados salvos.
- Maior continua maior, menor continua menor e diminuto continua diminuto. Os nomes seguem a
  grafia usual de cada tipo (ex.: D♭, C♯m, F♯°) e mostram a equivalente (C♯, D♭m…).
- Os desenhos continuam os da apostila; o capo só muda o som. Conferido para os 27 acordes em
  todas as 11 casas (fundamental, tipo e as notas reais da forma).

### Tela acesa
O botão ☀ no topo mantém a tela do celular acesa enquanto o app estiver aberto, para consultar os
acordes com o violão no colo. A escolha fica salva. Funciona no iPhone com iOS 16.4 ou mais novo e
nos navegadores atuais. Em aparelhos sem suporte o botão não aparece.

### Seus dados: backup e armazenamento permanente
Fica em **Anotações → Seus dados**.
- **Exportar backup** gera um arquivo `meu-violao-backup-AAAA-MM-DD.json` com tudo: anotações,
  progresso das aulas, resultados do treino e preferências. No iPhone abre a folha de compartilhar
  (salve em Arquivos/iCloud Drive ou mande por e-mail); no computador, baixa o arquivo.
- **Importar backup** valida o arquivo inteiro antes de mexer em qualquer coisa. Arquivo que não é
  JSON, de outro app, de versão mais nova ou com qualquer anotação/resultado danificado é recusado
  e **nada é alterado**. Links de dentro do arquivo só são aceitos se forem links internos do app.
- Antes de substituir, o app mostra o que tem no backup e no aparelho e pede confirmação.
  Os dados atuais ficam guardados e o botão **Desfazer a importação** volta para eles.
- **Armazenamento permanente:** o app pede ao navegador, uma vez, para não apagar os dados
  automaticamente. O status (ativado / não garantido / não disponível) aparece no mesmo cartão,
  com o botão **Pedir** para tentar de novo.

Os dados continuam só no aparelho. Limpar os dados do Safari ou remover o app da tela de início
apaga tudo: por isso o backup. O app da tela de início e o Safari guardam dados separados.

## Publicação
O app é servido pelo mesmo projeto da Vercel do Voo Barato, na pasta `public/violao/`.
Depois que o branch for juntado ao `main`, ele fica em `https://<seu-site>/violao/`
(o endereço `/violao` sem barra redireciona sozinho). Nenhum arquivo do Voo Barato foi alterado.

**No iPhone:** abra o endereço no Safari → Compartilhar → **Adicionar à Tela de Início**.

## Testes
A cada mudança, o app é testado no navegador simulando iPhone 13, iPhone SE e computador:
todas as telas sem rolagem horizontal e sem erros, atalhos, Como montar, módulos, tela acesa, os três
modos de treino (com resultados salvos após recarregar), anotações e os avisos de A♯ e Fdim.
Também são testados: dados mantidos após fechar e reabrir o navegador, uso sem internet,
exportar/importar backup (inclusive arquivos inválidos, cancelamento e desfazer) e o aviso de
armazenamento permanente aceito/recusado. No metrônomo: limites de BPM, precisão do tempo,
compasso, pausar/reiniciar, volume, troca de acordes, parada ao sair da tela e uso offline.
No capotraste: as 297 combinações (acorde × casa), simulador, aulas, exemplos, treino e uso offline.
Também é conferido que cada formação da apostila produz exatamente as notas do acorde.

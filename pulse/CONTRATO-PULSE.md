# PULSE: contrato (reformulação do app "Meu treino")

App pessoal de UMA pessoa (pt-BR, iPhone, uma mão, academia). Pasta de trabalho: `pulse/` (cópia do app no ar; o original está em `backup/`).
Referência visual principal: `../pulse-referencia.png` (3 telas). Tecnologia: a que existe (JS puro, ES modules, sem build). Não trocar por React.
Os dados do usuário no ar (localStorage `treino:v1:*`, `treino:ui`, `treino:garmin-auto`, e banco remoto) precisam abrir intactos no app novo. Campos novos são sempre opcionais, com padrão na leitura.

## Duas casas, o mesmo código
1. **Artifact claude.ai** (já no ar): `window.claude` existe; CSP sem fetch externo, sem service worker, sem alert/confirm. Banco = `claude.use('db')`, Garmin = `claude.use('mcp')`.
2. **PWA** hospedado grátis: sem `window.claude`; login por e-mail e senha no Supabase do usuário, offline por service worker, instalável.
Nada de biblioteca externa em runtime. Fontes: Google Fonts com fallback de sistema (offline continua bonito).

## Regras inegociáveis
- Nenhum dado fictício na interface; sem dado = estado vazio bem feito. Nenhum botão sem função. Sem rede social, sem sininho de notificação, sem "sequência" inventada.
- Excluir sempre confirma ou oferece desfazer. Nada depende só de cor. Toque mínimo 44 px. `prefers-reduced-motion`. Contraste AA: texto sobre lima é grafite; lima NUNCA é cor de texto sobre claro (use verde escuro #3F6B00 ou similar).
- Texto vindo de fora nunca vira HTML.
- Estimativas (1RM, calorias, mapa muscular) sempre rotuladas como estimativa.

## Navegação
Celular: barra inferior Início, Treinos, Evolução, Cardio, Perfil. Computador (>= 900 px): barra lateral. Perfil leva a: Garmin, Corpo, Biblioteca, Ajustes, Backup e dados, Conta.

## Módulos e donos
| Arquivo | Dono |
|---|---|
| pulse.css (único css do app), mapa.js, figuras.js + figuras/, img/, icones.js, DESIGN-PULSE.md, prototipo.html | design |
| dados.js, biblioteca.js, analise.js, treinador.js, fotos.js, fit.js, garmin.js, garmin-auto.js, nuvem.js, *.test.mjs | dados |
| index.html, app.js (pode dividir em telas/*.js), sw.js, manifest.webmanifest, e2e.js | front |
| serviço no Supabase | principal |

## Grupos musculares (chaves únicas, usadas por todos)
`peito, costas, ombros, biceps, triceps, antebracos, abdomen, quadriceps, posteriores, gluteos, panturrilhas, adutores, trapezio, lombar`
Rótulos: Peito, Costas, Ombros, Bíceps, Tríceps, Antebraços, Abdômen, Quadríceps, Posteriores de coxa, Glúteos, Panturrilhas, Adutores, Trapézio, Lombar.

## mapa.js (design)
`mapa({ niveis: {peito: 0..1, ...}, vista: 'frente'|'costas'|'ambas', interativo: bool, corte: 'inteiro'|'tronco', rotulo }) -> string <svg>`: corpo anatômico em cinza no estilo da referência, músculo aceso em lima com intensidade pelo nível (0 = cinza). Interativo: cada grupo é `<g data-a="musculo" data-v="peito" role="button" tabindex="0" aria-label="Peito">`. Sem ids que colidam com dois mapas na página. Exporta também `GRUPOS_FRENTE`, `GRUPOS_COSTAS`.

## figuras.js (design)
Mantém a API (`figura`, `figuraDoExercicio`, `carregar`, `NOMES`, `festa`). Muda a paleta: corpo, roupa e aparelhos em preto/branco/cinza; músculo trabalhado em lima. Novas: `natacao` e `eliptico` se couber com qualidade; senão usa a `generica` e diz isso no DESIGN.

## dados.js: acréscimos
- Exercício: `+ primarios: [grupo], secundarios: [grupo], obs: string, equipamento: string|null, alvoRir: number|null, dbId: string|null` (id da biblioteca). Se vazios, `musculosDoExercicio(ex)` infere pelo nome pela biblioteca.
- Série: `+ rpe: number|null (5..10, meio ponto) | rir`. `concluirSerie(..., {rpe})` e `editarSerie` aceitam.
- Sessão: `+ nota: string` em `finalizar({nota})` e `editarSessao(id,{nota})`. Pular exercício e série extra: `adicionarSerie(exId)`, `pularExercicio(exId, sim)` persistidos na sessão.
- Fichas: `duplicarFicha(id)`; `criarPorModelo(chave)` com MODELOS `abc, abcd, ppl, upper-lower, full-body` montados com a biblioteca (criam fichas NOVAS; nunca apagam as atuais).
- Atividade: tipos `+ 'caminhada','natacao','eliptico'`; `+ calorias: number|null`. Tipo `musculacao` do Garmin não vira Atividade (fica só na página Garmin).
- Corpo: `salvarMedida({id?, em, peso, medidas:{cintura,peito,quadril,bracoD,bracoE,coxaD,coxaE,panturrilha,ombros,pescoco}, nota})`, `excluirMedida(id)`; `salvarObjetivo({id?, tipo:'peso'|'medida'|'carga'|'frequencia'|'livre', texto, campo|exId, inicial, alvo, prazo, concluido})`, `excluirObjetivo(id)`; `estado().medidas`, `.objetivos`.
- Ajustes: `+ nome:'' , tema:'claro'|'escuro'|'sistema' (padrão 'claro'), metaSemana: number|null, usarRpe: bool`.
- exportar/importar incluem tudo (backup v1 antigo continua importando). Fotos entram só no backup completo com fotos (fotos.js).

## biblioteca.js
`BIBLIOTECA: [{id, nome, apelidos:[], grupo (principal), primarios, secundarios, equipamento, tipo (o tipo de carga de dados.js), figura|null, instrucoes:[3 a 5 frases curtas]}]`, pelo menos 90 exercícios cobrindo os 11 grupos do pedido e TODOS os da ficha atual (mesmo nome), `buscar(texto,{grupo,equipamento})`, `acharPorNome(nome)`. Personalizados: `loja.salvarExercicioProprio`, `excluirExercicioProprio`, `estado().exerciciosProprios`.

## analise.js (puro; recebe estado e datas)
`musculosDoExercicio(ex)`, `distribuicao(estado,{de,ate}) -> {grupos:{chave:{series,volume,exercicios:[{exId,nome,series,volume}]}}, totalSeries, niveis:{chave:0..1}, pct:{chave:n}}` (primário 1, secundário 0,5; documentar), `periodo('sessao'|'hoje'|'semana'|'mes'|'ano'|'tudo', agora)`, `resumo(estado,{de,ate}) -> {treinos,series,volume,duracao,atividades,distancia,duracaoCardio}` e `comparar(estado, periodo)` com `{atual, anterior, variacao:{campo: fração|null}}` (null sem base; no período em curso, comparar com o mesmo trecho do anterior), `serieTemporal(estado,{campo,passo:'dia'|'semana'|'mes',de,ate})`, `umRM(carga,reps)` (Epley, só 1..12 reps, null fora), `evolucao1RM(estado,exId)`, `comparaSessao(estado, sessaoId)` (última da mesma ficha), `proximosTreinos(estado, n, agora)`, `calendarioMes(estado, ano, mes)`, `csvSeries(estado)`, `csvAtividades(estado)`, `csvMedidas(estado)` (UTF-8 com BOM, `;`, decimal vírgula, proteger contra fórmula de planilha).

## treinador.js
`dicas(estado, agora, garmin?) -> [{id, tipo:'recorde'|'progresso'|'estagnado'|'pouco-treinado'|'frequencia'|'recuperacao', titulo, texto, base (o dado que sustenta), acao|null}]`: regras locais, conservadoras, sem diagnóstico, só com dados suficientes; diz "considere", nunca promete.

## fotos.js
IndexedDB `pulse-fotos`: `salvar(blob,{em,pose})` reduz para no máx. 1600 px JPEG e remove metadados (EXIF/GPS) redesenhando em canvas, `listar()`, `url(id)`, `excluir(id)`, `exportarTudo()/importarTudo()`. Privadas: nunca vão para o banco do artifact.

## fit.js / garmin.js
`lerFit(arrayBuffer)` devolve o MESMO formato de `lerArquivo` (sessão FIT: esporte, início, tempo com cronômetro, distância, subida, FC média/máx, calorias); CRC e limites checados, erro em pt-BR; aceitar também o .zip que o Garmin entrega com o .fit dentro (DecompressionStream). `lerArquivo` ganha `lerArquivoBinario(buffer, nome)` que decide FIT/ZIP/TCX/GPX. externoId igual ao dos outros formatos.

## garmin-auto.js: fonte única dos dados Garmin
`criarGarmin({ mcp?|nuvem?, local })` -> `{ estado(), assinar(fn), ligar(), buscar({pedido}), pedirSincronizacao() }`.
Leitura no artifact: `execute_sql` (só SELECT) com `select treino.garmin_painel(<dias>) as dados`; pedido manual: `select treino.pedir_garmin() as dados`. Na PWA: rpc `treino_garmin_painel` e `treino_pedir_garmin`. Mesmo JSON nas duas:
```
{ "estado": {"sucesso": ms|null, "tentativa": ms|null, "erro": texto|null, "partes": {"atividades":"ok"|código, "resumo":..., "sono":..., "hrv":..., "vo2":..., "peso":...}},
  "atividades": [{externo_id, tipo, chave (tipo original do Garmin), nome, inicio(ms), duracao(s), distancia(m), subida(m), fc_media, fc_max, calorias, cadencia, efeito_aerobico, efeito_anaerobico, carga_treino, series, reps, exercicios:[{categoria, sub, series, reps, peso_max_g, volume}]|null}],
  "dias": [{dia:'AAAA-MM-DD', passos, meta_passos, distancia, andares, kcal_total, kcal_ativas, fc_repouso, fc_min, fc_max, estresse, bateria_min, bateria_max, min_moderados, min_vigorosos, sono_seg, sono_profundo, sono_leve, sono_rem, sono_acordado, sono_nota, sono_inicio(ms), sono_fim(ms), hrv, hrv_semana, hrv_status, hrv_base_min, hrv_base_max, vo2max, peso_kg, respiracao, spo2}] }
```
Qualquer campo pode ser null (o relógio pode não medir). `tipo` 'musculacao' existe só aqui. `pedir_garmin` devolve `{pedido:true}` ou `{pedido:false, espera: segundos}` (limite de um a cada 5 min).
Mantém o que já existe hoje: chave local `treino:garmin-auto`, importar com `{automatico:true}`, leitura do texto com marcas `<untrusted-data-…>`, `explicar(codigo)`.

## nuvem.js (só na PWA; sem biblioteca, fetch direto)
`criarNuvem({url, chave, local})` -> `{ entrar(email, senha), sair(), sessao(), adaptador() /* {listar, ler, gravar} como adaptadorClaudeDb */, rpc(nome,args), fotos }`. GoTrue `/auth/v1/token?grant_type=password|refresh_token`, renovação de token com folga e uma por vez, PostgREST `/rest/v1/treino_docs` (colunas `user_id uuid default auth.uid(), id text, doc jsonb, atualizado_em`; chave (user_id,id); upsert com `Prefer: resolution=merge-duplicates`). Configuração em `config.js` (`export const NUVEM = {url, chave}`; chave publicável, não é segredo). Sem login: app funciona local e diz que cada aparelho guarda o seu.


## Decisões de dados
API final (vale mais que o texto acima quando divergir). Tempos em ms (`em`, `inicio`, `fim`), durações em segundos, distâncias em metros, cargas em kg, medidas em cm. Funções inválidas lançam `Error` com frase em pt-BR pronta para mostrar.

### Decisões
1. **Campos novos são guardados só quando preenchidos; `estado()` sempre devolve o padrão.** Dado v1/v2 não é regravado ao abrir. Exceções que só existem quando há valor: `serie.rpe` e `exercicio.pulado` (use `s.rpe ?? null`, `!!e.pulado`).
2. **App antigo regravando um documento**: documentos do PULSE levam `esq: 2`; se chega um mais novo sem a marca, o PULSE aceita a edição e repõe os campos que o antigo descartou (músculos, obs, equipamento, alvoRir, dbId, rpe, nota, pulado, calorias) e regrava no banco. Se o exercício mudou de nome, os músculos não são repostos. **Limite**: só dá para repor se um aparelho com o PULSE ainda tiver a versão completa guardada; se o antigo regravar e nenhum PULSE a tinha, os campos daquele documento se perdem. Medidas, objetivos, exercícios próprios, ajustes novos e atividades de tipo novo o app antigo não enxerga nem apaga.
3. **Backup**: mesmo formato (`versao: 1`), com `esquema: 2`, `medidas`, `objetivos`, `exerciciosProprios`. Backup antigo importa e não apaga campos novos. O app antigo só lê um backup novo que não tenha atividade de tipo novo.
4. **Garmin sem duplicar**: duas atividades do Garmin com mais da metade do tempo em comum são a mesma, mesmo com tipo diferente (o TCX chama tudo de Running). Atividade anotada à mão com início a menos de 5 min e tipo parecido (corrida/esteira/trilha, caminhada/trilha/esteira, outra/natação/elíptico) também. A importação automática entra com carimbo mínimo: edição ou exclusão feita em outro aparelho sempre vence. Excluída continua excluída, até com outro identificador; escolher o arquivo à mão traz de volta.
5. `rir` é só outra forma de informar: guarda-se `rpe = 10 - rir`. `alvoRir` do exercício: inteiro de 0 a 10.
6. "Exercícios combinados" da ficha é item provisório, sem conteúdo: não está na biblioteca e fica sem grupo.
7. `nuvem.fotos` é `null`: fotos ficam só no aparelho. Módulo extra: `zip.js` (interno; precisa entrar no cache do sw.js).
8. Caminhada do Garmin agora é `caminhada` (antes virava `trilha`). Três testes antigos em v2.test.mjs foram ajustados por contradizerem o contrato: `walking` -> `caminhada`, `calorias` no retorno do TCX e os padrões novos ao comparar com a amostra v1.

### dados.js (tudo o que já existia continua igual)
`import { criarLoja, adaptadorClaudeDb, GRUPOS, NOME_ATIVIDADE, CAMPOS_MEDIDA, TIPOS_OBJETIVO, MODELOS, AJUSTES_PADRAO, musculosDoExercicio, criarChave, ... } from './dados.js'`
- `estado()` = `{fichas, sessoes, ativa, atividades, atividadeAtiva, medidas, objetivos, exerciciosProprios, ajustes, sync}`
- Exercício (ficha e sessão): `{id, nome, series, reps, repsMin, carga, descanso, tipo, grupo /* combinado, NÃO é músculo */, ajuste, primarios:[], secundarios:[], obs:'' (até 500), equipamento:null, alvoRir:null, dbId:null, pulado?:true (só na sessão)}`. Ao trocar um item por outro da biblioteca, envie o `dbId` novo e limpe `primarios/secundarios/obs`. Ao usar um exercício próprio, copie `primarios` e `secundarios` dele para o item (se ele for excluído, a ficha não perde os músculos).
- Série: `{id, exId, nome, carga, reps, em, distancia?, rpe?}`. Sessão: `+ nota: ''`. Atividade: `+ calorias: null`; tipos: chaves de `NOME_ATIVIDADE`.
- Ajustes novos: `nome:''` (até 40), `tema:'claro'|'escuro'|'sistema'`, `metaSemana: null|1..14`, `usarRpe: false`.
- `concluirSerie(exId, {carga, reps, distancia, rpe | rir}) -> serie`; `editarSerie(id, {..., rpe | rir}) -> serie` (`rpe: null` limpa)
- `adicionarSerie(exId) -> novo total de séries previstas` (só neste treino; também desfaz o pulo; cardio lança erro)
- `pularExercicio(exId, sim = true)`: sai de `proximaSerie`; registrar uma série desfaz
- `finalizar({nota} = {})` (retorno de antes; `sessao.nota` junto); `editarSessao(id, {nota}) -> sessao`
- `duplicarFicha(id) -> ficha`; `criarPorModelo(chave) -> [fichas]`. `MODELOS = [{chave, nome, descricao, fichas:[{nome, exercicios:[{dbId, nome, tipo, equipamento, series, repsMin, reps, descanso}]}]}]`
- `salvarMedida({id?, em?, peso?, medidas?, nota?}) -> medida` `{id, em, peso|null, medidas:{todas as chaves de CAMPOS_MEDIDA: n|null}, nota}`; exige peso ou uma medida; ao editar, o que não vier fica, `null` apaga. `estado().medidas`: recente primeiro. `excluirMedida(id)`
- `salvarObjetivo({id?, tipo, texto, campo|exId, inicial, alvo, prazo, concluido}) -> objetivo` `{id, tipo, texto, campo|null, exId|null, inicial|null, alvo|null, prazo|null, concluido, criadoEm}`; `alvo` obrigatório menos em 'livre' (que exige `texto`); 'frequencia' = treinos por semana. Abertos primeiro. `excluirObjetivo(id)`
- `salvarExercicioProprio({id?, nome, grupo | primarios, secundarios?, equipamento?, tipo?, apelidos?, instrucoes?}) -> item` no formato da biblioteca com `proprio: true, figura: null`; `excluirExercicioProprio(id)`. Nenhum excluir pede confirmação: a tela confirma ou oferece desfazer.
- `importar(texto) -> {fichas, sessoes, atividades, medidas, objetivos, exerciciosProprios}` (quantidades)
- `musculosDoExercicio(ex, estado?) -> {primarios, secundarios, inferido}`

### biblioteca.js
`GRUPOS {chave: rótulo}`, `CHAVES_GRUPOS`, `EQUIPAMENTOS {barra, halter, maquina, polia, corpo, kettlebell, elastico, cardio: rótulo}`, `BIBLIOTECA` (118 itens, formato do contrato), `buscar(texto = '', {grupo, equipamento, proprios}) -> itens` (texto vazio = tudo, alfabético), `acharPorNome(nome, proprios?) -> item|null` (igual ou o mais específico contido no nome), `acharPorId(id, proprios?)`, `musculosDoExercicio(ex | nome, proprios?)`. `proprios` = `estado().exerciciosProprios`.

### analise.js
Recorte = `{de, ate}` com `ate` fora, ou `{sessaoId}` (aceita o treino aberto). Só contam sessões finalizadas com série.
- `PERIODOS`; `periodo(nome, agora, estado?) -> {de, ate, sessaoId?}` ('sessao' precisa do estado; sem treino, `{0, 0, null}`). Passe o resultado direto às outras funções.
- `distribuicao(estado, recorte) -> {grupos: {14 chaves: {series, volume, exercicios:[{exId, nome, series, volume}]}}, totalSeries, semGrupo, niveis: {14 chaves: 0..1}, pct: {14 chaves: 0..100}}`. Principal vale 1, secundário 0,5; por isso a soma dos grupos passa de `totalSeries`. `niveis` é relativo ao grupo mais treinado e vai direto ao `mapa()`. `semGrupo` > 0: avise que há exercícios sem músculo definido.
- `resumo(estado, recorte) -> {treinos, series, volume, duracao, atividades, distancia, duracaoCardio}`; distância e duracaoCardio só das atividades avulsas. `duracaoSessao(s)`: aberto por mais de 4 h vale até a última série.
- `comparar(estado, nomePeriodo, agora) -> {atual, anterior|null, variacao: {campo: fração|null}, de, ate, deAnterior, ateAnterior}` (0.1 = +10%)
- `serieTemporal(estado, {campo, passo, de, ate}) -> [{de, ate, valor}]`; campo de `resumo`, 'peso' ou chave de CAMPOS_MEDIDA (sem medida = null: não ligar como zero)
- `umRM(carga, reps)`, `evolucao1RM(estado, exId) -> [{em, sessaoId, umRM, carga, reps}]` (estimativa; antigo primeiro)
- `comparaSessao(estado, sessaoId) -> null | {atual, anterior|null, variacao:{series, volume, duracao}, sessaoAnterior:{id, inicio}|null, exercicios:[{exId, nome, tipo, atual:{series, reps, volume, melhor:{carga, reps}}, anterior|null, variacaoVolume|null}]}`
- `proximosTreinos(estado, n, agora) -> [{em: ms|null, hoje, ficha}]`; sem dia marcado em nenhuma ficha é rodízio e `em` é null: mostre a ordem, não invente data
- `calendarioMes(estado, ano, mes 0..11) -> {ano, mes, semanas:[[7 x {em, dia, noMes, treinos:[{id, letra, nome, inicio}], atividades:[{id, tipo, nome, inicio, distancia, duracao}]}]], treinos, atividades, diasAtivos}` (segunda a domingo)
- `progressoObjetivo(estado, objetivo, agora) -> {atual|null, fracao: 0..1|null, atingido}`
- `csvSeries(estado)`, `csvAtividades(estado)`, `csvMedidas(estado) -> texto`

### treinador.js
`dicas(estado, agora, garmin.estado()?) -> [{id, tipo, titulo, texto, base, acao: {rotulo, tipo: 'exercicio'|'grupo'|'meta'|'garmin', valor: exId|chave do grupo|null}|null}]`, no máximo 8, mais útil primeiro. Vazio é normal: falta histórico. Mostre sempre `base`.

### fotos.js (só navegador)
`POSES {frente, costas, lado, outra}`; `salvar(blob, {em, pose}) -> {id, em, pose, largura, altura, bytes}`; `listar()`; `url(id) -> endereço|null`; `excluir(id)`; `exportarTudo() -> objeto`; `importarTudo(objeto|texto) -> {novas, repetidas}`; `backupCompleto(loja) -> texto` (o backup normal + `fotos`); `restaurarCompleto(loja, texto) -> {...importar, fotos:{novas, repetidas}}` (aceita qualquer backup do app). Tudo assíncrono.

### garmin.js / fit.js
`await lerArquivoBinario(await arquivo.arrayBuffer(), arquivo.name) -> Atividade[]`: use este para tudo (FIT, TCX, GPX, ZIP). Se parte de um .zip falhou, o array traz `falhas: [texto]`. Depois `loja.importarAtividades(lista) -> {novas, repetidas}`. FIT de musculação dá erro explicando que as séries são registradas no app. `accept=".fit,.tcx,.gpx,.zip"`.

### garmin-auto.js
`criarGarmin({mcp | nuvem, local, loja, agora}) -> {estado, assinar, ligar, desligar, buscar, pedirSincronizacao}`
- Artifact: `criarGarmin({ mcp: () => window.claude.use('mcp'), local: localStorage, loja })`. PWA: `criarGarmin({ nuvem, local: localStorage, loja })`. Com `loja`, as atividades novas já entram nela.
- `estado() -> {ligado, em, sucesso, tentativa, erro: código|null, partes, esperaAte: ms|null, buscando, pedindo, atividades, dias}`; `atividades` (inclui 'musculacao') e `dias` no formato do contrato, recentes primeiro, guardados em `treino:garmin-painel` para abrir offline.
- `buscar({pedido}) -> {novas, repetidas, erro, buscou}`; nunca rejeita. Chamar sem `pedido` ao abrir e ao voltar ao app, depois de `loja.conectar` terminar: ele mesmo respeita os 15 min. `ligar()` = primeira busca pela pessoa.
- `pedirSincronizacao() -> {pedido, espera (s), concluido, novas, erro}`; leva até cerca de 40 s (use `estado().pedindo`). `pedido: false` com `espera` = ainda no limite de 5 min.
- `explicar(codigo) -> frase` serve para `erro` e para `partes[x]`. Se o serviço usar outro nome de parâmetro na rpc, é aqui: hoje envia `{ "dias": 365 }`.

### nuvem.js
`criarNuvem({...NUVEM, local: localStorage}) -> {configurada, entrar, sair, sessao, assinar, adaptador, rpc, fotos: null}`. `await entrar(email, senha) -> {id, email}`; `sessao() -> {id, email}|null` (na hora); `assinar(fn(sessao))` avisa ao entrar, sair ou vencer; depois de entrar, `loja.conectar(nuvem.adaptador())`; ao sair, `loja.conectar(null)`. Erros com `code`: `sem_login`, `offline`, `credenciais`, `limite`, `servidor`, `nao_configurada`. `configurada` false: a tela diz que cada aparelho guarda o seu.
Banco: chave primária (user_id, id), `user_id default auth.uid()`, RLS por dono para select/insert/update. `atualizado_em` não é enviado: precisa de gatilho no update. Sair não apaga o que está neste aparelho; entrar com outra conta enviaria esses dados a ela (app de uma pessoa só).

# Transporte público em BH: fontes de dados e regras tarifárias

Levantamento feito em 2026-12-09. Os valores abaixo foram copiados das fontes; nada foi estimado.
Dados brutos: `scratchpad/gtfs/bh` (GTFS) e `scratchpad/gtfs/fares` (CSVs da matriz tarifária).

## 1. Tarifas no GTFS oficial (feed_version 202612091910)
- Publicador do feed: Bus2 (feed_info). Agências: `37926` = SUMOB (convencional, inclui MOVE) e `39102` = SUMOB Suplementar.
- `fare_attributes.txt` tem 6 fare_id e 5 preços distintos. `transfers` e `transfer_duration` estão vazios ou 0, ou seja, **o GTFS não modela integração**.
- `fare_rules.txt`: 298 regras, 1 por rota (só `route_id`), sem rota com mais de uma tarifa. routes.txt: 326 rotas.

| Preço (R$) | fare_id / agência | Nº rotas | Exemplos de route_short_name |
|---|---|---|---|
| 6,25 | 19096 / convencional | 151 | 10, 30, 1145, 1404A, 1505, 2033, 2101, 3029 ... |
| 6,00 | 19097 / convencional | 123 | 104, 205, 206, 301, 302, 303, 325, 326 ... |
| 5,00 | 15097 / convencional | 1 | 736 |
| 6,25 | 19098 / suplementar | 13 | S10, S20, S21, S22, S41, S53, S54, S55, S56, S70, S80, S84, S92 |
| 6,00 | 19100 / suplementar | 9 | S31, S32, S33, S60, S61, S63, S64, S65, S66 |
| 3,00 | 19099 / suplementar | 1 | S19 |

- **28 rotas sem tarifa no GTFS** (todas convencionais), por exemplo: 101, 102, 103, 107, 109, 201, 202, 203, 204, 319, 320, 321, 336, 343, 401, 402, 533, 535, 646, 740, 826, 902, 1031, 3151, 5350, 6150, 8251, 8550. Várias são linhas de vila/favela ou especiais (ex.: Zoológico, Parque das Mangabeiras). O preço delas precisa vir de outra fonte.
- A imprensa confirma os valores de 1º/01/2026: convencional de R$ 5,75 para **R$ 6,25** e circulares/alimentadoras de R$ 5,50 para **R$ 6,00** (Portaria SUMOB nº 122/2025, Anexo II). Não achei fonte para o significado das tarifas de R$ 5,00 (736) e R$ 3,00 (S19).

## 2. Dataset PBH "matriz-tarifaria" (CKAN)
- Publicador: Superintendência de Mobilidade (SUMOB). Licença: Creative Commons Attribution. Pacote modificado em 2026-06-18, mas **o recurso de matriz mais recente é de janeiro de 2023**.
- Recursos (data de criação / modificação):
  - Matriz Tarifária - Janeiro de 2022 (arquivo `matriz-tarifaria_janeiro-de-2023.csv`), criado em 2022-04-18 e modificado em 2023-01-30. **É o mais recente.**
  - Matriz Tarifária - Dezembro 2021 (2021-12-17), Novembro 2021 (2021-10-26), Janeiro 2021 (2021-01-19).
  - Dicionário de Dados (2021-01-19) e Relação das estações e linhas de bloqueio (2021-01-21).
- A **nota oficial** do dataset diz que a integração ou o complemento vale para qualquer modalidade do **cartão BHBUS** (exceto gratuidades e unitário), **em até 90 minutos a partir do primeiro pagamento no validador**, em ônibus, linhas de bloqueio de estações e estações do metrô.
- Colunas da matriz (CSV com `;`, codificação ISO-8859-1, decimal com vírgula), com 106.161 pares e cerca de 380 linhas/códigos:
  - `Linha de Origem` e `Linha de Destino`: linha ou código de estação do 1º e do 2º embarque.
  - `Tarifa Integral - Linha Origem` e `Tarifa Integral - Linha Destino`: tarifa cheia de cada linha.
  - `Complemento Tarifário - Origem PC1` e `Complemento Tarifário - Origem PC2`: valor pago no 2º embarque, conforme o 1º embarque tenha sido feito a partir do ponto de controle 1 ou 2 da linha de origem.
  - Os valores são de 2023 (tarifa cheia R$ 4,50, R$ 3,15, R$ 4,25 etc.; complementos R$ 2,25, R$ 1,58, R$ 2,93, R$ 0 etc.). Complemento 0 aparece em 13.904 pares (integração sem custo, por exemplo dentro de estações). Há um valor `#N/D` na coluna de destino.
  - **Os preços estão desatualizados, mas a estrutura de pares que integram ainda serve.**
- `relacao-das-estacoes-e-linhas-de-bloqueio_matriz.csv` (55 linhas) traz as colunas `Linha Origem ou Destino;Nome;Estação`. Ela mapeia os pseudocódigos da matriz para as estações:
  - MOVE Cristiano Machado: CM02 a CM10.
  - MOVE Antônio Carlos: AC01 a AC26.
  - MOVE Área Central: PR01, PR02, SD01, SD02.
  - Linhas de acesso e de bloqueio das estações: São Gabriel (3000-3002), Pampulha (6000-6001), Venda Nova (2000-2002), Vilarinho (7000-7001), Diamante (1000-1002) e Barreiro (4001-4004).

### Regras de integração vigentes (2026, fontes oficiais e imprensa)
- **Janela de 90 min com o cartão BHBUS** entre linhas de ônibus municipais e o metrô (PBH, página do Cartão BHBUS e nota do dataset).
- **Valor do 2º embarque:** a página SUMOB "Tarifas e Integrações" (tabela de 1º/01/2026) traz o complemento por tipo de linha. Não consegui ler a tabela (o host prefeitura.pbh.gov.br está bloqueado nesta sessão, e o texto extraído pela busca veio embaralhado).
  - Um guia de terceiros diz "metade da tarifa mais barata". **Não confirmado em fonte oficial.**
- Regras citadas na página SUMOB, via trecho de busca:
  - Complemento "zero" dentro das estações de integração, entre linhas de mesma tarifa.
  - Circulares não integram entre si.
  - O desconto de integração sequenciada (**3º embarque**) vale só no sistema tronco-alimentador.
  - **Não encontrei um limite explícito de número de integrações.**
- Integração ônibus + metrô fora das estações, segundo a SUMOB: tarifa integrada de **R$ 10,60** (estrutural + metrô) e **R$ 10,05** (circular + metrô). A imprensa cita R$ 9,35 para alimentadora + metrô. Metrô a R$ 6,00 desde 1º/07/2026 (imprensa).
- Linhas do MOVE municipal: dentro das estações, a transferência entre linhas não tem cobrança adicional (PBH, notícia "Sistema MOVE").
- **Catraca Livre:** ônibus municipais (convencionais e suplementares) gratuitos aos domingos e feriados desde 14/12/2025. Isso reduz o custo de VT para escalas de fim de semana.

## 3. Ônibus metropolitano (RMBH, Seinfra/DER-MG, cartão Ótimo)
- **Não existe GTFS oficial nem dataset aberto de horários e tarifas.**
  - O catálogo da Mobility Database (`feeds_v2.csv`) tem para MG apenas `mdb-9` (BHTRANS convencional) e `mdb-687` (BHTRANS suplementar). Ambos são municipais, licenciados via dados.pbh.gov.br.
  - O CKAN da PBH não tem dataset metropolitano. Os resultados para "metropolitano" são só `linha-de-metro` e um plano de dados.
- O que existe:
  - Camada vetorial "Linhas de ônibus metropolitanas da RMBH" (IDE-Sisema/ARMBH, dados da Seinfra, 2020, acesso livre). Traz só o traçado, sem horários nem tarifas.
  - Uma resposta de transparência do DER-MG de 2016 com uma planilha de linhas e tarifas. Está desatualizada.
- Tarifas metropolitanas de 2026: não encontrei uma tabela oficial. Há apenas relatos esparsos de usuários; não devem ser usados.

## 4. Cartões
- **BHBUS** (sistema de bilhetagem municipal, emitido e vendido pelo consórcio **Transfácil**): cobre ônibus municipais convencionais (inclui MOVE municipal), suplementares e a integração com o metrô. As modalidades incluem o cartão Vale-Transporte do empregador.
- **Ótimo** (Consórcio Ótimo de Bilhetagem Eletrônica, sistema metropolitano da Seinfra): cobre ônibus metropolitanos e o MOVE Metropolitano (é exigido nas catracas das estações) e é aceito no metrô.
  - Um blog diz que também vale em linhas municipais de Contagem, Betim e outras cidades, com 120 min e 50% de desconto na menor tarifa. **Não confirmado oficialmente.**
- **Metrô BH:** aceita BHBUS e Ótimo, e também crédito, débito e Pix (Agência Minas).

## Pendências para confirmar com o cliente
1. Valores exatos de complemento do 2º embarque em 2026 (Anexo II da Portaria SUMOB 122/2025). É preciso liberar prefeitura.pbh.gov.br ou o cliente enviar o PDF.
2. Tarifa das 28 linhas sem fare no GTFS e o significado das tarifas de R$ 5,00 (736) e R$ 3,00 (S19).
3. Quantos funcionários usam linhas metropolitanas (cartão Ótimo). Para esses, o custo terá de ser informado manualmente, porque não há dados abertos.
4. Se o VT é fornecido em cartão BHBUS Vale-Transporte (Transfácil), em Ótimo, ou em ambos.
5. Política para domingos e feriados (Catraca Livre: tarifa zero municipal). O cliente desconta esses dias do VT?
6. Regra interna de quantas integrações por trecho considerar (as fontes não fixam um limite; a matriz trata pares 1º→2º).

## Fontes (acesso em 2026-12-09)
- GTFS BHTRANS (feed local, versão 202612091910); Mobility Database mdb-9 e mdb-687: https://files.mobilitydatabase.org/feeds_v2.csv
- CKAN PBH matriz-tarifaria: https://ckan.pbh.gov.br/api/3/action/package_show?id=matriz-tarifaria
  - Matriz: https://ckan.pbh.gov.br/dataset/269a7a3b-34f1-4141-952e-dc150291c84f/resource/f8e2049d-5160-4802-a2ac-dbe89118115d/download/matriz-tarifaria_janeiro-de-2023.csv
  - Dicionário: https://ckan.pbh.gov.br/dataset/269a7a3b-34f1-4141-952e-dc150291c84f/resource/1cd99b26-4ee0-468b-b9c2-79e5d0a2fd19/download/dicionario_matriz_tarifaria.csv
  - Estações: https://ckan.pbh.gov.br/dataset/269a7a3b-34f1-4141-952e-dc150291c84f/resource/67e670c1-6620-420f-b11b-1d83451782f3/download/relacao-das-estacoes-e-linhas-de-bloqueio_matriz.csv
- SUMOB, Tarifas e Integrações: https://prefeitura.pbh.gov.br/sumob/onibus/tarifas-e-integracoes (via busca; não acessado diretamente)
- SUMOB, Cartão BHBUS: https://prefeitura.pbh.gov.br/sumob/onibus/cartao-bhbus (via busca)
- SUMOB, Catraca Livre: https://prefeitura.pbh.gov.br/sumob/catraca-livre ; Diário do Comércio: https://diariodocomercio.com.br/legislacao/bh-tarifa-zero-domingos-feriados-nacionais/
- Diário do Transporte, 30/12/2025: https://diariodotransporte.com.br/2025/12/30/tarifas-de-onibus-em-belo-horizonte-aumentam-em-1o-de-janeiro-de-2026-confira-os-valores/
- O Tempo, 30/12/2025: https://www.otempo.com.br/cidades/2025/12/30/passagem-de-onibus-em-bh-vai-custar-r-6-25-a-partir-de-1-de-janeiro-de-2026
- Minas Informa (metrô R$ 6,00 e integrações): https://minasinforma.com/metro-de-bh-mais-caro-tarifa-sobe-para-r-600-e-acumula-alta-de-233-em-seis-anos-veja-impacto-nas-integracoes/
- IDE-Sisema, linhas metropolitanas RMBH: https://idesisema.meioambiente.mg.gov.br/geonetwork/srv/api/records/9749d033-d545-4497-867d-78ee102a3d13
- Agência Minas, bilhetagem do metrô: https://www.agenciaminas.mg.gov.br/noticia/metro-da-regiao-metropolitana-de-belo-horizonte-ganha-novo-sistema-de-bilhetagem-digital
- Itatiaia, cartão Ótimo no MOVE Metropolitano: https://www.itatiaia.com.br/brasil/sudeste/mg/passageiros-denunciam-venda-casada-para-entrar-nas-estacoes-do-move-metropolitano-da-grande-bh/

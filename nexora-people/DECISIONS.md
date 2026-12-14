# Decisões técnicas

| # | Decisão | Motivo |
|---|---|---|
| D1 | Projeto isolado em `nexora-people/` (package próprio) dentro do repositório atual | Prazo; repositório próprio pode ser criado sem retrabalho |
| D2 | Roteador RAPTOR próprio em TypeScript sobre o GTFS oficial (em vez de OpenTripPlanner) | OTP exige Java + ~2–4 GB RAM e servidor dedicado; RAPTOR responde em ~50–75 ms por posto, roda no próprio app e é auditável |
| D3 | Caminhada estimada = distância geodésica × 1,3 a 1,2 m/s (declarado na UI) | Sem servidor de rotas a pé; trechos de ônibus vêm do horário oficial |
| D4 | Rede de dia útil usada para validação | Maior oferta e caso típico; sábado/domingo indexados para evolução |
| D5 | Tarifa por embarque = `fare_attributes` do GTFS; integração BHBus 90 min (fonte PBH) com complemento **não confirmado** → cobra-se o teto e sinaliza | Não inventar valores; Portaria SUMOB 122/2025 Anexo II pendente |
| D6 | ÓTIMO (metropolitano) sem GTFS oficial aberto → importação manual de GTFS (`transit:import ... OTIMO`) + revisão manual assistida | Nenhuma fonte oficial encontrada (ver docs/TRANSPORTE_FONTES.md) |
| D7 | PostgreSQL; PGlite embarcado em dev/teste; `DATABASE_URL` para produção (Supabase ok) | Mesmo SQL nos dois; testes sem servidor |
| D8 | SQL direto + `schema.sql` idempotente (sem ORM) | Menos camadas; transações explícitas |
| D9 | Vagas: índices únicos parciais + `UPDATE ... WHERE status='open' AND employee_id IS NULL` em transação | Impede preenchimento duplicado/concorrente |
| D10 | Auth própria: scrypt, sessão opaca em cookie httpOnly (hash no banco), bloqueio após 5 falhas; perfis admin/rh/financeiro | Simples, sem serviço pago |
| D11 | Geocodificação Nominatim (OSM) com cache e 1 req/s | Gratuito; volume de RH é baixo. Trocar por provedor pago só com autorização |
| D12 | Domingos gratuitos (Catraca Livre) desligado por padrão | Aguardando confirmação do cliente |
| D13 | Postos e residências com campo Cidade (padrão BH); geocodificação na cidade informada, caixa ampliada até Itaúna | A rede tem 15 postos fora de BH |
| D14 | Localização dos postos de BH pelo Cadastro Técnico Municipal de endereços da PBH (ponto exato do número); sem fonte confiável → sem coordenadas (nunca ponto inventado) | Nominatim só achava a rua; em avenidas longas o erro chega a km |
| D15 | Lotação pelo **posto mais perto da residência**, em qualquer cidade (regra do cliente). A distância em linha reta só ordena os postos; a compatibilidade do VT continua vindo do trajeto de ônibus. Recomendação = posto mais perto com vaga cujo trajeto não seja incompatível; trajeto pendente (sem dados oficiais) pode ser encaminhado sem exceção e o VT fica em revisão manual | Cliente: "sempre vai ser o posto mais perto do funcionário" |

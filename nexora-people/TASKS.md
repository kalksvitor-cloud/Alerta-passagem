# Tarefas

## Feito
- [x] Motor GTFS/RAPTOR + política + tarifas + turnos noturnos
- [x] Quadro de vagas, Contratação inteligente, Vale-transporte
- [x] Importador XLSX/CSV, exportações Excel, instruções individuais
- [x] Auth, perfis, auditoria, configurações, backup
- [x] Testes unitários, integração e E2E
- [x] Lista real dos 41 postos (data/postos-rede-flex.csv) + campo Cidade em postos/funcionários/candidatos

## Próximo (13/12)
- [ ] Carregar os postos no ambiente piloto (`npm run demo:clear -- --sim` e `npm run postos:import -- data/postos-rede-flex.csv --sim`)
- [ ] Conferir/informar localização dos 15 postos aproximados ou sem localização
- [ ] Definir regra de VT para postos fora de BH (Itaúna, Betim, Contagem, Juatuba, Nova Lima)
- [ ] Confirmar regras de VT/integração com o cliente e cadastrar complemento
- [ ] Definir hospedagem piloto (ver README › Implantação) e criar admin via ADMIN_EMAIL/ADMIN_PASSWORD
- [ ] Validação dos trajetos com amostra de funcionários reais (RH)

## Depois (se aprovado)
- [ ] Validar também rede de sábado/domingo para escalas 6x1/12x36
- [ ] GTFS metropolitano (ÓTIMO), se fornecido oficialmente
- [ ] Rotas a pé por OSM (OSRM foot) se a precisão da caminhada for questionada

# Estado do projeto — 10/12/2026

**Concluído (funcional e testado):** os 3 módulos; motor de transporte com GTFS oficial BHTRANS (v202612091910); política VT configurável; importação/exportação; autenticação e perfis; histórico; tela de configurações; scripts de atualização de dados e backup.

**Testes:** 28 unitários/integração (vitest) + 2 E2E (Playwright: fluxo completo e controle de acesso) passando. `next build` ok.

**Bloqueios / dependem do cliente:**
1. Planilha real (importador pronto: postos/vagas e funcionários).
2. Confirmar política VT e regras de integração (valor do complemento 2026; nº de integrações).
3. Linhas metropolitanas (ÓTIMO): sem GTFS oficial aberto → revisão manual até haver fonte.
4. 28 linhas municipais sem tarifa no GTFS → custo "pendente" quando usadas.
5. Hospedagem (custo) e credenciais de produção.

**Como rodar:** ver README.md.

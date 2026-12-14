# Estado do projeto — 14/12/2026

**Concluído (funcional e testado):** os 3 módulos; motor de transporte com GTFS oficial BHTRANS (v202612091910); política VT configurável; importação/exportação; autenticação e perfis; histórico; tela de configurações; scripts de atualização de dados e backup; cadastro normal de funcionário pelo RH; **lista real dos 41 postos da Rede Flex** (`data/postos-rede-flex.csv`) com campo Cidade.

**Postos reais (fonte: lista enviada pelo cliente, site redeflexmg.com.br):** 41 unidades — BH 26, Contagem 5, Itaúna 5, Nova Lima 2, Betim 2, Juatuba 1.
- 24 com localização exata pelo Cadastro Técnico Municipal de endereços da PBH (nov/2026, CC-BY); 2 exatas pelo número no OpenStreetMap; 11 aproximadas (só a rua — conferir); 4 sem localização (rodovias/sem número: Maquiné, Via Fernão Dias, Portal de Betim, Via Chalé) → informar no cadastro do posto.
- Todos os 24 postos de BH com localização exata têm parada BHBus a ≤ 214 m.
- 8 postos (Itaúna, Betim, 2 de Contagem) não têm parada BHBus a 1 km: VT fica em revisão manual até haver regra/dados para transporte desses municípios.

**Regra de lotação (14/12):** o sistema indica sempre o posto mais perto da casa, em qualquer cidade — no cadastro de funcionário (sugestão automática com o ônibus até os 3 mais perto) e na Contratação inteligente (ordem e recomendação por proximidade).

**Testes:** 30 unitários/integração (vitest) + 3 E2E (Playwright) passando. Lint ok.

**Bloqueios / dependem do cliente:**
1. Funcionários reais: cadastrados pelo RH no formulário (ou planilha).
2. Confirmar política VT e regras de integração (valor do complemento 2026; nº de integrações).
3. Fora de BH o posto mais perto é indicado normalmente; o VT só é calculado automaticamente quando o trajeto é a pé ou por BHBus. Ônibus municipais de Itaúna/Contagem/Betim e metropolitanos não têm dados oficiais abertos → VT em revisão manual (RH informa).
4. Confirmar localização dos 15 postos aproximados/sem localização.
5. 28 linhas municipais sem tarifa no GTFS → custo "pendente" quando usadas.
6. Hospedagem (custo) e credenciais de produção.

**Como rodar:** ver README.md.

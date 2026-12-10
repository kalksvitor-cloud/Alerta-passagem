# Especificação resumida (fonte: Master Prompt V2.0)

**Objetivo:** RH cadastra o candidato aprovado e recebe automaticamente as opções confiáveis de vaga, reserva, rota e custo; desligamentos atualizam quadro e previsão de VT.

1. **Quadro de vagas** (tela inicial): KPIs (postos, ativos, vagas abertas, reservas); tabela por posto; painel lateral (endereço, funcionários, vagas, cargos, turnos, reservas); CRUD de postos; abrir/fechar vagas; admitir; desligar (reabre vaga, sugere reservas, atualiza VT, preserva histórico); transferir (atualiza 2 unidades + recalcula); importar XLSX/CSV; exportar.
2. **Contratação inteligente**: formulário (nome, telefone, endereço, CEP, cargo, turno/disponibilidade, data de aprovação) → geocodificação → análise dos 40 postos com GTFS → grupos: com vaga / reserva / incompatível / pendente. Ordenação: tempo de ida; desempate caminhada e custo. Encaminhar em 1 clique; exceção com justificativa.
3. **Vale-transporte**: reaproveita o trajeto validado; tabela por funcionário; detalhe (ida/volta, linhas, pontos, integrações, valores, mapa); escalas 5x2/6x1/12x36/personalizada; ajustes (férias, afastamentos, proporcional); totais BHBus/ÓTIMO/posto/geral; Excel; instruções individuais.

**Política VT (configurável, a confirmar):** por sentido — a pé ok; 1–2 BHBus ok; 1 ÓTIMO ok; 3 BHBus, 2 ÓTIMO ou BHBus+ÓTIMO incompatíveis. Ida e volta validadas separadamente, considerando o turno (inclusive noturno).

**Fora de escopo:** folha, ponto, portal do funcionário, app nativo, chatbot, WhatsApp, compra automática de créditos, CRM, IA generativa.

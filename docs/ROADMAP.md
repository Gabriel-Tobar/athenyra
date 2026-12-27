# Fases da V1

| Fase | Situação | O que falta |
|---|---|---|
| 1. Planejamento | Pronta | |
| 2. Fundação | Pronta localmente | Criar os projetos no Supabase e o repositório no GitHub, seguindo `docs/DEPLOYMENT.md` |
| 3. Acesso | Pronta | Conferir com o Supabase real; tela de permissões individuais da equipe interna (a API existe) |
| 4. Gestão | Pronta | Marcar documento como interno na tela de envio; tela para tratar pedidos da LGPD |
| 5. Operação | Pronta | Campos personalizados, anexos em tarefas, lembretes e calendários externos |
| 6. Atendimento | Estrutura pronta | Conexão com WhatsApp, Instagram, Messenger e e-mail |
| 7. Números | Pronta | Cadastro de planos, envio automático de relatórios e meio de pagamento |
| 8. Automações | Parcial | Comandar o n8n (ativar e pausar de verdade), importar fluxos direto dele e executar os agentes de IA |
| 9. Lançamento | A fazer | Revisão de segurança, backups testados, tarefas agendadas e hospedagem |

**MVP para clínicas:** pronto, em teste com a RaquiOdonto. Veja `docs/MVP.md`. Modelos (snapshots) fazem parte dele.

Diferenciais ainda não iniciados: Intelligence e Onboarding.

## Pontos em aberto

- Aprovação de: barra lateral no quadro do cliente, listas de escolha próprias, menu Criar, alertas de criação, páginas organizadas pelo Proprietário e Relatórios.
- Aprovação de: ficha do paciente, calendário próprio, follow-ups, financeiro da clínica e mapa das automações (migration `0011`).
- WhatsApp com IA: escolher o provedor, o número e a IA. O sistema já recebe as mensagens por `/api/webhooks/mensagens`.
- Aprovação do novo visual: tema escuro, agenda, idiomas, ver como cliente, amarelo, barra flutuante, quadros dos clientes e criação de conta. O aviso automático de conta nova ainda não existe; a fila aparece em Usuários e no Início.
- Termos de uso reais para o aceite da criação de conta.
- Diferença entre pausar e desativar. Hoje são só situações diferentes na tela.
- Canais que entram na V1, meio de pagamento e planos.
- Detalhes de Agentes de IA.
- Serviço de e-mail. Até lá, o convite é um link copiado e enviado por quem convida.
- 2FA para clientes: hoje é opcional.
- Domínio, hospedagem, exclusão automática de contas encerradas e licença do n8n.
- Política de privacidade: falta revisão jurídica e preencher os dados da empresa em `src/modules/empresa.ts`.
- Idioma: os e-mails do sistema e as colunas das planilhas de contatos continuam em português.
- Agenda: arrastar para mudar o horário, eventos repetidos.
- Google Calendar: cada pessoa conecta a própria conta, vê os eventos do Google e tem o que marca no sistema copiado para lá. Mudanças feitas no Google em um horário criado no sistema não voltam. Horários de antes da conexão só vão ao serem alterados. Para liberar a qualquer pessoa, falta a verificação do app no Google; em modo de teste, só entram testadores e a conexão vence em 7 dias.

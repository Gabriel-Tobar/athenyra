# MVP: clínicas odontológicas

Primeira cliente: RaquiOdonto. **Objetivo único: reduzir faltas e horários vazios na agenda.**

## O que entra

| Pedido | Onde está |
|---|---|
| Dois perfis | **Recepção** (Gerente) vê a clínica toda. **Dentista** (Colaborador) vê a própria agenda e os pacientes dela |
| Pacientes | Página Pacientes, em quadros ou lista. Cada paciente tem uma ficha com dados, comentários, anotações e histórico de consultas. Importa e exporta CSV |
| Agenda por dentista | Página Agenda: agendada, confirmada, realizada, faltou ou cancelada |
| Relatórios | Página Relatórios: a equipe Athenyra envia, e a clínica vê ou baixa por nome, mês e semana |
| Interessados | Página CRM: funil, cadastro manual e Follow-ups (quem ficou mais de dois dias sem contato ou tem retorno marcado) |
| Financeiro da clínica | Página Financeiro: entradas, saídas, funcionários e salários. Só o Proprietário vê |
| Automações | Quatro de demonstração, com mapa. O cliente pausa, retoma e acompanha |
| Tela Hoje | Quem vem, quem não confirmou, horários que ficaram livres, faltas a remarcar e retornos |

## Avisos

| Aviso | Quando | O que acontece |
|---|---|---|
| Confirmação | 1 dia antes. Na véspera de folga, já inclui o próximo dia de atendimento | Aparece em Confirmar |
| Lembrete | 3 horas antes | Aparece em Lembrar |
| Falta | Ao marcar "Faltou" | Cria uma tarefa para a recepção remarcar |
| Retorno | 6 meses depois da última consulta, se não houver outra marcada | Aparece em Retorno |

Prazos e textos mudam em Hoje > Avisos, um por clínica.

**O sistema não envia sozinho.** Ele monta o texto e abre o WhatsApp por um link `wa.me`; quem envia é uma pessoa. O registro diz que a mensagem foi aberta, não que foi entregue. O envio automático depende da API oficial do WhatsApp.

## Fora por enquanto

Prontuário, odontograma, orçamentos, convênios e agendamento online pelo paciente.

## LGPD

- Cada clínica só alcança os próprios dados (RLS), e o dentista só os da própria agenda.
- A ficha do paciente tem anotações e comentários livres, com aviso para não escrever detalhes do tratamento. A consulta continua sem campo de observação. **O aviso não impede: rever isso na revisão jurídica.**
- As mensagens só aceitam nome, clínica, dia e hora. A tela avisa para não escrever detalhes de tratamento.
- "Não quer receber mensagens" tira o botão de WhatsApp daquele paciente.
- Antes de usar com pacientes reais: ambiente de produção separado, revisão jurídica e dados da empresa na política de privacidade.

## Como medir

1. Antes de começar, anotar a taxa de faltas atual em Hoje > Avisos. Só o Proprietário ou a equipe Athenyra altera.
2. Marcar todo dia "Compareceu" ou "Faltou".
3. Comparar depois de um ou dois meses. A tela Hoje mostra a taxa dos últimos 30 dias ao lado da anterior.

Taxa de faltas = faltas ÷ (realizadas + faltas).

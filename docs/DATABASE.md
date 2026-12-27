# Modelo de dados

Status: implementado em `supabase/migrations`, que é a fonte exata dos campos.

## Convenções

- Tabelas e colunas em inglês, no plural e em `snake_case`. A interface fica em português.
- Chave primária `id uuid`. Datas em `timestamptz` (UTC), exibidas no fuso da organização.
- Dinheiro em centavos (`bigint`), nunca em número decimal aproximado.
- Toda tabela de organização tem `organization_id not null`, `created_at`, `updated_at` e `created_by`.
- Relações entre tabelas de organização usam chave composta `(organization_id, id)`. Assim, o banco impede ligar um registro de uma empresa ao de outra.
- Índices começam por `organization_id`.
- Exclusão reversível (`deleted_at`) onde há histórico; a remoção definitiva segue a política de retenção.

## Tabelas por assunto

**Organizações e acesso (fase 3)**

| Tabela | Conteúdo |
|---|---|
| `organizations` | Nome, tipo (`company` ou `person`), documento (CNPJ ou CPF), status, fuso |
| `profiles` | Dados da pessoa, ligada a `auth.users` |
| `profile_documents` | CPF da pessoa, cifrado pela aplicação; só ela lê e altera |
| `roles` | Os sete cargos, com escopo `platform` ou `organization` |
| `permissions` | Catálogo de permissões, como `crm.leads.edit` |
| `role_permissions` | Permissões padrão de cada cargo |
| `organization_members` | Vínculo pessoa, organização, cargo e status |
| `member_permissions` | Exceções individuais: permitir ou negar |
| `staff_members` | Equipe interna e cargo na plataforma |
| `staff_organization_access` | Organizações que cada funcionário pode acessar |
| `invitations` | Convite com validade; guarda só o hash do token |
| `audit_logs` | Quem, o quê, quando e em qual organização. Só recebe inclusões |
| `security_events` | Tentativas e atividades suspeitas |
| `consents`, `data_requests` | Consentimentos e pedidos da LGPD |

**Demais fases**

| Fase | Tabelas |
|---|---|
| 4, Gestão | `client_accounts`, `client_notes`, `contracts`, `documents` |
| 5, CRM | `contacts`, `pipelines`, `pipeline_stages`, `deals` (`next_contact_on`, `last_contact_at`), `interactions`, `custom_fields`, `loss_reasons` |
| 5, Agenda | `appointments`, `business_hours`, `calendar_blocks`, `google_calendar_connections` (uma por pessoa e empresa; só a própria pessoa lê, com tokens cifrados) |
| 5, Tarefas | `projects`, `tasks`, `task_comments` |
| 5, Avisos | `notifications` |
| MVP, Clínicas | `client_boards` (páginas de cada cliente), `board_templates` (modelos), `reminders` (textos e prazos dos avisos), `reminder_sends` (mensagens abertas) |
| 6, Atendimento | `tickets`, `ticket_messages`, `ticket_notes`, `channels`, `conversations`, `messages`, `conversation_notes` |
| 7, Números | `plans`, `subscriptions`, `invoices`, `payments`, `cost_entries`, `report_schedules`, `reports` (relatórios enviados pela equipe, por mês ou semana) |
| 8, Automações | `automations`, `automation_versions`, `automation_runs`, `automation_errors`, `automation_error_details`, `integrations`, `integration_secrets`, `ai_agents` |

## Relações principais

```
auth.users ─ profiles ─┬─ organization_members ─ organizations
                       └─ staff_members ─ staff_organization_access ─ organizations
roles ─ role_permissions ─ permissions
organization_members ─ member_permissions ─ permissions

organizations ─┬─ contacts ─┬─ deals ─ pipeline_stages ─ pipelines
               │            ├─ conversations ─ messages
               │            └─ appointments ─ calendars
               ├─ projects ─ tasks
               ├─ automations ─ automation_runs ─ automation_errors
               └─ subscriptions ─ invoices ─ payments
```

A própria Athenyra é uma organização. Por isso, o CRM, a agenda e as tarefas internas usam as mesmas tabelas, com o mesmo isolamento.

## Clínicas e modelos

- **Paciente** é um `contacts` com `kind = 'customer'`, `birth_date` e `no_messages`. **Consulta** é um `appointments`. Não há tabela com dado de saúde. A ficha tem anotações (`contacts.notes`) e comentários livres, e a tela avisa para não escrever detalhes do tratamento.
- Marcar `no_show` cria uma tarefa ligada por `tasks.appointment_id`, uma por consulta. Corrigir a situação conclui a tarefa.
- `organizations.baseline_no_show` guarda a taxa de faltas de antes do sistema.
- `board_templates` não pertence a nenhuma organização e só a equipe Athenyra lê. `private.save_template` copia páginas, funis, motivos, campos, horários, avisos e automações. `private.apply_template` só acrescenta em cliente que já existe; em cliente criado na mesma operação, substitui o padrão.

## Financeiro da empresa

- `employees`: funcionários, salário e dia do pagamento. Não têm login.
- `cash_entries`: entradas (`in`) e saídas (`out`), em centavos. Sem `settled_on`, está em aberto.
- `private.generate_payroll` cria os salários do mês, sem repetir quem já tem.
- Só lê quem tem `cash.view` na empresa toda. Não se mistura com `invoices`, a cobrança da Athenyra.

## Relatórios e alertas

- `reports` guarda nome, período e caminho do arquivo. Além das políticas comuns, regras restritivas deixam só a equipe criar, alterar e excluir, na tabela e no Storage.
- `private.notify_report` avisa Proprietário e Gerente de relatório novo.
- `private.notify_client_activity` avisa Super Admin e Administrador do que o cliente cria. O aviso traz tipo, empresa e login, nunca o conteúdo. Uma importação gera um aviso só, com a quantidade.
- Em `client_boards`, `oculta` marca a página escondida. `private.set_my_board` deixa o Proprietário organizar as próprias páginas, sem acrescentar outras.

## Estratégia de RLS

1. **Nega por padrão:** RLS ligado e nenhum acesso até existir uma política. O papel anônimo não acessa tabelas de negócio.
2. **Uma regra central:** `private.orgs(permissao, alcance)` devolve as organizações em que a pessoa tem aquela permissão. Considera vínculo ativo, organização ativa, exceções individuais, 2FA e, para a equipe, as organizações atribuídas.
3. **Quatro políticas por tabela:** ler, criar, alterar e excluir. Alterar confere a linha antes e depois, para impedir mover registros entre organizações.
4. **Dados internos em tabela separada:** o RLS controla linhas, não colunas. Observações internas e detalhes técnicos de erros ficam em tabelas próprias, sem nenhuma política para clientes.
5. **Segredos fora do alcance:** `integration_secrets` não tem política de leitura; só o servidor acessa, e o conteúdo é criptografado.
6. **Suspensão imediata:** membro bloqueado ou organização suspensa sai do resultado de `private.orgs` na hora.
7. **Storage:** buckets privados, caminho `organization_id/...`, mesma verificação e links temporários.

As funções usam `security definer` com `search_path` fixo, porque são o ponto mais sensível do sistema.

`private.protect(tabela, modulo, responsavel, pai)` aplica RLS, políticas, auditoria e travas a cada tabela, sempre do mesmo jeito.

## Testes de isolamento

Para cada tabela, com as organizações A e B:

- Um usuário de A não lê, cria, altera nem exclui registros de B.
- Um usuário de A não move um registro próprio para B.
- Um membro bloqueado e um visitante sem login não acessam nada.
- Um colaborador sem permissão é barrado na própria organização.
- Um funcionário interno sem acesso àquela organização é barrado.

Um teste geral também falha se existir tabela exposta sem RLS.

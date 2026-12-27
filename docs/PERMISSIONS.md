# Matriz de permissões

Status: implementada em `supabase/migrations/0003_permissoes.sql`. São os valores **padrão** de cada cargo; exceções individuais podem permitir ou negar.

**Legenda:** T = total; E = ver, criar e editar; V = ver; P = só o próprio ou o que lhe foi atribuído; – = sem acesso.

## Workspace (cliente)

| Módulo | Proprietário | Gerente | Colaborador |
|---|:-:|:-:|:-:|
| Dashboard | V | V | P |
| Automações: ver, estatísticas e ocorrências | V | V | – |
| Automações: pausar e retomar | Sim | Sim | – |
| Automações: desativar e religar | – | – | – |
| Financeiro da empresa (entradas, saídas, funcionários) | T | – | – |
| CRM Comercial | T | T | P |
| CRM: importar e exportar | Sim | Sim | – |
| Central de conversas | T | T | P |
| Agenda | T | T | P |
| Tarefas e projetos | T | T | P |
| Minha equipe | T | E | – |
| Relatórios | T | V | – |
| Documentos | T | E | – |
| Notificações | P | P | P |
| Suporte | T | E | P |
| Dados da empresa e LGPD | T | – | – |
| Perfil pessoal | P | P | P |

Importar do n8n, editar, excluir e ver o fluxo técnico: **nenhum cargo de cliente**, nem por exceção individual.

## Admin (equipe interna)

| Módulo | Super Admin | Administrador | Especialista | Atendente |
|---|:-:|:-:|:-:|:-:|
| Dashboard geral | V | V | V | V |
| Clientes: cadastro | T | T | V | V |
| Clientes: suspender ou reativar acesso | Sim | Sim | – | – |
| Observações internas | T | T | V | E |
| Automações: operar e ver estatísticas | T | T | T | V |
| Automações: importar, editar, excluir e ver fluxo técnico | Sim | – | Sim | – |
| CRM interno | T | T | – | P |
| Chamados, dentro do quadro de cada cliente atribuído | T | T | E | E |
| Agenda, tarefas e projetos | T | T | P | P |
| Usuários e permissões | T | E | – | – |
| Relatórios, dentro do quadro de cada cliente | T | T | V | – |
| Financeiro (assinatura e cobranças) | T | E | – | – |
| Financeiro do cliente, dentro do quadro | T | T | – | – |
| Integrações | T | V | E | – |
| Agentes de IA | T | V | T | – |
| Logs e auditoria | V | V | – | – |

O dashboard mostra só os indicadores que o cargo pode ver. Exemplo: o Atendente não vê a receita.

## Regras

1. Ordem de decisão: negação individual, permissão individual, padrão do cargo, negar.
2. Ninguém concede uma permissão que não tem nem altera alguém de cargo igual ou superior. O Super Admin é a exceção.
3. Cada organização mantém pelo menos um Proprietário ativo; a plataforma, pelo menos um Super Admin.
4. Super Admin e Administrador acessam todas as organizações. Especialista e Atendente, somente as que lhes foram atribuídas.
5. Todo acesso da equipe interna a dados de clientes exige 2FA e fica registrado.
6. Ninguém edita nem apaga logs de auditoria, nem o Super Admin.
7. Quem cria a própria conta não acessa nada até um Super Admin ou Administrador liberar para um cliente.
8. **Tipo de conta:** só a equipe Athenyra muda o cargo de alguém. **Só a equipe Athenyra gera convites.** Proprietário e Gerente bloqueiam, removem e ajustam permissões individuais.
9. **Ver como cliente:** só Super Admin e Administrador, como Proprietário ou Gerente. Mostra os mesmos botões do cliente, mas não grava nada. Cada abertura fica registrada.
10. Pacientes e clientes finais são contatos: não têm login. Cada empresa vê só os seus, e o Colaborador só os que estão sob a sua responsabilidade.
    Exceção: o Colaborador também vê, sem alterar, o cadastro de quem está na agenda dele.
11. Todos alteram o próprio nome, sobrenome, CPF, telefone, e-mail e senha.
12. **Páginas do cliente e modelos:** só Super Admin e Administrador escolhem as páginas, salvam e aplicam modelos. O Proprietário organiza as que já tem (ordem, nome e esconder), sem acrescentar outras. Esconder uma página não muda permissão.
13. **Clínicas:** Recepção é o Gerente e Dentista é o Colaborador, só com outro nome na tela. Valem as mesmas permissões da tabela acima.
14. Mudanças de cargo e permissão valem na requisição seguinte e são auditadas.
15. **Relatórios enviados:** só a equipe Athenyra envia, altera e exclui. O cliente com acesso a Relatórios vê e baixa.
16. **Alertas de criação:** Super Admin e Administrador são avisados do que cada cliente cria e por qual login.

# Arquitetura

Status: implementada.

## Visão geral

Uma única aplicação Next.js atende os dois ambientes, com áreas separadas por rota e por permissão:

- `/app`: Athenyra Workspace (clientes)
- `/admin`: Athenyra Admin (equipe interna)
- `/ver/:org/:cargo`: o Workspace como o cliente vê, só leitura, para administradores

```
Navegador ──> Next.js (servidor) ──> Supabase (PostgreSQL + RLS, Auth, Storage)
                   │
                   └──> n8n (fase 8), com fila e tolerância a indisponibilidade
```

**Por que uma aplicação só:** os componentes, a autenticação e as regras são os mesmos. Separar em duas dobraria o deploy e a manutenção. Se for preciso isolar o Admin depois, as áreas já estarão separadas por pasta.

## Decisões

| Tema | Proposta | Motivo |
|---|---|---|
| Acesso ao banco | Só pelo servidor, com a sessão do usuário | O RLS vale em toda consulta |
| `service_role` | **Não é usada** | Essa chave ignora o RLS; sem ela, não há o que vazar |
| Usuário do banco | `athenyra_app`, que sozinho não lê tabelas e assume o papel `authenticated` a cada transação | Um erro no código não abre os dados |
| Regras de negócio | Camada de serviços em `src/modules` | Telas e API usam as mesmas regras |
| Validação | Zod em toda entrada | Um esquema para formulário e servidor |
| Tarefas agendadas | A fazer: fila no PostgreSQL e um processo próprio | Funciona na VPS, sem cron da Vercel |
| Limite de requisições | Contador no PostgreSQL | Sem serviço extra na V1 |
| Lançamento | Next.js em modo `standalone`, em Docker | Roda em qualquer VPS |
| Testes | Vitest com PostgreSQL real e servidor real | Cobre banco, isolamento e API de ponta a ponta |

## Caminho de uma requisição

1. O servidor valida a sessão no Supabase Auth.
2. Identifica a organização pela URL e confirma o vínculo ativo do usuário no banco. O valor da URL é só um pedido, nunca uma prova.
3. Confere a permissão exigida pela ação.
4. Valida os dados recebidos.
5. Executa a consulta com a sessão do usuário; o RLS confere tudo de novo.
6. Registra a auditoria, quando a ação for sensível.

Se uma camada falhar, a outra ainda bloqueia.

## Navegação

- A moldura (logo, perfil e barra flutuante) fica nos `layout.tsx` de `/admin` e `/app/:org` e não é recarregada ao trocar de página.
- Tema e idioma ficam em cookies (`tema` e `idioma`), lidos no `layout.tsx` principal. São do navegador, não da conta.
- **Idiomas:** o texto em português é a chave: `t('Salvar')`. As traduções ficam em `src/modules/idiomas.ts`; texto sem tradução aparece em português. O que as pessoas digitam não é traduzido.
- `/admin/clientes/:id/:secao` é o quadro de um cliente. As telas são as mesmas do Workspace, com a organização e as permissões daquele cliente; nada nelas alcança outro.
- Na equipe interna, só Automações, Agenda, Tarefas e Financeiro mostram vários clientes juntos, sempre com o nome de cada um. Cada alteração é gravada em um cliente só. A exceção é "Gerar cobranças do mês", no Financeiro.

## Pastas

```
├─ docs/
├─ scripts/banco/       configuração do Supabase e primeiro Super Admin
├─ scripts/local/       ambiente local: banco, login simulado e limpeza
├─ src/
│  ├─ app/              páginas e rotas da API
│  ├─ componentes/      interface (React)
│  ├─ lib/              sessão, banco, criptografia, erros e proteção das rotas
│  ├─ modules/          regras: recursos, serviço, ações, indicadores e menus
│  └─ proxy.ts          renovação da sessão e política de conteúdo
├─ supabase/migrations/ banco de dados
└─ tests/               isolamento, regras e API
```

## Ambientes

| Ambiente | Banco | Aplicação |
|---|---|---|
| Local | PostgreSQL embutido, com login simulado | `npm run local` |
| Testes | Projeto Supabase de testes | Vercel |
| Produção | Projeto Supabase de produção | VPS |

Dados reais nunca são copiados para o ambiente local ou de testes.

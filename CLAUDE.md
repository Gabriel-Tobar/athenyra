# Athenyra: regras do projeto

SaaS multi-tenant de gestão empresarial, automações e IA, para clientes reais (empresas e pessoas físicas). Não é protótipo: cada funcionalidade entregue funciona do banco à tela.

**Situação: back-end e front-end das fases 2 a 7 construídos e testados localmente; fase 8 parcial. Veja `docs/ROADMAP.md`.**

## Comandos

- `npm run local`: sobe banco, login simulado e sistema em http://localhost:3000, sem conta externa
- `npm run local:zerar -- --sim`: apaga todos os dados do banco local
- `npm run banco:configurar`: cria e confere o banco no Supabase, com o `.env.local` preenchido
- `npm run tipos`: confere o TypeScript
- `npm run build` e depois `npm test`: compila e roda todos os testes

## Onde mexer

- Tabela nova: migration nova em `supabase/migrations`, chamando `private.protect(...)`, e um exemplo em `tests/isolamento.test.ts`. Nunca editar migration já aplicada em produção.
- Campo ou recurso novo: `src/modules/recursos.ts` (gera validação, API, lista e formulário).
- Página de cliente: `src/modules/menus.ts` e a lista `PAGINAS` em `src/modules/quadros.ts`.
- Operação especial: função no banco que confere a permissão e entrada em `src/modules/acoes.ts`.
- Todo acesso a dados de negócio passa por `comoPessoa` (`src/lib/db.ts`). `sistema` só chama funções liberadas nominalmente.

## Como trabalhar

- Responder sempre em português do Brasil.
- Seguir as fases de `docs/ROADMAP.md`. Ao fim de cada uma, mostrar o que foi feito, como foi testado e o que falta, e esperar aprovação.
- Dentro da fase: primeiro o back-end (banco, segurança, permissões, regras), logo depois o front-end.
- Não criar páginas, submenus ou funcionalidades sem aprovação.
- Perguntar antes de decidir algo que mude arquitetura, custo ou segurança e não esteja documentado.
- Não afirmar que algo funciona sem ter testado.
- Nunca pedir senhas ou chaves no chat: dizer qual variável preencher no `.env.local`.

## Tecnologia

- Next.js com TypeScript estrito; Supabase (PostgreSQL, Auth, Storage, RLS).
- Testes na Vercel e lançamento em hospedagem própria: **não usar recursos exclusivos da Vercel**.
- n8n executa automações; a Athenyra gerencia e monitora, e continua funcionando sem ele. Integração só na fase 8.

## Segurança (inegociável)

- Todo registro de uma organização tem `organization_id`.
- RLS ativo em todas as tabelas expostas, negando por padrão. Políticas também no Storage.
- Duas camadas: o back-end confere a permissão em cada requisição e o banco bloqueia o acesso entre organizações.
- `service_role`/secret key só no servidor. Nunca no navegador, no repositório ou em logs.
- Nenhum segredo no código. `.env*` no `.gitignore`; `.env.example` sem valores.
- Nunca confiar em `organization_id`, cargo ou permissão enviados pelo cliente.
- Validar a entrada de todas as rotas, limitar requisições e conferir assinatura de webhooks.
- 2FA obrigatório para a equipe interna. Tokens de integrações criptografados.
- Auditoria das ações sensíveis. Logs sem senhas, tokens ou dados pessoais desnecessários.
- LGPD: consentimento, exportação, exclusão e retenção.
- Desenvolvimento e produção em projetos separados.
- Observações internas sobre clientes nunca são visíveis ao cliente.
- **Tabela nova só está pronta com testes de isolamento passando:** um usuário de outra organização não lê, cria, altera nem exclui.

## Interface

- Seguir `docs/DESIGN_SYSTEM.md`: temas claro, escuro e automático com destaque amarelo, só tokens, nunca cor solta no componente.
- Texto novo na tela passa por `t('...')` e ganha inglês e espanhol em `src/modules/idiomas.ts`.
- Textos simples, para quem não é técnico. Responsiva em computador, tablet e celular.
- Toda tela trata carregamento, lista vazia, erro, sucesso e falta de permissão.
- Esconder um botão não é segurança.

## Documentos

- `docs/ARCHITECTURE.md`: arquitetura e pastas
- `docs/DATABASE.md`: tabelas, relações e RLS
- `docs/PERMISSIONS.md`: matriz de permissões
- `docs/DESIGN_SYSTEM.md`: padrão visual
- `docs/API.md`: rotas
- `docs/SECURITY.md`: proteções e limites
- `docs/N8N_INTEGRATION.md`: contrato com o n8n
- `docs/DEPLOYMENT.md`: como colocar no ar
- `docs/ROADMAP.md`: fases e pontos em aberto
- `docs/MVP.md`: primeiro nicho, clínicas odontológicas

Criar conforme as fases: PRD e BUSINESS_RULES. O README público é provisório e não expõe detalhes internos ou de segurança.

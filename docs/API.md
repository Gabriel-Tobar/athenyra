# API

Todas as rotas em `/api/orgs` exigem sessão, 2FA quando aplicável, mesma origem e limite de 600 requisições por minuto. Erros: `{ "erro": "texto", "campos": { "campo": "motivo" } }`.

| Rota | Uso |
|---|---|
| `GET, POST /api/orgs/:org/r/:recurso` | Listar (`q`, `pagina`, `limite`, filtros) e criar |
| `GET, PATCH, DELETE /api/orgs/:org/r/:recurso/:id` | Ver, alterar e excluir |
| `POST /api/orgs/:org/acoes/:acao` | Operações especiais (`src/modules/acoes.ts`) |
| `GET /api/orgs/:org/indicadores?tipo=` | Dashboards, números, equipe, clientes e `periodos` (meses e semanas que têm relatório). `caixa`, com `mes=AAAA-MM`, traz o financeiro da empresa |
| `POST /api/orgs/:org/arquivos`, `GET, DELETE .../:id` | Documentos |
| `POST /api/orgs/:org/relatorios`, `GET, DELETE .../:id` | Enviar relatório e excluir (só a equipe), ver e baixar. A lista usa `r/relatorios`, com `q`, `mes` e `semana` |
| `GET, DELETE /api/orgs/:org/google-calendar` | Conexão da própria pessoa, eventos do Google (`de`, `ate`) e desconectar |
| `GET /api/auth/google?org=`, `GET /api/auth/google/callback` | Conectar o Google Calendar (OAuth) |
| `GET /api/orgs/:org/exportar/:recurso` | CSV de contatos e oportunidades |
| `POST /api/auth/:acao` | Login, senha, criação de conta, cadastro por convite, troca de e-mail e 2FA |
| `POST /api/webhooks/n8n` | Resultado de execuções |
| `POST /api/webhooks/mensagens` | Cada mensagem do WhatsApp: cria o interessado, guarda a conversa e move a etapa. Veja `docs/N8N_INTEGRATION.md` |
| `GET /api/saude` | Verificação do servidor |

A equipe interna pode usar `todas` no lugar de `:org`, só para leitura; com `clientes=1`, a lista deixa de fora a organização interna. Nas consultas, `como=cliente` retira o que o cliente não veria. Os recursos e seus campos estão em `src/modules/recursos.ts`.

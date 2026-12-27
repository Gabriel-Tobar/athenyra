# Colocar no ar

Ordem: Supabase, GitHub, Vercel. Use **dois projetos separados** no Supabase (testes e produção) e repita os passos em cada um.

## 1. Supabase

1. Em supabase.com, crie a conta e ligue a verificação em duas etapas dela.
2. **New project:** região **South America (São Paulo)**. Em Database Password, use **Generate a password** e guarde em um gerenciador de senhas. Se a tela perguntar sobre a **Data API**, deixe desligada.
3. No computador, rode `npm install` e `npm run banco:configurar`. Na primeira vez ele cria o arquivo `.env.local`.
4. Preencha no `.env.local`, sem enviar a ninguém:
   - `SUPABASE_URL`: endereço do projeto;
   - `SUPABASE_PUBLISHABLE_KEY`: a chave **pública** (Settings > API Keys);
   - `SUPABASE_DB_ADMIN`: botão **Connect** > **Session pooler**, trocando `[YOUR-PASSWORD]` pela senha do passo 2;
   - `APP_URL`: `http://localhost:3000` por enquanto.
5. Em Database > Settings > SSL Configuration, ligue **Enforce SSL**, baixe o certificado e coloque o arquivo `.crt` na pasta do projeto.
6. Rode `npm run banco:configurar` de novo. Ele cria as tabelas, as regras de acesso, a pasta de arquivos, o usuário limitado da aplicação e as chaves, e confere a segurança. Corrija o que aparecer como `FALTA` e repita. Pode ser repetido sem perder dados.
7. Guarde uma cópia de `CHAVE_CRIPTOGRAFIA` no gerenciador de senhas. **Sem ela, CPF e credenciais não podem ser recuperados.**

### Login (menu Authentication)

| Onde | O que fazer |
|---|---|
| Sign In / Providers > Email | Manter **Confirm email** e **Secure email change** ligados; senha mínima de 10 caracteres. Deixar **Secure password change** desligado: o sistema já pede a senha atual |
| Sign In / Providers | Desligar todos os outros meios de login, inclusive acesso anônimo |
| Multi-Factor | Aplicativo autenticador (TOTP) ligado; SMS desligado |
| URL Configuration | **Site URL** igual a `APP_URL`; em Redirect URLs, `APP_URL/**` |
| Emails > SMTP | Configurar um serviço de e-mail próprio. O que vem pronto serve só para testes |
| Rate Limits | Os logins passam pelo servidor do sistema, então todos contam como um endereço só. Aumentar os limites de login conforme o número de pessoas; o sistema já limita por conta e por visitante |
| Attack Protection | Deixar o CAPTCHA desligado (o sistema não o usa). No plano pago, ligar a recusa de senhas vazadas |

### Modelos de e-mail

Em Authentication > Emails > Templates, troque o endereço do link de cada modelo. Sem isso, o link só funciona no mesmo navegador em que o pedido foi feito.

| Modelo | Link |
|---|---|
| Confirm signup | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email` |
| Reset password | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery` |
| Change email address | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email_change` |

### Primeiro Super Admin

1. Rode `npm run dev`, abra http://localhost:3000, crie a sua conta e confirme o e-mail.
2. Rode `npm run banco:admin -- seu@email.com`. Ele libera a conta e apaga a senha principal do banco do `.env.local`.
3. Saia, entre de novo e ative a verificação em duas etapas.

## 2. GitHub

Repositório **privado**. Antes de enviar, confira com `git status` que `.env.local` e o certificado não aparecem.

```
gh repo create athenyra --private --source=. --push
```

Depois, em Settings > Code security, ligue **Dependabot alerts**. Mantenha a verificação em duas etapas na conta.

## 3. Vercel

1. Em vercel.com, **Add New > Project** e importe o repositório. O Next.js é reconhecido sozinho.
2. Em Environment Variables, cadastre `APP_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL`, `DATABASE_CA` e `CHAVE_CRIPTOGRAFIA`, copiando do `.env.local`. **Não cadastre `SUPABASE_DB_ADMIN`.** Marque as três últimas como Sensitive.
3. `APP_URL` é o endereço exato do sistema, com `https://` e sem barra no fim. Se ainda não souber, publique, copie o endereço, corrija a variável e publique de novo.
4. Em Settings > Functions, escolha a região **São Paulo (gru1)**, perto do banco.
5. Atualize **Site URL** e **Redirect URLs** no Supabase com o endereço final.
6. Abra `APP_URL/api/saude`: deve responder `{"ok":true}`. Depois teste criar conta, recuperar senha e enviar um arquivo.

Limites na Vercel:

- Envio de documentos e relatórios: até cerca de 4,5 MB, em vez dos 20 MB do servidor próprio.
- Endereços de prévia são recusados ao entrar, porque só `APP_URL` é aceito. É proposital.
- Confira nos termos da Vercel qual plano permite uso comercial.

## Atualizações do banco

Tabela ou regra nova: preencha `SUPABASE_DB_ADMIN` de novo, rode `npm run banco:configurar` e apague o valor. Primeiro no projeto de testes, depois no de produção.

## Servidor próprio

`npm run build` gera `.next/standalone`. Copie `.next/static` para `.next/standalone/.next/static` e inicie com `node server.js`, atrás de um proxy com HTTPS que acrescente o endereço do visitante em `x-forwarded-for`.

## Antes de receber clientes

- Preencher `src/modules/empresa.ts` e passar a política de privacidade por revisão jurídica.
- Backups automáticos ligados e uma restauração testada.
- Revisão de segurança independente.

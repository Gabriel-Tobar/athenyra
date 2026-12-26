// npm run banco:configurar: prepara o banco do Supabase e confere a segurança. Pode ser repetido sem perder dados.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync } from 'node:fs';
import type pg from 'pg';
import { administrador, ARQUIVO, conectar, gravar, ler, para, scram } from './comum';
import { aplicar } from './migrations';
if (!existsSync(ARQUIVO)) { copyFileSync('.env.example', ARQUIVO); para(`Criei o arquivo ${ARQUIVO}. Preencha APP_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_DB_ADMIN e rode este comando de novo.`); }
for (const n of ['APP_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']) if (!ler(n)) para(`Preencha ${n} em ${ARQUIVO}.`);
if (/^sb_secret_/.test(ler('SUPABASE_PUBLISHABLE_KEY')) || Buffer.from(ler('SUPABASE_PUBLISHABLE_KEY').split('.')[1] ?? '', 'base64').includes('service_role')) para('SUPABASE_PUBLISHABLE_KEY está com a chave SECRETA. Use a chave pública (publishable ou anon).');
const { u, ca, local, db } = administrador(); const ref = u.username.split('.')[1];
if (ref && !new URL(ler('SUPABASE_URL')).hostname.startsWith(`${ref}.`)) para('SUPABASE_URL e SUPABASE_DB_ADMIN são de projetos diferentes.');
let falhas = 0; const confere = (ok: boolean, sim: string, nao: string) => { console.log(ok ? `  ok     ${sim}` : `  FALTA  ${nao}`); if (!ok) falhas++; };
const funciona = async (p: pg.Pool) => { try { await p.query('select private.read_invitation($1)', ['teste-de-conexao']); return true; } catch { return false; } };
try {
  console.log('\nTabelas'); await db.query('create schema if not exists instalacao; revoke all on schema instalacao from public');
  await aplicar(db, 'instalacao.migrations', (a) => console.log(`  criado ${a}`)); console.log('  ok     Banco em dia.');

  console.log('\nAcesso da aplicação'); let atual = ler('DATABASE_URL'); let app = atual ? conectar(atual, ca, 1) : null;
  if (!app || !(await funciona(app))) {
    await app?.end(); app = null; const senha = randomBytes(32).toString('base64url');
    await db.query(`alter role athenyra_app password '${scram(senha)}'`);
    for (let vez = 0; vez < 6 && !app; vez++) for (const porta of local ? [u.port] : ['6543', '5432']) { // 6543: muitas conexões curtas, ideal para a Vercel
      atual = `postgresql://athenyra_app${ref ? `.${ref}` : ''}:${senha}@${u.hostname}:${porta}${u.pathname}`; const p = conectar(atual, ca, 1);
      if (await funciona(p)) { app = p; break; } await p.end(); await new Promise((r) => setTimeout(r, 2500));
    }
    if (!app) throw new Error('O usuário da aplicação foi criado, mas não conseguiu conectar. Aguarde um minuto e rode o comando de novo.');
    gravar('DATABASE_URL', atual);
  }
  if (ca) gravar('DATABASE_CA', `"${ca.replaceAll('\n', '\\n')}"`);
  if (!ler('CHAVE_CRIPTOGRAFIA')) gravar('CHAVE_CRIPTOGRAFIA', randomBytes(32).toString('base64'));
  console.log(`  ok     Conexão testada e gravada em ${ARQUIVO}.`);

  console.log('\nSegurança'); const lista = async (sql: string) => (await db.query(sql)).rows.map((x) => x.n).join(', ');
  const semRls = await lista(`select c.relname n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity`);
  confere(!semRls, 'Todas as tabelas têm bloqueio por empresa (RLS).', `Tabelas sem bloqueio: ${semRls}`);
  const anon = await lista(`select c.relname n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v','m') and has_table_privilege('anon',c.oid,'select,insert,update,delete')`);
  confere(!anon, 'Visitante sem login não acessa nenhuma tabela.', `Abertas a visitantes: ${anon}`);
  const fn = await lista(`select p.proname n from pg_proc p where p.pronamespace='private'::regnamespace and has_function_privilege('anon',p.oid,'execute') and has_schema_privilege('anon','private','usage')`);
  confere(!fn, 'Visitante sem login não executa funções internas.', `Funções abertas: ${fn}`);
  confere(!(await lista(`select id n from storage.buckets where public`)), 'Nenhuma pasta de arquivos é pública.', 'Há pasta de arquivos pública em Storage.');
  let lido = true; try { await app.query('select 1 from public.profiles'); } catch { lido = false; } confere(!lido, 'O usuário da aplicação não lê tabelas sozinho.', 'O usuário da aplicação lê tabelas diretamente.'); await app.end();
  const chave = ler('SUPABASE_PUBLISHABLE_KEY'); const pede = (c: string) => fetch(`${ler('SUPABASE_URL').replace(/\/$/, '')}${c}`, { headers: { apikey: chave }, signal: AbortSignal.timeout(15_000) });
  try { const r = await pede('/auth/v1/settings'); const s = await r.json() as { mailer_autoconfirm?: boolean }; confere(r.ok, 'A chave pública funciona.', 'SUPABASE_PUBLISHABLE_KEY não foi aceita.'); if (r.ok) confere(s.mailer_autoconfirm === false, 'Conta nova precisa confirmar o e-mail.', 'Ligue "Confirm email" em Authentication > Sign In / Providers > Email.'); }
  catch { confere(false, '', 'Não consegui falar com SUPABASE_URL. Confira o endereço.'); }
  try { const r = await pede('/rest/v1/profiles?select=id&limit=1'); confere(!r.ok, 'A API pública de dados não entrega nada.', 'A API pública respondeu. Desligue a Data API nas configurações do projeto.'); } catch { /* desligada */ }
  console.log(falhas ? `\n${falhas} ponto(s) para corrigir. Depois, rode de novo.` : `\nTudo certo. Próximo passo: crie a sua conta no sistema e rode  npm run banco:admin -- seu@email.com`);
} catch (e) { console.error(`\nNão deu certo: ${(e as Error).message}`); falhas++; } finally { await db.end(); }
process.exit(falhas ? 1 : 0);

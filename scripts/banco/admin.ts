// npm run banco:admin -- seu@email.com: torna a primeira conta Super Admin e apaga do arquivo a senha principal do banco.
import { administrador, ARQUIVO, gravar, para } from './comum';
const email = process.argv[2]?.trim().toLowerCase(); if (!email?.includes('@')) para('Use assim: npm run banco:admin -- seu@email.com');
const { db } = administrador();
try {
  const c = (await db.query('select email_confirmed_at is not null ok from auth.users where lower(email)=$1', [email])).rows[0];
  if (!c) throw new Error('não existe conta com este e-mail. Crie a conta no sistema primeiro.'); if (!c.ok) throw new Error('confirme o e-mail da conta antes, pelo link recebido.');
  await db.query('select private.bootstrap_super_admin($1)', [email]); gravar('SUPABASE_DB_ADMIN', '');
  console.log(`\nPronto: conta liberada como Super Admin. Saia, entre de novo e ative a verificação em duas etapas.\nA senha principal do banco foi apagada de ${ARQUIVO}.\n`);
} catch (e) { console.error(`\nNão deu certo: ${(e as Error).message}\n`); process.exitCode = 1; } finally { await db.end(); }

// PostgreSQL real para desenvolvimento e testes, sem Docker nem conta externa.
// base-supabase.sql recria só o que o Supabase já traz pronto (papéis, auth, storage).
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { aplicar } from '../banco/migrations';

/** Aplica as migrations que faltam, sem perder os dados. */
export async function atualizar(admin: pg.Pool, novo = false) {
  await admin.query('create schema if not exists local; create table if not exists local.migrations (arquivo text primary key)');
  await admin.query('create or replace view auth.sessions as select id, user_id, created_at from auth.local_sessions'); // no Supabase é uma tabela
  const antigas = ['0001_acesso.sql', '0002_modulos.sql', '0003_permissoes.sql']; // aplicadas antes de existir este controle
  if (!novo) await admin.query('insert into local.migrations select unnest($1::text[]) where not exists (select from local.migrations)', [antigas]);
  await aplicar(admin, 'local.migrations');
}
/** Volta ao estado de sistema novo: ficam só as permissões e a organização interna, sem dados. */
export async function zerar(admin: pg.Pool) {
  await admin.query(`begin;
    truncate public.organizations, auth.users, public.plans, public.audit_logs, public.security_events, private.rate_limits, private.webhook_events, storage.objects cascade;
    alter sequence public.ticket_protocol restart;
    insert into public.organizations (kind, name) values ('internal','Athenyra');
    truncate public.audit_logs; commit`);
}
export async function subirBanco(pasta: string, porta: number, persistente: boolean) {
  const servidor = new EmbeddedPostgres({
    databaseDir: pasta, port: porta, user: 'postgres', password: 'local', persistent: persistente,
    initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
    onLog: () => {}, onError: () => {},
  });
  const novo = !existsSync(join(pasta, 'PG_VERSION'));
  if (novo) await servidor.initialise();
  await servidor.start();
  const url = (usuario: string) => `postgresql://${usuario}:local@127.0.0.1:${porta}/postgres`;
  const admin = new pg.Pool({ connectionString: url('postgres'), max: 5 });
  if (novo) await admin.query(readFileSync('scripts/local/base-supabase.sql', 'utf8'));
  await atualizar(admin, novo);
  if (novo) await admin.query(`alter role athenyra_app password 'local'`);
  return { admin, novo, urlApp: url('athenyra_app'), parar: async () => { await admin.end(); await servidor.stop(); } };
}

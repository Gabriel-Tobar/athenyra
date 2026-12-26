import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { subirBanco } from '../scripts/local/banco';

const portaLivre = () => new Promise<number>((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });

export async function bancoDeTeste() {
  const pasta = mkdtempSync(join(tmpdir(), 'athenyra-teste-'));
  const b = await subirBanco(join(pasta, 'pg'), await portaLivre(), true);
  const app = new pg.Pool({ connectionString: b.urlApp, max: 5 });
  const sql = async (q: string, v: unknown[] = []) => (await b.admin.query(q, v)).rows;
  /** Executa como uma pessoa logada, pelo mesmo caminho da aplicação. */
  const como = async (id: string, q: string, v: unknown[] = [], aal = 'aal1') => {
    const c = await app.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, aal })]);
      await c.query('set local role authenticated');
      const r = await c.query(q, v);
      await c.query('commit');
      return r;
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  };
  const pessoa = async (email: string): Promise<string> =>
    (await sql(`insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, now(), jsonb_build_object('full_name', split_part($1,'@',1))) returning id`, [email]))[0].id;
  const empresa = async (nome: string): Promise<string> => (await sql(`insert into organizations (name) values ($1) returning id`, [nome]))[0].id;
  const membro = (org: string, id: string, cargo: string) => sql(`insert into organization_members (organization_id, user_id, role) values ($1,$2,$3)`, [org, id, cargo]);
  const equipe = (id: string, cargo: string) => sql(`insert into staff_members (user_id, role) values ($1,$2)`, [id, cargo]);
  return { ...b, app, sql, como, pessoa, empresa, membro, equipe, fim: async () => { await app.end(); await b.parar(); rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
export type Banco = Awaited<ReturnType<typeof bancoDeTeste>>;

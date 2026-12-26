import 'server-only';
import pg from 'pg';
import { env } from './env';

pg.types.setTypeParser(1082, (v) => v); // date continua "AAAA-MM-DD", sem fuso
pg.types.setTypeParser(20, Number); // bigint: centavos e contagens cabem com folga em Number

const g = globalThis as { athenyraPool?: pg.Pool };
function pool() {
  if (g.athenyraPool) return g.athenyraPool;
  const { DATABASE_URL, DATABASE_CA } = env();
  const local = ['127.0.0.1', 'localhost'].includes(new URL(DATABASE_URL).hostname);
  g.athenyraPool = new pg.Pool({ connectionString: DATABASE_URL, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, statement_timeout: 15_000,
    ssl: local ? false : { rejectUnauthorized: true, ca: DATABASE_CA?.replaceAll('\\n', '\n') } });
  g.athenyraPool.on('error', (e) => console.error('[banco]', e.message));
  return g.athenyraPool;
}

export type Claims = { sub: string; aal: string; session_id?: string };
export type Consulta = <T = Record<string, unknown>>(sql: string, valores?: unknown[]) => Promise<T[]>;

/** Único caminho para dados de negócio: uma transação com a identidade da pessoa, sob RLS. */
export async function comoPessoa<T>(claims: Claims, fn: (q: Consulta) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  let quebrada = false;
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: claims.sub, aal: claims.aal, session_id: claims.session_id, role: 'authenticated' })]);
    await c.query('set local role authenticated');
    const r = await fn(async (sql, valores = []) => (await c.query(sql, valores)).rows);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => { quebrada = true; });
    throw e;
  } finally { c.release(quebrada); }
}
/** Funções de sistema liberadas nominalmente ao usuário da aplicação. Sem acesso a tabelas. */
export const sistema: Consulta = async (sql, valores = []) => (await pool().query(sql, valores)).rows;

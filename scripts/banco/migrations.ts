import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
/** Aplica, em ordem, as migrations que faltam. Cada uma entra inteira ou não entra. */
export async function aplicar(admin: pg.Pool, controle: string, avisa: (arquivo: string) => void = () => {}) {
  await admin.query(`create table if not exists ${controle} (arquivo text primary key)`);
  const feitas = new Set((await admin.query(`select arquivo from ${controle}`)).rows.map((x) => x.arquivo));
  for (const arquivo of readdirSync('supabase/migrations').filter((x) => x.endsWith('.sql')).sort()) {
    if (feitas.has(arquivo)) continue;
    const c = await admin.connect();
    try { await c.query('begin'); await c.query(readFileSync(join('supabase/migrations', arquivo), 'utf8')); await c.query(`insert into ${controle} values ($1)`, [arquivo]); await c.query('commit'); avisa(arquivo); }
    catch (e) { await c.query('rollback'); throw new Error(`Falha em ${arquivo}: ${(e as Error).message} (posição ${(e as { position?: string }).position ?? '?'})`); }
    finally { c.release(); }
  }
}

import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
export const ARQUIVO = '.env.local';
export const para = (m: string): never => { console.error(`\n${m}\n`); process.exit(1); };
export const ler = (nome: string) => (new RegExp(`^${nome}=(.*)$`, 'm').exec(existsSync(ARQUIVO) ? readFileSync(ARQUIVO, 'utf8') : '')?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');
export function gravar(nome: string, valor: string) {
  const s = readFileSync(ARQUIVO, 'utf8'); const linha = `${nome}=${valor}`; const re = new RegExp(`^${nome}=.*$`, 'm');
  writeFileSync(ARQUIVO, re.test(s) ? s.replace(re, () => linha) : `${s.replace(/\n*$/, '\n')}${linha}\n`);
}
const local = (u: string) => ['127.0.0.1', 'localhost'].includes(new URL(u).hostname);
/** Certificado baixado do Supabase: sem ele, não dá para garantir que o servidor é o verdadeiro. */
export function certificado() {
  const f = readdirSync('.').find((x) => /\.(crt|pem|cer)$/i.test(x)); if (f) return readFileSync(f, 'utf8').trim().replaceAll('\r', '');
  return ler('DATABASE_CA').replaceAll('\\n', '\n');
}
export const conectar = (url: string, ca: string, max = 2) => new pg.Pool({ connectionString: url, max, connectionTimeoutMillis: 15_000, ssl: local(url) ? false : { rejectUnauthorized: true, ca } });
export function administrador() {
  const url = ler('SUPABASE_DB_ADMIN'); if (!url) para(`Preencha SUPABASE_DB_ADMIN em ${ARQUIVO} (Supabase > Connect > Session pooler, com a senha do banco no lugar de [YOUR-PASSWORD]).`);
  let u: URL; try { u = new URL(url); } catch { return para('SUPABASE_DB_ADMIN não é um endereço válido. Se a senha tem símbolos, gere outra só com letras e números.'); }
  if (/YOUR-PASSWORD/i.test(url)) para('Troque [YOUR-PASSWORD] pela senha do banco em SUPABASE_DB_ADMIN.');
  if (!local(url) && !u.hostname.endsWith('.supabase.com') && !u.hostname.endsWith('.supabase.co')) para('SUPABASE_DB_ADMIN não aponta para o Supabase.');
  const ca = certificado(); if (!local(url) && !ca) para('Falta o certificado: baixe em Supabase > Database > Settings > SSL Configuration e coloque o arquivo .crt na pasta do projeto.');
  return { u, ca, local: local(url), db: conectar(url, ca) };
}
/** Senha já transformada (SCRAM): nem os registros do banco veem a senha original. */
export function scram(senha: string) {
  const sal = randomBytes(16); const s = pbkdf2Sync(senha, sal, 4096, 32, 'sha256'); const h = (t: string) => createHmac('sha256', s).update(t).digest();
  return `SCRAM-SHA-256$4096:${sal.toString('base64')}$${createHash('sha256').update(h('Client Key')).digest('base64')}:${h('Server Key').toString('base64')}`;
}

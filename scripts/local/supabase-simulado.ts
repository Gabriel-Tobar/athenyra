// SOMENTE LOCAL E TESTES. Imita a parte do Supabase Auth e Storage que a Athenyra usa.
// Escuta apenas em 127.0.0.1. Em produção quem faz isto é o Supabase de verdade.
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { join } from 'node:path';
import type pg from 'pg';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = (b: Buffer) => { let bits = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); return bits.match(/.{5}/g)!.map((x) => B32[parseInt(x, 2)]).join(''); };
export function totp(segredo: string, passo = 0) {
  const bits = [...segredo].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join(''); const chave = Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + passo)); const h = createHmac('sha1', chave).update(n).digest(); const o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export const senhaHash = (s: string, sal = randomBytes(16).toString('hex')) => `${sal}:${scryptSync(s, sal, 32).toString('hex')}`;
const confere = (s: string, h: string) => { const a = Buffer.from(senhaHash(s, h.split(':')[0]!)), b = Buffer.from(h); return a.length === b.length && timingSafeEqual(a, b); };

export async function subirSimulador(db: pg.Pool, porta: number, pasta: string, avisar: (link: string) => void = () => {}) {
  if (process.env.NODE_ENV === 'production') throw new Error('O simulador nunca roda em produção.');
  const segredo = randomBytes(32); const links = new Map<string, string>(); const trocas = new Map<string, { id: string; email: string }>(); mkdirSync(pasta, { recursive: true });
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url'); const mac = (t: string) => createHmac('sha256', segredo).update(t).digest('base64url');
  const um = async (q: string, v: unknown[]) => (await db.query(q, v)).rows[0];
  const usuario = async (id: string) => { const u = await um('select * from auth.users where id=$1', [id]); const f = (await db.query('select id,status,created_at from auth.mfa_factors where user_id=$1', [id])).rows;
    return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.email_confirmed_at, user_metadata: u.raw_user_meta_data, app_metadata: {}, identities: [], created_at: u.created_at, factors: f.map((x) => ({ ...x, factor_type: 'totp' })) }; };
  const emitir = async (s: { id: string; user_id: string; aal: string }, metodo: string) => {
    const refresh = randomBytes(24).toString('hex'); await db.query('update auth.local_sessions set refresh=$2 where id=$1', [s.id, refresh]); const agora = Math.floor(Date.now() / 1000);
    const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: s.user_id, aal: s.aal, session_id: s.id, role: 'authenticated', aud: 'authenticated', iss: `http://127.0.0.1:${porta}/auth/v1`, iat: agora, exp: agora + 3600, amr: [{ method: metodo, timestamp: agora }] })}`;
    return { access_token: `${t}.${mac(t)}`, token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, refresh_token: refresh, user: await usuario(s.user_id) };
  };
  const nova = async (id: string, metodo = 'password') => emitir(await um(`insert into auth.local_sessions (user_id) values ($1) returning *`, [id]), metodo);
  const quem = async (r: IncomingMessage) => { const t = r.headers.authorization?.slice(7) ?? ''; const [a, b, c] = t.split('.'); if (!c || mac(`${a}.${b}`) !== c) return null; const j = JSON.parse(Buffer.from(b!, 'base64url').toString()); return (await um('select 1 from auth.local_sessions where id=$1', [j.session_id])) && j.exp > Date.now() / 1000 ? j as { sub: string; session_id: string; aal: string } : null; };
  const comRls = async (sub: string, aal: string, q: string, v: unknown[]) => { const c = await db.connect(); try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims',$1,true)`, [JSON.stringify({ sub, aal })]); await c.query('set local role authenticated'); const r = await c.query(q, v); await c.query('commit'); return r.rowCount ?? 0; } catch { await c.query('rollback'); return 0; } finally { c.release(); } };

  const srv = createServer(async (req, res) => {
    const partes: Buffer[] = []; for await (const p of req) partes.push(p as Buffer); const cru = Buffer.concat(partes);
    const url = new URL(req.url!, 'http://x'); const rota = `${req.method} ${decodeURIComponent(url.pathname)}`; const ler = () => { try { return JSON.parse(cru.toString() || '{}'); } catch { return {}; } };
    const enviar = (s: number, d?: unknown) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(d === undefined ? undefined : JSON.stringify(d)); }; const falha = (s: number, c: string) => enviar(s, { code: s, error_code: c, msg: c });
    try {
      if (rota.endsWith('/jwks.json')) return enviar(200, { keys: [] });
      if (rota === 'POST /auth/v1/token') { const d = ler();
        if (url.searchParams.get('grant_type') === 'refresh_token') { const s = await um('select * from auth.local_sessions where refresh=$1', [d.refresh_token]); return s ? enviar(200, await emitir(s, 'password')) : falha(400, 'refresh_token_not_found'); }
        const u = await um('select * from auth.users where email=$1', [String(d.email).toLowerCase()]); return u?.encrypted_password && confere(String(d.password), u.encrypted_password) ? enviar(200, await nova(u.id)) : falha(400, 'invalid_credentials'); }
      if (rota === 'POST /auth/v1/signup') { const d = ler(); if (await um('select 1 from auth.users where email=$1', [d.email.toLowerCase()])) return falha(422, 'user_already_exists');
        const u = await um('insert into auth.users (email,encrypted_password,email_confirmed_at,raw_user_meta_data) values ($1,$2,now(),$3) returning id', [d.email.toLowerCase(), senhaHash(d.password), d.data ?? {}]); return enviar(200, await nova(u.id)); }
      if (rota === 'POST /auth/v1/recover') { const u = await um('select id from auth.users where email=$1', [ler().email]); if (u) { const t = randomBytes(16).toString('hex'); links.set(t, u.id); const l = new URL(url.searchParams.get('redirect_to')!); l.searchParams.set('token_hash', t); l.searchParams.set('type', 'recovery'); avisar(l.href); } return enviar(200, {}); }
      if (rota === 'POST /auth/v1/verify') { const t = ler().token_hash; const tr = trocas.get(t); if (tr) { trocas.delete(t); await db.query('update auth.users set email=$2 where id=$1', [tr.id, tr.email]); return enviar(200, await nova(tr.id, 'otp')); } const id = links.get(t); links.delete(t); return id ? enviar(200, await nova(id, 'recovery')) : falha(403, 'otp_expired'); }
      const eu = await quem(req); if (!eu) return falha(401, 'bad_jwt');
      if (rota === 'GET /auth/v1/user') return enviar(200, await usuario(eu.sub));
      if (rota === 'PUT /auth/v1/user' && ler().email) { const email = String(ler().email).toLowerCase(); if (await um('select 1 from auth.users where email=$1', [email])) return falha(422, 'email_exists'); const t = randomBytes(16).toString('hex'); trocas.set(t, { id: eu.sub, email }); const l = new URL(url.searchParams.get('redirect_to')!); l.searchParams.set('token_hash', t); l.searchParams.set('type', 'email_change'); avisar(l.href); return enviar(200, await usuario(eu.sub)); }
      if (rota === 'PUT /auth/v1/user') { await db.query('update auth.users set encrypted_password=$2 where id=$1', [eu.sub, senhaHash(ler().password)]); return enviar(200, await usuario(eu.sub)); }
      if (rota === 'POST /auth/v1/logout') { await db.query(url.searchParams.get('scope') === 'others' ? 'delete from auth.local_sessions where user_id=(select user_id from auth.local_sessions where id=$1) and id<>$1' : 'delete from auth.local_sessions where id=$1', [eu.session_id]); return enviar(204); }
      if (rota === 'POST /auth/v1/factors') { const s = b32(randomBytes(20)); const f = await um('insert into auth.mfa_factors (user_id,secret) values ($1,$2) returning id', [eu.sub, s]); return enviar(200, { id: f.id, type: 'totp', totp: { qr_code: '', secret: s, uri: `otpauth://totp/Athenyra:local?secret=${s}&issuer=Athenyra` } }); }
      const mf = rota.match(/^(POST|DELETE) \/auth\/v1\/factors\/([\w-]+)(?:\/(\w+))?$/);
      if (mf) { const f = await um('select * from auth.mfa_factors where id=$1 and user_id=$2', [mf[2], eu.sub]); if (!f) return falha(404, 'mfa_factor_not_found');
        if (mf[1] === 'DELETE') { await db.query('delete from auth.mfa_factors where id=$1', [f.id]); return enviar(200, { id: f.id }); }
        if (mf[3] === 'challenge') return enviar(200, { id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
        if (![-1, 0, 1].some((p) => totp(f.secret, p) === ler().code)) return falha(422, 'mfa_verification_failed');
        await db.query(`update auth.mfa_factors set status='verified' where id=$1`, [f.id]); return enviar(200, await emitir(await um(`update auth.local_sessions set aal='aal2' where id=$1 returning *`, [eu.session_id]), 'totp')); }
      const arq = rota.match(/^(\w+) \/storage\/v1\/object\/documentos(?:\/([\w-]+\/[\w-]+))?$/);
      if (arq) { const nome = arq[2] ?? ''; const local = (n: string) => join(pasta, n.replace('/', '_'));
        if (arq[1] === 'POST') { if (!(await comRls(eu.sub, eu.aal, `insert into storage.objects (bucket_id,name) values ('documentos',$1)`, [nome]))) return falha(403, 'negado');
          const lim = cru.subarray(0, cru.indexOf('\r\n')); let ini = 0, corpo = cru; if (String(req.headers['content-type']).startsWith('multipart')) while ((ini = cru.indexOf(lim, ini)) >= 0) { const cab = cru.indexOf('\r\n\r\n', ini); if (cab < 0) break; const fim = cru.indexOf(Buffer.concat([Buffer.from('\r\n'), lim]), cab); if (cru.subarray(ini, cab).includes('filename')) corpo = cru.subarray(cab + 4, fim); ini = fim + 2; }
          writeFileSync(local(nome), corpo); return enviar(200, { Key: nome, Id: randomUUID() }); }
        if (arq[1] === 'GET') { if (!(await comRls(eu.sub, eu.aal, 'select 1 from storage.objects where name=$1', [nome]))) return falha(404, 'nao_encontrado'); res.writeHead(200); return res.end(readFileSync(local(nome))); }
        if (arq[1] === 'DELETE') { for (const n of ler().prefixes as string[]) if (await comRls(eu.sub, eu.aal, 'delete from storage.objects where name=$1', [n])) rmSync(local(n), { force: true }); return enviar(200, []); } }
      return falha(404, 'rota_nao_simulada');
    } catch (e) { console.error('[simulador]', (e as Error).message); return falha(500, 'erro'); }
  });
  await new Promise<void>((ok, nao) => { srv.once('error', nao); srv.listen(porta, '127.0.0.1', ok); });
  return { parar: () => new Promise<void>((ok) => { srv.closeAllConnections(); srv.close(() => ok()); }) };
}

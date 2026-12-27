import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { comoPessoa, type Claims } from './db';
import { env } from './env';
import { Erro } from './erros';
import type { Painel } from '@/modules/quadros';

export type Acesso = { id: string; nome: string; email: string; mfa: boolean; temMfa: boolean; equipe: string | null; interna: string | null;
  organizacoes: { id: string; nome: string; status: 'active' | 'suspended'; cargo: string }[] };

export async function supabase() {
  const pote = await cookies();
  return createServerClient(env().SUPABASE_URL, env().SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: env().APP_URL.startsWith('https'), path: '/' },
    cookies: { getAll: () => pote.getAll(), setAll: (novos) => { try { for (const { name, value, options } of novos) pote.set(name, value, options); } catch { /* em página, quem renova é o proxy */ } } },
  });
}
/** Identidade verificada pela assinatura do token, nunca pelo que o navegador diz. O banco confere se a sessão ainda existe. */
export const sessao = cache(async (): Promise<{ claims: Claims; acesso: Acesso } | null> => {
  const { data } = await (await supabase()).auth.getClaims();
  if (!data?.claims.sub) return null;
  const claims = { sub: data.claims.sub, aal: String(data.claims.aal ?? 'aal1'), session_id: String(data.claims.session_id ?? '') };
  const [r] = await comoPessoa(claims, (q) => q<{ a: Acesso; ok: boolean }>('select private.my_access() a, private.session_ok() ok'));
  return r?.a && r.ok ? { claims, acesso: r.a } : null;
});
/** Falta 2FA: quem já ativou precisa digitar o código; a equipe interna é obrigada a ativar. */
export const pendencia2fa = (a: Acesso) => !a.mfa && (a.temMfa || !!a.equipe);
export async function exigir() {
  const s = await sessao();
  if (!s) throw new Erro(401, 'Sua sessão terminou. Entre de novo.');
  if (pendencia2fa(s.acesso)) throw new Erro(401, 'Confirme a verificação em duas etapas.');
  return s;
}
export const permissoes = cache(async (claims: Claims, org: string) => (await comoPessoa(claims, (q) => q<{ p: Record<string, 'all' | 'own'> }>('select private.my_permissions($1) p', [org])))[0]!.p);
/** Páginas do quadro de um cliente. Sem personalização, ou antes de a migration 0007 existir, vale o padrão. */
export const painel = cache(async (claims: Claims, org: string): Promise<Painel | null> => {
  try { return (await comoPessoa(claims, (q) => q<{ config: Painel }>('select config from client_boards where organization_id=$1', [org])))[0]?.config ?? null; }
  catch (e) { if ((e as { code?: string }).code === '42P01') return null; throw e; }
});
/** Visualização como cliente: só Super Admin e Administrador, e só permissões de ver, do cargo escolhido. */
export async function previa(org: string, cargo: string) {
  const s = await sessao(); if (!s) return null; const { equipe, interna } = s.acesso;
  if (pendencia2fa(s.acesso) || !interna || !['super_admin', 'platform_admin'].includes(equipe ?? '') || !['owner', 'manager'].includes(cargo) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(org)) return null;
  const minhas = await permissoes(s.claims, org);
  const [o, padrao] = await comoPessoa(s.claims, async (q) => [(await q<{ nome: string }>(`select name nome from organizations where id=$1 and kind<>'internal'`, [org]))[0], await q<{ permission: string; scope: 'all' | 'own' }>(`select permission,scope from role_permissions where context='member' and role=$1 and permission like '%.view'`, [cargo])] as const);
  return o ? { nome: o.nome, painel: await painel(s.claims, org), eu: s.acesso.id, pode: Object.fromEntries(padrao.filter((p) => minhas[p.permission] === 'all').map((p) => [p.permission, p.scope])) } : null;
}

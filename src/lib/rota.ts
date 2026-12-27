import 'server-only';
import { after, NextResponse, type NextRequest } from 'next/server';
import { sistema, comoPessoa, type Claims, type Consulta } from './db';
import { hash } from './cripto';
import { env } from './env';
import { Erro, traduzir } from './erros';
import { exigir, type Acesso } from './sessao';

/** Último endereço acrescentado pelo nosso proxy; os anteriores podem ser forjados. */
export const ip = (r: NextRequest) => r.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
export async function limitar(chave: string, maximo: number, segundos: number) {
  const [r] = await sistema<{ ok: boolean }>('select private.rate_limit($1,$2,$3) ok', [hash(chave), maximo, segundos]);
  if (!r?.ok) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
}
export async function corpoJson(r: NextRequest, maximo = 1_000_000): Promise<unknown> {
  if (!r.headers.get('content-type')?.startsWith('application/json')) throw new Erro(415, 'Formato não aceito.');
  const t = await r.text(); if (t.length > maximo) throw new Erro(413, 'Conteúdo grande demais.');
  try { return JSON.parse(t); } catch { throw new Erro(400, 'Conteúdo inválido.'); }
}
export function mesmaOrigem(r: NextRequest) {
  if (r.method !== 'GET' && r.headers.get('origin') !== new URL(env().APP_URL).origin) throw new Erro(403, 'Origem não autorizada.');
}
export const responder = (e: unknown) => { const x = traduzir(e); return NextResponse.json({ erro: x.message, campos: x.campos }, { status: x.status }); };

type Params = Record<string, string>;
export type Contexto<P extends Params> = { req: NextRequest; params: P; q: Consulta; acesso: Acesso; url: URL; depois: (fn: (c: Claims) => Promise<unknown>) => void };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Toda rota de negócio passa por aqui: origem, sessão, 2FA, limite de uso e transação sob RLS. */
export function rota<P extends Params>(fn: (c: Contexto<P>) => Promise<unknown>) {
  return async (req: NextRequest, { params }: { params: Promise<P> }) => {
    try {
      mesmaOrigem(req);
      const s = await exigir(); const p = await params;
      await limitar(`api:${s.claims.sub}`, 600, 60);
      if (p.org && !UUID.test(p.org) && !(p.org === 'todas' && req.method === 'GET' && s.acesso.equipe)) throw new Erro(404, 'Organização não encontrada.');
      if (p.id && !UUID.test(p.id)) throw new Erro(404, 'Registro não encontrado.');
      const tarefas: ((c: Claims) => Promise<unknown>)[] = []; // só rodam se a transação foi gravada, e não seguram a resposta
      const r = await comoPessoa(s.claims, (q) => fn({ req, params: p, q, acesso: s.acesso, url: new URL(req.url), depois: (f) => tarefas.push(f) }));
      for (const f of tarefas) after(() => f(s.claims).catch((e) => console.error('[depois]', e instanceof Error ? e.message : 'desconhecido')));
      return r instanceof Response ? r : NextResponse.json(r ?? { ok: true }, { headers: { 'cache-control': 'no-store' } });
    } catch (e) { return responder(e); }
  };
}

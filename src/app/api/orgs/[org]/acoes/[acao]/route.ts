import { Erro } from '@/lib/erros';
import { corpoJson, rota } from '@/lib/rota';
import { ACOES } from '@/modules/acoes';
export const POST = rota<{ org: string; acao: string }>(async ({ q, params, req, acesso }) => {
  const fn = Object.hasOwn(ACOES, params.acao) ? ACOES[params.acao] : undefined; if (!fn) throw new Erro(404, 'Ação não encontrada.');
  const r = await fn(await corpoJson(req), { q, org: params.org, acesso }); return Array.isArray(r) ? { ok: true } : r;
});

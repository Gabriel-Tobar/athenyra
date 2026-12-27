import { corpoJson, rota } from '@/lib/rota';
import { espelhar } from '@/lib/google-calendar';
import { achar, criar, listar } from '@/modules/servico';
type P = { org: string; recurso: string };
export const GET = rota<P>(({ q, params, url }) => listar(q, params.recurso, params.org, url.searchParams));
export const POST = rota<P>(async ({ q, params, req, depois }) => {
  const x = await criar(q, params.recurso, params.org, await corpoJson(req)); if (achar(params.recurso).tabela === 'appointments') depois((c) => espelhar(c, params.org, x.id)); return x;
});

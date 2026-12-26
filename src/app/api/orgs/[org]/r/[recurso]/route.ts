import { corpoJson, rota } from '@/lib/rota';
import { criar, listar } from '@/modules/servico';
type P = { org: string; recurso: string };
export const GET = rota<P>(({ q, params, url }) => listar(q, params.recurso, params.org, url.searchParams));
export const POST = rota<P>(async ({ q, params, req }) => criar(q, params.recurso, params.org, await corpoJson(req)));

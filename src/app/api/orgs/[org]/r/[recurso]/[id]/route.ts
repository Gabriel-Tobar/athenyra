import { corpoJson, rota } from '@/lib/rota';
import { alterar, excluir, obter } from '@/modules/servico';
type P = { org: string; recurso: string; id: string };
export const GET = rota<P>(({ q, params: p }) => obter(q, p.recurso, p.org, p.id));
export const PATCH = rota<P>(async ({ q, params: p, req }) => alterar(q, p.recurso, p.org, p.id, await corpoJson(req)));
export const DELETE = rota<P>(({ q, params: p }) => excluir(q, p.recurso, p.org, p.id));

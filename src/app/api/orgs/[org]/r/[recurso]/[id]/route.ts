import { corpoJson, rota } from '@/lib/rota';
import { espelhar } from '@/lib/google-calendar';
import { achar, alterar, excluir, obter } from '@/modules/servico';
type P = { org: string; recurso: string; id: string };
export const GET = rota<P>(({ q, params: p }) => obter(q, p.recurso, p.org, p.id));
export const PATCH = rota<P>(async ({ q, params: p, req, depois }) => { await alterar(q, p.recurso, p.org, p.id, await corpoJson(req)); if (achar(p.recurso).tabela === 'appointments') depois((c) => espelhar(c, p.org, p.id)); });
export const DELETE = rota<P>(async ({ q, params: p, depois }) => { await excluir(q, p.recurso, p.org, p.id); if (achar(p.recurso).tabela === 'appointments') depois((c) => espelhar(c, p.org, p.id)); });

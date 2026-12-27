import { apagar, baixar } from '@/lib/arquivos';
import { rota } from '@/lib/rota';
import { excluir, obter } from '@/modules/servico';
type P = { org: string; id: string };
export const GET = rota<P>(async ({ q, params }) => baixar(await obter(q, 'relatorios', params.org, params.id)));
export const DELETE = rota<P>(async ({ q, params }) => { const d = await obter(q, 'relatorios', params.org, params.id); await excluir(q, 'relatorios', params.org, params.id); await apagar(d); });

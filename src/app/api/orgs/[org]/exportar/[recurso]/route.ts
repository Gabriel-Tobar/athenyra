import { Erro } from '@/lib/erros';
import { rota } from '@/lib/rota';
import { escreverCsv } from '@/modules/csv';
import { achar, listar } from '@/modules/servico';
export const GET = rota<{ org: string; recurso: string }>(async ({ q, params, url }) => {
  if (!['contatos', 'pacientes', 'oportunidades'].includes(params.recurso)) throw new Erro(404, 'Exportação não disponível.');
  if (!(await q<{ ok: boolean }>(`select $1::text='todas' is false and private.can($1::uuid,'crm.transfer') ok`, [params.org]))[0]!.ok) throw new Erro(403, 'Você não tem permissão para exportar.');
  const r = achar(params.recurso); const { itens } = await listar(q, params.recurso, params.org, url.searchParams, 20_000);
  const cols = r.campos.filter((c) => !['pipeline_id', 'stage_id', 'loss_reason_id'].includes(c.nome));
  const csv = escreverCsv(cols.map((c) => c.rotulo), itens.map((i) => cols.map((c) => c.tipo === 'dinheiro' ? (Number(i[c.nome]) / 100).toFixed(2).replace('.', ',') : c.opcoes ? c.opcoes[String(i[c.nome])] : c.tipo === 'pessoa' ? i[c.nome + '_name'] : c.nome === 'contact_id' ? i.contact_name : c.tipo === 'etiquetas' ? (i[c.nome] as string[]).join(', ') : i[c.nome])));
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${params.recurso}.csv"`, 'cache-control': 'no-store' } });
});

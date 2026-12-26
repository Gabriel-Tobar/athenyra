import { Erro } from '@/lib/erros';
import { rota } from '@/lib/rota';
import { supabase } from '@/lib/sessao';
import { excluir, obter } from '@/modules/servico';
type P = { org: string; id: string };
const pasta = async () => (await supabase()).storage.from('documentos');
export const GET = rota<P>(async ({ q, params }) => {
  const d = await obter(q, 'documentos', params.org, params.id); const { data } = await (await pasta()).download(String(d.storage_path));
  if (!data) throw new Erro(404, 'Arquivo não encontrado.');
  return new Response(data, { headers: { 'content-type': String(d.mime), 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(String(d.name))}`, 'cache-control': 'no-store' } });
});
export const DELETE = rota<P>(async ({ q, params }) => {
  const d = await obter(q, 'documentos', params.org, params.id);
  const { error } = await (await pasta()).remove([String(d.storage_path)]); if (error) throw new Erro(502, 'Não foi possível excluir o arquivo.');
  await excluir(q, 'documentos', params.org, params.id);
});

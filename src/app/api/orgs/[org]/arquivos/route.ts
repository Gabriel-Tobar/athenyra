import { guardar, receber } from '@/lib/arquivos';
import { rota } from '@/lib/rota';
export const POST = rota<{ org: string }>(async ({ q, params: { org }, req }) => {
  const { form, arquivo, mime } = await receber(req); const caminho = `${org}/${crypto.randomUUID()}`;
  const [d] = await q<{ id: string }>(`insert into documents (organization_id,name,category,storage_path,mime,size_bytes,internal) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [org, arquivo.name.slice(0, 200), String(form.get('categoria') || 'Geral').slice(0, 60), caminho, mime, arquivo.size, form.get('interno') === 'sim']);
  await guardar(caminho, arquivo, mime);
  return d;
});

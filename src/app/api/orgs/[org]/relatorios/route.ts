import { z } from 'zod';
import { guardar, receber } from '@/lib/arquivos';
import { rota } from '@/lib/rota';
import { validar } from '@/modules/servico';
const inicio = (v: string, p: string) => (p === 'month' ? v.endsWith('-01') : new Date(`${v}T12:00:00Z`).getUTCDay() === 1);
const dados = z.strictObject({ nome: z.string().trim().min(1, 'Preencha o nome').max(160, 'Máximo de 160 caracteres'), periodo: z.enum(['week', 'month']), inicio: z.iso.date('Data inválida') }).refine((d) => inicio(d.inicio, d.periodo), { path: ['inicio'], message: 'Data inválida' });
/** Só a equipe Athenyra envia: quem barra é a política do banco. */
export const POST = rota<{ org: string }>(async ({ q, params: { org }, req }) => {
  const { form, arquivo, mime } = await receber(req); const d = validar(dados, { nome: form.get('nome') ?? '', periodo: form.get('periodo'), inicio: form.get('inicio') }); const caminho = `${org}/${crypto.randomUUID()}`;
  const [r] = await q<{ id: string }>('insert into reports (organization_id,name,period,starts_on,storage_path,mime,size_bytes) values ($1,$2,$3,$4,$5,$6,$7) returning id', [org, d.nome, d.periodo, d.inicio, caminho, mime, arquivo.size]);
  await guardar(caminho, arquivo, mime);
  return r;
});

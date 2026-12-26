import { Erro } from '@/lib/erros';
import { rota } from '@/lib/rota';
import { supabase } from '@/lib/sessao';
const TIPOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
/** Primeiros bytes de cada formato: um programa renomeado para .pdf é recusado. */
const INICIO: Record<string, (b: Buffer) => boolean> = { pdf: (b) => b.includes('%PDF-'), png: (b) => b.subarray(0, 4).toString('hex') === '89504e47', jpg: (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff', webp: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP', docx: (b) => b.subarray(0, 4).toString('hex') === '504b0304', txt: (b) => !b.includes(0) && b.subarray(0, 2).toString() !== 'MZ' };
const confere = (ext: string, b: Buffer) => INICIO[{ jpeg: 'jpg', xlsx: 'docx', csv: 'txt' }[ext] ?? ext]!(b);
const MAXIMO = 20 * 1024 * 1024;
export const POST = rota<{ org: string }>(async ({ q, params: { org }, req }) => {
  if (Number(req.headers.get('content-length') ?? Infinity) > MAXIMO + 10_000) throw new Erro(413, 'O arquivo passa de 20 MB.');
  const f = await req.formData(); const a = f.get('arquivo'); if (!(a instanceof File) || !a.size) throw new Erro(400, 'Escolha um arquivo.');
  const ext = a.name.split('.').pop()?.toLowerCase() ?? ''; const mime = Object.hasOwn(TIPOS, ext) ? TIPOS[ext] : undefined; if (!mime) throw new Erro(400, 'Tipo não aceito. Use PDF, imagem, Word, Excel, CSV ou texto.');
  if (a.size > MAXIMO) throw new Erro(413, 'O arquivo passa de 20 MB.');
  if (!confere(ext, Buffer.from(await a.slice(0, 1024).arrayBuffer()))) throw new Erro(400, 'O conteúdo do arquivo não corresponde ao tipo dele.');
  const caminho = `${org}/${crypto.randomUUID()}`;
  const [d] = await q<{ id: string }>(`insert into documents (organization_id,name,category,storage_path,mime,size_bytes,internal) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [org, a.name.slice(0, 200), String(f.get('categoria') || 'Geral').slice(0, 60), caminho, mime, a.size, f.get('interno') === 'sim']);
  const { error } = await (await supabase()).storage.from('documentos').upload(caminho, a, { contentType: mime });
  if (error) throw new Erro(502, 'Não foi possível guardar o arquivo. Tente de novo.'); // desfaz o registro
  return d;
});

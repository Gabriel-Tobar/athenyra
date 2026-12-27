import 'server-only';
import type { NextRequest } from 'next/server';
import { Erro } from './erros';
import { supabase } from './sessao';
const TIPOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
/** Primeiros bytes de cada formato: um programa renomeado para .pdf é recusado. */
const INICIO: Record<string, (b: Buffer) => boolean> = { pdf: (b) => b.includes('%PDF-'), png: (b) => b.subarray(0, 4).toString('hex') === '89504e47', jpg: (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff', webp: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP', docx: (b) => b.subarray(0, 4).toString('hex') === '504b0304', txt: (b) => !b.includes(0) && b.subarray(0, 2).toString() !== 'MZ' };
const confere = (ext: string, b: Buffer) => INICIO[{ jpeg: 'jpg', xlsx: 'docx', csv: 'txt' }[ext] ?? ext]!(b);
const MAXIMO = 20 * 1024 * 1024;
const pasta = async () => (await supabase()).storage.from('documentos');

/** Lê e confere o arquivo do formulário: tamanho, tipo e conteúdo. */
export async function receber(req: NextRequest) {
  if (Number(req.headers.get('content-length') ?? Infinity) > MAXIMO + 10_000) throw new Erro(413, 'O arquivo passa de 20 MB.');
  const form = await req.formData(); const arquivo = form.get('arquivo'); if (!(arquivo instanceof File) || !arquivo.size) throw new Erro(400, 'Escolha um arquivo.');
  const ext = arquivo.name.split('.').pop()?.toLowerCase() ?? ''; const mime = Object.hasOwn(TIPOS, ext) ? TIPOS[ext] : undefined; if (!mime) throw new Erro(400, 'Tipo não aceito. Use PDF, imagem, Word, Excel, CSV ou texto.');
  if (arquivo.size > MAXIMO) throw new Erro(413, 'O arquivo passa de 20 MB.');
  if (!confere(ext, Buffer.from(await arquivo.slice(0, 1024).arrayBuffer()))) throw new Erro(400, 'O conteúdo do arquivo não corresponde ao tipo dele.');
  return { form, arquivo, mime };
}
/** Chamar depois de criar o registro: se falhar, a transação desfaz o registro. */
export async function guardar(caminho: string, arquivo: File, mime: string) {
  const { error } = await (await pasta()).upload(caminho, arquivo, { contentType: mime });
  if (error) throw new Erro(502, 'Não foi possível guardar o arquivo. Tente de novo.');
}
export async function baixar(d: Record<string, unknown>) {
  const { data } = await (await pasta()).download(String(d.storage_path)); if (!data) throw new Erro(404, 'Arquivo não encontrado.');
  const mime = String(d.mime); const ext = Object.keys(TIPOS).find((k) => TIPOS[k] === mime) ?? ''; const nome = String(d.name); const completo = ext && !new RegExp(`\\.(${ext}|jpeg)$`, 'i').test(nome) ? `${nome}.${ext}` : nome;
  return new Response(data, { headers: { 'content-type': mime, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(completo)}`, 'cache-control': 'no-store' } });
}
export async function apagar(d: Record<string, unknown>) {
  const { error } = await (await pasta()).remove([String(d.storage_path)]); if (error) throw new Erro(502, 'Não foi possível excluir o arquivo.');
}

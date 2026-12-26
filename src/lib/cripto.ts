import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from './env';
const chave = () => Buffer.from(env().CHAVE_CRIPTOGRAFIA, 'base64');
/** AES-256-GCM. O contexto (id da integração) impede trocar um segredo de lugar. */
export function cifrar(texto: string, contexto: string) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', chave(), iv).setAAD(Buffer.from(contexto));
  const corpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), corpo.toString('base64')].join('.');
}
export function decifrar(cifrado: string, contexto: string) {
  const [v, iv, tag, corpo] = cifrado.split('.');
  if (v !== 'v1' || !iv || !tag || corpo === undefined) throw new Error('Segredo em formato desconhecido');
  const d = createDecipheriv('aes-256-gcm', chave(), Buffer.from(iv, 'base64')).setAAD(Buffer.from(contexto)).setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(corpo, 'base64')), d.final()]).toString('utf8');
}
export const hash = (v: string) => createHash('sha256').update(v).digest('hex');
export const novoToken = () => randomBytes(32).toString('base64url');
export function assinaturaValida(segredo: string, momento: string, corpo: string, recebida: string) {
  if (!/^\d{10}$/.test(momento) || Math.abs(Date.now() / 1000 - Number(momento)) > 300) return false;
  const certa = createHmac('sha256', segredo).update(`${momento}.${corpo}`).digest(); const r = Buffer.from(recebida, 'hex');
  return r.length === certa.length && timingSafeEqual(r, certa);
}

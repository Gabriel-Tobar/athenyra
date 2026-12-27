import 'server-only';
import type { NextRequest } from 'next/server';
import type { z } from 'zod';
import { validar } from '@/modules/servico';
import { assinaturaValida } from './cripto';
import { env } from './env';
import { Erro } from './erros';
import { ip, limitar } from './rota';
/** Assinatura: HMAC-SHA256 de "momento.corpo", nos cabeçalhos x-athenyra-momento e x-athenyra-assinatura. */
export async function lerWebhook<T>(req: NextRequest, formato: z.ZodType<T>): Promise<T> {
  const segredo = env().N8N_WEBHOOK_SECRET; if (!segredo) throw new Erro(404, 'Não encontrado.');
  await limitar(`n8n:${ip(req)}`, 1200, 60); const corpo = await req.text(); if (corpo.length > 50_000) throw new Erro(413, 'Conteúdo grande demais.');
  if (!assinaturaValida(segredo, req.headers.get('x-athenyra-momento') ?? '', corpo, req.headers.get('x-athenyra-assinatura') ?? '')) throw new Erro(401, 'Assinatura inválida.');
  let json: unknown; try { json = JSON.parse(corpo); } catch { throw new Erro(400, 'Conteúdo inválido.'); }
  return validar(formato, json);
}

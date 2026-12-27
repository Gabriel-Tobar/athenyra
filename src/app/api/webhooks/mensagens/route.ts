import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { sistema } from '@/lib/db';
import { responder } from '@/lib/rota';
import { lerWebhook } from '@/lib/webhook';
const formato = z.strictObject({ evento: z.string().min(8).max(200), automacao: z.guid(), telefone: z.string().trim().min(8).max(30), nome: z.string().trim().max(160).optional(), autor: z.enum(['contato', 'ia']), texto: z.string().trim().min(1).max(5000), etapa: z.string().trim().min(1).max(80).optional() });
/** Cada mensagem do WhatsApp, do contato ou da IA. Cria o interessado, guarda a conversa e move a etapa do funil. */
export async function POST(req: NextRequest) {
  try {
    const d = await lerWebhook(req, formato);
    const [r] = await sistema<{ r: object }>('select private.ingest_message($1,$2,$3,$4,$5,$6,$7) r', [d.evento, d.automacao, d.telefone, d.nome ?? null, d.autor === 'ia' ? 'ai' : 'contact', d.texto, d.etapa ?? null]);
    return NextResponse.json(r!.r);
  } catch (e) { return responder(e); }
}

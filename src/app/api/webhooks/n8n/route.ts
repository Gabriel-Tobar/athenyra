import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { sistema } from '@/lib/db';
import { responder } from '@/lib/rota';
import { lerWebhook } from '@/lib/webhook';
const formato = z.strictObject({ evento: z.string().min(8).max(200), automacao: z.guid(), sucesso: z.boolean(), inicio: z.iso.datetime({ offset: true }), fim: z.iso.datetime({ offset: true }).optional(), clientes: z.int().min(0).max(1e6).default(0), resultado: z.string().max(500).optional(), erro: z.string().max(300).optional(), detalhe: z.string().max(10_000).optional() });
export async function POST(req: NextRequest) {
  try {
    const d = await lerWebhook(req, formato);
    const [r] = await sistema<{ novo: boolean }>('select private.ingest_run($1,$2,$3,$4,$5,$6,$7,$8,$9) novo', [d.evento, d.automacao, d.sucesso, d.inicio, d.fim ?? null, d.clientes, d.resultado ?? null, d.erro ?? null, d.detalhe ?? null]);
    return NextResponse.json(r);
  } catch (e) { return responder(e); }
}

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { assinaturaValida } from '@/lib/cripto';
import { sistema } from '@/lib/db';
import { env } from '@/lib/env';
import { Erro } from '@/lib/erros';
import { ip, limitar, responder } from '@/lib/rota';
import { validar } from '@/modules/servico';
const formato = z.strictObject({ evento: z.string().min(8).max(200), automacao: z.guid(), sucesso: z.boolean(), inicio: z.iso.datetime({ offset: true }), fim: z.iso.datetime({ offset: true }).optional(), clientes: z.int().min(0).max(1e6).default(0), resultado: z.string().max(500).optional(), erro: z.string().max(300).optional(), detalhe: z.string().max(10_000).optional() });
/** Assinatura: HMAC-SHA256 de "momento.corpo", nos cabeçalhos x-athenyra-momento e x-athenyra-assinatura. */
export async function POST(req: NextRequest) {
  try {
    const segredo = env().N8N_WEBHOOK_SECRET; if (!segredo) throw new Erro(404, 'Não encontrado.');
    await limitar(`n8n:${ip(req)}`, 1200, 60); const corpo = await req.text(); if (corpo.length > 50_000) throw new Erro(413, 'Conteúdo grande demais.');
    if (!assinaturaValida(segredo, req.headers.get('x-athenyra-momento') ?? '', corpo, req.headers.get('x-athenyra-assinatura') ?? '')) throw new Erro(401, 'Assinatura inválida.');
    let json: unknown; try { json = JSON.parse(corpo); } catch { throw new Erro(400, 'Conteúdo inválido.'); }
    const d = validar(formato, json);
    const [r] = await sistema<{ novo: boolean }>('select private.ingest_run($1,$2,$3,$4,$5,$6,$7,$8,$9) novo', [d.evento, d.automacao, d.sucesso, d.inicio, d.fim ?? null, d.clientes, d.resultado ?? null, d.erro ?? null, d.detalhe ?? null]);
    return NextResponse.json(r);
  } catch (e) { return responder(e); }
}

import { NextResponse, type NextRequest } from 'next/server';
import { urlAutorizacao, googleDisponivel } from '@/lib/google-calendar';
import { exigir } from '@/lib/sessao';
import { mesmaOrigem, responder } from '@/lib/rota';
import { env } from '@/lib/env';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';

/** Inicia o OAuth com o Google. O front redireciona para cá com ?org=uuid. */
export async function GET(req: NextRequest) {
  try {
    mesmaOrigem(req);
    if (!googleDisponivel()) return NextResponse.json({ erro: 'O Google Calendar não está configurado.' }, { status: 503 });
    const s = await exigir();
    const org = new URL(req.url).searchParams.get('org');
    if (!org || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(org)) return NextResponse.json({ erro: 'Organização inválida.' }, { status: 400 });

    // State codifica org + nonce para CSRF. O nonce fica no cookie.
    const nonce = randomBytes(16).toString('hex');
    const state = Buffer.from(JSON.stringify({ org, nonce })).toString('base64url');
    const pote = await cookies();
    pote.set('gcal_nonce', nonce, { httpOnly: true, sameSite: 'lax', secure: env().APP_URL.startsWith('https'), path: '/', maxAge: 600 });

    return NextResponse.redirect(urlAutorizacao(state));
  } catch (e) { return responder(e); }
}

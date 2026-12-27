import { NextResponse, type NextRequest } from 'next/server';
import { trocarCodigo, emailDoGoogle } from '@/lib/google-calendar';
import { cifrar } from '@/lib/cripto';
import { comoPessoa } from '@/lib/db';
import { env } from '@/lib/env';
import { exigir } from '@/lib/sessao';
import { cookies } from 'next/headers';

/** Callback do OAuth do Google. Guarda os tokens cifrados e redireciona para a agenda. */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code'); const stateB64 = url.searchParams.get('state'); const error = url.searchParams.get('error');
    if (error) return NextResponse.redirect(`${env().APP_URL}/?gcal=cancelado`);
    if (!code || !stateB64) return NextResponse.redirect(`${env().APP_URL}/?gcal=erro`);

    // Validar state e nonce contra CSRF.
    let state: { org: string; nonce: string };
    try { state = JSON.parse(Buffer.from(stateB64, 'base64url').toString()); } catch { return NextResponse.redirect(`${env().APP_URL}/?gcal=erro`); }
    const pote = await cookies(); const nonce = pote.get('gcal_nonce')?.value;
    pote.delete('gcal_nonce');
    if (!nonce || nonce !== state.nonce) return NextResponse.redirect(`${env().APP_URL}/?gcal=erro`);

    const s = await exigir();
    const tokens = await trocarCodigo(code);
    const googleEmail = await emailDoGoogle(tokens.access_token);
    const expira = new Date(Date.now() + tokens.expires_in * 1000);

    // Inserir ou atualizar a conexão — cifra os tokens antes de gravar.
    await comoPessoa(s.claims, async (q) => {
      const [existe] = await q<{ id: string }>('select id from google_calendar_connections where organization_id=$1 and user_id=$2', [state.org, s.acesso.id]);
      const connId = existe?.id ?? crypto.randomUUID();
      const ctx = `gcal:${connId}`;
      const accessCifrado = cifrar(tokens.access_token, ctx);
      const refreshCifrado = cifrar(tokens.refresh_token, ctx);
      if (existe) {
        await q('update google_calendar_connections set access_token=$2, refresh_token=$3, token_expires_at=$4, google_email=$5, updated_at=now() where id=$1',
          [connId, accessCifrado, refreshCifrado, expira.toISOString(), googleEmail]);
      } else {
        await q(`insert into google_calendar_connections (id, organization_id, user_id, access_token, refresh_token, token_expires_at, google_email)
          values ($1, $2, $3, $4, $5, $6, $7)`, [connId, state.org, s.acesso.id, accessCifrado, refreshCifrado, expira.toISOString(), googleEmail]);
      }
    });

    // Qual caminho usar: se é equipe interna ou cliente.
    const isAdmin = !!s.acesso.equipe && s.acesso.interna;
    const path = isAdmin ? `/admin/clientes/${state.org}/agenda` : `/app/${state.org}/agenda`;
    return NextResponse.redirect(`${env().APP_URL}${path}?gcal=conectado`);
  } catch (e) {
    console.error('Google OAuth callback error:', e);
    return NextResponse.redirect(`${env().APP_URL}/?gcal=erro`);
  }
}

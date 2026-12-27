import { NextResponse, type NextRequest } from 'next/server';
import { trocarCodigo, emailDoGoogle, SemPermissao } from '@/lib/google-calendar';
import { cifrar } from '@/lib/cripto';
import { comoPessoa } from '@/lib/db';
import { env } from '@/lib/env';
import { exigir } from '@/lib/sessao';
import { cookies } from 'next/headers';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Volta do Google. Guarda os tokens cifrados e leva a pessoa para a agenda de onde saiu, também quando algo falha. */
export async function GET(req: NextRequest) {
  const p = new URL(req.url).searchParams; let agenda = '/';
  const ir = (r: string) => NextResponse.redirect(`${env().APP_URL}${agenda}?gcal=${r}`);
  try {
    const pote = await cookies(); const nonce = pote.get('gcal_nonce')?.value; pote.delete('gcal_nonce');
    let state: { org?: unknown; nonce?: unknown } = {}; try { state = JSON.parse(Buffer.from(p.get('state') ?? '', 'base64url').toString()); } catch { /* recusado logo abaixo */ }
    const org = String(state?.org ?? ''); if (!nonce || nonce !== state?.nonce || !UUID.test(org)) return ir('erro');
    const s = await exigir();
    agenda = !(s.acesso.equipe && s.acesso.interna) ? `/app/${org}/agenda` : org === s.acesso.interna ? '/admin/agenda' : `/admin/clientes/${org}/agenda`;
    const code = p.get('code'); if (p.get('error') || !code) return ir('cancelado');

    const tokens = await trocarCodigo(code); const email = await emailDoGoogle(tokens.access_token); const expira = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
    await comoPessoa(s.claims, async (q) => {
      const [existe] = await q<{ id: string }>('select id from google_calendar_connections where organization_id=$1 and user_id=$2', [org, s.acesso.id]);
      const id = existe?.id ?? crypto.randomUUID(); const acesso = cifrar(tokens.access_token, `gcal:${id}`), renova = cifrar(tokens.refresh_token, `gcal:${id}`);
      if (existe) await q('update google_calendar_connections set access_token=$2, refresh_token=$3, token_expires_at=$4, google_email=$5, updated_at=now() where id=$1', [id, acesso, renova, expira, email]);
      else await q('insert into google_calendar_connections (id, organization_id, user_id, access_token, refresh_token, token_expires_at, google_email) values ($1,$2,$3,$4,$5,$6,$7)', [id, org, s.acesso.id, acesso, renova, expira, email]);
    });
    return ir('conectado');
  } catch (e) {
    if (e instanceof SemPermissao) return ir('permissao');
    console.error('[google] conexão:', e instanceof Error ? e.message : 'desconhecido');
    return ir('erro');
  }
}

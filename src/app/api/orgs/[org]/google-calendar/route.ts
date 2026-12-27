import { rota } from '@/lib/rota';
import { googleDisponivel, buscarEventos, tokenValido, revogarAcesso } from '@/lib/google-calendar';
import { Erro } from '@/lib/erros';

type P = { org: string };
type Conn = { id: string; access_token: string; refresh_token: string; token_expires_at: string; calendar_id: string; sync_token: string | null; google_email: string; last_synced_at: string | null };

/** GET: status da conexão e eventos do Google no período. */
export const GET = rota<P>(async ({ q, params, url, acesso }) => {
  if (!googleDisponivel()) return { conectado: false, disponivel: false };
  const [conn] = await q<Conn>('select * from google_calendar_connections where organization_id=$1 and user_id=$2', [params.org, acesso.id]);
  if (!conn) return { conectado: false, disponivel: true };

  const de = url.searchParams.get('de'); const ate = url.searchParams.get('ate');
  if (!de || !ate) return { conectado: true, disponivel: true, google_email: conn.google_email, last_synced_at: conn.last_synced_at };

  try {
    const token = await tokenValido(q, conn);
    const eventos = await buscarEventos(token, conn.calendar_id, de, ate);
    await q('update google_calendar_connections set last_synced_at=now() where id=$1', [conn.id]);
    return { conectado: true, disponivel: true, google_email: conn.google_email, eventos };
  } catch (e) {
    if ((e as Erro).status === 502) return { conectado: true, disponivel: true, google_email: conn.google_email, eventos: [], erro: (e as Erro).message };
    throw e;
  }
});

/** DELETE: desconecta o Google Calendar. */
export const DELETE = rota<P>(async ({ q, params, acesso }) => {
  const [conn] = await q<{ id: string; refresh_token: string; google_email: string }>('select id, refresh_token, google_email from google_calendar_connections where organization_id=$1 and user_id=$2', [params.org, acesso.id]);
  if (!conn) throw new Erro(404, 'Nenhuma conexão encontrada.');
  await q('delete from google_calendar_connections where id=$1', [conn.id]);
  // Revogar vale para a conta Google inteira: só quando nenhuma outra empresa a usa.
  const outras = await q('select 1 from google_calendar_connections where user_id=$1 and google_email=$2', [acesso.id, conn.google_email]);
  if (!outras.length) await revogarAcesso(conn.refresh_token, `gcal:${conn.id}`);
  return { ok: true };
});

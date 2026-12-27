import { rota } from '@/lib/rota';
import { googleDisponivel, buscarEventos, tokenValido, criarEventoGoogle, atualizarEventoGoogle, revogarAcesso } from '@/lib/google-calendar';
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

/** POST: envia um evento do sistema para o Google Calendar. */
export const POST = rota<P>(async ({ q, params, req, acesso }) => {
  if (!googleDisponivel()) throw new Erro(503, 'O Google Calendar não está configurado.');
  const [conn] = await q<Conn>('select * from google_calendar_connections where organization_id=$1 and user_id=$2', [params.org, acesso.id]);
  if (!conn) throw new Erro(404, 'Conecte o Google Calendar primeiro.');

  const body = await req.json() as { action: string; event_id?: string; title?: string; starts_at?: string; ends_at?: string; status?: string; google_event_id?: string };
  const token = await tokenValido(q, conn);

  if (body.action === 'criar' && body.title && body.starts_at && body.ends_at) {
    const gid = await criarEventoGoogle(token, conn.calendar_id, { title: body.title, starts_at: body.starts_at, ends_at: body.ends_at });
    // Guarda o google_event_id na consulta/horário do sistema.
    if (body.event_id) await q('update appointments set google_event_id=$2 where id=$1', [body.event_id, gid]);
    return { google_event_id: gid };
  }

  if (body.action === 'atualizar' && body.google_event_id && body.title && body.starts_at && body.ends_at) {
    await atualizarEventoGoogle(token, conn.calendar_id, body.google_event_id, { title: body.title, starts_at: body.starts_at, ends_at: body.ends_at, status: body.status });
    return { ok: true };
  }

  throw new Erro(400, 'Ação inválida.');
});

/** DELETE: desconecta o Google Calendar. */
export const DELETE = rota<P>(async ({ q, params, acesso }) => {
  const [conn] = await q<{ id: string; refresh_token: string }>('select id, refresh_token from google_calendar_connections where organization_id=$1 and user_id=$2', [params.org, acesso.id]);
  if (!conn) throw new Erro(404, 'Nenhuma conexão encontrada.');
  await revogarAcesso(conn.refresh_token, `gcal:${conn.id}`);
  await q('delete from google_calendar_connections where id=$1', [conn.id]);
  return { ok: true };
});

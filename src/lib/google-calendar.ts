import 'server-only';
import { cifrar, decifrar } from './cripto';
import { env } from './env';
import type { Consulta } from './db';
import { Erro } from './erros';

// ---------- Configuração ----------

const SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';

function googleEnv() {
  const id = env().GOOGLE_CLIENT_ID; const secret = env().GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new Erro(503, 'O Google Calendar não está configurado neste servidor.');
  return { id, secret };
}

export function googleDisponivel() { return !!(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET); }

// ---------- OAuth 2.0 ----------

export function urlAutorizacao(state: string) {
  const { id } = googleEnv();
  const params = new URLSearchParams({
    client_id: id, redirect_uri: `${env().APP_URL}/api/auth/google/callback`, response_type: 'code',
    scope: SCOPES, access_type: 'offline', prompt: 'consent', state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function trocarCodigo(code: string): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  const { id, secret } = googleEnv();
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, code, grant_type: 'authorization_code', redirect_uri: `${env().APP_URL}/api/auth/google/callback` }),
  });
  const d = await r.json() as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !d.access_token || !d.refresh_token) throw new Erro(502, d.error_description || 'Não foi possível obter o acesso ao Google.');
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in ?? 3600 };
}

async function renovarToken(refreshCifrado: string, contexto: string): Promise<{ access_token: string; expires_in: number }> {
  const { id, secret } = googleEnv();
  const refreshToken = decifrar(refreshCifrado, contexto);
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  const d = await r.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !d.access_token) throw new Erro(502, 'Não foi possível renovar o acesso ao Google. Reconecte o calendário.');
  return { access_token: d.access_token, expires_in: d.expires_in ?? 3600 };
}

export async function emailDoGoogle(accessToken: string): Promise<string> {
  const r = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { authorization: `Bearer ${accessToken}` } });
  const d = await r.json() as { email?: string };
  return d.email ?? '';
}

// ---------- Token válido ----------

type Conexao = { id: string; access_token: string; refresh_token: string; token_expires_at: string; calendar_id: string; sync_token: string | null };

/** Devolve o access_token decifrado e, se precisou renovar, já guarda o novo. */
export async function tokenValido(q: Consulta, conn: Conexao): Promise<string> {
  const ctx = `gcal:${conn.id}`;
  const expira = new Date(conn.token_expires_at);
  if (expira.getTime() - Date.now() > 60_000) return decifrar(conn.access_token, ctx);
  // Token vencido: renova.
  const novo = await renovarToken(conn.refresh_token, ctx);
  const novoExpira = new Date(Date.now() + novo.expires_in * 1000);
  await q('update google_calendar_connections set access_token=$2, token_expires_at=$3, updated_at=now() where id=$1', [conn.id, cifrar(novo.access_token, ctx), novoExpira.toISOString()]);
  return novo.access_token;
}

// ---------- Calendar API ----------

type EventoGoogle = {
  id: string; summary?: string; description?: string; status?: string;
  start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
  attendees?: { email?: string; responseStatus?: string }[];
  htmlLink?: string; updated?: string;
};

export type EventoConvertido = {
  google_event_id: string; title: string; starts_at: string; ends_at: string;
  status: 'scheduled' | 'cancelled'; google_link: string;
};

function converterEvento(e: EventoGoogle): EventoConvertido | null {
  const ini = e.start?.dateTime ?? e.start?.date; const fim = e.end?.dateTime ?? e.end?.date;
  if (!ini || !fim) return null;
  return {
    google_event_id: e.id, title: e.summary ?? '(sem título)',
    starts_at: new Date(ini).toISOString(), ends_at: new Date(fim).toISOString(),
    status: e.status === 'cancelled' ? 'cancelled' : 'scheduled', google_link: e.htmlLink ?? '',
  };
}

/** Busca os eventos do período no Google Calendar. */
export async function buscarEventos(accessToken: string, calendarId: string, de: string, ate: string): Promise<EventoConvertido[]> {
  const params = new URLSearchParams({
    timeMin: de, timeMax: ate, singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
  });
  const r = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?${params}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!r.ok) { const d = await r.json().catch(() => null); throw new Erro(502, (d as { error?: { message?: string } })?.error?.message ?? 'Erro ao consultar o Google Calendar.'); }
  const d = await r.json() as { items?: EventoGoogle[] };
  return (d.items ?? []).map(converterEvento).filter((e): e is EventoConvertido => e !== null);
}

/** Cria um evento no Google Calendar e devolve o id. */
export async function criarEventoGoogle(accessToken: string, calendarId: string, ev: { title: string; starts_at: string; ends_at: string; description?: string }): Promise<string> {
  const body = {
    summary: ev.title, description: ev.description ?? '',
    start: { dateTime: ev.starts_at, timeZone: 'America/Sao_Paulo' },
    end: { dateTime: ev.ends_at, timeZone: 'America/Sao_Paulo' },
  };
  const r = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { const d = await r.json().catch(() => null); throw new Erro(502, (d as { error?: { message?: string } })?.error?.message ?? 'Erro ao criar evento no Google Calendar.'); }
  const d = await r.json() as { id: string };
  return d.id;
}

/** Atualiza um evento existente no Google Calendar. */
export async function atualizarEventoGoogle(accessToken: string, calendarId: string, eventId: string, ev: { title: string; starts_at: string; ends_at: string; status?: string }): Promise<void> {
  const body = {
    summary: ev.title,
    start: { dateTime: ev.starts_at, timeZone: 'America/Sao_Paulo' },
    end: { dateTime: ev.ends_at, timeZone: 'America/Sao_Paulo' },
    ...(ev.status === 'cancelled' ? { status: 'cancelled' } : {}),
  };
  const r = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { const d = await r.json().catch(() => null); throw new Erro(502, (d as { error?: { message?: string } })?.error?.message ?? 'Erro ao atualizar evento no Google Calendar.'); }
}

/** Exclui um evento do Google Calendar. */
export async function excluirEventoGoogle(accessToken: string, calendarId: string, eventId: string): Promise<void> {
  const r = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE', headers: { authorization: `Bearer ${accessToken}` },
  });
  if (r.status !== 204 && r.status !== 410 && !r.ok) throw new Erro(502, 'Erro ao excluir evento no Google Calendar.');
}

/** Revoga o acesso do Google (best-effort, não impede a desconexão se falhar). */
export async function revogarAcesso(refreshCifrado: string, contexto: string): Promise<void> {
  try { const token = decifrar(refreshCifrado, contexto); await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }); } catch { /* best-effort */ }
}

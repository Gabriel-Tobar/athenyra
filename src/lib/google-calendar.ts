import 'server-only';
import { cifrar, decifrar } from './cripto';
import { env } from './env';
import { comoPessoa, type Claims, type Consulta } from './db';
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

/** A pessoa pode desmarcar a agenda na tela do Google e continuar mesmo assim. */
export class SemPermissao extends Error {}

export async function trocarCodigo(code: string): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  const { id, secret } = googleEnv();
  const r = await fetch(TOKEN_URL, {
    method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, code, grant_type: 'authorization_code', redirect_uri: `${env().APP_URL}/api/auth/google/callback` }),
  });
  const d = await r.json() as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error_description?: string };
  if (!r.ok || !d.access_token || !d.refresh_token) throw new Erro(502, d.error_description || 'Não foi possível obter o acesso ao Google.');
  if (!d.scope?.includes('calendar.events')) throw new SemPermissao();
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in ?? 3600 };
}

async function renovarToken(refreshCifrado: string, contexto: string): Promise<{ access_token: string; expires_in: number }> {
  const { id, secret } = googleEnv();
  const refreshToken = decifrar(refreshCifrado, contexto);
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'refresh_token', refresh_token: refreshToken }), signal: AbortSignal.timeout(10_000),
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

type EventoGoogle = { id: string; summary?: string; status?: string; htmlLink?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; extendedProperties?: { private?: Record<string, string> } };
/** `dia_todo`: o Google manda só a data, sem fuso; quem converte é a tela, no fuso da pessoa. */
export type EventoConvertido = { id: string; title: string; starts_at: string; ends_at: string; dia_todo: boolean; google_link: string };

async function chamar(token: string, caminho: string, metodo = 'GET', corpo?: unknown) {
  return fetch(CALENDAR_API + caminho, { method: metodo, signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${token}`, ...(corpo ? { 'content-type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
}
async function falha(r: Response): Promise<Erro> {
  const d = await r.json().catch(() => null) as { error?: { message?: string; errors?: { reason?: string }[] } } | null; const motivo = d?.error?.errors?.[0]?.reason;
  console.error('[google]', r.status, motivo ?? '', d?.error?.message ?? '');
  if (motivo === 'accessNotConfigured') return new Erro(502, 'Ative a Google Calendar API no projeto do Google Cloud.');
  if (r.status === 401 || r.status === 403) return new Erro(502, 'O Google não liberou a agenda. Desconecte e conecte de novo, marcando a permissão da agenda.');
  return new Erro(502, 'O Google Calendar não respondeu. Tente de novo em instantes.');
}
/** Eventos do período. Os que nasceram no sistema ficam de fora, porque a agenda já os mostra. */
export async function buscarEventos(token: string, calendario: string, de: string, ate: string): Promise<EventoConvertido[]> {
  const p = new URLSearchParams({ timeMin: de, timeMax: ate, singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
  const r = await chamar(token, `/calendars/${encodeURIComponent(calendario)}/events?${p}`); if (!r.ok) throw await falha(r);
  return ((await r.json() as { items?: EventoGoogle[] }).items ?? []).flatMap((e) => {
    const ini = e.start?.dateTime ?? e.start?.date, fim = e.end?.dateTime ?? e.end?.date; if (!ini || !fim || e.status === 'cancelled' || e.extendedProperties?.private?.athenyra) return [];
    return [{ id: e.id, title: e.summary ?? '', starts_at: ini, ends_at: fim, dia_todo: !e.start?.dateTime, google_link: e.htmlLink ?? '' }];
  });
}
type Horario = { title: string; starts_at: Date; ends_at: Date; status: string; meu: boolean };
/** Leva um horário do sistema para o Google de quem acabou de mexer nele. O id do evento é o do próprio horário, então repetir não duplica.
    Vai só o título e o horário: nome de paciente e observações não saem do sistema. */
export async function espelhar(claims: Claims, org: string, id: string) {
  if (!googleDisponivel()) return;
  const { h, destinos } = await comoPessoa(claims, async (q) => {
    const conexoes = await q<Conexao>(`select c.* from google_calendar_connections c join organizations o on o.id=c.organization_id where c.user_id=$2 and (o.id=$1 or o.kind='internal')`, [org, claims.sub]);
    const [h] = conexoes.length ? await q<Horario>('select title,starts_at,ends_at,status,(assigned_to is not distinct from $3 or created_by=$3) meu from appointments where organization_id=$1 and id=$2', [org, id, claims.sub]) : [];
    const destinos: { token: string; calendario: string }[] = []; for (const c of conexoes) destinos.push({ token: await tokenValido(q, c), calendario: c.calendar_id }); return { h, destinos };
  });
  const evento = id.replaceAll('-', '');
  for (const { token, calendario } of destinos) {
    const base = `/calendars/${encodeURIComponent(calendario)}/events`;
    if (!h || h.status === 'cancelled') { const r = await chamar(token, `${base}/${evento}`, 'DELETE'); if (!r.ok && ![404, 410].includes(r.status)) throw await falha(r); continue; }
    const corpo = { summary: h.title, status: 'confirmed', start: { dateTime: h.starts_at.toISOString() }, end: { dateTime: h.ends_at.toISOString() }, extendedProperties: { private: { athenyra: '1' } } };
    let r = await chamar(token, `${base}/${evento}`, 'PATCH', corpo);
    if (r.status === 404) { if (!h.meu) continue; r = await chamar(token, base, 'POST', { id: evento, ...corpo }); }
    if (!r.ok) throw await falha(r);
  }
}

/** Revoga o acesso do Google (best-effort, não impede a desconexão se falhar). */
export async function revogarAcesso(refreshCifrado: string, contexto: string): Promise<void> {
  try { const token = decifrar(refreshCifrado, contexto); await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }); } catch { /* best-effort */ }
}

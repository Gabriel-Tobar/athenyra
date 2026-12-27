-- Athenyra: conexão com o Google Calendar por pessoa e organização.
-- Cada login pode conectar o próprio Google Calendar. Os tokens ficam cifrados.

create table public.google_calendar_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Tokens cifrados pela aplicação (AES-256-GCM); o banco nunca os lê em texto claro.
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz not null,
  -- O e-mail do Google para mostrar na tela, sem expor tokens.
  google_email text not null,
  -- ID do calendário sincronizado (geralmente 'primary').
  calendar_id text not null default 'primary',
  -- Canal de webhook para receber mudanças em tempo real (opcional, fase futura).
  channel_id text unique,
  channel_expiration timestamptz,
  -- Última sincronização e token de incremento do Google.
  sync_token text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- RLS: só a própria pessoa lê e altera a própria conexão.
alter table public.google_calendar_connections enable row level security;
create policy gcal_own_select on public.google_calendar_connections for select to authenticated using (user_id = auth.uid());
create policy gcal_own_insert on public.google_calendar_connections for insert to authenticated with check (user_id = auth.uid() and organization_id = any((select private.orgs('agenda.view','all'))::uuid[]));
create policy gcal_own_update on public.google_calendar_connections for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy gcal_own_delete on public.google_calendar_connections for delete to authenticated using (user_id = auth.uid());

-- Visitante e papel anon não acessam; authenticated opera sob RLS.
revoke all on public.google_calendar_connections from public, anon;
grant select, insert, update, delete on public.google_calendar_connections to authenticated;

-- Auditoria leve: só conexão e desconexão, sem tokens.
create function private.audit_gcal() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (organization_id, user_id, action, details)
    values (new.organization_id, new.user_id, 'google_calendar.connect', jsonb_build_object('google_email', new.google_email));
  elsif tg_op = 'DELETE' then
    insert into public.audit_logs (organization_id, user_id, action, details)
    values (old.organization_id, old.user_id, 'google_calendar.disconnect', jsonb_build_object('google_email', old.google_email));
  end if;
  return coalesce(new, old);
end $$;
create trigger z_gcal_audit after insert or delete on public.google_calendar_connections for each row execute function private.audit_gcal();
revoke execute on function private.audit_gcal() from public, anon, authenticated;

-- Coluna para vincular horários do sistema com eventos do Google Calendar.
alter table public.appointments add column if not exists google_event_id text;

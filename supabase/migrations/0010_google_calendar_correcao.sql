-- Athenyra: corrige a conexão com o Google Calendar criada na 0009.
-- Faltava liberar a tabela para quem está logado, e a auditoria usava colunas que não existem.

grant select, insert, update, delete on public.google_calendar_connections to authenticated;

-- Só conectar e desconectar entram na auditoria: renovar o token a cada hora não é ação de ninguém.
drop trigger z_gcal_audit on public.google_calendar_connections;
drop function private.audit_gcal();
create trigger z_auditoria after insert or delete on public.google_calendar_connections for each row execute function private.audit();

-- A conexão é pessoal: quem vê só a própria agenda também conecta, e quem perde o acesso à empresa deixa de usá-la.
drop policy gcal_own_select on public.google_calendar_connections;
drop policy gcal_own_insert on public.google_calendar_connections;
drop policy gcal_own_update on public.google_calendar_connections;
drop policy gcal_own_delete on public.google_calendar_connections;
create policy propria on public.google_calendar_connections for all to authenticated
  using (user_id = (select auth.uid()) and (organization_id = any((select private.orgs('agenda.view','all'))::uuid[]) or organization_id = any((select private.orgs('agenda.view','own'))::uuid[])))
  with check (user_id = (select auth.uid()) and (organization_id = any((select private.orgs('agenda.view','all'))::uuid[]) or organization_id = any((select private.orgs('agenda.view','own'))::uuid[])));

-- O evento no Google usa o próprio id do horário, então o vínculo não precisa de coluna.
alter table public.appointments drop column google_event_id;

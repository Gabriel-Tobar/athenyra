-- Athenyra: reforço de segurança. Não muda o que cada cargo pode fazer.

-- 1) Nada é liberado por padrão. O Supabase concede acesso automático a toda tabela nova; aqui isso acaba.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- 2) Usuário da aplicação: consulta travada ou transação esquecida não segura o banco.
alter role athenyra_app set statement_timeout = '15s';
alter role athenyra_app set lock_timeout = '5s';
alter role athenyra_app set idle_in_transaction_session_timeout = '20s';

-- 3) Sessão conferida a cada requisição. O token vale 1 hora por si só; sem isto, sair ou trocar
--    a senha não derrubaria na hora quem tivesse uma cópia dele. Também impõe duração máxima:
--    12 horas para a equipe Athenyra e 30 dias para clientes.
create function private.session_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id','')::uuid and s.user_id = auth.uid()
      and s.created_at > now() - case when exists (select from public.staff_members where user_id = s.user_id) then interval '12 hours' else interval '30 days' end) $$;
revoke execute on function private.session_ok() from public, anon, authenticated;
grant execute on function private.session_ok() to authenticated;

-- 4) CPF cifrado pela aplicação antes de chegar aqui. A chave não fica no banco, e o banco recusa CPF legível.
alter table public.profile_documents drop constraint if exists profile_documents_cpf_check;
update public.profile_documents set cpf = null where cpf is not null and cpf not like 'v1.%';
alter table public.profile_documents add constraint cpf_cifrado check (cpf like 'v1.%.%.%' and length(cpf) < 300);

-- 5) Registros de acesso não ficam para sempre: 12 meses (a lei pede ao menos 6). Convites sem uso, 90 dias.
create or replace function private.log_security(p_user uuid, p_kind text, p_detail jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.security_events (user_id, kind, detail) values (p_user, p_kind, p_detail);
  if random() < 0.01 then perform private.retention(); end if;
end $$;
create function private.retention() returns void language sql security definer set search_path = '' as $$
  delete from public.security_events where created_at < now() - interval '12 months';
  delete from public.invitations where status <> 'accepted' and expires_at < now() - interval '90 days';
  delete from private.webhook_events where received_at < now() - interval '90 days';
$$;
revoke execute on function private.retention() from public, anon, authenticated;
create index on public.security_events (created_at);

-- 6) A página de monitoramento saiu do sistema, e a permissão dela também.
delete from public.permissions where key = 'monitoring.view';

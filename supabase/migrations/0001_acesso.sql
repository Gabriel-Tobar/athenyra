-- Athenyra: organizações, cargos, permissões, auditoria e a base do isolamento.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

-- Usuário de banco da aplicação. Sozinho não lê nenhuma tabela: em cada requisição ele
-- assume o papel "authenticated" com a identidade da pessoa, e o RLS decide o resto.
do $$ begin
  if not exists (select from pg_roles where rolname = 'athenyra_app') then
    create role athenyra_app login noinherit;
  end if;
end $$;
grant authenticated to athenyra_app;

create schema private;
grant usage on schema private to authenticated, athenyra_app;

-- ---------- Tabelas ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'company' check (kind in ('company','person','internal')),
  name text not null check (length(name) between 2 and 160),
  document text unique,
  email text, phone text,
  timezone text not null default 'America/Sao_Paulo',
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index uma_organizacao_interna on public.organizations (kind) where kind = 'internal';

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key,
  label text not null,
  internal_only boolean not null default false
);
create table public.role_permissions (
  role text not null check (role in ('owner','manager','collaborator','super_admin','platform_admin','specialist','support')),
  context text not null check (context in ('member','client','internal')),
  permission text not null references public.permissions(key) on delete cascade,
  scope text not null check (scope in ('all','own')),
  primary key (role, context, permission)
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','manager','collaborator')),
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index on public.organization_members (user_id);
create table public.member_permissions (
  organization_id uuid not null,
  user_id uuid not null,
  permission text not null references public.permissions(key) on delete cascade,
  scope text not null check (scope in ('all','own','none')),
  primary key (organization_id, user_id, permission),
  foreign key (organization_id, user_id) references public.organization_members on delete cascade
);

create table public.staff_members (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('super_admin','platform_admin','specialist','support')),
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now()
);
create table public.staff_permissions (
  user_id uuid not null references public.staff_members(user_id) on delete cascade,
  permission text not null references public.permissions(key) on delete cascade,
  scope text not null check (scope in ('all','own','none')),
  primary key (user_id, permission)
);
create table public.staff_organization_access (
  user_id uuid not null references public.staff_members(user_id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  primary key (user_id, organization_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null,
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  expires_at timestamptz not null default now() + interval '7 days',
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index um_convite_pendente on public.invitations (organization_id, email) where status = 'pending';

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  changes jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_logs (organization_id, created_at desc);
create table public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid,
  kind text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document text not null, version text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, document, version)
);
create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('export','delete')),
  status text not null default 'open' check (status in ('open','done','refused')),
  created_at timestamptz not null default now()
);
create table private.rate_limits (key text primary key, hits int not null, reset_at timestamptz not null);

-- ---------- Quem pode o quê ----------
create function private.mfa() returns boolean language sql stable set search_path = '' as
$$ select coalesce(auth.jwt()->>'aal','') = 'aal2' $$;

-- Quem ativou 2FA precisa usá-lo: senha sozinha não abre nada.
create function private.mfa_ok() returns boolean language sql stable security definer set search_path = '' as
$$ select private.mfa() or not exists (select from auth.mfa_factors where user_id = auth.uid() and status = 'verified') $$;

-- Organizações em que a pessoa logada tem a permissão, no alcance pedido ('all' ou 'own').
-- Clientes: vínculo ativo, organização ativa e nunca uma permissão interna.
-- Equipe interna: exige 2FA; especialista e atendente só entram nas organizações atribuídas.
create function private.orgs(p_perm text, p_scope text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.id), '{}') from (
    select m.organization_id as id
      from public.organization_members m
      join public.organizations o on o.id = m.organization_id and o.status = 'active'
      join public.permissions p on p.key = p_perm and not p.internal_only
      left join public.role_permissions r on r.role = m.role and r.context = 'member' and r.permission = p_perm
      left join public.member_permissions x on x.organization_id = m.organization_id and x.user_id = m.user_id and x.permission = p_perm
     where m.user_id = auth.uid() and m.status = 'active' and (select private.mfa_ok()) and coalesce(x.scope, r.scope) = p_scope
    union
    select o.id
      from public.staff_members s cross join public.organizations o
      left join public.role_permissions r on r.role = s.role and r.permission = p_perm
           and r.context = case when o.kind = 'internal' then 'internal' else 'client' end
      left join public.staff_permissions x on x.user_id = s.user_id and x.permission = p_perm and s.role <> 'super_admin'
     where s.user_id = auth.uid() and s.status = 'active' and private.mfa()
       and (s.role in ('super_admin','platform_admin') or o.kind = 'internal' or exists (
             select from public.staff_organization_access a where a.user_id = s.user_id and a.organization_id = o.id))
       and coalesce(x.scope, r.scope) = p_scope
  ) t $$;

create function private.can(p_org uuid, p_perm text) returns boolean
language sql stable security definer set search_path = '' as
$$ select p_org = any(private.orgs(p_perm,'all')) $$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select private.mfa() and exists (select from public.staff_members where user_id = auth.uid() and status = 'active') $$;

create function private.staff_can(p_perm text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_staff() and cardinality(private.orgs(p_perm,'all')) > 0 $$;

create function private.user_in_org(p_user uuid, p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.organization_members where user_id = p_user and organization_id = p_org and status = 'active')
      or exists (select from public.staff_members where user_id = p_user and status = 'active') $$;

create function private.visible_users() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select auth.uid()
  union select user_id from public.organization_members where organization_id = any(private.orgs('org.view','all'))
  union select user_id from public.staff_members where private.is_staff() $$;

-- ---------- Gatilhos comuns ----------
create function private.guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    if new.organization_id is distinct from old.organization_id then
      raise exception 'Um registro não pode mudar de organização' using errcode = '42501';
    end if;
    new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  end if;
  return new;
end $$;

-- Responsável vazio vira quem criou (quando só enxerga o próprio) e precisa ser da organização.
create function private.guard_owner() returns trigger language plpgsql security definer set search_path = '' as $$
declare col text := tg_argv[0]; v uuid := (to_jsonb(new)->>col)::uuid;
begin
  if v is null and tg_op = 'INSERT' and new.organization_id = any(private.orgs(tg_argv[1],'own')) then
    new := jsonb_populate_record(new, jsonb_build_object(col, auth.uid())); v := auth.uid();
  end if;
  if v is not null and (tg_op = 'INSERT' or v is distinct from (to_jsonb(old)->>col)::uuid)
     and not private.user_in_org(v, new.organization_id) then
    raise exception 'O responsável não faz parte desta organização' using errcode = '23514';
  end if;
  return new;
end $$;

-- Auditoria: valores antes/depois só em campos sem dado pessoal; dos demais, apenas o nome do campo.
create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
        n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
        r jsonb := case when tg_op = 'DELETE' then o else n end; d jsonb := '{}'; k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> 'updated_at' and n->k is distinct from o->k then
        d := d || jsonb_build_object(k, case when k in ('status','role','scope','permission','stage_id','owner_id','assigned_to','priority','amount_cents','due_date','starts_at','ends_at','plan_id','internal','handled_by')
          then jsonb_build_object('antes', o->k, 'depois', n->k) else 'true'::jsonb end);
      end if;
    end loop;
    if d = '{}' then return null; end if;
  end if;
  insert into public.audit_logs (organization_id, actor_id, action, entity, entity_id, changes)
  values (case when tg_table_name = 'organizations' then (r->>'id')::uuid else (r->>'organization_id')::uuid end,
          auth.uid(), lower(tg_op), tg_table_name, coalesce(r->>'id', r->>'user_id'), d);
  return null;
end $$;

-- Liga RLS, políticas e gatilhos de uma tabela de organização, sempre do mesmo jeito.
--   p_owner:  coluna do responsável; quem tem alcance 'own' só vê e altera os próprios.
--   p_parent: tabela pai; o registro filho só existe para quem enxerga o pai.
create function private.protect(p_table text, p_module text, p_owner text default null, p_parent text default null, p_parent_col text default null)
returns void language plpgsql set search_path = '' as $$
declare
  t text := format('public.%I', p_table);
  f_all text := 'organization_id = any((select private.orgs(%L,''all''))::uuid[])';
  f_own text := 'organization_id = any((select private.orgs(%L,''own''))::uuid[])';
  v text := format(f_all, p_module||'.view'); e text := format(f_all, p_module||'.edit'); d text := format(f_all, p_module||'.delete');
begin
  execute format('alter table %s enable row level security', t);
  execute format('revoke all on %s from anon, authenticated', t);
  execute format('grant select, insert, update, delete on %s to authenticated', t);
  if p_parent is not null then
    v := format('exists (select from public.%I pai where pai.organization_id = %I.organization_id and pai.id = %I.%I)', p_parent, p_table, p_table, p_parent_col);
    e := format('%s and (%s or %s)', v, e, format(f_own, p_module||'.edit'));
    d := format('%s and (%s or (created_by = (select auth.uid()) and %s))', v, d, format(f_own, p_module||'.edit'));
  elsif p_owner is not null then
    v := format('%s or (%I = (select auth.uid()) and %s)', v, p_owner, format(f_own, p_module||'.view'));
    e := format('%s or (%I = (select auth.uid()) and %s)', e, p_owner, format(f_own, p_module||'.edit'));
    execute format('create trigger b_responsavel before insert or update on %s for each row execute function private.guard_owner(%L,%L)', t, p_owner, p_module||'.edit');
  else
    v := format('%s or %s', v, format(f_own, p_module||'.view'));
  end if;
  execute format('create policy ver on %s for select to authenticated using (%s)', t, v);
  execute format('create policy criar on %s for insert to authenticated with check (%s)', t, e);
  execute format('create policy alterar on %s for update to authenticated using (%s) with check (%s)', t, e, e);
  execute format('create policy excluir on %s for delete to authenticated using (%s)', t, d);
  execute format('create trigger a_guarda before insert or update on %s for each row execute function private.guard()', t);
  execute format('create trigger z_auditoria after insert or update or delete on %s for each row execute function private.audit()', t);
end $$;

-- ---------- RLS das tabelas de acesso: leitura por política, escrita só pelas funções abaixo ----------
do $$ declare t text; begin
  foreach t in array array['organizations','profiles','permissions','role_permissions','organization_members','member_permissions','staff_members',
    'staff_permissions','staff_organization_access','invitations','audit_logs','security_events','consents','data_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    if t <> 'invitations' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
end $$;
grant select (id, organization_id, email, role, status, expires_at, invited_by, created_at) on public.invitations to authenticated;
grant update (name, email, phone, timezone) on public.organizations to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert (document, version) on public.consents to authenticated;
grant insert (kind) on public.data_requests to authenticated;

create policy ver on public.organizations for select to authenticated using (id = any((select private.orgs('org.view','all'))::uuid[]));
create policy alterar on public.organizations for update to authenticated
  using (id = any((select private.orgs('org.edit','all'))::uuid[])) with check (id = any((select private.orgs('org.edit','all'))::uuid[]));
create policy ver on public.profiles for select to authenticated using (id in (select private.visible_users()));
create policy alterar on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy ver on public.permissions for select to authenticated using (not internal_only or (select private.is_staff()));
create policy ver on public.role_permissions for select to authenticated using (context = 'member' or (select private.is_staff()));
create policy ver on public.organization_members for select to authenticated
  using (user_id = (select auth.uid()) or organization_id = any((select private.orgs('team.view','all'))::uuid[]));
create policy ver on public.member_permissions for select to authenticated
  using (user_id = (select auth.uid()) or organization_id = any((select private.orgs('team.view','all'))::uuid[]));
create policy ver on public.staff_members for select to authenticated using ((select private.is_staff()));
create policy ver on public.staff_permissions for select to authenticated using (user_id = (select auth.uid()) or (select private.staff_can('staff.view')));
create policy ver on public.staff_organization_access for select to authenticated using (user_id = (select auth.uid()) or (select private.staff_can('staff.view')));
create policy ver on public.invitations for select to authenticated using (organization_id = any((select private.orgs('team.view','all'))::uuid[]));
create policy ver on public.audit_logs for select to authenticated using (
  organization_id = any((select private.orgs('audit.view','all'))::uuid[]) or (organization_id is null and (select private.staff_can('audit.view'))));
create policy ver on public.security_events for select to authenticated using ((select private.staff_can('audit.view')));
create policy ver on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy criar on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
create policy ver on public.data_requests for select to authenticated using (user_id = (select auth.uid()) or (select private.staff_can('clients.view')));
create policy criar on public.data_requests for insert to authenticated with check (user_id = (select auth.uid()));

do $$ declare t text; begin
  foreach t in array array['organizations','organization_members','member_permissions','staff_members','staff_permissions','staff_organization_access','invitations','data_requests'] loop
    execute format('create trigger z_auditoria after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;

-- ---------- Conta nova ganha perfil ----------
create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data->>'full_name',''), 160))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
create trigger athenyra_perfil after insert or update of email on auth.users for each row execute function private.new_user();

-- ---------- Ações de acesso ----------
create function private.rank(p_role text) returns int language sql immutable set search_path = '' as
$$ select case p_role when 'super_admin' then 9 when 'platform_admin' then 7 when 'specialist' then 5 when 'support' then 5
                      when 'owner' then 3 when 'manager' then 2 when 'collaborator' then 1 else 0 end $$;

create function private.my_rank(p_org uuid) returns int language sql stable security definer set search_path = '' as $$
  select greatest(
    coalesce((select private.rank(role) from public.staff_members where user_id = auth.uid() and status = 'active' and private.mfa()), 0),
    coalesce((select private.rank(m.role) from public.organization_members m join public.organizations o on o.id = m.organization_id and o.status = 'active'
               where m.user_id = auth.uid() and m.organization_id = p_org and m.status = 'active'), 0)) $$;

create function private.deny(p_msg text default 'Você não tem permissão para esta ação') returns void language plpgsql set search_path = '' as
$$ begin raise exception '%', p_msg using errcode = '42501'; end $$;

-- Proprietário pode gerir outro proprietário; os demais só quem está abaixo.
create function private.check_rank(p_org uuid, p_role text) returns void language plpgsql stable set search_path = '' as $$
declare r int := private.my_rank(p_org);
begin
  if not (r > private.rank(p_role) or r = 9 or (r = 3 and p_role = 'owner')) then
    perform private.deny('Você não pode gerenciar alguém com cargo igual ou superior ao seu');
  end if;
end $$;

create function private.create_invitation(p_org uuid, p_email text, p_role text, p_token_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; interna boolean;
begin
  select kind = 'internal' into interna from public.organizations where id = p_org;
  if interna is null or not private.can(p_org, case when interna then 'staff.edit' else 'team.edit' end) then perform private.deny(); end if;
  if interna <> (p_role in ('super_admin','platform_admin','specialist','support')) or private.rank(p_role) = 0 then
    raise exception 'Cargo inválido para esta organização' using errcode = '23514';
  end if;
  perform private.check_rank(p_org, p_role);
  if exists (select from public.profiles p where p.email = lower(p_email) and (
       exists (select from public.organization_members m where m.user_id = p.id and m.organization_id = p_org)
       or (interna and exists (select from public.staff_members s where s.user_id = p.id)))) then
    raise exception 'Esta pessoa já faz parte da equipe' using errcode = '23505';
  end if;
  update public.invitations set status = 'revoked' where organization_id = p_org and email = lower(p_email) and status = 'pending';
  insert into public.invitations (organization_id, email, role, token_hash, invited_by)
  values (p_org, lower(p_email), p_role, p_token_hash, auth.uid()) returning id into v;
  return v;
end $$;

create function private.revoke_invitation(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  select * into i from public.invitations where id = p_id and status = 'pending';
  if i.id is null or not (private.can(i.organization_id,'team.edit') or private.can(i.organization_id,'staff.edit')) then perform private.deny(); end if;
  perform private.check_rank(i.organization_id, i.role);
  update public.invitations set status = 'revoked' where id = p_id;
end $$;

-- Consultada antes do login; devolve só o necessário para a tela do convite.
create function private.read_invitation(p_token_hash text) returns table (email text, role text, organization text)
language sql stable security definer set search_path = '' as $$
  select i.email, i.role, o.name from public.invitations i join public.organizations o on o.id = i.organization_id
   where i.token_hash = p_token_hash and i.status = 'pending' and i.expires_at > now() $$;

create function private.accept_invitation(p_token_hash text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  select * into i from public.invitations where token_hash = p_token_hash and status = 'pending' and expires_at > now() for update;
  if i.id is null then raise exception 'Este convite não é mais válido' using errcode = '23514'; end if;
  if not exists (select from auth.users where id = auth.uid() and lower(email) = i.email and email_confirmed_at is not null) then
    perform private.deny('Este convite foi enviado para outro e-mail');
  end if;
  if private.rank(i.role) >= 5 then
    insert into public.staff_members (user_id, role) values (auth.uid(), i.role);
  else
    insert into public.organization_members (organization_id, user_id, role) values (i.organization_id, auth.uid(), i.role);
  end if;
  update public.invitations set status = 'accepted' where id = i.id;
  return i.organization_id;
end $$;

-- p_status 'removed' desfaz o vínculo.
create function private.set_member(p_org uuid, p_user uuid, p_role text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare atual text;
begin
  if not private.can(p_org,'team.edit') then perform private.deny(); end if;
  perform from public.organizations where id = p_org for update; -- evita duas remoções simultâneas do último proprietário
  select role into atual from public.organization_members where organization_id = p_org and user_id = p_user;
  if atual is null then raise exception 'Pessoa não encontrada' using errcode = 'P0002'; end if;
  perform private.check_rank(p_org, atual); perform private.check_rank(p_org, p_role);
  if p_status = 'removed' then delete from public.organization_members where organization_id = p_org and user_id = p_user;
  else update public.organization_members set role = p_role, status = p_status where organization_id = p_org and user_id = p_user; end if;
  if atual = 'owner' and not exists (select from public.organization_members where organization_id = p_org and role = 'owner' and status = 'active') then
    raise exception 'A empresa precisa de pelo menos um proprietário ativo' using errcode = '23514';
  end if;
end $$;

create function private.set_member_permission(p_org uuid, p_user uuid, p_perm text, p_scope text) returns void
language plpgsql security definer set search_path = '' as $$
declare cargo text;
begin
  if not private.can(p_org,'team.edit') then perform private.deny(); end if;
  select role into cargo from public.organization_members where organization_id = p_org and user_id = p_user;
  if cargo is null then raise exception 'Pessoa não encontrada' using errcode = 'P0002'; end if;
  if cargo = 'owner' then perform private.deny('O proprietário já tem acesso completo'); end if;
  perform private.check_rank(p_org, cargo);
  if exists (select from public.permissions where key = p_perm and internal_only) then perform private.deny('Esta permissão é exclusiva da equipe Athenyra'); end if;
  if not private.can(p_org, p_perm) then perform private.deny('Você só pode mexer em permissões que também tem'); end if;
  if p_scope is null then delete from public.member_permissions where organization_id = p_org and user_id = p_user and permission = p_perm;
  else insert into public.member_permissions values (p_org, p_user, p_perm, p_scope)
       on conflict (organization_id, user_id, permission) do update set scope = excluded.scope; end if;
end $$;

create function private.set_staff(p_user uuid, p_role text, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare atual text; org uuid := (select id from public.organizations where kind = 'internal' for update);
begin
  if not private.can(org,'staff.edit') then perform private.deny(); end if;
  select role into atual from public.staff_members where user_id = p_user;
  if atual is null then raise exception 'Pessoa não encontrada' using errcode = 'P0002'; end if;
  perform private.check_rank(org, atual); perform private.check_rank(org, p_role);
  if private.rank(p_role) < 5 then raise exception 'Cargo inválido' using errcode = '23514'; end if;
  if p_status = 'removed' then delete from public.staff_members where user_id = p_user;
  else update public.staff_members set role = p_role, status = p_status where user_id = p_user; end if;
  if not exists (select from public.staff_members where role = 'super_admin' and status = 'active') then
    raise exception 'A plataforma precisa de pelo menos um Super Admin ativo' using errcode = '23514';
  end if;
end $$;

create function private.set_staff_access(p_user uuid, p_org uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare cargo text;
begin
  if not private.staff_can('staff.edit') then perform private.deny(); end if;
  select role into cargo from public.staff_members where user_id = p_user;
  perform private.check_rank(p_org, cargo);
  if p_on then insert into public.staff_organization_access values (p_user, p_org) on conflict do nothing;
  else delete from public.staff_organization_access where user_id = p_user and organization_id = p_org; end if;
end $$;

create function private.set_staff_permission(p_user uuid, p_perm text, p_scope text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.my_rank(null) < 9 then perform private.deny(); end if;
  if p_scope is null then delete from public.staff_permissions where user_id = p_user and permission = p_perm;
  else insert into public.staff_permissions values (p_user, p_perm, p_scope) on conflict (user_id, permission) do update set scope = excluded.scope; end if;
end $$;

create function private.create_client(p_kind text, p_name text, p_document text, p_email text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.can((select id from public.organizations where kind = 'internal'),'clients.edit') then perform private.deny(); end if;
  if p_kind not in ('company','person') then raise exception 'Tipo inválido' using errcode = '23514'; end if;
  insert into public.organizations (kind, name, document, email, phone) values (p_kind, p_name, p_document, p_email, p_phone) returning id into v;
  return v;
end $$;

create function private.set_client_status(p_org uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can(p_org,'clients.suspend') then perform private.deny(); end if;
  update public.organizations set status = p_status, updated_at = now() where id = p_org and kind <> 'internal';
end $$;

-- Tudo o que a aplicação precisa saber sobre a pessoa logada, em uma consulta.
create function private.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'nome', p.full_name, 'email', p.email, 'mfa', private.mfa(), 'temMfa', exists (select from auth.mfa_factors where user_id = p.id and status = 'verified'),
    'equipe', (select role from public.staff_members where user_id = p.id and status = 'active'),
    'interna', (select o.id from public.organizations o where o.kind = 'internal' and exists (select from public.staff_members where user_id = p.id and status = 'active')),
    'organizacoes', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nome', o.name, 'status', o.status, 'cargo', m.role) order by o.name)
       from public.organization_members m join public.organizations o on o.id = m.organization_id where m.user_id = p.id and m.status = 'active'), '[]'))
  from public.profiles p where p.id = auth.uid() $$;

create function private.my_permissions(p_org uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(k.key, k.s), '{}') from (
    select key, case when p_org = any(private.orgs(key,'all')) then 'all' when p_org = any(private.orgs(key,'own')) then 'own' end s from public.permissions) k
  where k.s is not null $$;

-- ---------- Só para o servidor (athenyra_app), nunca para a pessoa logada ----------
create function private.rate_limit(p_key text, p_max int, p_seconds int) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into private.rate_limits as r values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set hits = case when r.reset_at < now() then 1 else r.hits + 1 end,
    reset_at = case when r.reset_at < now() then excluded.reset_at else r.reset_at end
  returning hits into n;
  if random() < 0.01 then delete from private.rate_limits where reset_at < now() - interval '1 day'; end if;
  return n <= p_max;
end $$;
create function private.log_security(p_user uuid, p_kind text, p_detail jsonb) returns void language sql security definer set search_path = '' as
$$ insert into public.security_events (user_id, kind, detail) values (p_user, p_kind, p_detail) $$;

-- Primeiro Super Admin: executar uma única vez, no SQL Editor, depois de criar a conta.
create function private.bootstrap_super_admin(p_email text) returns void language plpgsql set search_path = '' as $$
begin
  if exists (select from public.staff_members where role = 'super_admin') then raise exception 'Já existe um Super Admin'; end if;
  insert into public.staff_members (user_id, role) select id, 'super_admin' from public.profiles where email = lower(p_email);
  if not found then raise exception 'Nenhuma conta com este e-mail'; end if;
end $$;

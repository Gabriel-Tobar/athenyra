-- Athenyra: perfil completo e tipo de conta decidido só pela equipe interna.
alter table public.profiles add column first_name text check (length(first_name) <= 80), add column last_name text check (length(last_name) <= 80);
grant update (first_name, last_name) on public.profiles to authenticated;

-- O CPF fica fora de profiles porque colegas e equipe enxergam aquela tabela. Aqui, só a própria pessoa.
create table public.profile_documents (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  cpf text check (cpf ~ '^[0-9]{11}$'),
  updated_at timestamptz not null default now()
);
alter table public.profile_documents enable row level security;
revoke all on public.profile_documents from anon, authenticated;
grant select on public.profile_documents to authenticated;
grant insert (cpf), update (cpf, updated_at) on public.profile_documents to authenticated;
grant execute on function private.mfa_ok() to authenticated;
create policy ver on public.profile_documents for select to authenticated using (user_id = (select auth.uid()) and (select private.mfa_ok()));
create policy criar on public.profile_documents for insert to authenticated with check (user_id = (select auth.uid()) and (select private.mfa_ok()));
create policy alterar on public.profile_documents for update to authenticated using (user_id = (select auth.uid()) and (select private.mfa_ok())) with check (user_id = (select auth.uid()));
create trigger z_auditoria after insert or update or delete on public.profile_documents for each row execute function private.audit();

-- Tipo de conta: o cliente convida colaboradores, bloqueia e remove; quem muda o cargo é a equipe Athenyra.
create or replace function private.set_member(p_org uuid, p_user uuid, p_role text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare atual text;
begin
  if not private.can(p_org,'team.edit') then perform private.deny(); end if;
  perform from public.organizations where id = p_org for update; -- evita duas remoções simultâneas do último proprietário
  select role into atual from public.organization_members where organization_id = p_org and user_id = p_user;
  if atual is null then raise exception 'Pessoa não encontrada' using errcode = 'P0002'; end if;
  perform private.check_rank(p_org, atual); perform private.check_rank(p_org, p_role);
  if p_role <> atual and not private.is_staff() then perform private.deny('Só a equipe Athenyra pode mudar o tipo de conta'); end if;
  if p_status = 'removed' then delete from public.organization_members where organization_id = p_org and user_id = p_user;
  else update public.organization_members set role = p_role, status = p_status where organization_id = p_org and user_id = p_user; end if;
  if atual = 'owner' and not exists (select from public.organization_members where organization_id = p_org and role = 'owner' and status = 'active') then
    raise exception 'A empresa precisa de pelo menos um proprietário ativo' using errcode = '23514';
  end if;
end $$;

-- Sem isto, bastaria remover e convidar de novo com outro cargo. Vale para qualquer caminho que crie convite.
create function private.guard_invitation() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_staff() and new.role <> 'collaborator' then
    perform private.deny('Só a equipe Athenyra pode convidar com este tipo de conta');
  end if;
  return new;
end $$;
create trigger a_tipo_de_conta before insert on public.invitations for each row execute function private.guard_invitation();
revoke execute on function private.guard_invitation() from public, anon, authenticated;

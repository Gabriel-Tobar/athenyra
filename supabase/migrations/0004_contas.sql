-- Athenyra: criação de conta pela tela de login.
-- A conta nasce sem vínculo com nenhuma organização, portanto sem acesso a dado algum,
-- até que a equipe interna a libere para um cliente.

-- O que vem no cadastro é escrito pela própria pessoa: só entra nome, telefone válido e o aceite.
create or replace function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare fone text := new.raw_user_meta_data->>'phone';
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data->>'full_name',''), 160), case when fone ~ '^[0-9 ()+-]{8,20}$' then fone end)
  on conflict (id) do update set email = excluded.email;
  if tg_op = 'INSERT' and new.raw_user_meta_data->>'terms' = '1' then
    insert into public.consents (user_id, document, version) values (new.id, 'termos_e_privacidade', '1') on conflict do nothing;
  end if;
  return new;
end $$;

-- Contas com e-mail confirmado que ainda não fazem parte de nenhuma organização.
create function private.pending_accounts() returns table (id uuid, nome text, email text, telefone text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.staff_can('staff.view') or not private.staff_can('clients.edit') then return; end if;
  return query select p.id, p.full_name, p.email, p.phone, p.created_at
    from public.profiles p join auth.users u on u.id = p.id and u.email_confirmed_at is not null
   where not exists (select from public.organization_members m where m.user_id = p.id)
     and not exists (select from public.staff_members s where s.user_id = p.id)
   order by p.created_at desc limit 200;
end $$;

-- Só a equipe interna libera, só para clientes e só quem está mesmo aguardando.
create function private.release_account(p_user uuid, p_org uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() or not private.can(p_org,'clients.edit') or not private.can(p_org,'team.edit') then perform private.deny(); end if;
  if p_role not in ('owner','manager','collaborator') or not exists (select from public.organizations where id = p_org and kind <> 'internal') then
    raise exception 'Escolha um cliente e um cargo válidos' using errcode = '23514';
  end if;
  perform private.check_rank(p_org, p_role);
  if not exists (select from private.pending_accounts() c where c.id = p_user) then
    raise exception 'Esta conta não está aguardando liberação' using errcode = 'P0002';
  end if;
  insert into public.organization_members (organization_id, user_id, role) values (p_org, p_user, p_role);
end $$;

revoke execute on function private.pending_accounts(), private.release_account(uuid,uuid,text) from public, anon, authenticated;
grant execute on function private.pending_accounts(), private.release_account(uuid,uuid,text) to authenticated;

-- A equipe marca como resolvidas as falhas em aberto de uma automação, para o quadro do cliente voltar ao normal.
create function private.resolve_automation_errors(p_automation uuid) returns int language plpgsql security definer set search_path = '' as $$
declare org uuid := (select organization_id from public.automations where id = p_automation); n int;
begin
  if org is null or not private.is_staff() or not private.can(org,'automations.operate') then perform private.deny(); end if;
  update public.automation_errors set resolved_at = now() where automation_id = p_automation and organization_id = org and resolved_at is null;
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function private.resolve_automation_errors(uuid) from public, anon, authenticated;
grant execute on function private.resolve_automation_errors(uuid) to authenticated;

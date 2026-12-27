-- Athenyra: relatórios enviados pela equipe, alerta do que o cliente cria e páginas organizadas pelo próprio cliente.

-- ---------- Relatórios ----------
-- A equipe Athenyra envia; o cliente vê e baixa. O período é sempre um mês inteiro ou uma semana de segunda a domingo.
create table public.reports (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160), period text not null check (period in ('week','month')), starts_on date not null,
  ends_on date not null generated always as (case when period = 'month' then (starts_on + interval '1 month' - interval '1 day')::date else starts_on + 6 end) stored,
  check (case when period = 'month' then extract(day from starts_on) = 1 else extract(isodow from starts_on) = 1 end),
  storage_path text not null unique, mime text not null, size_bytes bigint not null check (size_bytes between 1 and 20971520),
  check (split_part(storage_path,'/',1) = organization_id::text),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.reports (organization_id, starts_on desc);
do $$ begin perform private.protect('reports','reports'); end $$;
-- Mesmo quem administra a empresa cliente não envia, altera nem apaga.
create policy equipe_cria on public.reports as restrictive for insert to authenticated with check ((select private.is_staff()));
create policy equipe_altera on public.reports as restrictive for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy equipe_exclui on public.reports as restrictive for delete to authenticated using ((select private.is_staff()));

create policy athenyra_ler_relatorio on storage.objects for select to authenticated using (bucket_id = 'documentos' and exists (select from public.reports r where r.storage_path = objects.name));
create policy athenyra_enviar_relatorio on storage.objects for insert to authenticated with check (bucket_id = 'documentos' and (select private.is_staff()) and split_part(name,'/',1) = any((select private.orgs('reports.edit','all'))::uuid[]::text[]));
create policy athenyra_excluir_relatorio on storage.objects for delete to authenticated using (bucket_id = 'documentos' and (select private.is_staff()) and split_part(name,'/',1) = any((select private.orgs('reports.delete','all'))::uuid[]::text[])
  and exists (select from public.reports r where r.storage_path = objects.name));

-- Proprietário e gerente ficam sabendo do relatório novo, a não ser que alguém tenha tirado deles a permissão de ver.
create function private.notify_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.organization_id, m.user_id, 'Novo relatório: ' || new.name, 'relatorios')
    from public.organization_members m where m.organization_id = new.organization_id and m.status = 'active' and m.role in ('owner','manager')
      and not exists (select from public.member_permissions x where x.organization_id = m.organization_id and x.user_id = m.user_id and x.permission = 'reports.view' and x.scope <> 'all');
  return null;
end $$;
create trigger y_avisa after insert on public.reports for each row execute function private.notify_report();

-- ---------- Alerta do que o cliente cria ----------
-- Vai para Super Admin e Administrador: o que foi criado, em qual cliente e por qual login. Nunca o nome do paciente
-- nem o conteúdo do registro. Uma importação gera um alerta só, com a quantidade.
create function private.notify_client_activity() returns trigger language plpgsql security definer set search_path = '' as $$
declare g record; quem text; clinica boolean; o_que text; onde text;
begin
  if auth.uid() is null or exists (select from public.staff_members where user_id = auth.uid() and status = 'active') then return null; end if;
  select email into quem from public.profiles where id = auth.uid();
  for g in
    select n.j->>'organization_id' org, case when tg_table_name = 'contacts' then n.j->>'kind' end tipo, count(*) total
      from (select to_jsonb(x) j from novos x) n where n.j->>'appointment_id' is null -- a tarefa que nasce de uma falta é do sistema
     group by 1, 2
  loop
    clinica := exists (select from public.client_boards b where b.organization_id = g.org::uuid and b.config->'paginas' @> '[{"id":"pacientes"}]');
    select v.a, v.b into o_que, onde from (values
      ('contacts', case when clinica and g.tipo = 'customer' then 'Novo paciente' else 'Novo contato' end, case when clinica then 'pacientes' else 'crm' end),
      ('appointments', case when clinica then 'Nova consulta' else 'Novo horário' end, 'agenda'), ('tasks','Nova tarefa','tarefas'), ('projects','Novo projeto','tarefas'),
      ('deals','Nova oportunidade','crm'), ('conversations','Nova conversa','conversas'), ('documents','Novo documento','documentos')) v(t,a,b) where v.t = tg_table_name;
    insert into public.notifications (organization_id, user_id, title, link)
    select o.id, s.user_id, o_que || ': ' || o.name || ', ' || coalesce(quem,'') || case when g.total > 1 then ' (' || g.total || ')' else '' end, 'clientes/' || o.id || '/' || onde
      from public.organizations o cross join public.staff_members s
     where o.id = g.org::uuid and o.kind <> 'internal' and s.status = 'active' and s.role in ('super_admin','platform_admin');
  end loop;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['contacts','appointments','tasks','projects','deals','conversations','documents'] loop
    execute format('create trigger x_alerta after insert on public.%I referencing new table as novos for each statement execute function private.notify_client_activity()', t);
  end loop;
end $$;

-- ---------- O cliente organiza as próprias páginas ----------
-- Pode mudar a ordem e o nome e esconder. Página nova continua sendo liberada só pela equipe Athenyra.
create function private.set_my_board(p_org uuid, p_config jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare atuais text[]; novas text[];
begin
  if not private.can(p_org,'org.edit') or not exists (select from public.organizations where id = p_org and kind <> 'internal') then perform private.deny(); end if;
  if jsonb_typeof(p_config->'paginas') is distinct from 'array' then raise exception 'Escolha pelo menos uma página' using errcode = '23514'; end if;
  select array_agg(x->>'id' order by x->>'id') into atuais from public.client_boards b, jsonb_array_elements(b.config->'paginas') x where b.organization_id = p_org;
  atuais := coalesce(atuais, array['agenda','automacoes','conversas','crm','dashboard','documentos','equipe','integracoes','relatorios','suporte','tarefas']);
  select array_agg(x->>'id' order by x->>'id') into novas from jsonb_array_elements(p_config->'paginas') x;
  if novas is distinct from atuais then perform private.deny('Só a equipe Athenyra acrescenta ou retira páginas'); end if;
  if not exists (select from jsonb_array_elements(p_config->'paginas') x where coalesce(x->>'oculta','false') <> 'true') then raise exception 'Escolha pelo menos uma página' using errcode = '23514'; end if;
  perform private.write_board(p_org, p_config);
end $$;

revoke execute on function private.notify_report(), private.notify_client_activity(), private.set_my_board(uuid,jsonb) from public, anon, authenticated;
grant execute on function private.set_my_board(uuid,jsonb) to authenticated;

-- Pedido da primeira cliente: sem Suporte e com Relatórios.
update public.client_boards b set config = jsonb_set(b.config, '{paginas}',
    (select coalesce(jsonb_agg(x order by n), '[]') from jsonb_array_elements(b.config->'paginas') with ordinality z(x,n) where x->>'id' not in ('suporte','relatorios')) || '[{"id":"relatorios"}]')
  from public.organizations o where o.id = b.organization_id and o.name = 'RaquiOdonto';

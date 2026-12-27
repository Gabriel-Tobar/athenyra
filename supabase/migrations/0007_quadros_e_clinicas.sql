-- Athenyra: quadro personalizado por cliente, modelos (snapshots) e atendimento por horário marcado.

-- ---------- Quadro de cada cliente ----------
-- Quais páginas aparecem, em que ordem e com que nome. Só organiza a tela: não dá nem tira permissão.
create table public.client_boards (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null unique references public.organizations(id) on delete cascade,
  config jsonb not null check (jsonb_typeof(config) = 'object' and length(config::text) < 6000),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.client_boards enable row level security;
revoke all on public.client_boards from anon, authenticated;
grant select on public.client_boards to authenticated;
create policy ver on public.client_boards for select to authenticated using (organization_id = any((select private.orgs('org.view','all'))::uuid[]));
create trigger a_guarda before insert or update on public.client_boards for each row execute function private.guard();
create trigger z_auditoria after insert or update or delete on public.client_boards for each row execute function private.audit();

-- ---------- Modelos ----------
-- Não pertencem a nenhum cliente. Guardam só a estrutura: nunca pessoas, pacientes, conversas, tarefas ou valores.
create table public.board_templates (
  id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 2 and 80),
  segment text check (length(segment) <= 80), description text check (length(description) <= 300),
  content jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) < 60000),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.board_templates enable row level security;
revoke all on public.board_templates from anon, authenticated;
grant select, delete on public.board_templates to authenticated;
grant update (name, segment, description, updated_at) on public.board_templates to authenticated;
create policy ver on public.board_templates for select to authenticated using ((select private.staff_can('clients.view')));
create policy alterar on public.board_templates for update to authenticated using ((select private.staff_can('clients.edit'))) with check ((select private.staff_can('clients.edit')));
create policy excluir on public.board_templates for delete to authenticated using ((select private.staff_can('clients.edit')));
create trigger z_auditoria after insert or update or delete on public.board_templates for each row execute function private.audit();
-- De qual modelo o cliente nasceu. Fica na ficha interna, que o cliente não vê.
alter table public.client_accounts add column template_id uuid references public.board_templates(id) on delete set null;

-- ---------- Pacientes ----------
alter table public.appointments add unique (organization_id, id);
alter table public.contacts add column birth_date date check (birth_date > '1900-01-01'), add column no_messages boolean not null default false;
-- Quem só vê o próprio passa a ver também o cadastro de quem está na sua agenda. Só leitura.
create policy ver_da_agenda on public.contacts for select to authenticated using (
  organization_id = any((select private.orgs('crm.view','own'))::uuid[])
  and exists (select from public.appointments a where a.organization_id = contacts.organization_id and a.contact_id = contacts.id and a.assigned_to = (select auth.uid())));
create index on public.appointments (organization_id, contact_id, starts_at desc);

-- ---------- Avisos ao paciente ----------
-- O sistema calcula quem precisa receber e monta o texto; o envio é feito por uma pessoa.
create table public.reminders (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('confirm','reminder','missed','return')), active boolean not null default true,
  amount int not null default 1 check (amount between 1 and 60), template text not null check (length(template) between 1 and 600),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, kind));
create table public.reminder_sends (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, appointment_id uuid not null,
  kind text not null check (kind in ('confirm','reminder','missed','return')),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (organization_id, appointment_id) references public.appointments (organization_id, id) on delete cascade, unique (organization_id, appointment_id, kind));
do $$ begin
  perform private.protect('reminders','agenda');
  perform private.protect('reminder_sends','agenda',null,'appointments','appointment_id');
end $$;
revoke update on public.reminder_sends from authenticated;

create function private.ensure_reminders(p_org uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.reminders (organization_id, kind, amount, template) values
    (p_org,'confirm',1,'Olá, {nome}! Aqui é da {clinica}. Sua consulta está marcada para {dia}, às {hora}. Você confirma a presença ou prefere remarcar?'),
    (p_org,'reminder',3,'Olá, {nome}! Passando para lembrar da sua consulta na {clinica}: {dia}, às {hora}. Esperamos você!'),
    (p_org,'missed',1,'Olá, {nome}! Sentimos a sua falta na {clinica}. Vamos remarcar? Conte para nós o melhor dia e horário.'),
    (p_org,'return',6,'Olá, {nome}! Já faz um tempo desde a sua última visita à {clinica}. Vamos marcar o seu retorno? Conte para nós o melhor dia e horário.')
  on conflict (organization_id, kind) do nothing $$;

-- Taxa de faltas de antes do sistema, para comparar depois.
alter table public.organizations add column baseline_no_show numeric(4,1) check (baseline_no_show between 0 and 100);
grant update (baseline_no_show) on public.organizations to authenticated;

-- ---------- Falta vira tarefa ----------
alter table public.tasks add column appointment_id uuid,
  add foreign key (organization_id, appointment_id) references public.appointments (organization_id, id) on delete set null (appointment_id),
  add unique (organization_id, appointment_id);
create function private.missed_appointment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v uuid; quem text;
begin
  if tg_op = 'UPDATE' and old.status = new.status then return null; end if;
  if new.status = 'no_show' then
    if not exists (select from public.reminders where organization_id = new.organization_id and kind = 'missed' and active) then return null; end if;
    select name into quem from public.contacts where id = new.contact_id and organization_id = new.organization_id;
    insert into public.tasks (organization_id, title, priority, due_date, appointment_id)
      values (new.organization_id, 'Remarcar: ' || coalesce(quem, new.title), 'high', (now() at time zone (select timezone from public.organizations where id = new.organization_id))::date, new.id)
      on conflict (organization_id, appointment_id) do update set status = 'todo' returning id into v;
    -- A tarefa é da recepção, mesmo quando é o dentista que marca a falta.
    update public.tasks set assigned_to = null where id = v and assigned_to is not null and assigned_to is not distinct from auth.uid();
  elsif tg_op = 'UPDATE' and old.status = 'no_show' then
    update public.tasks set status = 'done' where organization_id = new.organization_id and appointment_id = new.id and status <> 'done';
  end if;
  return null;
end $$;
create trigger y_falta after insert or update of status on public.appointments for each row execute function private.missed_appointment();

-- ---------- Funções da equipe Athenyra ----------
create function private.write_board(p_org uuid, p_config jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if jsonb_typeof(p_config->'paginas') is distinct from 'array' then raise exception 'Escolha pelo menos uma página' using errcode = '23514'; end if;
  select count(*) into n from jsonb_array_elements(p_config->'paginas') x where x->>'id' ~ '^[a-z]{2,20}$' and length(coalesce(x->>'nome','')) <= 30;
  if n = 0 or n > 20 or n <> jsonb_array_length(p_config->'paginas') then raise exception 'Escolha pelo menos uma página' using errcode = '23514'; end if;
  insert into public.client_boards (organization_id, config) values (p_org, p_config) on conflict (organization_id) do update set config = excluded.config;
  if p_config->'paginas' @> '[{"id":"hoje"}]' then perform private.ensure_reminders(p_org); end if;
end $$;
create function private.check_board_staff(p_org uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() or not private.can(p_org,'clients.edit') or not exists (select from public.organizations where id = p_org and kind <> 'internal') then perform private.deny(); end if;
end $$;
create function private.set_board(p_org uuid, p_config jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.check_board_staff(p_org); perform private.write_board(p_org, p_config); end $$;

-- Só estrutura. Tarefas ficam de fora porque o título pode trazer o nome de um paciente.
create function private.save_template(p_org uuid, p_id uuid, p_name text, p_segment text, p_description text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; c jsonb;
begin
  perform private.check_board_staff(p_org);
  select jsonb_strip_nulls(jsonb_build_object(
    'painel', (select config from public.client_boards where organization_id = p_org),
    'funis', (select jsonb_agg(jsonb_build_object('nome', p.name, 'etapas', (select coalesce(jsonb_agg(s.name order by s.position, s.created_at), '[]') from public.pipeline_stages s where s.pipeline_id = p.id)) order by p.position, p.created_at) from public.pipelines p where p.organization_id = p_org),
    'motivos', (select jsonb_agg(name order by name) from public.loss_reasons where organization_id = p_org),
    'campos', (select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'type', type) order by key) from public.custom_fields where organization_id = p_org),
    'horarios', (select jsonb_agg(jsonb_build_object('dia', weekday, 'abre', opens, 'fecha', closes) order by weekday, opens) from public.business_hours where organization_id = p_org),
    'avisos', (select jsonb_agg(jsonb_build_object('kind', kind, 'active', active, 'amount', amount, 'template', template) order by kind) from public.reminders where organization_id = p_org),
    'automacoes', (select jsonb_agg(jsonb_build_object('name', name, 'description', description, 'type', type, 'minutes_saved', minutes_saved) order by name) from public.automations where organization_id = p_org))) into c;
  if p_id is null then
    insert into public.board_templates (name, segment, description, content) values (p_name, p_segment, p_description, c) returning id into v;
  else
    update public.board_templates set name = p_name, segment = p_segment, description = p_description, content = c, updated_at = now() where id = p_id returning id into v;
    if v is null then raise exception 'Modelo não encontrado' using errcode = 'P0002'; end if;
  end if;
  return v;
end $$;

-- Cliente criado agora recebe o modelo no lugar do padrão. Cliente que já existia só ganha o que falta: nada dele é apagado.
create function private.write_template(p_org uuid, p_template uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.board_templates; x jsonb; p uuid; novo boolean := (select created_at = now() from public.organizations where id = p_org);
begin
  select * into m from public.board_templates where id = p_template;
  if m.id is null then raise exception 'Modelo não encontrado' using errcode = 'P0002'; end if;
  if novo then
    if jsonb_array_length(coalesce(m.content->'funis','[]')) > 0 then delete from public.pipelines where organization_id = p_org; end if;
    if jsonb_array_length(coalesce(m.content->'motivos','[]')) > 0 then delete from public.loss_reasons where organization_id = p_org; end if;
    if jsonb_array_length(coalesce(m.content->'horarios','[]')) > 0 then delete from public.business_hours where organization_id = p_org; end if;
  end if;
  for x in select value from jsonb_array_elements(coalesce(m.content->'funis','[]')) loop
    if not exists (select from public.pipelines where organization_id = p_org and name = x->>'nome') then
      insert into public.pipelines (organization_id, name, position) values (p_org, x->>'nome', (select count(*) from public.pipelines where organization_id = p_org)) returning id into p;
      insert into public.pipeline_stages (organization_id, pipeline_id, name, position) select p_org, p, e, i from jsonb_array_elements_text(x->'etapas') with ordinality z(e,i);
    end if;
  end loop;
  insert into public.loss_reasons (organization_id, name) select p_org, e from jsonb_array_elements_text(coalesce(m.content->'motivos','[]')) e on conflict (organization_id, name) do nothing;
  insert into public.custom_fields (organization_id, key, label, type) select p_org, e->>'key', e->>'label', e->>'type' from jsonb_array_elements(coalesce(m.content->'campos','[]')) e on conflict (organization_id, key) do nothing;
  insert into public.business_hours (organization_id, weekday, opens, closes) select p_org, (e->>'dia')::int, (e->>'abre')::time, (e->>'fecha')::time from jsonb_array_elements(coalesce(m.content->'horarios','[]')) e
    where not exists (select from public.business_hours h where h.organization_id = p_org and h.weekday = (e->>'dia')::int);
  insert into public.reminders (organization_id, kind, active, amount, template) select p_org, e->>'kind', (e->>'active')::boolean, (e->>'amount')::int, e->>'template' from jsonb_array_elements(coalesce(m.content->'avisos','[]')) e on conflict (organization_id, kind) do nothing;
  insert into public.automations (organization_id, name, description, type, minutes_saved, status) select p_org, e->>'name', e->>'description', e->>'type', (e->>'minutes_saved')::numeric, 'disabled' from jsonb_array_elements(coalesce(m.content->'automacoes','[]')) e
    where not exists (select from public.automations a where a.organization_id = p_org and a.name = e->>'name');
  if m.content ? 'painel' then perform private.write_board(p_org, m.content->'painel'); end if;
  update public.client_accounts set template_id = m.id, segment = coalesce(nullif(segment,''), m.segment) where organization_id = p_org;
end $$;
create function private.apply_template(p_org uuid, p_template uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.check_board_staff(p_org); perform private.write_template(p_org, p_template); end $$;

create function private.set_client_data(p_org uuid, p_name text, p_document text, p_email text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_board_staff(p_org);
  update public.organizations set name = p_name, document = p_document, email = p_email, phone = p_phone, updated_at = now() where id = p_org;
end $$;

revoke execute on function private.ensure_reminders(uuid), private.missed_appointment(), private.write_board(uuid,jsonb), private.check_board_staff(uuid), private.set_board(uuid,jsonb),
  private.save_template(uuid,uuid,text,text,text), private.write_template(uuid,uuid), private.apply_template(uuid,uuid), private.set_client_data(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function private.set_board(uuid,jsonb), private.save_template(uuid,uuid,text,text,text), private.apply_template(uuid,uuid), private.set_client_data(uuid,text,text,text,text) to authenticated;

-- Primeiro modelo, pronto para usar.
insert into public.board_templates (name, segment, description, content) values ('Clínica odontológica', 'Odontologia',
  'Para reduzir faltas e horários vazios: tela Hoje, agenda por dentista, pacientes e avisos pelo WhatsApp.',
  '{"painel":{"paginas":[{"id":"hoje"},{"id":"agenda"},{"id":"pacientes"},{"id":"tarefas","nome":"Tarefas"},{"id":"equipe","nome":"Equipe"},{"id":"suporte"}],"cargos":{"manager":"Recepção","collaborator":"Dentista"}},
    "horarios":[{"dia":1,"abre":"08:00","fecha":"18:00"},{"dia":2,"abre":"08:00","fecha":"18:00"},{"dia":3,"abre":"08:00","fecha":"18:00"},{"dia":4,"abre":"08:00","fecha":"18:00"},{"dia":5,"abre":"08:00","fecha":"18:00"}]}');

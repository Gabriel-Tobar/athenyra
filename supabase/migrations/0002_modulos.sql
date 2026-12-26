-- Athenyra: tabelas dos módulos. Toda tabela tem organization_id e passa por private.protect.

-- ---------- Clientes (só equipe interna) ----------
create table public.client_accounts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null unique references public.organizations(id) on delete cascade,
  manager_id uuid references public.profiles(id) on delete set null, contracted_at date, address text, contact_name text, segment text,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.client_notes (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  body text not null check (length(body) between 1 and 5000),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.contracts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null, starts_on date not null, ends_on date, status text not null default 'active' check (status in ('draft','active','ended')),
  check (ends_on is null or ends_on >= starts_on),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.documents (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 200), category text not null default 'geral', storage_path text not null unique,
  mime text not null, size_bytes bigint not null check (size_bytes between 1 and 20971520), internal boolean not null default false,
  check (split_part(storage_path,'/',1) = organization_id::text),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- CRM ----------
create table public.pipelines (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 80), position int not null default 0,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, pipeline_id uuid not null,
  name text not null check (length(name) between 1 and 80), position int not null default 0,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (organization_id, pipeline_id, id), foreign key (organization_id, pipeline_id) references public.pipelines (organization_id, id) on delete cascade);
create table public.custom_fields (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'), label text not null, type text not null default 'text' check (type in ('text','number','date','boolean')),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, key));
create table public.loss_reasons (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id), unique (organization_id, name));
create table public.contacts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160), email text, phone text, company text, source text,
  kind text not null default 'lead' check (kind in ('lead','customer')), owner_id uuid references public.profiles(id) on delete set null,
  tags text[] not null default '{}', custom jsonb not null default '{}', notes text,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.deals (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (length(title) between 1 and 160), contact_id uuid, pipeline_id uuid not null, stage_id uuid not null,
  owner_id uuid references public.profiles(id) on delete set null, amount_cents bigint not null default 0 check (amount_cents >= 0),
  status text not null default 'open' check (status in ('open','won','lost')), loss_reason_id uuid, expected_on date, closed_at timestamptz,
  check (status <> 'lost' or loss_reason_id is not null),
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete set null (contact_id),
  foreign key (organization_id, pipeline_id, stage_id) references public.pipeline_stages (organization_id, pipeline_id, id),
  foreign key (organization_id, loss_reason_id) references public.loss_reasons (organization_id, id),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.interactions (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, contact_id uuid not null,
  kind text not null default 'note' check (kind in ('note','call','email','meeting','message')), body text not null check (length(body) between 1 and 5000),
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Agenda ----------
create table public.business_hours (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), opens time not null, closes time not null, check (closes > opens),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, weekday, opens));
create table public.calendar_blocks (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade, reason text, starts_at timestamptz not null, ends_at timestamptz not null, check (ends_at > starts_at),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.appointments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (length(title) between 1 and 160), contact_id uuid, assigned_to uuid references public.profiles(id) on delete set null,
  starts_at timestamptz not null, ends_at timestamptz not null, check (ends_at > starts_at),
  status text not null default 'scheduled' check (status in ('scheduled','confirmed','done','cancelled','no_show')),
  source text not null default 'human' check (source in ('human','ai')), notes text,
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete set null (contact_id),
  constraint horario_ocupado exclude using gist (organization_id extensions.gist_uuid_ops with =, assigned_to extensions.gist_uuid_ops with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('scheduled','confirmed') and assigned_to is not null),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Tarefas ----------
create table public.projects (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160), description text, status text not null default 'active' check (status in ('active','done','archived')),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.tasks (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (length(title) between 1 and 200), description text, project_id uuid, parent_id uuid check (parent_id <> id),
  assigned_to uuid references public.profiles(id) on delete set null, priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'todo' check (status in ('todo','doing','done')), due_date date, completed_at timestamptz,
  foreign key (organization_id, project_id) references public.projects (organization_id, id) on delete set null (project_id),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id),
  foreign key (organization_id, parent_id) references public.tasks (organization_id, id) on delete cascade);
create table public.task_comments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, task_id uuid not null, body text not null check (length(body) between 1 and 5000),
  foreign key (organization_id, task_id) references public.tasks (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Conversas ----------
create table public.channels (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('whatsapp','instagram','messenger','email','site')), name text not null, active boolean not null default true,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.conversations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 200), channel_id uuid not null, contact_id uuid, assigned_to uuid references public.profiles(id) on delete set null,
  handled_by text not null default 'human' check (handled_by in ('ai','human')), status text not null default 'open' check (status in ('open','pending','closed')),
  tags text[] not null default '{}', last_message_at timestamptz not null default now(),
  foreign key (organization_id, channel_id) references public.channels (organization_id, id),
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete set null (contact_id),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.messages (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, conversation_id uuid not null,
  direction text not null default 'out' check (direction in ('in','out')), author text not null default 'human' check (author in ('contact','human','ai')),
  body text not null check (length(body) between 1 and 5000), delivery text not null default 'saved' check (delivery in ('saved','queued','sent','failed')),
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.conversation_notes (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, conversation_id uuid not null, body text not null check (length(body) between 1 and 5000),
  foreign key (organization_id, conversation_id) references public.conversations (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Suporte ----------
create sequence public.ticket_protocol start 1001;
create table public.tickets (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  protocol bigint not null unique default nextval('public.ticket_protocol'), subject text not null check (length(subject) between 1 and 200),
  category text not null default 'question' check (category in ('question','problem','automation_change','billing')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_client','resolved','closed')),
  requester_id uuid references public.profiles(id) on delete set null, assigned_to uuid references public.profiles(id) on delete set null,
  rating int check (rating between 1 and 5), rating_comment text, resolved_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, ticket_id uuid not null, body text not null check (length(body) between 1 and 5000),
  from_staff boolean not null default false, author_name text not null default '',
  foreign key (organization_id, ticket_id) references public.tickets (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.ticket_notes (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, ticket_id uuid not null, body text not null check (length(body) between 1 and 5000),
  foreign key (organization_id, ticket_id) references public.tickets (organization_id, id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Financeiro (só equipe interna) ----------
create table public.plans (
  id uuid primary key default gen_random_uuid(), name text not null unique, amount_cents bigint not null check (amount_cents >= 0), active boolean not null default true,
  created_at timestamptz not null default now());
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_id uuid references public.plans(id), description text not null, kind text not null default 'plan' check (kind in ('plan','addon')),
  amount_cents bigint not null check (amount_cents >= 0), billing_day int not null default 10 check (billing_day between 1 and 28),
  status text not null default 'active' check (status in ('active','paused','cancelled')), starts_on date not null default current_date,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.invoices (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade, subscription_id uuid,
  description text not null, reference_month date, amount_cents bigint not null check (amount_cents > 0), due_date date not null,
  status text not null default 'open' check (status in ('open','paid','void')), paid_at timestamptz, unique (subscription_id, reference_month),
  foreign key (organization_id, subscription_id) references public.subscriptions (organization_id, id),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.payments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, invoice_id uuid not null, amount_cents bigint not null check (amount_cents > 0),
  method text not null default 'pix' check (method in ('pix','boleto','card','transfer','cash')), paid_on date not null default current_date,
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.cost_entries (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('automation','ai','other')), description text not null, amount_cents bigint not null check (amount_cents > 0), incurred_on date not null default current_date,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Relatórios ----------
create table public.report_schedules (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, frequency text not null check (frequency in ('weekly','monthly')), recipients text[] not null default '{}', active boolean not null default true,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- ---------- Automações ----------
create table public.automations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160), description text,
  type text not null default 'custom' check (type in ('ai_chat','follow_up','missed_call','offers','google_reviews','custom')),
  status text not null default 'paused' check (status in ('active','paused','disabled')), minutes_saved numeric not null default 0 check (minutes_saved >= 0),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.automation_versions (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, automation_id uuid not null, version int not null, workflow_id text, definition jsonb not null default '{}',
  foreign key (organization_id, automation_id) references public.automations (organization_id, id) on delete cascade, unique (automation_id, version),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.automation_runs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, automation_id uuid not null, success boolean not null,
  started_at timestamptz not null, finished_at timestamptz, result text, customers int not null default 0 check (customers >= 0),
  foreign key (organization_id, automation_id) references public.automations (organization_id, id) on delete cascade, unique (organization_id, id));
create table public.automation_errors (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, run_id uuid not null, automation_id uuid not null, message text not null, resolved_at timestamptz, created_at timestamptz not null default now(),
  foreign key (organization_id, run_id) references public.automation_runs (organization_id, id) on delete cascade, unique (organization_id, id));
create table public.automation_error_details (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null, error_id uuid not null, detail text not null, created_at timestamptz not null default now(),
  foreign key (organization_id, error_id) references public.automation_errors (organization_id, id) on delete cascade);
create table public.integrations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null, name text not null, status text not null default 'disconnected' check (status in ('connected','disconnected','error')), checked_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.integration_secrets (
  integration_id uuid primary key, organization_id uuid not null, ciphertext text not null, updated_at timestamptz not null default now(),
  foreign key (organization_id, integration_id) references public.integrations (organization_id, id) on delete cascade);
create table public.ai_agents (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, purpose text, instructions text, active boolean not null default false,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table private.webhook_events (source text not null, event_id text not null, received_at timestamptz not null default now(), primary key (source, event_id));

create table public.notifications (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, title text not null, link text, read_at timestamptz, created_at timestamptz not null default now());
create index on public.notifications (user_id, created_at desc);

-- ---------- Proteção ----------
do $$ begin
  perform private.protect('client_accounts','clients');    perform private.protect('client_notes','notes');
  perform private.protect('contracts','clients');          perform private.protect('documents','documents');
  perform private.protect('pipelines','crm');              perform private.protect('pipeline_stages','crm');
  perform private.protect('custom_fields','crm');          perform private.protect('loss_reasons','crm');
  perform private.protect('contacts','crm','owner_id');    perform private.protect('deals','crm','owner_id');
  perform private.protect('interactions','crm',null,'contacts','contact_id');
  perform private.protect('business_hours','agenda');      perform private.protect('calendar_blocks','agenda');
  perform private.protect('appointments','agenda','assigned_to');
  perform private.protect('projects','tasks');             perform private.protect('tasks','tasks','assigned_to');
  perform private.protect('task_comments','tasks',null,'tasks','task_id');
  perform private.protect('channels','conversations');     perform private.protect('conversations','conversations','assigned_to');
  perform private.protect('messages','conversations',null,'conversations','conversation_id');
  perform private.protect('conversation_notes','conversations',null,'conversations','conversation_id');
  perform private.protect('tickets','support','requester_id');
  perform private.protect('ticket_messages','support',null,'tickets','ticket_id');
  perform private.protect('ticket_notes','support_notes');
  perform private.protect('subscriptions','finance');      perform private.protect('invoices','finance');
  perform private.protect('payments','finance');           perform private.protect('cost_entries','finance');
  perform private.protect('report_schedules','reports');
  perform private.protect('automations','automations');    perform private.protect('automation_versions','automations_technical');
  perform private.protect('integrations','integrations');  perform private.protect('ai_agents','agents');
end $$;

-- Documento interno nunca aparece para o cliente, nem pode ser marcado por ele.
create policy interno on public.documents as restrictive for all to authenticated
  using (not internal or (select private.is_staff())) with check (not internal or (select private.is_staff()));

-- Chamado: o cliente abre e conversa; só a equipe muda status, prioridade e responsável.
drop policy alterar on public.tickets;
create policy alterar on public.tickets for update to authenticated
  using (organization_id = any((select private.orgs('support.manage','all'))::uuid[])) with check (organization_id = any((select private.orgs('support.manage','all'))::uuid[]));
revoke update, delete on public.ticket_messages, public.messages, public.payments from authenticated;

do $$ declare t text; begin
  foreach t in array array['automation_runs','automation_errors','automation_error_details','integration_secrets','notifications','plans'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence public.ticket_protocol from anon, authenticated; grant usage on sequence public.ticket_protocol to authenticated;
grant select on public.automation_runs, public.automation_errors, public.automation_error_details, public.notifications, public.plans to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert, update on public.plans to authenticated;
create policy ver on public.automation_runs for select to authenticated using (organization_id = any((select private.orgs('automations.view','all'))::uuid[]));
create policy ver on public.automation_errors for select to authenticated using (organization_id = any((select private.orgs('automations.view','all'))::uuid[]));
create policy ver on public.automation_error_details for select to authenticated using (organization_id = any((select private.orgs('automations_technical.view','all'))::uuid[]));
create policy ver on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy ler on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ver on public.plans for select to authenticated using ((select private.staff_can('finance.view')));
create policy criar on public.plans for insert to authenticated with check ((select private.staff_can('finance.edit')));
create policy alterar on public.plans for update to authenticated using ((select private.staff_can('finance.edit'))) with check ((select private.staff_can('finance.edit')));
create trigger z_auditoria after insert or update on public.plans for each row execute function private.audit();

-- Índices de consulta
do $$ declare t text; begin
  foreach t in array array['contacts','deals','tasks','conversations','tickets','documents','invoices','automations','interactions','task_comments','messages','ticket_messages','projects','cost_entries','payments'] loop
    execute format('create index on public.%I (organization_id, created_at desc)', t);
  end loop;
end $$;
create index on public.appointments (organization_id, starts_at);
create index on public.automation_runs (organization_id, started_at desc);
create index on public.automation_runs (automation_id, started_at desc);
create index on public.messages (conversation_id, created_at); create index on public.ticket_messages (ticket_id, created_at);
create index on public.contacts (owner_id); create index on public.deals (owner_id); create index on public.tasks (assigned_to);

-- ---------- Regras ----------
create function private.notify(p_org uuid, p_user uuid, p_title text, p_link text) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (organization_id, user_id, title, link)
  select p_org, p_user, p_title, p_link where p_user is not null and p_user is distinct from auth.uid() $$;

create function private.notify_assignee() returns trigger language plpgsql security definer set search_path = '' as $$
declare v uuid := (to_jsonb(new)->>tg_argv[0])::uuid;
begin
  if tg_op = 'INSERT' or v is distinct from (to_jsonb(old)->>tg_argv[0])::uuid then
    perform private.notify(new.organization_id, v, tg_argv[1] || (to_jsonb(new)->>tg_argv[2]), tg_argv[3]);
  end if; return null;
end $$;
create trigger y_avisa after insert or update on public.tasks for each row execute function private.notify_assignee('assigned_to','Nova tarefa para você: ','title','tarefas');
create trigger y_avisa after insert or update on public.deals for each row execute function private.notify_assignee('owner_id','Nova oportunidade para você: ','title','crm');
create trigger y_avisa after insert or update on public.appointments for each row execute function private.notify_assignee('assigned_to','Novo horário na sua agenda: ','title','agenda');
create trigger y_avisa after insert or update on public.conversations for each row execute function private.notify_assignee('assigned_to','Conversa transferida para você: ','subject','conversas');
create trigger y_avisa after insert or update on public.tickets for each row execute function private.notify_assignee('assigned_to','Chamado atribuído a você: ','subject','suporte');

create function private.stamp_status() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'deals' then
    new.closed_at := case when new.status = 'open' then null when tg_op = 'UPDATE' and old.status = new.status then old.closed_at else now() end;
    if new.status <> 'lost' then new.loss_reason_id := null; end if;
  elsif tg_table_name = 'tasks' then
    new.completed_at := case when new.status <> 'done' then null when tg_op = 'UPDATE' and old.status = 'done' then old.completed_at else now() end;
  elsif tg_table_name = 'tickets' then
    new.resolved_at := case when new.status not in ('resolved','closed') then null when tg_op = 'UPDATE' and old.resolved_at is not null then old.resolved_at else now() end;
  end if; return new;
end $$;
create trigger c_datas before insert or update on public.deals for each row execute function private.stamp_status();
create trigger c_datas before insert or update on public.tasks for each row execute function private.stamp_status();
create trigger c_datas before insert or update on public.tickets for each row execute function private.stamp_status();

create function private.new_ticket() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.can(new.organization_id,'support.manage') then
    new.requester_id := auth.uid(); new.assigned_to := null; new.status := 'open'; new.rating := null;
  end if; return new;
end $$;
create trigger a_abre before insert on public.tickets for each row execute function private.new_ticket();

create function private.new_ticket_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.tickets;
begin
  new.from_staff := private.is_staff();
  new.author_name := coalesce((select nullif(full_name,'') from public.profiles where id = auth.uid()), 'Usuário');
  select * into t from public.tickets where id = new.ticket_id and organization_id = new.organization_id;
  if t.status = 'closed' then raise exception 'Este chamado já foi encerrado. Abra um novo.' using errcode = '23514'; end if;
  update public.tickets set updated_at = now(), status = case when new.from_staff then 'waiting_client' when status in ('waiting_client','resolved') then 'in_progress' else status end where id = t.id;
  perform private.notify(t.organization_id, case when new.from_staff then t.requester_id else t.assigned_to end, 'Nova resposta no chamado ' || t.protocol, 'suporte');
  return new;
end $$;
create trigger c_autor before insert on public.ticket_messages for each row execute function private.new_ticket_message();

create function private.rate_ticket(p_id uuid, p_rating int, p_comment text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets set rating = p_rating, rating_comment = p_comment
   where id = p_id and requester_id = auth.uid() and status in ('resolved','closed')
     and (organization_id = any(private.orgs('support.view','all')) or organization_id = any(private.orgs('support.view','own')));
  if not found then perform private.deny('Só quem abriu pode avaliar, depois de resolvido'); end if;
end $$;

create function private.new_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Pela tela, mensagem é sempre da equipe. Entradas de clientes e da IA chegam pelo servidor.
  if auth.uid() is not null then new.direction := 'out'; new.author := 'human'; new.delivery := 'saved'; end if;
  update public.conversations set last_message_at = now(), handled_by = case when new.author = 'human' then 'human' else handled_by end where id = new.conversation_id and organization_id = new.organization_id;
  return new;
end $$;
create trigger c_autor before insert on public.messages for each row execute function private.new_message();

create function private.check_payment() returns trigger language plpgsql security definer set search_path = '' as $$
declare f public.invoices; pago bigint;
begin
  select * into f from public.invoices where id = new.invoice_id and organization_id = new.organization_id for update;
  select coalesce(sum(amount_cents),0) + new.amount_cents into pago from public.payments where invoice_id = f.id;
  if f.status <> 'open' then raise exception 'Esta cobrança não está em aberto' using errcode = '23514'; end if;
  if pago > f.amount_cents then raise exception 'O pagamento passa do valor da cobrança' using errcode = '23514'; end if;
  if pago = f.amount_cents then update public.invoices set status = 'paid', paid_at = now() where id = f.id; end if;
  return new;
end $$;
create trigger c_confere before insert on public.payments for each row execute function private.check_payment();

-- Gera as cobranças do mês; repetir não duplica.
create function private.generate_invoices(p_month date) returns int language plpgsql security definer set search_path = '' as $$
declare n int; m date := date_trunc('month', p_month)::date;
begin
  if not private.staff_can('finance.edit') then perform private.deny(); end if;
  insert into public.invoices (organization_id, subscription_id, description, reference_month, amount_cents, due_date)
  select s.organization_id, s.id, s.description || ' ' || to_char(m,'MM/YYYY'), m, s.amount_cents, m + (s.billing_day - 1)
    from public.subscriptions s where s.status = 'active' and s.amount_cents > 0 and s.starts_on < (m + interval '1 month') and s.organization_id = any(private.orgs('finance.edit','all'))
  on conflict (subscription_id, reference_month) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create function private.set_automation_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.automations set status = p_status, updated_at = now() where id = p_id and organization_id = any(private.orgs('automations.operate','all'));
  if not found then perform private.deny(); end if;
end $$;

create function private.set_integration_secret(p_id uuid, p_ciphertext text) returns void language plpgsql security definer set search_path = '' as $$
declare o uuid := (select organization_id from public.integrations where id = p_id);
begin
  if o is null or not private.can(o,'integrations.edit') then perform private.deny(); end if;
  insert into public.integration_secrets values (p_id, o, p_ciphertext, now()) on conflict (integration_id) do update set ciphertext = excluded.ciphertext, updated_at = now();
end $$;

-- Resultado de execução enviado pelo n8n. Só o servidor chama, depois de conferir a assinatura.
create function private.ingest_run(p_event text, p_automation uuid, p_success boolean, p_started timestamptz, p_finished timestamptz, p_customers int, p_result text, p_error text, p_detail text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare a public.automations; r uuid; e uuid;
begin
  select * into a from public.automations where id = p_automation;
  if a.id is null then raise exception 'Automação não encontrada' using errcode = 'P0002'; end if;
  insert into private.webhook_events (source, event_id) values ('n8n', p_event) on conflict do nothing;
  if not found then return false; end if;
  insert into public.automation_runs (organization_id, automation_id, success, started_at, finished_at, customers, result)
  values (a.organization_id, a.id, p_success, p_started, p_finished, coalesce(p_customers,0), p_result) returning id into r;
  if not p_success then
    insert into public.automation_errors (organization_id, run_id, automation_id, message) values (a.organization_id, r, a.id, coalesce(p_error,'A automação não foi concluída. A equipe Athenyra foi avisada.')) returning id into e;
    if p_detail is not null then insert into public.automation_error_details (organization_id, error_id, detail) values (a.organization_id, e, left(p_detail,10000)); end if;
  end if;
  return true;
end $$;

-- Organização nova já nasce pronta para uso.
create function private.new_organization() returns trigger language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  insert into public.pipelines (organization_id, name) values (new.id, 'Vendas') returning id into p;
  insert into public.pipeline_stages (organization_id, pipeline_id, name, position)
    select new.id, p, n, i from unnest(array['Novo','Em contato','Proposta','Negociação']) with ordinality x(n,i);
  insert into public.loss_reasons (organization_id, name) select new.id, n from unnest(array['Preço','Sem resposta','Escolheu concorrente','Desistiu']) n;
  insert into public.channels (organization_id, kind, name) values (new.id, 'site', 'Chat do site');
  insert into public.business_hours (organization_id, weekday, opens, closes) select new.id, d, '08:00', '18:00' from generate_series(1,5) d;
  if new.kind <> 'internal' then insert into public.client_accounts (organization_id, contracted_at) values (new.id, current_date); end if;
  return null;
end $$;
create trigger y_padroes after insert on public.organizations for each row execute function private.new_organization();

-- ---------- Arquivos ----------
insert into storage.buckets (id, name, public, file_size_limit) values ('documentos','documentos',false,20971520) on conflict (id) do nothing;
create policy athenyra_ler on storage.objects for select to authenticated using (bucket_id = 'documentos' and exists (select from public.documents d where d.storage_path = objects.name));
create policy athenyra_enviar on storage.objects for insert to authenticated with check (bucket_id = 'documentos' and split_part(name,'/',1) = any((select private.orgs('documents.edit','all'))::uuid[]::text[]));
create policy athenyra_excluir on storage.objects for delete to authenticated using (bucket_id = 'documentos' and split_part(name,'/',1) = any((select private.orgs('documents.delete','all'))::uuid[]::text[])
  and exists (select from public.documents d where d.storage_path = objects.name));

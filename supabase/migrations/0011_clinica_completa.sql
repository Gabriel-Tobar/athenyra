-- Athenyra: convite só pela equipe, funil com follow-up, conversas que chegam pela automação, financeiro da empresa e automações de demonstração.

-- ---------- Convites ----------
-- O cliente vê a equipe, bloqueia e remove; quem gera convite é a equipe Athenyra.
create or replace function private.guard_invitation() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_staff() then perform private.deny('Só a equipe Athenyra gera convites'); end if;
  return new;
end $$;

-- ---------- Follow-up ----------
alter table public.deals add column next_contact_on date, add column last_contact_at timestamptz not null default now();
update public.deals set last_contact_at = updated_at;
create index on public.deals (organization_id, status, last_contact_at);
create function private.touch_deal() returns trigger language plpgsql set search_path = '' as $$
begin if new.stage_id is distinct from old.stage_id then new.last_contact_at := now(); end if; return new; end $$;
create trigger c_movimento before update on public.deals for each row execute function private.touch_deal();
-- Conversa ou interação nova conta como contato e zera a espera.
create function private.touch_contact_deals() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if tg_table_name = 'interactions' then c := new.contact_id;
  else select contact_id into c from public.conversations where id = new.conversation_id and organization_id = new.organization_id; end if;
  if c is not null then update public.deals set last_contact_at = now() where organization_id = new.organization_id and contact_id = c and status = 'open'; end if;
  return null;
end $$;
create trigger y_movimento after insert on public.interactions for each row execute function private.touch_contact_deals();
create trigger y_movimento after insert on public.messages for each row execute function private.touch_contact_deals();

-- ---------- Automações ----------
alter table public.automations add column demo boolean not null default false;
alter table public.conversations add column automation_id uuid,
  add foreign key (organization_id, automation_id) references public.automations (organization_id, id) on delete set null (automation_id);
create index on public.conversations (automation_id, last_message_at desc);
-- O cliente só pausa e volta a ativar. Desativar, e tirar de desativada, é da equipe.
create or replace function private.set_automation_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() and (p_status = 'disabled' or exists (select from public.automations where id = p_id and status = 'disabled')) then
    perform private.deny('Só a equipe Athenyra desativa ou religa esta automação'); end if;
  update public.automations set status = p_status, updated_at = now() where id = p_id and organization_id = any(private.orgs('automations.operate','all'));
  if not found then perform private.deny(); end if;
end $$;

-- ---------- Mensagem que chega pela automação ----------
-- Mesmo telefone escrito de jeitos diferentes: tira o 55 e o nono dígito, que nem sempre vem.
create function private.phone_key(p text) returns text language sql immutable set search_path = '' as $$
  select case when length(n) in (10,11) then left(n,2) || right(n,8) else nullif(n,'') end
    from (select case when length(d) in (12,13) and left(d,2) = '55' then substr(d,3) else d end n
            from (select ltrim(regexp_replace(coalesce(p,''),'\D','','g'),'0') d) a) b $$;
create index on public.contacts (organization_id, private.phone_key(phone));

-- Só o servidor chama, depois de conferir a assinatura. A organização vem da automação, nunca de quem envia.
create function private.ingest_message(p_event text, p_automation uuid, p_phone text, p_name text, p_author text, p_body text, p_stage text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.automations; c public.contacts; v public.conversations; d public.deals; k text := private.phone_key(p_phone); ch uuid; s uuid; novo_lead boolean := false; ativa boolean;
begin
  select * into a from public.automations where id = p_automation;
  if a.id is null then raise exception 'Automação não encontrada' using errcode = 'P0002'; end if;
  if a.demo then raise exception 'Esta automação é uma demonstração' using errcode = '23514'; end if;
  if k is null or length(k) < 8 then raise exception 'Telefone inválido' using errcode = '23514'; end if;
  if p_author not in ('contact','ai') then raise exception 'Autor inválido' using errcode = '23514'; end if;
  insert into private.webhook_events (source, event_id) values ('mensagem', p_event) on conflict do nothing;
  if not found then return jsonb_build_object('novo', false, 'responder', false); end if;
  perform pg_advisory_xact_lock(hashtextextended(a.organization_id::text || k, 0)); -- duas mensagens juntas não criam dois leads

  select * into c from public.contacts where organization_id = a.organization_id and private.phone_key(phone) = k order by (kind = 'customer') desc, created_at limit 1;
  if c.id is null then
    insert into public.contacts (organization_id, name, phone, source, kind) values (a.organization_id, left(coalesce(nullif(trim(p_name),''), p_phone), 160), left(p_phone, 20), 'WhatsApp', 'lead') returning * into c;
    novo_lead := true;
  end if;

  select id into ch from public.channels where organization_id = a.organization_id and kind = 'whatsapp' order by created_at limit 1;
  if ch is null then insert into public.channels (organization_id, kind, name) values (a.organization_id, 'whatsapp', 'WhatsApp') returning id into ch; end if;
  select * into v from public.conversations where organization_id = a.organization_id and contact_id = c.id and channel_id = ch and status <> 'closed' order by last_message_at desc limit 1;
  if v.id is null then
    insert into public.conversations (organization_id, subject, channel_id, contact_id, handled_by, automation_id) values (a.organization_id, 'WhatsApp: ' || left(c.name, 160), ch, c.id, 'ai', a.id) returning * into v;
  elsif v.automation_id is null then update public.conversations set automation_id = a.id where id = v.id; end if;

  -- Quem já é paciente não vira interessado de novo.
  select * into d from public.deals where organization_id = a.organization_id and contact_id = c.id and status = 'open' order by created_at desc limit 1;
  if d.id is null and c.kind = 'lead' then
    insert into public.deals (organization_id, title, contact_id, pipeline_id, stage_id, owner_id)
      select a.organization_id, left(c.name, 160), c.id, e.pipeline_id, e.id, c.owner_id
        from public.pipeline_stages e join public.pipelines p on p.id = e.pipeline_id where e.organization_id = a.organization_id order by p.position, p.created_at, e.position, e.created_at limit 1 returning * into d;
  end if;
  if p_stage is not null and d.id is not null then
    select id into s from public.pipeline_stages where organization_id = a.organization_id and pipeline_id = d.pipeline_id and lower(name) = lower(trim(p_stage)) limit 1;
    if s is null then raise exception 'Etapa não encontrada no funil' using errcode = '23514'; end if;
    update public.deals set stage_id = s where id = d.id and stage_id <> s;
  end if;

  insert into public.messages (organization_id, conversation_id, direction, author, body, delivery)
    values (a.organization_id, v.id, case when p_author = 'contact' then 'in' else 'out' end, p_author, left(p_body, 5000), case when p_author = 'ai' then 'sent' else 'saved' end);
  if novo_lead then
    perform private.notify(a.organization_id, m.user_id, 'Novo lead pelo WhatsApp: ' || c.name, 'crm') from public.organization_members m
      where m.organization_id = a.organization_id and m.status = 'active' and m.role in ('owner','manager');
  end if;
  ativa := a.status = 'active' and exists (select from public.organizations where id = a.organization_id and status = 'active');
  return jsonb_build_object('novo', true, 'responder', ativa and v.handled_by = 'ai', 'conversa', v.id,
    'etapa', (select e.name from public.deals x join public.pipeline_stages e on e.id = x.stage_id where x.id = d.id));
end $$;

-- ---------- Financeiro da empresa cliente ----------
-- Separado do financeiro da Athenyra (assinaturas e cobranças), que continua interno.
insert into public.permissions values ('cash.view','Financeiro da empresa: ver',false),('cash.edit','Financeiro da empresa: criar e editar',false),('cash.delete','Financeiro da empresa: excluir',false);
insert into public.role_permissions select 'owner','member', key, 'all' from public.permissions where key like 'cash.%';
insert into public.role_permissions select r, c, key, 'all' from public.permissions, unnest(array['super_admin','platform_admin']) r, unnest(array['client','internal']) c where key like 'cash.%';

create table public.employees (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160), job text, salary_cents bigint not null default 0 check (salary_cents >= 0),
  pay_day int not null default 5 check (pay_day between 1 and 28), hired_on date, active boolean not null default true,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (organization_id, id));
create table public.cash_entries (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('in','out')), description text not null check (length(description) between 1 and 160),
  category text not null default 'other' check (category in ('treatment','plan','product','salary','rent','supplies','lab','tax','marketing','other')),
  amount_cents bigint not null check (amount_cents > 0), due_date date not null default current_date, settled_on date,
  method text check (method in ('pix','boleto','card','transfer','cash')), contact_id uuid, employee_id uuid, reference_month date,
  foreign key (organization_id, contact_id) references public.contacts (organization_id, id) on delete set null (contact_id),
  foreign key (organization_id, employee_id) references public.employees (organization_id, id) on delete set null (employee_id),
  unique (employee_id, reference_month),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.cash_entries (organization_id, due_date desc); create index on public.cash_entries (organization_id, settled_on);
do $$ declare t text; begin
  foreach t in array array['employees','cash_entries'] loop
    perform private.protect(t, 'cash');
    -- Salário e caixa não têm "só o próprio": sem o alcance total, a pessoa não vê nada.
    execute format('drop policy ver on public.%I', t);
    execute format('create policy ver on public.%I for select to authenticated using (organization_id = any((select private.orgs(''cash.view'',''all''))::uuid[]))', t);
  end loop;
end $$;

-- Uma conta a pagar por funcionário ativo no mês. Repetir não duplica.
create function private.generate_payroll(p_org uuid, p_month date) returns int language plpgsql security definer set search_path = '' as $$
declare n int; m date := date_trunc('month', p_month)::date;
begin
  if not private.can(p_org,'cash.edit') then perform private.deny(); end if;
  insert into public.cash_entries (organization_id, kind, description, category, amount_cents, due_date, employee_id, reference_month)
    select p_org, 'out', left('Salário: ' || e.name, 160), 'salary', e.salary_cents, m + e.pay_day - 1, e.id, m from public.employees e
     where e.organization_id = p_org and e.active and e.salary_cents > 0 and (e.hired_on is null or e.hired_on < m + interval '1 month')
    on conflict (employee_id, reference_month) do nothing;
  get diagnostics n = row_count; return n;
end $$;

revoke execute on function private.touch_deal(), private.touch_contact_deals(), private.phone_key(text), private.generate_payroll(uuid,date),
  private.ingest_message(text,uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function private.generate_payroll(uuid,date), private.phone_key(text) to authenticated; -- phone_key é usada pelo índice ao gravar contato
grant execute on function private.ingest_message(text,uuid,text,text,text,text,text) to athenyra_app;

-- ---------- Primeira cliente ----------
do $$ declare o uuid := (select id from public.organizations where name = 'RaquiOdonto' and kind <> 'internal'); begin
  if o is null then return; end if;
  update public.client_boards b set config = jsonb_set(b.config, '{paginas}', (b.config->'paginas') || '[{"id":"caixa"}]')
    where b.organization_id = o and not b.config->'paginas' @> '[{"id":"caixa"}]';
  if not exists (select from public.deals where organization_id = o) then -- funil ainda no padrão e sem uso
    update public.pipeline_stages s set name = x.novo from (values ('Novo','Interessado'),('Em contato','Em conversa'),('Proposta','Avaliação marcada'),('Negociação','Orçamento enviado')) x(antigo,novo)
      where s.organization_id = o and s.name = x.antigo;
  end if;
  insert into public.automations (organization_id, name, description, type, status, demo) select o, x.n, x.d, x.t, 'active', true from (values
    ('Atendimento com IA','Responde quem chama no WhatsApp, tira dúvidas e move o interessado no funil.','ai_chat'),
    ('Follow-up de interessados','Retoma o contato com quem parou de responder.','follow_up'),
    ('Ligações perdidas','Chama no WhatsApp quem ligou e não foi atendido.','missed_call'),
    ('Avaliações do Google','Pede uma avaliação depois da consulta.','google_reviews')) x(n,d,t)
    where not exists (select from public.automations a where a.organization_id = o and a.type = x.t);
end $$;

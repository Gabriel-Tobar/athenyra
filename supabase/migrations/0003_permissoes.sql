-- Athenyra: catálogo de permissões e padrão de cada cargo.
insert into public.permissions (key, label, internal_only)
select m.k || '.' || a.k, m.n || ': ' || a.n, m.i
  from (values ('crm','CRM',false),('conversations','Conversas',false),('agenda','Agenda',false),('tasks','Tarefas',false),('documents','Documentos',false),('reports','Relatórios',false),
               ('clients','Clientes',true),('notes','Observações internas',true),('support_notes','Notas internas de chamado',true),('finance','Financeiro',true),
               ('integrations','Integrações',true),('agents','Agentes de IA',true),('automations_technical','Fluxo técnico das automações',true)) m(k,n,i)
  cross join (values ('view','ver'),('edit','criar e editar'),('delete','excluir')) a(k,n);
insert into public.permissions values
 ('dashboard.view','Dashboard: ver',false),('automations.view','Automações: ver',false),('automations.operate','Automações: ativar e pausar',false),
 ('automations.edit','Automações: criar e editar',true),('automations.delete','Automações: excluir',true),('crm.transfer','CRM: importar e exportar',false),
 ('team.view','Equipe: ver',false),('team.edit','Equipe: gerenciar',false),('org.view','Empresa: ver',false),('org.edit','Empresa: editar',false),
 ('support.view','Suporte: ver',false),('support.edit','Suporte: abrir e responder',false),('support.manage','Suporte: gerenciar chamados',true),('support.delete','Suporte: excluir',true),
 ('clients.suspend','Clientes: suspender acesso',true),('staff.view','Equipe Athenyra: ver',true),('staff.edit','Equipe Athenyra: gerenciar',true),
 ('monitoring.view','Monitoramento: ver',true),('audit.view','Auditoria: ver',true);

insert into public.role_permissions (role, context, permission, scope)
select 'owner','member', key, 'all' from public.permissions where not internal_only;
insert into public.role_permissions select 'manager','member', key, 'all' from public.permissions where not internal_only and key not in ('org.edit','documents.delete','reports.edit','reports.delete');
insert into public.role_permissions select 'collaborator','member', key, 'own' from public.permissions
 where key in ('crm.view','crm.edit','conversations.view','conversations.edit','agenda.view','agenda.edit','tasks.view','tasks.edit','support.view','support.edit');
insert into public.role_permissions values ('collaborator','member','org.view','all'),('collaborator','member','dashboard.view','own');

insert into public.role_permissions select 'super_admin', c, key, 'all' from public.permissions, unnest(array['client','internal']) c;
insert into public.role_permissions select 'platform_admin', c, key, 'all' from public.permissions, unnest(array['client','internal']) c
 where key not like 'automations_technical.%' and key not in ('automations.edit','automations.delete','finance.delete','integrations.edit','integrations.delete','agents.edit','agents.delete');
insert into public.role_permissions select 'specialist', c, key, 'all' from public.permissions, unnest(array['client','internal']) c
 where split_part(key,'.',1) in ('automations','automations_technical','agents') or key in ('dashboard.view','org.view','clients.view','notes.view','reports.view','integrations.view','integrations.edit','monitoring.view','support.view','support.edit','support.manage','support_notes.view','support_notes.edit');
insert into public.role_permissions select 'support', c, key, 'all' from public.permissions, unnest(array['client','internal']) c
 where key in ('dashboard.view','org.view','clients.view','notes.view','notes.edit','automations.view','monitoring.view','support.view','support.edit','support.manage','support_notes.view','support_notes.edit');
insert into public.role_permissions select r, 'internal', key, 'own' from unnest(array['specialist','support']) r, public.permissions
 where key in ('agenda.view','agenda.edit','tasks.view','tasks.edit') or (r = 'support' and key in ('crm.view','crm.edit'));

insert into public.organizations (kind, name) values ('internal','Athenyra');

-- Ninguém executa funções privadas por padrão; cada uma é liberada nominalmente.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.mfa(), private.orgs(text,text), private.can(uuid,text), private.is_staff(), private.staff_can(text), private.visible_users(),
  private.create_invitation(uuid,text,text,text), private.revoke_invitation(uuid), private.accept_invitation(text), private.set_member(uuid,uuid,text,text),
  private.set_member_permission(uuid,uuid,text,text), private.set_staff(uuid,text,text), private.set_staff_access(uuid,uuid,boolean), private.set_staff_permission(uuid,text,text),
  private.create_client(text,text,text,text,text), private.set_client_status(uuid,text), private.my_access(), private.my_permissions(uuid), private.rate_ticket(uuid,int,text),
  private.generate_invoices(date), private.set_automation_status(uuid,text), private.set_integration_secret(uuid,text) to authenticated;
grant execute on function private.rate_limit(text,int,int), private.log_security(uuid,text,jsonb), private.read_invitation(text),
  private.ingest_run(text,uuid,boolean,timestamptz,timestamptz,int,text,text,text) to athenyra_app;

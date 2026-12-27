import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoDeTeste, type Banco } from './apoio';

let b: Banco;
const u: Record<string, string> = {}; const o: Record<string, string> = {}; const linhas: Record<string, string> = {};
// Uma linha de exemplo por tabela. Tabela nova sem exemplo aqui faz o teste falhar.
const ex: Record<string, (org: string, r: Record<string, string>) => Record<string, unknown>> = {
  client_notes: () => ({ body: 'x' }), contracts: () => ({ title: 'x', starts_on: '2026-01-01' }),
  documents: (g) => ({ name: 'x', storage_path: `${g}/${crypto.randomUUID()}`, mime: 'text/plain', size_bytes: 1 }),
  reports: (g) => ({ name: 'x', period: 'month', starts_on: '2026-01-01', storage_path: `${g}/${crypto.randomUUID()}`, mime: 'application/pdf', size_bytes: 1 }),
  pipelines: () => ({ name: 'x' }), pipeline_stages: (_, r) => ({ name: 'x', pipeline_id: r.pipelines }), custom_fields: () => ({ key: 'k' + Math.floor(Math.random() * 1e6), label: 'x' }),
  loss_reasons: () => ({ name: 'x' + Math.random() }), contacts: () => ({ name: 'x' }), deals: (_, r) => ({ title: 'x', pipeline_id: r.pipelines, stage_id: r.pipeline_stages }),
  interactions: (_, r) => ({ contact_id: r.contacts, body: 'x' }), business_hours: () => ({ weekday: 6, opens: `0${Math.floor(Math.random() * 9)}:${10 + Math.floor(Math.random() * 49)}`, closes: '12:00' }),
  calendar_blocks: () => ({ starts_at: '2026-01-01', ends_at: '2026-01-02' }), appointments: () => ({ title: 'x', starts_at: '2026-01-01', ends_at: '2026-01-02' }),
  projects: () => ({ name: 'x' }), tasks: () => ({ title: 'x' }), task_comments: (_, r) => ({ task_id: r.tasks, body: 'x' }), channels: () => ({ kind: 'site', name: 'x' }),
  conversations: (_, r) => ({ subject: 'x', channel_id: r.channels }), messages: (_, r) => ({ conversation_id: r.conversations, body: 'x' }), conversation_notes: (_, r) => ({ conversation_id: r.conversations, body: 'x' }),
  tickets: () => ({ subject: 'x' }), ticket_messages: (_, r) => ({ ticket_id: r.tickets, body: 'x' }), ticket_notes: (_, r) => ({ ticket_id: r.tickets, body: 'x' }),
  subscriptions: () => ({ description: 'x', amount_cents: 100 }), invoices: () => ({ description: 'x', amount_cents: 100, due_date: '2026-01-01' }), payments: (_, r) => ({ invoice_id: r.invoices, amount_cents: 1 }),
  cost_entries: () => ({ kind: 'ai', description: 'x', amount_cents: 1 }), report_schedules: () => ({ name: 'x', frequency: 'weekly' }), automations: () => ({ name: 'x' }),
  automation_versions: (_, r) => ({ automation_id: r.automations, version: Math.floor(Math.random() * 1e6) }), automation_runs: (_, r) => ({ automation_id: r.automations, success: false, started_at: '2026-01-01' }),
  automation_errors: (_, r) => ({ run_id: r.automation_runs, automation_id: r.automations, message: 'x' }), automation_error_details: (_, r) => ({ error_id: r.automation_errors, detail: 'segredo técnico' }),
  integrations: () => ({ kind: 'n8n', name: 'x' }), integration_secrets: (_, r) => ({ integration_id: r.integrations, ciphertext: 'x' }), ai_agents: () => ({ name: 'x' }),
  client_boards: () => ({ config: { paginas: [{ id: 'agenda' }] } }), reminders: () => ({ kind: 'confirm', template: 'x' }), reminder_sends: (_, r) => ({ appointment_id: r.appointments, kind: 'confirm' }),
  employees: () => ({ name: 'x' }), cash_entries: () => ({ kind: 'in', description: 'x', amount_cents: 100 }),
  notifications: () => ({ user_id: u.donoB, title: 'x' }),
  google_calendar_connections: () => ({ user_id: u.donoB, access_token: 'x', refresh_token: 'x', token_expires_at: '2026-01-01', google_email: 'x@x.com' }),
};
const internas = ['client_accounts', 'client_notes', 'contracts', 'ticket_notes', 'subscriptions', 'invoices', 'payments', 'cost_entries', 'automation_versions', 'automation_error_details', 'integrations', 'integration_secrets', 'ai_agents'];
const deAcesso = ['organization_members', 'member_permissions', 'staff_organization_access', 'invitations', 'audit_logs'];
const chave = (t: string) => (t === 'integration_secrets' ? 'integration_id' : 'id');
const inserir = (t: string, org: string, r: Record<string, string>) => {
  const v = { organization_id: org, ...ex[t]!(org, r) }; const k = Object.keys(v);
  return [`insert into ${t} (${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')})`, Object.values(v)] as const;
};
const barrado = async (p: Promise<{ rowCount: number | null }>) => { try { return (await p).rowCount === 0; } catch (e) { return ['42501', '23503', '23514', 'P0002'].includes((e as { code: string }).code); } };

beforeAll(async () => {
  b = await bancoDeTeste();
  for (const n of ['donoA', 'donoB', 'gerente', 'colab', 'colab2', 'bloqueado', 'super', 'espec', 'atend', 'ninguem']) u[n] = await b.pessoa(`${n.toLowerCase()}@teste.com`);
  o.a = await b.empresa('Empresa A'); o.b = await b.empresa('Empresa B');
  await b.membro(o.a, u.donoA!, 'owner'); await b.membro(o.b, u.donoB!, 'owner'); await b.membro(o.a, u.gerente!, 'manager');
  await b.membro(o.a, u.colab!, 'collaborator'); await b.membro(o.a, u.colab2!, 'collaborator'); await b.membro(o.a, u.bloqueado!, 'owner');
  await b.sql(`update organization_members set status='blocked' where user_id=$1`, [u.bloqueado]);
  await b.equipe(u.super!, 'super_admin'); await b.equipe(u.espec!, 'specialist'); await b.equipe(u.atend!, 'support');
  for (const t of Object.keys(ex)) { const [q, v] = inserir(t, o.b!, linhas); linhas[t] = (await b.sql(`${q} returning ${chave(t)} as id`, [...v]))[0].id; }
}, 90_000);
afterAll(() => b?.fim());

describe('estrutura', () => {
  it('toda tabela exposta tem RLS e toda tabela de organização está nos testes', async () => {
    const t = await b.sql(`select c.relname n, c.relrowsecurity r, exists(select from information_schema.columns k where k.table_schema='public' and k.table_name=c.relname and k.column_name='organization_id') org
      from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m','p')`);
    expect(t.filter((x) => !x.r).map((x) => x.n)).toEqual([]);
    expect(t.filter((x) => x.org && !ex[x.n] && !deAcesso.includes(x.n) && x.n !== 'client_accounts').map((x) => x.n)).toEqual([]);
  });
  it('visitante sem login não tem acesso a nenhuma tabela', async () => {
    expect(await b.sql(`select table_name from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','PUBLIC')`)).toEqual([]);
  });
  it('a aplicação sozinha não lê tabelas e só chama as funções previstas', async () => {
    await expect(b.app.query('select * from contacts')).rejects.toMatchObject({ code: '42501' });
    const f = await b.sql(`select p.proname from pg_proc p where p.pronamespace='private'::regnamespace and (has_function_privilege('anon',p.oid,'execute') or (has_function_privilege('authenticated',p.oid,'execute') and p.proname in ('ingest_run','ingest_message','rate_limit','log_security','read_invitation','bootstrap_super_admin','notify')))`);
    expect(f).toEqual([]);
  });
});

describe('uma empresa não alcança a outra', () => {
  for (const t of Object.keys(ex)) it(t, async () => {
    const dono = u.donoA!; const k = chave(t);
    expect(await barrado(b.como(dono, `select 1 from ${t} where ${k}=$1`, [linhas[t]])), 'ler').toBe(true);
    expect(await barrado(b.como(dono, `delete from ${t} where ${k}=$1`, [linhas[t]])), 'excluir').toBe(true);
    expect(await barrado(b.como(dono, `update ${t} set organization_id=organization_id where ${k}=$1`, [linhas[t]])), 'alterar').toBe(true);
    const [q, v] = inserir(t, o.b!, linhas); expect(await barrado(b.como(dono, q, [...v])), 'criar').toBe(true);
    for (const n of ['bloqueado', 'ninguem']) expect(await barrado(b.como(u[n]!, `select 1 from ${t}`)), n).toBe(true);
    expect((await b.sql(`select 1 from ${t} where ${k}=$1`, [linhas[t]])).length).toBe(1);
  });
  it('não vê empresa, pessoas nem convites da outra', async () => {
    expect((await b.como(u.donoA!, 'select id from organizations')).rows).toEqual([{ id: o.a }]);
    expect((await b.como(u.donoA!, 'select id from profiles where id=$1', [u.donoB])).rowCount).toBe(0);
    expect((await b.como(u.donoA!, 'select 1 from organization_members where organization_id=$1', [o.b])).rowCount).toBe(0);
  });
  it('não move registro próprio para a outra empresa nem aponta para registros dela', async () => {
    const c = (await b.como(u.donoA!, `insert into contacts (organization_id,name) values ($1,'meu') returning id`, [o.a])).rows[0].id;
    expect(await barrado(b.como(u.donoA!, 'update contacts set organization_id=$1 where id=$2', [o.b, c]))).toBe(true);
    expect(await barrado(b.como(u.donoA!, `insert into appointments (organization_id,title,contact_id,starts_at,ends_at) values ($1,'x',$2,now(),now()+interval '1 hour')`, [o.a, linhas.contacts]))).toBe(true);
    expect(await barrado(b.como(u.donoA!, 'update contacts set owner_id=$1 where id=$2', [u.donoB, c]))).toBe(true);
  });
  it('arquivos: não lê nem envia para a pasta da outra', async () => {
    const p = (await b.sql('select storage_path p from documents where id=$1', [linhas.documents]))[0].p;
    await b.sql(`insert into storage.objects (bucket_id,name) values ('documentos',$1)`, [p]);
    expect((await b.como(u.donoB!, 'select 1 from storage.objects')).rowCount).toBe(1);
    expect((await b.como(u.donoA!, 'select 1 from storage.objects')).rowCount).toBe(0);
    expect(await barrado(b.como(u.donoA!, `insert into storage.objects (bucket_id,name) values ('documentos',$1)`, [`${o.b}/x`]))).toBe(true);
  });
  it('empresa suspensa perde o acesso na hora', async () => {
    await b.sql(`update organizations set status='suspended' where id=$1`, [o.b]);
    expect((await b.como(u.donoB!, 'select 1 from contacts')).rowCount).toBe(0);
    await b.sql(`update organizations set status='active' where id=$1`, [o.b]);
    expect((await b.como(u.donoB!, 'select 1 from contacts')).rowCount).toBe(1);
  });
});

describe('cargos', () => {
  it('cliente nunca vê dados internos, nem os da própria empresa', async () => {
    for (const t of internas) expect(await barrado(b.como(u.donoB!, `select 1 from ${t}`)), t).toBe(true);
    await b.sql(`insert into documents (organization_id,name,storage_path,mime,size_bytes,internal) values ($1,'interno',$2,'x',1,true)`, [o.b, `${o.b}/interno`]);
    expect((await b.como(u.donoB!, `select 1 from documents where internal`)).rowCount).toBe(0);
  });
  it('colaborador só vê o próprio e o gerente vê tudo', async () => {
    await b.como(u.colab!, `insert into tasks (organization_id,title) values ($1,'do colab')`, [o.a]);
    expect((await b.como(u.colab!, `select 1 from tasks`)).rowCount).toBe(1);
    expect((await b.como(u.colab2!, `select 1 from tasks`)).rowCount).toBe(0);
    expect((await b.como(u.gerente!, `select 1 from tasks`)).rowCount).toBe(1);
    expect(await barrado(b.como(u.colab!, `insert into tasks (organization_id,title,assigned_to) values ($1,'x',$2)`, [o.a, u.colab2]))).toBe(true);
  });
  it('permissão individual vale e não alcança permissão interna', async () => {
    const dar = (p: string, s: string | null) => b.como(u.donoA!, 'select private.set_member_permission($1,$2,$3,$4)', [o.a, u.colab2, p, s]);
    await dar('tasks.view', 'all'); expect((await b.como(u.colab2!, 'select 1 from tasks')).rowCount).toBe(1);
    await dar('tasks.view', 'none'); expect((await b.como(u.colab2!, 'select 1 from tasks')).rowCount).toBe(0);
    await dar('tasks.view', null);
    await expect(dar('finance.view', 'all')).rejects.toMatchObject({ code: '42501' });
    await b.sql(`insert into member_permissions values ($1,$2,'finance.view','all')`, [o.a, u.colab2]);
    expect((await b.como(u.colab2!, 'select 1 from invoices')).rowCount).toBe(0);
  });
  it('ninguém se promove', async () => {
    const mudar = (quem: string, alvo: string, c: string, s = 'active') => b.como(u[quem]!, 'select private.set_member($1,$2,$3,$4)', [o.a, u[alvo], c, s]);
    await expect(mudar('colab', 'colab', 'owner')).rejects.toMatchObject({ code: '42501' });
    await expect(mudar('gerente', 'gerente', 'owner')).rejects.toMatchObject({ code: '42501' });
    await expect(mudar('gerente', 'colab', 'manager')).rejects.toMatchObject({ code: '42501' });
    await expect(b.como(u.colab!, `update organization_members set role='owner'`)).rejects.toMatchObject({ code: '42501' });
    await expect(b.como(u.donoA!, `update organizations set status='active'`)).rejects.toMatchObject({ code: '42501' });
    await expect(mudar('donoA', 'donoA', 'owner', 'removed')).rejects.toMatchObject({ code: '23514' });
    await expect(b.como(u.donoA!, `select private.set_staff($1,'super_admin','active')`, [u.donoA])).rejects.toMatchObject({ code: '42501' });
  });
  it('tipo de conta: só a equipe Athenyra muda, e não há atalho pelo convite', async () => {
    const mudar = (quem: string, c: string, s = 'active', aal = 'aal2') => b.como(u[quem]!, 'select private.set_member($1,$2,$3,$4)', [o.a, u.colab2, c, s], aal); const cargo = async () => (await b.sql('select role, status from organization_members where user_id=$1', [u.colab2]))[0];
    for (const q of ['donoA', 'gerente', 'espec', 'atend']) await expect(mudar(q, 'manager'), q).rejects.toMatchObject({ code: '42501' }); await expect(mudar('super', 'manager', 'active', 'aal1')).rejects.toMatchObject({ code: '42501' }); expect((await cargo()).role).toBe('collaborator');
    await mudar('donoA', 'collaborator', 'blocked'); expect((await cargo()).status).toBe('blocked'); await mudar('donoA', 'collaborator'); await mudar('super', 'manager'); expect((await cargo()).role).toBe('manager'); await mudar('super', 'collaborator');
    const convidar = (quem: string, c: string, aal = 'aal2') => b.como(u[quem]!, `select private.create_invitation($1,$2,$3,$4)`, [o.a, `${quem}-${c}@teste.com`, c, `${quem}${c}`], aal);
    for (const q of ['donoA', 'gerente']) for (const c of ['collaborator', 'manager', 'owner']) await expect(convidar(q, c), q + c).rejects.toMatchObject({ code: '42501' }); for (const c of ['collaborator', 'manager', 'owner']) await convidar('super', c);
  });
  it('CPF: só a própria pessoa lê e grava', async () => {
    const doc = (quem: string, sql: string, v: unknown[] = [], aal = 'aal1') => b.como(u[quem]!, sql, v, aal); await doc('colab', `insert into profile_documents (cpf) values ('v1.a.b.c')`); expect((await doc('colab', 'select cpf from profile_documents')).rows).toEqual([{ cpf: 'v1.a.b.c' }]); await expect(doc('colab', `update profile_documents set cpf='52998224725'`)).rejects.toMatchObject({ code: '23514' }); // CPF legível é recusado
    for (const q of ['donoA', 'gerente', 'colab2', 'donoB', 'super', 'atend', 'ninguem']) { expect((await doc(q, 'select 1 from profile_documents', [], 'aal2')).rowCount, q).toBe(0); expect(await barrado(doc(q, `update profile_documents set cpf=null where user_id=$1`, [u.colab], 'aal2')), q).toBe(true); expect(await barrado(doc(q, 'delete from profile_documents', [], 'aal2')), q).toBe(true); }
    await expect(doc('donoB', `insert into profile_documents (user_id,cpf) values ($1,'v1.a.b.c')`, [u.colab2])).rejects.toMatchObject({ code: '42501' });
    await b.sql(`insert into auth.mfa_factors (user_id,status,secret) values ($1,'verified','x')`, [u.colab]).then(async () => { expect((await doc('colab', 'select 1 from profile_documents')).rowCount).toBe(0); expect((await doc('colab', 'select 1 from profile_documents', [], 'aal2')).rowCount).toBe(1); await b.sql('delete from auth.mfa_factors where user_id=$1', [u.colab]); });
    expect(JSON.stringify(await b.sql('select changes from audit_logs'))).not.toContain('v1.a.b.c');
  });
  it('equipe interna: exige 2FA e respeita as organizações atribuídas', async () => {
    const ver = async (n: string, t: string, aal = 'aal2') => (await b.como(u[n]!, `select 1 from ${t} where organization_id=$1`, [o.b], aal)).rowCount;
    expect(await ver('super', 'invoices', 'aal1')).toBe(0); expect(await ver('super', 'invoices')).toBe(1);
    expect(await ver('espec', 'automation_versions')).toBe(0);
    await b.como(u.super!, 'select private.set_staff_access($1,$2,true)', [u.espec, o.b], 'aal2');
    await b.como(u.super!, 'select private.set_staff_access($1,$2,true)', [u.atend, o.b], 'aal2');
    expect(await ver('espec', 'automation_versions')).toBe(1); expect(await ver('atend', 'automation_versions')).toBe(0);
    expect(await ver('espec', 'invoices')).toBe(0); expect(await ver('atend', 'tickets')).toBe(1); expect(await ver('atend', 'contacts')).toBe(0);
  });
});

describe('relatórios, alertas e páginas do cliente', () => {
  const novo = (org: string, periodo = 'month', ini = '2026-02-01') => [`insert into reports (organization_id,name,period,starts_on,storage_path,mime,size_bytes) values ($1,'Resultado',$2,$3,$4,'application/pdf',1) returning id, ends_on::text fim`, [org, periodo, ini, `${org}/${crypto.randomUUID()}`]] as const;
  it('só a equipe envia, altera e exclui; proprietário e gerente leem e são avisados', async () => {
    for (const q of ['donoA', 'gerente', 'colab', 'donoB', 'espec', 'atend']) { const [s, v] = novo(o.a!); expect(await barrado(b.como(u[q]!, s, [...v], 'aal2')), q).toBe(true); }
    const [s, v] = novo(o.a!); expect(await barrado(b.como(u.super!, s, [...v], 'aal1'))).toBe(true); const r = (await b.como(u.super!, s, [...v], 'aal2')).rows[0]; expect(r.fim).toBe('2026-02-28');
    const ver = async (q: string) => (await b.como(u[q]!, 'select 1 from reports where id=$1', [r.id])).rowCount; expect([await ver('donoA'), await ver('gerente'), await ver('colab'), await ver('donoB')]).toEqual([1, 1, 0, 0]);
    for (const c of [`update reports set name='y' where id=$1`, 'delete from reports where id=$1']) expect(await barrado(b.como(u.donoA!, c, [r.id])), c).toBe(true);
    expect((await b.sql(`select user_id from notifications where title='Novo relatório: Resultado'`)).map((x) => x.user_id).sort()).toEqual([u.donoA, u.gerente].sort());
    for (const [p, i] of [['month', '2026-02-02'], ['week', '2026-02-03']] as const) { const [a, c] = novo(o.a!, p, i); await expect(b.como(u.super!, a, [...c], 'aal2')).rejects.toMatchObject({ code: '23514' }); }
    const [a, c] = novo(o.a!, 'week', '2026-02-02'); expect((await b.como(u.super!, a, [...c], 'aal2')).rows[0].fim).toBe('2026-02-08');
  });
  it('arquivo do relatório: o cliente lê o seu, a outra empresa não, e o cliente não apaga', async () => {
    const p = (await b.sql(`select storage_path p from reports where organization_id=$1 limit 1`, [o.a]))[0].p; await b.sql(`insert into storage.objects (bucket_id,name) values ('documentos',$1)`, [p]);
    const n = async (q: string, c: string) => (await b.como(u[q]!, c, [p])).rowCount; const ler = 'select 1 from storage.objects where name=$1'; expect([await n('donoA', ler), await n('colab', ler), await n('donoB', ler)]).toEqual([1, 0, 0]); expect(await n('donoA', 'delete from storage.objects where name=$1')).toBe(0);
  });
  it('o que o cliente cria avisa Super Admin e Administrador, com o login e sem dados do registro', async () => {
    const avisos = async () => b.sql(`select title, user_id, link from notifications where link like 'clientes/%' order by created_at`); await b.sql('delete from notifications');
    await b.como(u.donoA!, `insert into contacts (organization_id,name,kind) values ($1,'Nome Secreto','customer')`, [o.a]); let x = await avisos(); expect(x).toEqual([{ title: 'Novo contato: Empresa A, donoa@teste.com', user_id: u.super, link: `clientes/${o.a}/crm` }]);
    await b.como(u.donoA!, `insert into tasks (organization_id,title) select $1,'Tarefa secreta' from generate_series(1,3)`, [o.a]); x = await avisos(); expect(x.length).toBe(2); expect(x[1].title).toBe('Nova tarefa: Empresa A, donoa@teste.com (3)'); expect(JSON.stringify(x)).not.toMatch(/secret/i);
    await b.como(u.super!, `insert into tasks (organization_id,title) values ($1,'da equipe')`, [o.a], 'aal2'); expect((await avisos()).length).toBe(2); expect((await b.como(u.donoA!, `select 1 from notifications where link like 'clientes/%'`)).rowCount).toBe(0);
  });
  it('o proprietário organiza as páginas que tem e não acrescenta nenhuma', async () => {
    const por = (q: string, p: object[]) => b.como(u[q]!, 'select private.set_my_board($1,$2)', [o.b, JSON.stringify({ paginas: p })]); await b.como(u.super!, 'select private.set_board($1,$2)', [o.b, JSON.stringify({ paginas: [{ id: 'agenda' }, { id: 'tarefas' }] })], 'aal2');
    await por('donoB', [{ id: 'tarefas', nome: 'Afazeres' }, { id: 'agenda', oculta: true }]); expect((await b.sql('select config from client_boards where organization_id=$1', [o.b]))[0].config.paginas[1]).toEqual({ id: 'agenda', oculta: true });
    for (const p of [[{ id: 'tarefas' }, { id: 'agenda' }, { id: 'suporte' }], [{ id: 'tarefas' }], [{ id: 'tarefas' }, { id: 'tarefas' }]]) await expect(por('donoB', p)).rejects.toMatchObject({ code: '42501' }); await expect(por('donoB', [{ id: 'tarefas', oculta: true }, { id: 'agenda', oculta: true }])).rejects.toMatchObject({ code: '23514' });
    for (const q of ['donoA', 'gerente', 'colab', 'atend']) await expect(por(q, [{ id: 'tarefas' }, { id: 'agenda' }]), q).rejects.toMatchObject({ code: '42501' }); await b.sql('delete from client_boards where organization_id=$1', [o.b]);
  });
});

describe('financeiro da empresa, automações e mensagens', () => {
  it('caixa e salários: só o proprietário e a administração; liberar "só o próprio" não mostra nada', async () => {
    await b.como(u.donoA!, `insert into employees (organization_id,name,salary_cents) values ($1,'Ana',200000),($1,'Sem salário',0)`, [o.a]); const ver = async (q: string, aal = 'aal2') => (await b.como(u[q]!, 'select 1 from employees where organization_id=$1', [o.a], aal)).rowCount;
    expect([await ver('donoA'), await ver('super'), await ver('gerente'), await ver('colab'), await ver('donoB'), await ver('espec'), await ver('super', 'aal1')]).toEqual([2, 2, 0, 0, 0, 0, 0]);
    const dar = (s: string | null) => b.como(u.donoA!, 'select private.set_member_permission($1,$2,$3,$4)', [o.a, u.gerente, 'cash.view', s]); await dar('own'); expect(await ver('gerente')).toBe(0); await dar('all'); expect(await ver('gerente')).toBe(2); await dar(null);
    const folha = async (q: string) => (await b.como(u[q]!, `select private.generate_payroll($1,'2026-03-15') n`, [o.a], 'aal2')).rows[0].n; for (const q of ['gerente', 'colab', 'donoB', 'atend']) await expect(folha(q), q).rejects.toMatchObject({ code: '42501' });
    expect([await folha('donoA'), await folha('donoA')]).toEqual([1, 0]); expect((await b.sql('select due_date::text d, kind, amount_cents::int v from cash_entries where organization_id=$1', [o.a]))).toEqual([{ d: '2026-03-05', kind: 'out', v: 200000 }]);
    await expect(b.como(u.donoA!, `insert into cash_entries (organization_id,kind,description,amount_cents,employee_id) values ($1,'out','x',1,$2)`, [o.a, linhas.employees])).rejects.toMatchObject({ code: '23503' });
  });
  it('automação: o cliente pausa e volta; desativar e religar é da equipe', async () => {
    const a = (await b.sql(`insert into automations (organization_id,name,status) values ($1,'Pausa','active') returning id`, [o.a]))[0].id; const por = (q: string, s: string) => b.como(u[q]!, 'select private.set_automation_status($1,$2)', [a, s], 'aal2');
    await por('donoA', 'paused'); await por('gerente', 'active'); for (const q of ['colab', 'donoB']) await expect(por(q, 'paused'), q).rejects.toMatchObject({ code: '42501' }); await expect(por('donoA', 'disabled')).rejects.toMatchObject({ code: '42501' }); await por('super', 'disabled'); await expect(por('donoA', 'active')).rejects.toMatchObject({ code: '42501' }); await por('super', 'active');
  });
  it('mensagem cria um interessado só, move a etapa e para quando a equipe assume', async () => {
    const a = (await b.sql(`insert into automations (organization_id,name,status) values ($1,'Chat','active') returning id`, [o.a]))[0].id; let n = 0; const manda = async (tel: string, autor = 'contact', etapa: string | null = null, ev = `evento-${++n}`, auto = a) => (await b.app.query('select private.ingest_message($1,$2,$3,$4,$5,$6,$7) r', [ev, auto, tel, 'Lia', autor, 'Oi', etapa])).rows[0].r;
    const r = await manda('5511987654321'); expect(r).toMatchObject({ novo: true, responder: true, etapa: 'Novo' }); expect(await manda('5511987654321', 'contact', null, 'evento-1')).toEqual({ novo: false, responder: false });
    expect(await manda('(11) 8765-4321', 'ai', 'proposta')).toMatchObject({ etapa: 'Proposta', conversa: r.conversa }); const achou = await b.sql(`select c.id, c.source, c.organization_id o, (select count(*)::int from deals d where d.contact_id=c.id) d from contacts c where c.name='Lia'`); expect(achou).toMatchObject([{ source: 'WhatsApp', o: o.a, d: 1 }]);
    await expect(manda('5511987654321', 'ai', 'Etapa que não existe')).rejects.toMatchObject({ code: '23514' }); await expect(manda('123')).rejects.toMatchObject({ code: '23514' }); await expect(b.como(u.donoA!, `select private.ingest_message('evento-x',$1,'5511987654321','x','ai','x',null)`, [a])).rejects.toMatchObject({ code: '42501' });
    expect((await b.sql(`select user_id from notifications where title='Novo lead pelo WhatsApp: Lia'`)).length).toBe(2); await b.sql(`update deals set last_contact_at=now()-interval '5 days' where contact_id=$1`, [achou[0].id]); await b.como(u.donoA!, `insert into messages (organization_id,conversation_id,body) values ($1,$2,'Oi, aqui é a Ana')`, [o.a, r.conversa]);
    expect((await b.sql(`select last_contact_at>now()-interval '1 minute' ok from deals where contact_id=$1`, [achou[0].id]))[0].ok).toBe(true); expect((await manda('5511987654321')).responder).toBe(false); await b.sql(`update automations set status='paused' where id=$1`, [a]); expect((await manda('5521999990000')).responder).toBe(false);
    await b.sql('update automations set demo=true where id=$1', [a]); await expect(manda('5511987654321')).rejects.toMatchObject({ code: '23514' }); await b.sql(`insert into contacts (organization_id,name,phone,kind) values ($1,'Já paciente','(11) 97777-6666','customer')`, [o.a]); await b.sql('update automations set demo=false where id=$1', [a]); expect((await manda('5511977776666')).etapa).toBeNull();
  });
});

describe('quadros, modelos e clínica', () => {
  const quadro = (paginas: string[]) => JSON.stringify({ paginas: paginas.map((id) => ({ id })), cargos: { manager: 'Recepção', collaborator: 'Dentista' } });
  it('só a equipe com permissão personaliza; o cliente apenas lê o próprio quadro', async () => {
    const por = (q: string, org: string, aal = 'aal2') => b.como(u[q]!, 'select private.set_board($1,$2)', [org, quadro(['hoje', 'agenda', 'pacientes'])], aal); const interna = (await b.sql(`select id from organizations where kind='internal'`))[0].id;
    for (const q of ['donoA', 'gerente', 'colab', 'donoB', 'espec', 'atend', 'ninguem']) await expect(por(q, o.a!), q).rejects.toMatchObject({ code: '42501' }); await expect(por('super', o.a!, 'aal1')).rejects.toMatchObject({ code: '42501' }); await expect(por('super', interna)).rejects.toMatchObject({ code: '42501' });
    for (const ruim of ['{}', '{"paginas":[]}', '{"paginas":[{"id":"<b>"}]}', '{"paginas":"x"}']) await expect(b.como(u.super!, 'select private.set_board($1,$2)', [o.a, ruim], 'aal2'), ruim).rejects.toMatchObject({ code: '23514' });
    await por('super', o.a!); expect((await b.como(u.colab!, 'select organization_id o from client_boards')).rows).toEqual([{ o: o.a }]); expect(await barrado(b.como(u.donoA!, `update client_boards set config='{}'`))).toBe(true);
    expect((await b.sql('select kind from reminders where organization_id=$1 order by kind', [o.a])).map((x) => x.kind)).toEqual(['confirm', 'missed', 'reminder', 'return']);
  });
  it('modelo: leva só estrutura, nenhum dado; cliente não vê nem aplica', async () => {
    const segredo = 'Paciente Sigiloso'; const c = (await b.sql(`insert into contacts (organization_id,name,phone,kind) values ($1,$2,'(11) 95555-0000','customer') returning id`, [o.a, segredo]))[0].id;
    await b.sql(`insert into appointments (organization_id,title,contact_id,starts_at,ends_at,notes) values ($1,'Consulta',$2,'2025-02-03T10:00Z','2025-02-03T11:00Z',$3)`, [o.a, c, segredo]); await b.sql(`insert into tasks (organization_id,title) values ($1,$2)`, [o.a, 'Remarcar: ' + segredo]);
    await b.sql(`insert into automations (organization_id,name,status) values ($1,'Robô do modelo','active')`, [o.a]); await b.sql(`update reminders set template='Texto próprio {nome}' where organization_id=$1 and kind='confirm'`, [o.a]);
    const salvar = (q: string, aal = 'aal2') => b.como(u[q]!, `select private.save_template($1,null,'Modelo teste','Odontologia','x') id`, [o.a], aal); for (const q of ['donoA', 'gerente', 'espec', 'atend', 'donoB']) await expect(salvar(q), q).rejects.toMatchObject({ code: '42501' });
    const m = (await salvar('super')).rows[0].id; const [{ content }] = await b.sql('select content from board_templates where id=$1', [m]); expect(JSON.stringify(content)).not.toMatch(/Sigiloso|95555/); expect(Object.keys(content).sort()).toEqual(['automacoes', 'avisos', 'funis', 'horarios', 'motivos', 'painel']);
    for (const q of ['donoA', 'gerente', 'colab', 'donoB', 'ninguem']) { expect((await b.como(u[q]!, 'select 1 from board_templates')).rowCount, q).toBe(0); expect(await barrado(b.como(u[q]!, 'delete from board_templates'))).toBe(true); await expect(b.como(u[q]!, 'select private.apply_template($1,$2)', [o.a, m]), q).rejects.toMatchObject({ code: '42501' }); }
    expect(await barrado(b.como(u.atend!, 'delete from board_templates', [], 'aal2'))).toBe(true); expect(await barrado(b.como(u.super!, 'update board_templates set content=$1', ['{}'], 'aal2'))).toBe(true);
    // Cliente que já existe: nada é apagado, e aplicar duas vezes não duplica.
    const conta = async () => (await b.sql(`select (select count(*) from contacts where organization_id=$1) c,(select count(*) from pipelines where organization_id=$1) p,(select count(*) from pipeline_stages where organization_id=$1) e,(select count(*) from loss_reasons where organization_id=$1) m,(select count(*) from business_hours where organization_id=$1) h,(select count(*) from reminders where organization_id=$1) r,(select count(*) from automations where organization_id=$1) a`, [o.b]))[0];
    const antes = await conta(); const aplicar = () => b.como(u.super!, 'select private.apply_template($1,$2)', [o.b, m], 'aal2'); await aplicar(); const depois = await conta(); for (const k of Object.keys(antes)) expect(Number(depois[k]), k).toBeGreaterThanOrEqual(Number(antes[k])); expect(depois.c).toBe(antes.c); await aplicar(); expect(await conta()).toEqual(depois);
    expect((await b.sql(`select status from automations where organization_id=$1 and name='Robô do modelo'`, [o.b]))[0].status).toBe('disabled'); expect((await b.sql(`select template from reminders where organization_id=$1 and kind='confirm'`, [o.b]))[0].template).toBe('x'); // o que o cliente já tinha fica
    // Cliente novo nasce igual ao modelo.
    const novo = (await b.como(u.super!, `with n as materialized (select private.create_client('company','Clínica Nova','33444555000181',null,null) id) select id from n`, [], 'aal2')).rows[0].id; await aplicarNovo(novo, m); expect((await b.sql('select segment from client_accounts where organization_id=$1', [novo]))[0].segment).toBe('Odontologia');
  });
  const aplicarNovo = (org: string, m: string) => b.como(u.super!, 'select private.apply_template($1,$2)', [org, m], 'aal2');
  it('falta vira uma tarefa só, da recepção, e se desfaz quando a falta é corrigida', async () => {
    const c = (await b.sql(`insert into contacts (organization_id,name,kind) values ($1,'Bia','customer') returning id`, [o.a]))[0].id; const a = (await b.sql(`insert into appointments (organization_id,title,contact_id,assigned_to,starts_at,ends_at) values ($1,'Consulta',$2,$3,now()-interval '2 hours',now()-interval '1 hour') returning id`, [o.a, c, u.colab]))[0].id;
    const st = (s: string) => b.como(u.colab!, 'update appointments set status=$2 where id=$1', [a, s]); const tarefa = () => b.sql('select title,status,assigned_to,priority from tasks where appointment_id=$1', [a]);
    await st('no_show'); expect(await tarefa()).toEqual([{ title: 'Remarcar: Bia', status: 'todo', assigned_to: null, priority: 'high' }]); expect((await b.como(u.gerente!, 'select 1 from tasks where appointment_id=$1', [a])).rowCount).toBe(1); expect((await b.como(u.colab!, 'select 1 from tasks where appointment_id=$1', [a])).rowCount).toBe(0);
    await st('done'); expect((await tarefa())[0].status).toBe('done'); await st('no_show'); expect((await tarefa()).map((x) => x.status)).toEqual(['todo']);
    await b.sql(`update reminders set active=false where organization_id=$1 and kind='missed'`, [o.a]); const d = (await b.sql(`insert into appointments (organization_id,title,contact_id,starts_at,ends_at,status) values ($1,'Consulta',$2,now()-interval '9 hours',now()-interval '8 hours','no_show') returning id`, [o.a, c]))[0].id; expect(await b.sql('select 1 from tasks where appointment_id=$1', [d])).toEqual([]);
  });
  it('dentista vê só os pacientes da própria agenda, e só para leitura', async () => {
    const c = (await b.sql(`insert into contacts (organization_id,name,kind) values ($1,'Do outro','customer'),($1,'Da minha agenda','customer') returning id`, [o.a])).map((x) => x.id); const ver = async (q: string) => (await b.como(u[q]!, 'select id from contacts where id=any($1)', [c])).rows.map((x) => x.id);
    expect(await ver('colab2')).toEqual([]); await b.sql(`insert into appointments (organization_id,title,contact_id,assigned_to,starts_at,ends_at) values ($1,'Consulta',$2,$3,'2028-01-03T10:00Z','2028-01-03T11:00Z')`, [o.a, c[1], u.colab2]);
    expect(await ver('colab2')).toEqual([c[1]]); expect(await ver('colab')).toEqual([]); expect((await b.como(u.colab2!, `update contacts set name='x' where id=$1`, [c[1]])).rowCount).toBe(0); expect((await ver('gerente')).length).toBe(2); expect(await ver('donoB')).toEqual([]);
  });
});

describe('regras', () => {
  it('convite: só o e-mail convidado aceita, uma vez', async () => {
    await b.como(u.super!, `select private.create_invitation($1,'ninguem@teste.com','collaborator','hash1')`, [o.a], 'aal2');
    await expect(b.como(u.gerente!, `select private.create_invitation($1,'z@teste.com','owner','h2')`, [o.a])).rejects.toMatchObject({ code: '42501' });
    await expect(b.como(u.donoB!, `select private.accept_invitation('hash1')`)).rejects.toMatchObject({ code: '42501' });
    await b.como(u.ninguem!, `select private.accept_invitation('hash1')`);
    await expect(b.como(u.ninguem!, `select private.accept_invitation('hash1')`)).rejects.toMatchObject({ code: '23514' });
    await expect(b.como(u.donoA!, `select token_hash from invitations`)).rejects.toMatchObject({ code: '42501' });
  });
  it('conta criada sozinha não vê nada até a equipe liberar, e só a equipe libera', async () => {
    const nova = (await b.sql(`insert into auth.users (email,email_confirmed_at,raw_user_meta_data) values ('nova@teste.com',now(),'{"full_name":"Nova","phone":"(11) 5555-0000","terms":"1","role":"super_admin"}') returning id`))[0].id;
    const semEmail = (await b.sql(`insert into auth.users (email,raw_user_meta_data) values ('naoconfirmou@teste.com','{"phone":"<script>"}') returning id`))[0].id;
    expect((await b.sql('select phone from profiles where id=$1', [nova]))[0].phone).toBe('(11) 5555-0000'); expect((await b.sql('select phone from profiles where id=$1', [semEmail]))[0].phone).toBeNull(); expect((await b.sql('select 1 from consents where user_id=$1', [nova])).length).toBe(1);
    for (const t of ['organizations', ...Object.keys(ex)]) expect(await barrado(b.como(nova, `select 1 from ${t}`)), t).toBe(true);
    const pend = async (n: string, aal = 'aal2') => (await b.como(u[n]!, 'select id from private.pending_accounts()', [], aal)).rows.map((x) => x.id);
    expect(await pend('super')).toContain(nova); expect(await pend('super')).not.toContain(semEmail); expect(await pend('super')).not.toContain(u.donoB); expect(await pend('super', 'aal1')).toEqual([]); for (const n of ['donoA', 'espec', 'atend']) expect(await pend(n), n).toEqual([]);
    const liberar = (quem: string, alvo: string, org: string, cargo = 'collaborator', aal = 'aal2') => b.como(quem, 'select private.release_account($1,$2,$3)', [alvo, org, cargo], aal);
    for (const q of [nova, u.donoA!, u.atend!, u.espec!]) await expect(liberar(q, nova, o.a!)).rejects.toMatchObject({ code: '42501' }); await expect(liberar(u.super!, nova, o.a!, 'owner', 'aal1')).rejects.toMatchObject({ code: '42501' });
    const interna = (await b.sql(`select id from organizations where kind='internal'`))[0].id; await expect(liberar(u.super!, nova, interna)).rejects.toMatchObject({ code: '23514' }); await expect(liberar(u.super!, nova, o.a!, 'super_admin')).rejects.toMatchObject({ code: '23514' });
    await expect(liberar(u.super!, u.donoB!, o.a!)).rejects.toMatchObject({ code: 'P0002' }); await liberar(u.super!, nova, o.a!);
    expect((await b.como(nova, 'select id from organizations')).rows).toEqual([{ id: o.a }]); await expect(liberar(u.super!, nova, o.b!)).rejects.toMatchObject({ code: 'P0002' });
  });
  it('só a equipe marca falhas como resolvidas', async () => {
    const r = (q: string, aal = 'aal2') => b.como(u[q]!, 'select private.resolve_automation_errors($1) n', [linhas.automations], aal);
    for (const q of ['donoA', 'donoB', 'atend', 'ninguem']) await expect(r(q), q).rejects.toMatchObject({ code: '42501' }); expect((await r('super')).rows[0].n).toBeGreaterThan(0); expect((await r('super')).rows[0].n).toBe(0);
  });
  it('agenda não aceita dois horários para a mesma pessoa', async () => {
    const q = `insert into appointments (organization_id,title,assigned_to,starts_at,ends_at) values ($1,'x',$2,$3,$4)`;
    await b.como(u.donoA!, q, [o.a, u.colab, '2027-01-05T10:00Z', '2027-01-05T11:00Z']);
    await expect(b.como(u.donoA!, q, [o.a, u.colab, '2027-01-05T10:30Z', '2027-01-05T11:30Z'])).rejects.toMatchObject({ code: '23P01' });
    await b.como(u.donoA!, q, [o.a, u.colab, '2027-01-05T11:00Z', '2027-01-05T12:00Z']);
  });
  it('financeiro: cobrança do mês não duplica e baixa só quando quita', async () => {
    const gerar = async () => (await b.como(u.super!, `select private.generate_invoices('2026-06-15') n`, [], 'aal2')).rows[0].n;
    await b.sql(`update subscriptions set starts_on='2026-01-01'`); expect(await gerar()).toBe(1); expect(await gerar()).toBe(0);
    const f = (await b.sql(`select id from invoices where reference_month='2026-06-01'`))[0].id;
    const pagar = (v: number) => b.como(u.super!, `insert into payments (organization_id,invoice_id,amount_cents) values ($1,$2,$3)`, [o.b, f, v], 'aal2');
    const st = async () => (await b.sql('select status from invoices where id=$1', [f]))[0].status;
    await pagar(40); expect(await st()).toBe('open'); await expect(pagar(61)).rejects.toMatchObject({ code: '23514' }); await pagar(60); expect(await st()).toBe('paid');
  });
  it('chamado: cliente abre e responde, mas não muda status; equipe responde', async () => {
    const t = (await b.como(u.donoB!, `insert into tickets (organization_id,subject,status) values ($1,'Ajuda','closed') returning id, status, protocol`, [o.b])).rows[0];
    expect(t.status).toBe('open'); expect(Number(t.protocol)).toBeGreaterThan(1000);
    expect((await b.como(u.donoB!, `update tickets set status='closed' where id=$1`, [t.id])).rowCount).toBe(0);
    await b.como(u.atend!, `insert into ticket_messages (organization_id,ticket_id,body) values ($1,$2,'Olá')`, [o.b, t.id], 'aal2');
    expect((await b.sql('select status from tickets where id=$1', [t.id]))[0].status).toBe('waiting_client');
    await b.como(u.donoB!, `insert into ticket_messages (organization_id,ticket_id,body,from_staff) values ($1,$2,'Oi',true)`, [o.b, t.id]);
    expect((await b.sql(`select from_staff from ticket_messages where ticket_id=$1 and body='Oi'`, [t.id]))[0].from_staff).toBe(false);
    await expect(b.como(u.donoB!, 'select private.rate_ticket($1,5,null)', [t.id])).rejects.toMatchObject({ code: '42501' });
  });
  it('automação: cliente pausa, mas não edita; execução repetida não conta duas vezes', async () => {
    await b.como(u.donoB!, `select private.set_automation_status($1,'active')`, [linhas.automations]);
    expect((await b.como(u.donoB!, `update automations set name='y'`)).rowCount).toBe(0);
    await expect(b.como(u.donoA!, `select private.set_automation_status($1,'paused')`, [linhas.automations])).rejects.toMatchObject({ code: '42501' });
    const exec = async () => (await b.app.query(`select private.ingest_run('ev1',$1,false,now(),now(),1,null,null,'stack') r`, [linhas.automations])).rows[0].r;
    expect(await exec()).toBe(true); expect(await exec()).toBe(false);
  });
  it('auditoria registra e ninguém apaga', async () => {
    expect((await b.sql(`select 1 from audit_logs where entity='contacts' and actor_id=$1`, [u.donoA])).length).toBeGreaterThan(0);
    await expect(b.como(u.super!, 'delete from audit_logs', [], 'aal2')).rejects.toMatchObject({ code: '42501' });
  });
  it('visitante sem login não alcança nada, e toda tabela tem RLS', async () => {
    expect(await b.sql(`select relname from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and not relrowsecurity`)).toEqual([]);
    expect(await b.sql(`select relname from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p','v') and has_table_privilege('anon',oid,'select,insert,update,delete')`)).toEqual([]);
    expect(await b.sql(`select proname from pg_proc where pronamespace='private'::regnamespace and has_function_privilege('anon',oid,'execute')`)).toEqual([]);
    await b.sql('create table public.nova_sem_cuidado (id int)'); const [n] = await b.sql(`select has_table_privilege('anon','public.nova_sem_cuidado','select') a, has_table_privilege('authenticated','public.nova_sem_cuidado','select') b`); await b.sql('drop table public.nova_sem_cuidado'); expect(n).toEqual({ a: false, b: false });
  });
  it('sessão: encerrada, vencida ou de outra pessoa não vale', async () => {
    const nova = async (quem: string, idade: string) => (await b.sql(`insert into auth.local_sessions (user_id,created_at) values ($1,now()-$2::interval) returning id`, [u[quem], idade]))[0].id;
    const ok = async (quem: string, id?: string) => { const c = await b.app.connect(); try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims',$1,true)`, [JSON.stringify({ sub: u[quem], session_id: id ?? '' })]); await c.query('set local role authenticated'); return (await c.query('select private.session_ok() r')).rows[0].r; } finally { await c.query('rollback'); c.release(); } };
    const s = await nova('colab', '1 day'); expect([await ok('colab', s), await ok('donoB', s), await ok('colab')]).toEqual([true, false, false]);
    expect([await ok('colab', await nova('colab', '31 days')), await ok('super', await nova('super', '11 hours')), await ok('super', await nova('super', '13 hours'))]).toEqual([false, true, false]);
    await b.sql('delete from auth.local_sessions where id=$1', [s]); expect(await ok('colab', s)).toBe(false);
  });
  it('registros antigos são apagados depois do prazo', async () => {
    await b.sql(`insert into security_events (kind,created_at) values ('antigo',now()-interval '13 months'),('recente',now()-interval '11 months')`); await b.sql('select private.retention()');
    expect((await b.sql(`select kind from security_events where kind in ('antigo','recente')`))).toEqual([{ kind: 'recente' }]);
  });
  it('limite de tentativas', async () => {
    const t = async () => (await b.app.query(`select private.rate_limit('k',2,60) r`)).rows[0].r;
    expect([await t(), await t(), await t()]).toEqual([true, true, false]);
  });
});

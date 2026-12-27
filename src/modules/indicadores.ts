import 'server-only';
import type { Consulta } from '@/lib/db';
/** Tudo calculado no banco sob RLS: quem só vê os próprios registros recebe números só dos próprios. */
export async function dashboardCliente(q: Consulta, org: string, dias: number) {
  const contar = (t: string, col: string, extra = '') => `(select count(*) from ${t} where organization_id=$1 and ${col}>now()-make_interval(days=>$2) ${extra})`;
  const antes = (t: string, col: string, extra = '') => `(select count(*) from ${t} where organization_id=$1 and ${col}<=now()-make_interval(days=>$2) and ${col}>now()-make_interval(days=>$2*2) ${extra})`;
  const [n] = await q(`select ${contar('contacts', 'created_at', `and kind='lead'`)} leads, ${antes('contacts', 'created_at', `and kind='lead'`)} leads_antes,
    ${contar('deals', 'closed_at', `and status='won'`)} conversoes, ${antes('deals', 'closed_at', `and status='won'`)} conversoes_antes, ${contar('appointments', 'created_at')} agendamentos, ${antes('appointments', 'created_at')} agendamentos_antes,
    ${contar('conversations', 'created_at')} atendimentos, ${antes('conversations', 'created_at')} atendimentos_antes, ${contar('automation_runs', 'started_at')} execucoes, ${contar('automation_runs', 'started_at', 'and success')} execucoes_ok,
    (select count(*) from tasks where organization_id=$1 and status<>'done') tarefas, (select count(*) from automation_errors where organization_id=$1 and resolved_at is null) ocorrencias,
    (select count(*) from automations where organization_id=$1 and status='active' and not demo) automacoes_ativas, (select count(*) from automations where organization_id=$1 and status<>'active' and not demo) automacoes_inativas,
    (select coalesce(sum(a.minutes_saved),0)::float/60 from automation_runs e join automations a on a.id=e.automation_id where e.organization_id=$1 and e.success and e.started_at>now()-make_interval(days=>$2)) horas`, [org, dias]);
  const serie = await q(`select d::date::text dia, count(c.id) filter (where c.handled_by='ai') a, count(c.id) filter (where c.handled_by='human') b
    from organizations o, generate_series((now() at time zone o.timezone)::date-($2::int-1),(now() at time zone o.timezone)::date,'1 day') d
    left join conversations c on c.organization_id=$1 and (c.created_at at time zone (select timezone from organizations where id=$1))::date=d::date where o.id=$1 group by d order by d`, [org, dias]);
  return { numeros: n, serie, nomes: ['Pela IA', 'Pela equipe'], titulo: 'Atendimentos' };
}
/** O que precisa de atenção em cada cliente. O RLS limita ao que a pessoa pode ver. */
export const PROBLEMAS = `select 'automacoes' aba, a.name titulo, count(*) n, a.organization_id, max(e.created_at) em
    from automation_errors e join automations a on a.id=e.automation_id where e.resolved_at is null group by a.id, a.name, a.organization_id
  union all select 'integracoes', name, 1, organization_id, updated_at from integrations where status='error'
  union all select 'chamados', subject, protocol, organization_id, created_at from tickets where status not in ('resolved','closed')
  union all select 'financeiro', description, 1, organization_id, due_date::timestamptz from invoices where status='open' and due_date<current_date`;
/** `n` é a quantidade de falhas ou o número do chamado. */
export const problemas = (q: Consulta, org: string, comoCliente = false) => q(`select p.*, o.name cliente from (${PROBLEMAS}) p join organizations o on o.id=p.organization_id where o.kind<>'internal' and ($1::text='todas' or p.organization_id::text=$1::text) and (not $2::boolean or p.aba in ('automacoes','chamados')) order by em desc limit 50`, [org, comoCliente]);
export async function dashboardInterno(q: Consulta, dias: number) {
  const [n] = await q(`select (select count(*) from organizations where kind<>'internal' and status='active') clientes, (select count(*) from organizations where kind<>'internal' and status<>'active') inativos,
    (select count(*) from profiles) usuarios, (select count(*) from automations where status='active' and not demo) automacoes, (select count(*) from automations where not demo) automacoes_total,
    (select count(*) from automation_runs where started_at>now()-make_interval(days=>$1)) execucoes, (select count(*) from automation_runs where success and started_at>now()-make_interval(days=>$1)) execucoes_ok,
    (select count(*) from tickets where status not in ('resolved','closed')) chamados,
    (select count(*) from automation_errors where resolved_at is null) ocorrencias,
    (select count(*) from tasks t join organizations o on o.id=t.organization_id and o.kind='internal' where t.status<>'done') tarefas,
    (select count(*) from appointments where status in ('scheduled','confirmed') and (starts_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date) hoje,
    (select count(*) from private.pending_accounts()) contas,
    (select coalesce(sum(a.minutes_saved),0)::float/60 from automation_runs e join automations a on a.id=e.automation_id where e.success and e.started_at>now()-make_interval(days=>$1)) horas,
    case when private.staff_can('finance.view') then (select coalesce(sum(amount_cents),0) from subscriptions where status='active') end receita,
    case when private.staff_can('finance.view') then (select coalesce(sum(amount_cents),0) from invoices where status='open' and due_date<current_date) end atraso`, [dias]);
  const serie = await q(`select d::date::text dia, count(e.id) filter (where e.success) a, count(e.id) filter (where not e.success) b from generate_series((now() at time zone 'America/Sao_Paulo')::date-($1::int-1),(now() at time zone 'America/Sao_Paulo')::date,'1 day') d
    left join automation_runs e on (e.started_at at time zone 'America/Sao_Paulo')::date=d::date group by d order by d`, [dias]);
  return { numeros: n, serie, nomes: ['Com sucesso', 'Com falha'], titulo: 'Execuções das automações' };
}
/** Financeiro da empresa cliente em um mês. Recebido e pago contam pela data em que o dinheiro entrou ou saiu. */
export async function caixa(q: Consulta, org: string, mes: string) {
  const v = [org, mes + '-01']; const doMes = (col: string) => `${col}>=$2::date and ${col}<$2::date + interval '1 month'`; const soma = (kind: string, onde: string) => `coalesce(sum(amount_cents) filter (where kind='${kind}' and ${onde}),0)::bigint`; const aberto = `settled_on is null and due_date<$2::date + interval '1 month'`;
  const [n] = await q(`select ${soma('in', doMes('settled_on'))} recebido, ${soma('out', doMes('settled_on'))} pago, ${soma('in', aberto)} a_receber, ${soma('out', aberto)} a_pagar, count(*) filter (where settled_on is null and due_date<current_date) atrasados from cash_entries where organization_id=$1`, v);
  return { numeros: n, categorias: await q(`select kind, category, sum(amount_cents)::bigint total from cash_entries where organization_id=$1 and ${doMes('settled_on')} group by 1,2 order by 3 desc`, v),
    meses: await q(`select to_char(m,'YYYY-MM') mes, ${soma('in', 'true')} entrou, ${soma('out', 'true')} saiu from generate_series($2::date - interval '5 months',$2::date,interval '1 month') m left join cash_entries e on e.organization_id=$1 and e.settled_on>=m and e.settled_on<m + interval '1 month' group by m order by m`, v),
    abertos: await q(`select t.id,t.kind,t.description,t.amount_cents,t.due_date,(t.due_date<current_date) atrasado,(select name from contacts x where x.id=t.contact_id) contact_name from cash_entries t where t.organization_id=$1 and ${aberto} order by t.due_date,t.id limit 100`, v),
    equipe: (await q('select count(*) pessoas, coalesce(sum(salary_cents),0)::bigint folha from employees where organization_id=$1 and active', [org]))[0] };
}
type Bloco = { titulo: string; colunas: string[]; dinheiro?: number[]; linhas: unknown[][] };
export async function relatorio(q: Consulta, org: string, de: string, ate: string): Promise<Bloco[]> {
  const f = (col: string) => `${org === 'todas' ? '$1::text is not null' : 't.organization_id=$1::uuid'} and t.${col}>=$2::date and t.${col}<$3::date+1`;
  const tirar = async (titulo: string, colunas: string[], sql: string, dinheiro?: number[]): Promise<Bloco> => ({ titulo, colunas, dinheiro, linhas: (await q(sql, [org, de, ate])).map((x) => Object.values(x)) });
  const b = [
    await tirar('Leads por origem', ['Origem', 'Leads'], `select coalesce(nullif(t.source,''),'Não informada'), count(*) n from contacts t where ${f('created_at')} group by 1 order by n desc limit 20`),
    await tirar('Oportunidades', ['Situação', 'Quantidade', 'Valor'], `select case t.status when 'won' then 'Ganhas' when 'lost' then 'Perdidas' else 'Em aberto' end, count(*) n, sum(t.amount_cents) from deals t where ${f('created_at')} group by 1 order by 1`, [2]),
    await tirar('Motivos de perda', ['Motivo', 'Quantidade'], `select r.name, count(*) n from deals t join loss_reasons r on r.id=t.loss_reason_id where ${f('closed_at')} group by 1 order by n desc`),
    await tirar('Atendimentos', ['Atendido por', 'Conversas', 'Encerradas'], `select case t.handled_by when 'ai' then 'IA' else 'Equipe' end, count(*) n, count(*) filter (where t.status='closed') encerradas from conversations t where ${f('created_at')} group by 1 order by 1`),
    await tirar('Agenda', ['Situação', 'Horários'], `select case t.status when 'scheduled' then 'Agendados' when 'confirmed' then 'Confirmados' when 'done' then 'Realizados' when 'cancelled' then 'Cancelados' else 'Faltas' end, count(*) n from appointments t where ${f('starts_at')} group by 1 order by n desc`),
    await tirar('Produtividade', ['Pessoa', 'Tarefas concluídas'], `select coalesce(p.full_name,'Sem responsável'), count(*) n from tasks t left join profiles p on p.id=t.assigned_to where t.status='done' and ${f('completed_at')} group by 1 order by n desc`),
    await tirar('Automações', ['Automação', 'Execuções', 'Com sucesso', 'Horas economizadas'], `select a.name, count(*) n, count(*) filter (where t.success), round((sum(a.minutes_saved) filter (where t.success)/60)::numeric,1)::float from automation_runs t join automations a on a.id=t.automation_id where ${f('started_at')} group by a.id,a.name order by n desc limit 50`),
  ];
  if ((await q<{ ok: boolean }>(`select private.staff_can('finance.view') ok`))[0]!.ok) b.push(await tirar('Rentabilidade por cliente', ['Cliente', 'Recebido', 'Custos', 'Resultado'], `select * from (select t.name, (select coalesce(sum(p.amount_cents),0) from payments p where p.organization_id=t.id and p.paid_on between $2::date and $3::date) r, (select coalesce(sum(c.amount_cents),0) from cost_entries c where c.organization_id=t.id and c.incurred_on between $2::date and $3::date) c from organizations t where t.kind<>'internal' and ($1::text='todas' or t.id::text=$1::text)) z cross join lateral (select z.r-z.c) l where r>0 or c>0 order by 4 desc`, [1, 2, 3]));
  return b;
}

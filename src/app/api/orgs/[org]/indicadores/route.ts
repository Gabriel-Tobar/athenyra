import { z } from 'zod';
import { decifrar } from '@/lib/cripto';
import { rota } from '@/lib/rota';
import { Erro } from '@/lib/erros';
import { caixa, dashboardCliente, dashboardInterno, PROBLEMAS, problemas, relatorio } from '@/modules/indicadores';
import { hoje } from '@/modules/hoje';
import { validar } from '@/modules/servico';
const lerCpf = (v: unknown, eu: string) => (v ? decifrar(String(v), `cpf:${eu}`) : null);
const periodo = z.object({ de: z.iso.date(), ate: z.iso.date() });
/** Dados que não são uma tabela simples: dashboards, relatórios, equipe e clientes. */
export const GET = rota<{ org: string }>(async ({ q, params: { org }, url, acesso }) => {
  const p = url.searchParams; const dias = [7, 30, 90].find((d) => d === Number(p.get('dias'))) ?? 30; const todas = org === 'todas'; const comoCliente = p.get('como') === 'cliente'; // a visualização do admin mostra só o que o cliente veria
  switch (p.get('tipo')) {
    case 'dashboard': return todas ? dashboardInterno(q, dias) : dashboardCliente(q, org, dias);
    case 'problemas': return problemas(q, org, comoCliente);
    case 'hoje': if (todas) break; return hoje(q, org);
    case 'caixa': { if (todas) break; const d = validar(z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }), Object.fromEntries(p)); return caixa(q, org, d.mes); }
    case 'modelos': return q(`select t.id,t.name nome,t.segment nicho,t.description descricao,t.content conteudo,t.updated_at,(select count(*) from client_accounts c where c.template_id=t.id) clientes from board_templates t order by t.name`);
    case 'contas': return q('select * from private.pending_accounts()');
    case 'relatorio': { const d = validar(periodo, Object.fromEntries(p)); return relatorio(q, org, d.de, d.ate); }
    case 'pessoas': return q(`select p.id, p.full_name nome, m.role cargo from organization_members m join profiles p on p.id=m.user_id where m.organization_id=$1 and m.status='active'
        union select p.id, p.full_name, s.role from staff_members s join profiles p on p.id=s.user_id where s.status='active' and private.is_staff() and not $2::boolean order by 2`, [todas ? acesso.interna : org, comoCliente]);
    case 'equipe': return { membros: await q(`select p.id, p.full_name nome, p.email, m.role cargo, m.status situacao, m.created_at,
          (select coalesce(jsonb_object_agg(x.permission,x.scope),'{}') from member_permissions x where x.organization_id=m.organization_id and x.user_id=m.user_id) excecoes from organization_members m join profiles p on p.id=m.user_id where m.organization_id=$1 order by 2`, [org]),
        convites: await q(`select id,email,role cargo,expires_at from invitations where organization_id=$1 and status='pending' and expires_at>now() order by created_at desc`, [org]),
        permissoes: await q('select key,label from permissions where not internal_only order by label'), padroes: await q(`select role,permission,scope from role_permissions where context='member'`) };
    case 'funcionarios': if (!acesso.equipe) throw new Erro(403, 'Você não tem permissão.');
      return { membros: await q(`select p.id,p.full_name nome,p.email,s.role cargo,s.status situacao,s.created_at,(select coalesce(array_agg(a.organization_id),'{}') from staff_organization_access a where a.user_id=s.user_id) acessos from staff_members s join profiles p on p.id=s.user_id order by 2`),
        convites: await q(`select id,email,role cargo,expires_at from invitations where organization_id=$1 and status='pending' and expires_at>now()`, [acesso.interna]), clientes: await q(`select id,name nome from organizations where kind<>'internal' order by name`) };
    case 'clientes': return q(`select coalesce(pr.n,0) problemas,(select count(*) from automations a where a.organization_id=o.id and a.status='active' and not a.demo) automacoes_ativas,
        (select count(*) from tasks k where k.organization_id=o.id and k.status<>'done') tarefas,(select count(*) from organization_members m where m.organization_id=o.id and m.status='active') pessoas,o.id,o.kind tipo,o.name nome,o.document documento,o.email,o.phone telefone,o.status situacao,o.created_at,(select count(*) from automations a where a.organization_id=o.id) automacoes,
        (select coalesce(f.segment,t.segment) from client_accounts f left join board_templates t on t.id=f.template_id where f.organization_id=o.id) nicho,
        case when private.staff_can('finance.view') then (select coalesce(sum(amount_cents),0) from subscriptions s where s.organization_id=o.id and s.status='active') end mensal,
        exists(select 1 from invoices i where i.organization_id=o.id and i.status='open' and i.due_date<current_date) atraso
        from organizations o left join (select organization_id, count(*) n from (${PROBLEMAS}) p group by 1) pr on pr.organization_id=o.id where o.kind<>'internal' and o.id=any(private.orgs('clients.view','all')) order by o.name limit 1000`);
    case 'empresa': return (await q('select id,name,email,phone,timezone,document,kind from organizations where id=$1', [org]))[0] ?? null;
    case 'periodos': return q('select distinct period, starts_on, ends_on from reports where organization_id=$1 order by starts_on desc', [org]);
    case 'perfil': { if (comoCliente) return { nome: '', sobrenome: '', telefone: null, email: '', cpf: null }; /* na visualização, nunca os dados do próprio admin */ const [x] = await q(`select coalesce(first_name,split_part(full_name,' ',1)) nome,coalesce(last_name,case when position(' ' in full_name)>0 then substr(full_name,position(' ' in full_name)+1) else '' end) sobrenome,phone telefone,email,(select cpf from profile_documents) cpf from profiles where id=$1`, [acesso.id]); return { ...x, cpf: lerCpf(x?.cpf, acesso.id) }; }
    case 'meus-dados': return { perfil: await q('select * from profiles where id=$1', [acesso.id]), documentos: (await q('select * from profile_documents')).map((x) => ({ ...x, cpf: lerCpf(x.cpf, acesso.id) })), vinculos: await q('select * from organization_members where user_id=$1', [acesso.id]), consentimentos: await q('select * from consents'), pedidos: await q('select * from data_requests where user_id=$1', [acesso.id]), notificacoes: await q('select title,created_at from notifications') };
  }
  throw new Erro(404, 'Consulta não encontrada.');
});

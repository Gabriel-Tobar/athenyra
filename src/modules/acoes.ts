import 'server-only';
import { z } from 'zod';
import { cifrar, hash, novoToken } from '@/lib/cripto';
import type { Consulta } from '@/lib/db';
import { env } from '@/lib/env';
import { Erro } from '@/lib/erros';
import type { Acesso } from '@/lib/sessao';
import { lerCsv } from './csv';
import { documento } from './documento';
import { ESQUEMA } from './quadros';
import { validar } from './servico';

type Ctx = { q: Consulta; org: string; acesso: Acesso };
const id = z.guid(); const alcance = z.enum(['all', 'own', 'none']).nullable(); const situacao = z.enum(['active', 'blocked', 'removed']);
const acao = <T>(esquema: z.ZodType<T>, fn: (d: T, c: Ctx) => Promise<unknown>) => (dados: unknown, c: Ctx) => fn(validar(esquema, dados), c);
const textoModelo = { nome: z.string().trim().min(2, 'Preencha o nome').max(80), nicho: z.string().trim().max(80).optional(), descricao: z.string().trim().max(300).optional() };
async function convidar(q: Consulta, org: string, email: string, cargo: string) {
  const token = novoToken(); await q('select private.create_invitation($1,$2,$3,$4)', [org, email, cargo, hash(token)]);
  return { link: `${env().APP_URL}/convite/${token}` }; // o link aparece uma única vez; no banco fica só o hash
}
/** Aceita 31/12/1990 ou 1990-12-31; o que não for data fica vazio. */
const nascimento = (v?: string) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v?.trim() ?? ''); const iso = m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : v?.trim(); return iso && z.iso.date().safeParse(iso).success && iso > '1900-01-01' && iso <= new Date().toISOString().slice(0, 10) ? iso : null; };
/** Operações que não são um simples criar/alterar. A permissão de cada uma é conferida no banco. */
export const ACOES: Record<string, (dados: unknown, c: Ctx) => Promise<unknown>> = {
  'convidar': acao(z.strictObject({ email: z.email('E-mail inválido'), cargo: z.string() }), (d, { q, org }) => convidar(q, org, d.email, d.cargo)),
  'cancelar-convite': acao(z.strictObject({ id }), (d, { q }) => q('select private.revoke_invitation($1)', [d.id])),
  'membro': acao(z.strictObject({ usuario: id, cargo: z.string(), situacao }), (d, { q, org }) => q('select private.set_member($1,$2,$3,$4)', [org, d.usuario, d.cargo, d.situacao])),
  'permissao': acao(z.strictObject({ usuario: id, permissao: z.string(), alcance }), (d, { q, org }) => q('select private.set_member_permission($1,$2,$3,$4)', [org, d.usuario, d.permissao, d.alcance])),
  'funcionario': acao(z.strictObject({ usuario: id, cargo: z.string(), situacao }), (d, { q }) => q('select private.set_staff($1,$2,$3)', [d.usuario, d.cargo, d.situacao])),
  'funcionario-acesso': acao(z.strictObject({ usuario: id, liberar: z.boolean() }), (d, { q, org }) => q('select private.set_staff_access($1,$2,$3)', [d.usuario, org, d.liberar])),
  'funcionario-permissao': acao(z.strictObject({ usuario: id, permissao: z.string(), alcance }), (d, { q }) => q('select private.set_staff_permission($1,$2,$3)', [d.usuario, d.permissao, d.alcance])),
  'liberar-conta': acao(z.strictObject({ usuario: id, cargo: z.enum(['owner', 'manager', 'collaborator']) }), (d, { q, org }) => q('select private.release_account($1,$2,$3)', [d.usuario, org, d.cargo])),
  'resolver-falhas': acao(z.strictObject({ id }), async (d, { q }) => (await q('select private.resolve_automation_errors($1) resolvidas', [d.id]))[0]),
  'novo-cliente': acao(z.strictObject({ tipo: z.enum(['company', 'person']), nome: z.string().trim().min(2, 'Preencha o nome').max(160), documento: z.string(), email: z.email('E-mail inválido'), telefone: z.string().max(20).optional(), modelo: z.union([z.literal(''), id]).optional() }), async (d, { q }) => {
    const doc = documento(d.tipo, d.documento); if (!doc) throw new Erro(400, 'Confira os campos destacados.', { documento: d.tipo === 'person' ? 'CPF inválido' : 'CNPJ inválido' });
    const [r] = await q<{ id: string }>('select private.create_client($1,$2,$3,$4,$5) id', [d.tipo, d.nome, doc, d.email, d.telefone || null]);
    if (d.modelo) await q('select private.apply_template($1,$2)', [r!.id, d.modelo]);
    return { id: r!.id, ...(await convidar(q, r!.id, d.email, 'owner')) };
  }),
  'dados-cliente': acao(z.strictObject({ nome: z.string().trim().min(2, 'Preencha o nome').max(160), documento: z.string().max(20), email: z.union([z.literal(''), z.email('E-mail inválido')]), telefone: z.string().max(20) }), async (d, { q, org }) => {
    const [o] = await q<{ kind: 'company' | 'person' }>('select kind from organizations where id=$1', [org]); const doc = d.documento.trim() ? documento(o?.kind ?? 'company', d.documento) : null;
    if (d.documento.trim() && !doc) throw new Erro(400, 'Confira os campos destacados.', { documento: o?.kind === 'person' ? 'CPF inválido' : 'CNPJ inválido' });
    await q('select private.set_client_data($1,$2,$3,$4,$5)', [org, d.nome, doc, d.email || null, d.telefone || null]);
  }),
  'quadro': acao(ESQUEMA, (d, { q, org }) => q('select private.set_board($1,$2)', [org, JSON.stringify(d)])),
  /** O próprio cliente organiza as páginas que já tem; o banco recusa página nova. */
  'meu-quadro': acao(ESQUEMA, (d, { q, org }) => q('select private.set_my_board($1,$2)', [org, JSON.stringify(d)])),
  'salvar-modelo': acao(z.strictObject({ modelo: z.union([z.literal(''), id]).optional(), ...textoModelo }), async (d, { q, org }) => (await q<{ id: string }>('select private.save_template($1,$2,$3,$4,$5) id', [org, d.modelo || null, d.nome, d.nicho || null, d.descricao || null]))[0]),
  'aplicar-modelo': acao(z.strictObject({ modelo: id }), (d, { q, org }) => q('select private.apply_template($1,$2)', [org, d.modelo])),
  'editar-modelo': acao(z.strictObject({ modelo: id, ...textoModelo }), async (d, { q }) => { if (!(await q('update board_templates set name=$2,segment=$3,description=$4,updated_at=now() where id=$1 returning id', [d.modelo, d.nome, d.nicho || null, d.descricao || null])).length) throw new Erro(403, 'Você não tem permissão para esta ação.'); }),
  'excluir-modelo': acao(z.strictObject({ modelo: id }), async (d, { q }) => { if (!(await q('delete from board_templates where id=$1 returning id', [d.modelo])).length) throw new Erro(403, 'Você não tem permissão para esta ação.'); }),
  /** Marca que alguém abriu a mensagem no WhatsApp. O sistema não sabe se ela foi mesmo enviada. */
  'aviso-enviado': acao(z.strictObject({ consulta: id, tipo: z.enum(['confirm', 'reminder', 'missed', 'return']) }), (d, { q, org }) => q('insert into reminder_sends (organization_id,appointment_id,kind) values ($1,$2,$3) on conflict (organization_id,appointment_id,kind) do nothing', [org, d.consulta, d.tipo])),
  'faltas-antes': acao(z.strictObject({ taxa: z.number('Número inválido').min(0, 'Mínimo: 0').max(100, 'Máximo: 100').nullable() }), async (d, { q, org }) => { if (!(await q('update organizations set baseline_no_show=$2 where id=$1 returning id', [org, d.taxa])).length) throw new Erro(403, 'Você não tem permissão para esta ação.'); }),
  'situacao-cliente': acao(z.strictObject({ situacao: z.enum(['active', 'suspended']) }), (d, { q, org }) => q('select private.set_client_status($1,$2)', [org, d.situacao])),
  'empresa': acao(z.strictObject({ name: z.string().trim().min(2).max(160), email: z.email().nullable(), phone: z.string().max(20).nullable(), timezone: z.string().refine((v) => Intl.supportedValuesOf('timeZone').includes(v), 'Fuso inválido') }), async (d, { q, org }) => {
    if (!(await q('update organizations set name=$2,email=$3,phone=$4,timezone=$5 where id=$1 returning id', [org, d.name, d.email, d.phone, d.timezone])).length) throw new Erro(403, 'Você não tem permissão para esta ação.');
  }),
  'perfil': acao(z.strictObject({ nome: z.string().trim().min(2, 'Preencha seu nome').max(80), sobrenome: z.string().trim().max(79), cpf: z.string().max(20), telefone: z.string().max(20).nullable() }), async (d, { q, acesso }) => {
    const cpf = d.cpf.trim() ? documento('person', d.cpf) : null; if (d.cpf.trim() && !cpf) throw new Erro(400, 'Confira os campos destacados.', { cpf: 'CPF inválido' });
    await q('update profiles set first_name=$2, last_name=$3, full_name=trim($2::text||\' \'||$3::text), phone=$4 where id=$1', [acesso.id, d.nome, d.sobrenome, d.telefone]);
    await q('insert into profile_documents (cpf) values ($1) on conflict (user_id) do update set cpf=excluded.cpf, updated_at=now()', [cpf && cifrar(cpf, `cpf:${acesso.id}`)]);
  }),
  'automacao': acao(z.strictObject({ id, situacao: z.enum(['active', 'paused', 'disabled']) }), (d, { q }) => q('select private.set_automation_status($1,$2)', [d.id, d.situacao])),
  'segredo': acao(z.strictObject({ id, valor: z.string().min(1).max(5000) }), (d, { q }) => q('select private.set_integration_secret($1,$2)', [d.id, cifrar(d.valor, d.id)])),
  'avaliar': acao(z.strictObject({ id, nota: z.int().min(1).max(5), comentario: z.string().max(1000).optional() }), (d, { q }) => q('select private.rate_ticket($1,$2,$3)', [d.id, d.nota, d.comentario ?? null])),
  'gerar-cobrancas': acao(z.strictObject({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }), async (d, { q }) => (await q('select private.generate_invoices($1) criadas', [d.mes + '-01']))[0]),
  'ler-notificacoes': acao(z.strictObject({}), (_, { q }) => q('update notifications set read_at=now() where read_at is null')),
  'pedido-lgpd': acao(z.strictObject({ tipo: z.enum(['export', 'delete']) }), (d, { q }) => q('insert into data_requests (kind) values ($1)', [d.tipo])),
  /** Interessado novo: contato e oportunidade de uma vez, na primeira etapa do funil. */
  'novo-lead': acao(z.strictObject({ nome: z.string().trim().min(2, 'Preencha o nome').max(160), telefone: z.string().trim().regex(/^[\d\s()+-]{8,20}$/, 'Telefone inválido'), origem: z.string().trim().max(160).optional(), anotacao: z.string().trim().max(5000).optional() }), async (d, { q, org }) => {
    const [e] = await q<{ id: string; pipeline_id: string }>('select e.id, e.pipeline_id from pipeline_stages e join pipelines p on p.id=e.pipeline_id where e.organization_id=$1 order by p.position, p.created_at, e.position, e.created_at limit 1', [org]); if (!e) throw new Erro(409, 'Crie um funil com pelo menos uma etapa em Ajustes.');
    const [c] = await q<{ id: string }>('insert into contacts (organization_id,name,phone,source) values ($1,$2,$3,$4) returning id', [org, d.nome, d.telefone, d.origem || null]);
    const [o] = await q<{ id: string }>('insert into deals (organization_id,title,contact_id,pipeline_id,stage_id) values ($1,$2,$3,$4,$5) returning id', [org, d.nome, c!.id, e.pipeline_id, e.id]);
    if (d.anotacao) await q('insert into interactions (organization_id,contact_id,body) values ($1,$2,$3)', [org, c!.id, d.anotacao]); return o;
  }),
  /** Registra que alguém falou com o interessado e, se quiser, marca o próximo contato. */
  'follow-up': acao(z.strictObject({ id, anotacao: z.string().trim().max(5000), proximo: z.union([z.literal(''), z.iso.date('Data inválida')]) }), async (d, { q, org }) => {
    const [x] = await q<{ contact_id: string | null }>('update deals set next_contact_on=$3, last_contact_at=now() where id=$1 and organization_id=$2 returning contact_id', [d.id, org, d.proximo || null]); if (!x) throw new Erro(403, 'Você não tem permissão para esta ação.');
    if (d.anotacao && x.contact_id) await q(`insert into interactions (organization_id,contact_id,kind,body) values ($1,$2,'message',$3)`, [org, x.contact_id, d.anotacao]);
  }),
  'gerar-salarios': acao(z.strictObject({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }), async (d, { q, org }) => (await q('select private.generate_payroll($1,$2) criados', [org, d.mes + '-01']))[0]),
  'quitar': acao(z.strictObject({ id, em: z.iso.date('Data inválida') }), async (d, { q, org }) => { if (!(await q('update cash_entries set settled_on=$3 where id=$1 and organization_id=$2 and settled_on is null returning id', [d.id, org, d.em])).length) throw new Erro(403, 'Você não tem permissão para esta ação.'); }),
  'distribuir': acao(z.strictObject({}), async (_, { q, org }) => {
    const gente = await q<{ user_id: string }>(`select user_id from organization_members where organization_id=$1 and status='active' and role<>'owner' order by user_id`, [org]);
    if (!gente.length) throw new Erro(409, 'Não há gerentes ou colaboradores para receber os leads.');
    const n = await q(`with s as (select id, row_number() over (order by created_at)-1 n from contacts where organization_id=$1 and owner_id is null and kind='lead')
      update contacts c set owner_id=($2::uuid[])[(s.n % $3)+1] from s where c.id=s.id returning c.id`, [org, gente.map((g) => g.user_id), gente.length]);
    return { distribuidos: n.length };
  }),
  'importar-contatos': acao(z.strictObject({ csv: z.string().max(900_000, 'Arquivo grande demais'), pacientes: z.boolean().optional() }), async (d, { q, org }) => {
    if (!(await q<{ ok: boolean }>(`select private.can($1,'crm.transfer') ok`, [org]))[0]!.ok) throw new Erro(403, 'Você não tem permissão para importar.');
    const linhas = lerCsv(d.csv); if (!linhas.length || !('nome' in linhas[0]!)) throw new Erro(400, 'A planilha precisa ter uma coluna "nome".');
    if (linhas.length > 2000) throw new Erro(400, 'Importe no máximo 2.000 contatos por vez.');
    const bons = linhas.filter((l) => l.nome).map((l) => ({ name: l.nome!.slice(0, 160), email: z.email().safeParse(l['e-mail'] ?? l.email).data?.toLowerCase() ?? null, phone: (l.telefone ?? '').slice(0, 20) || null, company: l.empresa?.slice(0, 160) || null, source: l.origem?.slice(0, 160) || 'Importação', birth_date: nascimento(l['data de nascimento'] ?? l.nascimento) }));
    const n = await q(`insert into contacts (organization_id,name,email,phone,company,source,birth_date,kind) select $1,x.name,x.email,x.phone,x.company,x.source,x.birth_date,$3 from jsonb_to_recordset($2::jsonb) x(name text,email text,phone text,company text,source text,birth_date date)
      where x.email is null or not exists (select 1 from contacts c where c.organization_id=$1 and c.email=x.email) returning id`, [org, JSON.stringify(bons), d.pacientes ? 'customer' : 'lead']);
    return { importados: n.length, ignorados: linhas.length - n.length };
  }),
};

import 'server-only';
import { z } from 'zod';
import { cifrar, hash, novoToken } from '@/lib/cripto';
import type { Consulta } from '@/lib/db';
import { env } from '@/lib/env';
import { Erro } from '@/lib/erros';
import type { Acesso } from '@/lib/sessao';
import { lerCsv } from './csv';
import { documento } from './documento';
import { validar } from './servico';

type Ctx = { q: Consulta; org: string; acesso: Acesso };
const id = z.guid(); const alcance = z.enum(['all', 'own', 'none']).nullable(); const situacao = z.enum(['active', 'blocked', 'removed']);
const acao = <T>(esquema: z.ZodType<T>, fn: (d: T, c: Ctx) => Promise<unknown>) => (dados: unknown, c: Ctx) => fn(validar(esquema, dados), c);
async function convidar(q: Consulta, org: string, email: string, cargo: string) {
  const token = novoToken(); await q('select private.create_invitation($1,$2,$3,$4)', [org, email, cargo, hash(token)]);
  return { link: `${env().APP_URL}/convite/${token}` }; // o link aparece uma única vez; no banco fica só o hash
}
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
  'novo-cliente': acao(z.strictObject({ tipo: z.enum(['company', 'person']), nome: z.string().trim().min(2, 'Preencha o nome').max(160), documento: z.string(), email: z.email('E-mail inválido'), telefone: z.string().max(20).optional() }), async (d, { q }) => {
    const doc = documento(d.tipo, d.documento); if (!doc) throw new Erro(400, 'Confira os campos destacados.', { documento: d.tipo === 'person' ? 'CPF inválido' : 'CNPJ inválido' });
    const [r] = await q<{ id: string }>('select private.create_client($1,$2,$3,$4,$5) id', [d.tipo, d.nome, doc, d.email, d.telefone || null]);
    return { id: r!.id, ...(await convidar(q, r!.id, d.email, 'owner')) };
  }),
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
  'distribuir': acao(z.strictObject({}), async (_, { q, org }) => {
    const gente = await q<{ user_id: string }>(`select user_id from organization_members where organization_id=$1 and status='active' and role<>'owner' order by user_id`, [org]);
    if (!gente.length) throw new Erro(409, 'Não há gerentes ou colaboradores para receber os leads.');
    const n = await q(`with s as (select id, row_number() over (order by created_at)-1 n from contacts where organization_id=$1 and owner_id is null and kind='lead')
      update contacts c set owner_id=($2::uuid[])[(s.n % $3)+1] from s where c.id=s.id returning c.id`, [org, gente.map((g) => g.user_id), gente.length]);
    return { distribuidos: n.length };
  }),
  'importar-contatos': acao(z.strictObject({ csv: z.string().max(900_000, 'Arquivo grande demais') }), async (d, { q, org }) => {
    if (!(await q<{ ok: boolean }>(`select private.can($1,'crm.transfer') ok`, [org]))[0]!.ok) throw new Erro(403, 'Você não tem permissão para importar.');
    const linhas = lerCsv(d.csv); if (!linhas.length || !('nome' in linhas[0]!)) throw new Erro(400, 'A planilha precisa ter uma coluna "nome".');
    if (linhas.length > 2000) throw new Erro(400, 'Importe no máximo 2.000 contatos por vez.');
    const bons = linhas.filter((l) => l.nome).map((l) => ({ name: l.nome!.slice(0, 160), email: z.email().safeParse(l['e-mail'] ?? l.email).data?.toLowerCase() ?? null, phone: (l.telefone ?? '').slice(0, 20) || null, company: l.empresa?.slice(0, 160) || null, source: l.origem?.slice(0, 160) || 'Importação' }));
    const n = await q(`insert into contacts (organization_id,name,email,phone,company,source) select $1,x.name,x.email,x.phone,x.company,x.source from jsonb_to_recordset($2::jsonb) x(name text,email text,phone text,company text,source text)
      where x.email is null or not exists (select 1 from contacts c where c.organization_id=$1 and c.email=x.email) returning id`, [org, JSON.stringify(bons)]);
    return { importados: n.length, ignorados: linhas.length - n.length };
  }),
};

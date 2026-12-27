import 'server-only';
import type { z } from 'zod';
import type { Consulta } from '@/lib/db';
import { Erro } from '@/lib/erros';
import { recurso, validador, type Recurso } from './recursos';

export function validar<T>(esquema: z.ZodType<T>, dados: unknown): T {
  const r = esquema.safeParse(dados); if (r.success) return r.data;
  const campos: Record<string, string> = {};
  for (const i of r.error.issues) campos[String(i.path[0] ?? '_')] ??= i.code === 'unrecognized_keys' ? 'Campo não aceito' : i.message.startsWith('Invalid input') ? 'Preencha este campo' : i.message;
  throw new Erro(400, 'Confira os campos destacados.', campos);
}
export function achar(nome: string): Recurso { const r = recurso(nome); if (!r) throw new Erro(404, 'Recurso não encontrado.'); return r; }

const resumoExecucoes = `left join lateral (select count(*) runs, count(*) filter (where success) runs_ok, sum(customers) customers, max(started_at) last_run,
  (select count(*) from automation_errors x where x.automation_id=t.id and x.resolved_at is null) problems
  from automation_runs e where e.automation_id=t.id and e.started_at > now()-interval '30 days') r on true`;
// Nomes de tabela e coluna vêm só do registro em recursos.ts; valores sempre vão como parâmetro.
const base = (r: Recurso) => `select t.*${r.extras ? ', ' + r.extras : ''} from ${r.tabela} t ${r.tabela === 'automations' ? resumoExecucoes : ''}`;

export async function listar(q: Consulta, nome: string, org: string, busca: URLSearchParams, limite = 50) {
  const r = achar(nome); const v: unknown[] = []; const onde = [r.onde ?? 'true']; const p = (x: unknown) => `$${v.push(x)}`;
  if (org !== 'todas') onde.push(`t.organization_id=${p(org)}`); else if (busca.get('clientes') === '1') onde.push(`t.organization_id in (select id from organizations where kind<>'internal')`);
  const texto = busca.get('q')?.trim().slice(0, 100);
  if (texto && r.busca) { const alvo = p(`%${texto.replace(/[\\%_]/g, '\\$&')}%`); onde.push(`(${r.busca.map((b) => `t.${b} ilike ${alvo}`).join(' or ')})`); }
  for (const f of r.campos) if (['opcao', 'rel', 'pessoa'].includes(f.tipo) && busca.get(f.nome)) onde.push(`t.${f.nome}=${p(busca.get(f.nome))}`);
  if (r.tabela === 'appointments') { if (busca.get('de')) onde.push(`t.ends_at > ${p(busca.get('de'))}`); if (busca.get('ate')) onde.push(`t.starts_at < ${p(busca.get('ate'))}`); }
  if (r.tabela === 'reports') { // o mês traz também as semanas que tocam nele
    const mes = busca.get('mes'), semana = busca.get('semana'); if (mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) { const m = p(`${mes}-01`); onde.push(`t.starts_on < ${m}::date + interval '1 month' and t.ends_on >= ${m}::date`); }
    if (semana && /^\d{4}-\d{2}-\d{2}$/.test(semana)) onde.push(`t.period='week' and t.starts_on=${p(semana)}`);
  }
  if (r.tabela === 'cash_entries' && /^\d{4}-(0[1-9]|1[0-2])$/.test(busca.get('mes') ?? '')) { const m = p(`${busca.get('mes')}-01`); const no = (col: string) => `(t.${col}>=${m}::date and t.${col}<${m}::date + interval '1 month')`; onde.push(`(${no('due_date')} or ${no('settled_on')})`); }
  if (r.tabela === 'conversations' && busca.get('automation_id')) onde.push(`t.automation_id=${p(busca.get('automation_id'))}`);
  const comoCliente = busca.get('como') === 'cliente'; if (comoCliente && nome === 'documentos') onde.push('not t.internal');
  const pagina = Math.min(Math.max(Math.trunc(Number(busca.get('pagina'))) || 1, 1), 10_000);
  const tam = Math.min(Math.max(Math.trunc(Number(busca.get('limite'))) || limite, 1), limite === 50 ? 200 : limite);
  const filtro = onde.join(' and ');
  const [n] = await q<{ n: number }>(`select count(*) n from ${r.tabela} t where ${filtro}`, v);
  const itens = await q(`${base(r)} where ${filtro} order by ${(r.ordem ?? 'created_at desc').split(', ').map((o) => 't.' + o).join(', ')}, t.id limit ${tam} offset ${(pagina - 1) * tam}`, v);
  if (comoCliente) for (const x of itens) delete x.detail; // detalhe técnico que o cliente não recebe
  return { itens, total: n!.n, pagina, porPagina: tam };
}
export async function obter(q: Consulta, nome: string, org: string, id: string) {
  const [x] = await q(`${base(achar(nome))} where t.id=$1 and t.organization_id=$2`, [id, org]);
  if (!x) throw new Erro(404, 'Registro não encontrado.'); return x;
}
async function conferirAgenda(q: Consulta, org: string, d: Record<string, unknown>) {
  if (['cancelled', 'no_show', 'done'].includes(String(d.status))) return;
  const [x] = await q<{ bloqueado: boolean; fora: boolean }>(`select
    exists(select 1 from calendar_blocks b where b.organization_id=$1 and (b.user_id is null or b.user_id=$4) and tstzrange(b.starts_at,b.ends_at) && tstzrange($2,$3)) bloqueado,
    exists(select 1 from business_hours h where h.organization_id=$1) and not exists(select 1 from business_hours h, organizations o where o.id=$1 and h.organization_id=$1
      and h.weekday=extract(dow from $2::timestamptz at time zone o.timezone) and ($2::timestamptz at time zone o.timezone)::date=($3::timestamptz at time zone o.timezone)::date
      and h.opens<=($2::timestamptz at time zone o.timezone)::time and h.closes>=($3::timestamptz at time zone o.timezone)::time) fora`, [org, d.starts_at, d.ends_at, d.assigned_to ?? null]);
  if (x?.bloqueado) throw new Erro(409, 'Este horário está bloqueado na agenda.');
  if (x?.fora) throw new Erro(409, 'Este horário está fora do funcionamento da empresa.');
}
function conferir(nome: string, d: Record<string, unknown>) {
  if (typeof d.birth_date === 'string' && (d.birth_date > new Date().toISOString().slice(0, 10) || d.birth_date <= '1900-01-01')) throw new Erro(400, 'Confira os campos destacados.', { birth_date: 'Data inválida' });
  if (nome === 'oportunidades' && d.status === 'lost' && !d.loss_reason_id) throw new Erro(400, 'Informe o motivo da perda.', { loss_reason_id: 'Escolha o motivo' });
  if (d.starts_at && d.ends_at && new Date(String(d.ends_at)) <= new Date(String(d.starts_at))) throw new Erro(400, 'O fim precisa ser depois do início.', { ends_at: 'Depois do início' });
}
const valor = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x);
export async function criar(q: Consulta, nome: string, org: string, dados: unknown) {
  const r = achar(nome); if (r.semCriar) throw new Erro(405, 'Ação não disponível.');
  const d = validar(validador(r, 'criar'), dados) as Record<string, unknown>; conferir(nome, d);
  if (r.tabela === 'appointments') await conferirAgenda(q, org, d); Object.assign(d, r.fixos);
  const k = Object.keys(d).filter((x) => d[x] !== undefined);
  const [x] = await q<{ id: string }>(`insert into ${r.tabela} (organization_id${k.map((n) => ',' + n).join('')}) values ($1${k.map((_, i) => `,$${i + 2}`).join('')}) returning id`, [org, ...k.map((n) => valor(d[n]))]);
  return x!;
}
export async function alterar(q: Consulta, nome: string, org: string, id: string, dados: unknown) {
  const r = achar(nome); if (r.semEditar) throw new Erro(405, 'Ação não disponível.');
  const d = validar(validador(r, 'alterar'), dados) as Record<string, unknown>;
  const k = Object.keys(d).filter((x) => d[x] !== undefined); if (!k.length) throw new Erro(400, 'Nada para alterar.');
  const antes = await obter(q, nome, org, id); const depois = { ...antes, ...d }; conferir(nome, depois);
  // Confirmar um horário que já estava marcado não precisa conferir a agenda de novo.
  if (r.tabela === 'appointments' && (['starts_at', 'ends_at', 'assigned_to'].some((n) => n in d) || ('status' in d && !['scheduled', 'confirmed'].includes(String(antes.status))))) await conferirAgenda(q, org, depois);
  if (nome === 'cobrancas' && antes.status === 'paid') throw new Erro(409, 'Uma cobrança paga não pode ser alterada.');
  const m = await q(`update ${r.tabela} set ${k.map((n, i) => `${n}=$${i + 3}`).join(',')} where id=$1 and organization_id=$2 returning id`, [id, org, ...k.map((n) => valor(d[n]))]);
  if (!m.length) throw new Erro(403, 'Você pode ver este registro, mas não alterar.');
}
export async function excluir(q: Consulta, nome: string, org: string, id: string) {
  const r = achar(nome); if (r.semExcluir) throw new Erro(405, 'Ação não disponível.');
  if (!(await q(`delete from ${r.tabela} where id=$1 and organization_id=$2 returning id`, [id, org])).length) throw new Erro(403, 'Você não pode excluir este registro.');
}

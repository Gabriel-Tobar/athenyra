import 'server-only';
import type { Consulta } from '@/lib/db';
/** Tela Hoje: quem vem, quem falta confirmar, horários livres, faltas e retornos. Tudo sob RLS: o dentista recebe só o que é dele. */
export async function hoje(q: Consulta, org: string) {
  const [o] = await q<{ nome: string; fuso: string; antes: number | null; dia: string; limite: string }>(`with o as (select id, name nome, timezone fuso, baseline_no_show::float antes, (now() at time zone timezone)::date dia,
      coalesce((select amount from reminders r where r.organization_id=organizations.id and r.kind='confirm'),1) n from organizations where id=$1)
    select nome, fuso, antes, dia, coalesce((select min(d)::date from generate_series(o.dia+o.n, o.dia+o.n+7, interval '1 day') d where exists (select from business_hours h where h.organization_id=o.id and h.weekday=extract(dow from d))), o.dia+o.n) limite from o`, [org]);
  if (!o) return null;
  const consulta = `select t.id, t.contact_id, t.assigned_to, t.starts_at, t.ends_at, t.status, c.name paciente, c.phone telefone, coalesce(c.no_messages,false) sem_mensagem, p.full_name profissional,
      (t.starts_at at time zone $2)::date dia, (select coalesce(jsonb_object_agg(s.kind, s.created_at),'{}') from reminder_sends s where s.appointment_id=t.id) enviados
    from appointments t left join contacts c on c.id=t.contact_id left join profiles p on p.id=t.assigned_to where t.organization_id=$1`;
  // Vai de hoje até o próximo dia de atendimento: na sexta, a confirmação já inclui a segunda.
  const consultas = await q<{ dia: string }>(`${consulta} and (t.starts_at at time zone $2)::date between $3::date and $4::date order by t.starts_at, p.full_name limit 400`, [org, o.fuso, o.dia, o.limite]);
  const livres = await q(`select t.id, t.assigned_to, t.starts_at, t.ends_at, (t.starts_at at time zone $2)::date dia, p.full_name profissional from appointments t left join profiles p on p.id=t.assigned_to
    where t.organization_id=$1 and t.status='cancelled' and t.starts_at>now() and (t.starts_at at time zone $2)::date <= $3::date
      and not exists (select from appointments x where x.organization_id=t.organization_id and x.assigned_to is not distinct from t.assigned_to and x.status in ('scheduled','confirmed') and tstzrange(x.starts_at,x.ends_at) && tstzrange(t.starts_at,t.ends_at))
      and not exists (select from appointments y where y.organization_id=t.organization_id and y.assigned_to is not distinct from t.assigned_to and y.status='cancelled' and y.starts_at=t.starts_at and y.id<t.id)
    order by t.starts_at limit 50`, [org, o.fuso, o.limite]);
  const faltas = await q(`select k.id tarefa, z.* from tasks k join (${consulta}) z on z.id=k.appointment_id where k.organization_id=$1 and k.status<>'done' order by z.starts_at desc limit 50`, [org, o.fuso]);
  const retornos = await q(`select z.* from (${consulta} and t.status='done' and t.contact_id is not null and t.starts_at < now() - make_interval(months=>(select amount from reminders where organization_id=$1 and kind='return' and active))) z
    where not z.sem_mensagem and not z.enviados ? 'return' and not exists (select from appointments f where f.organization_id=$1 and f.contact_id=z.contact_id and (f.starts_at>z.starts_at and f.status in ('scheduled','confirmed','done'))) order by z.starts_at desc limit 50`, [org, o.fuso]);
  const [taxa] = await q(`select count(*) filter (where status='no_show' and starts_at>now()-interval '30 days') faltas, count(*) filter (where status in ('done','no_show') and starts_at>now()-interval '30 days') total,
      count(*) filter (where status='no_show' and starts_at<=now()-interval '30 days') faltas_antes, count(*) filter (where status in ('done','no_show') and starts_at<=now()-interval '30 days') total_antes
    from appointments where organization_id=$1 and starts_at<=now() and starts_at>now()-interval '60 days'`, [org]);
  return { ...o, hoje: consultas.filter((c) => c.dia === o.dia), proximas: consultas.filter((c) => c.dia !== o.dia), livres, faltas, retornos, taxa, avisos: await q('select id, kind, active, amount, template from reminders where organization_id=$1', [org]) };
}

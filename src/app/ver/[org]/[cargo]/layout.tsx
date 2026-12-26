import { redirect } from 'next/navigation';
import { Moldura } from '@/componentes/casca';
import { sistema } from '@/lib/db';
import { previa } from '@/lib/sessao';
import { VISITA } from '@/modules/menus';
export default async function Area({ children, params }: { children: React.ReactNode; params: Promise<{ org: string; cargo: string }> }) {
  const { org, cargo } = await params; const p = await previa(org, cargo); if (!p) redirect('/');
  await sistema('select private.log_security($1,$2,$3)', [p.eu, 'ver_como_cliente', { organizacao: org, cargo }]);
  return <Moldura menu={VISITA.filter((m) => !m[3] || p.pode[m[3]])} raiz={`/ver/${org}/${cargo}`} org={org} acoes={org} nome={p.nome} email="" orgs={[]} previa={cargo}>{children}</Moldura>;
}

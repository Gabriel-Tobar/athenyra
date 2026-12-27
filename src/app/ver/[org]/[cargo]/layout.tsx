import { redirect } from 'next/navigation';
import { Moldura } from '@/componentes/casca';
import { sistema } from '@/lib/db';
import { previa } from '@/lib/sessao';
import { VISITA } from '@/modules/menus';
import { menuDoCliente } from '@/modules/quadros';
export default async function Area({ children, params }: { children: React.ReactNode; params: Promise<{ org: string; cargo: string }> }) {
  const { org, cargo } = await params; const p = await previa(org, cargo); if (!p) redirect('/');
  await sistema('select private.log_security($1,$2,$3)', [p.eu, 'ver_como_cliente', { organizacao: org, cargo }]);
  return <Moldura ctx={{ org, pode: p.pode, equipe: null, interna: null, eu: '', painel: p.painel }} menu={menuDoCliente(VISITA, p.painel, p.pode)} cargos={p.painel?.cargos} raiz={`/ver/${org}/${cargo}`} org={org} acoes={org} nome={p.nome} email="" orgs={[]} previa={cargo}>{children}</Moldura>;
}

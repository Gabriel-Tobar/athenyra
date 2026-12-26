import { notFound, redirect } from 'next/navigation';
import { Conteudo } from '@/componentes/casca';
import { previa } from '@/lib/sessao';
import { VISITA } from '@/modules/menus';
/** O sistema como o cliente vê, só para leitura. */
export default async function Pagina({ params }: { params: Promise<{ org: string; cargo: string; modulo?: string[] }> }) {
  const { org, cargo, modulo = [] } = await params; const p = await previa(org, cargo); if (!p) redirect('/');
  const item = VISITA.find((m) => m[0] === (modulo[0] ?? 'dashboard')); if (!item || modulo.length > 1) notFound();
  return <Conteudo ctx={{ org, pode: p.pode, equipe: null, interna: null, eu: '' }} atual={item[0]} titulo={item[1]} nome={p.nome} temMfa={false} negado={!!item[3] && !p.pode[item[3]]} />;
}

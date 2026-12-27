import { notFound, redirect } from 'next/navigation';
import { Conteudo } from '@/componentes/casca';
import { previa } from '@/lib/sessao';
import { VISITA } from '@/modules/menus';
import { abrirPagina } from '@/modules/quadros';
/** O sistema como o cliente vê, só para leitura. */
export default async function Pagina({ params }: { params: Promise<{ org: string; cargo: string; modulo?: string[] }> }) {
  const { org, cargo, modulo = [] } = await params; const p = await previa(org, cargo); if (!p) redirect('/');
  const a = abrirPagina(VISITA, p.painel, p.pode, modulo[0]); if (!a || modulo.length > 1) notFound();
  return <Conteudo ctx={{ org, pode: p.pode, equipe: null, interna: null, eu: '', painel: p.painel }} atual={a.item[0]} titulo={a.item[1]} nome={p.nome} temMfa={false} negado={a.negado} />;
}

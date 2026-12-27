import { notFound, redirect } from 'next/navigation';
import { Conteudo } from '@/componentes/casca';
import { painel, pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { WORKSPACE } from '@/modules/menus';
import { abrirPagina } from '@/modules/quadros';
export default async function Pagina({ params }: { params: Promise<{ org: string; modulo?: string[] }> }) {
  const { org, modulo = [] } = await params; const s = await sessao(); if (!s) redirect('/entrar'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const o = s.acesso.organizacoes.find((x) => x.id === org); if (!o) redirect('/'); if (o.status !== 'active') redirect('/sem-acesso');
  const pode = await permissoes(s.claims, org); const p = await painel(s.claims, org); const a = abrirPagina(WORKSPACE, p, pode, modulo[0]); if (!a || modulo.length > 1) notFound();
  return <Conteudo ctx={{ org, pode, equipe: null, interna: null, eu: s.acesso.id, painel: p }} atual={a.item[0]} titulo={a.item[1]} nome={s.acesso.nome} temMfa={s.acesso.temMfa} negado={a.negado} />;
}

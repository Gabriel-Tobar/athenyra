import { notFound, redirect } from 'next/navigation';
import { Conteudo } from '@/componentes/casca';
import { pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { WORKSPACE } from '@/modules/menus';
export default async function Pagina({ params }: { params: Promise<{ org: string; modulo?: string[] }> }) {
  const { org, modulo = [] } = await params; const s = await sessao(); if (!s) redirect('/entrar'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const o = s.acesso.organizacoes.find((x) => x.id === org); if (!o) redirect('/'); if (o.status !== 'active') redirect('/sem-acesso');
  const item = WORKSPACE.find((m) => m[0] === (modulo[0] ?? 'dashboard')); if (!item || modulo.length > 1) notFound(); const pode = await permissoes(s.claims, org);
  return <Conteudo ctx={{ org, pode, equipe: null, interna: null, eu: s.acesso.id }} atual={item[0]} titulo={item[1]} nome={s.acesso.nome} temMfa={s.acesso.temMfa} negado={!!item[3] && !pode[item[3]]} />;
}

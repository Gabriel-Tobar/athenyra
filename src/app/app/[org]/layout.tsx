import { redirect } from 'next/navigation';
import { Moldura } from '@/componentes/casca';
import { pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { WORKSPACE } from '@/modules/menus';
export default async function Area({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org } = await params; const s = await sessao(); if (!s) redirect('/entrar'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const ativas = s.acesso.organizacoes.filter((x) => x.status === 'active'); if (!ativas.some((x) => x.id === org)) redirect(ativas.length ? '/' : '/sem-acesso');
  const pode = await permissoes(s.claims, org);
  return <Moldura menu={WORKSPACE.filter((m) => !m[3] || pode[m[3]])} raiz={`/app/${org}`} org={org} acoes={org} nome={s.acesso.nome} email={s.acesso.email} orgs={ativas}>{children}</Moldura>;
}

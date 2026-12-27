import { redirect } from 'next/navigation';
import { Moldura } from '@/componentes/casca';
import { painel, pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { WORKSPACE } from '@/modules/menus';
import { menuDoCliente } from '@/modules/quadros';
export default async function Area({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org } = await params; const s = await sessao(); if (!s) redirect('/entrar'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const ativas = s.acesso.organizacoes.filter((x) => x.status === 'active'); if (!ativas.some((x) => x.id === org)) redirect(ativas.length ? '/' : '/sem-acesso');
  const pode = await permissoes(s.claims, org);
  const p = await painel(s.claims, org);
  return <Moldura ctx={{ org, pode, equipe: null, interna: null, eu: s.acesso.id, painel: p }} menu={menuDoCliente(WORKSPACE, p, pode)} raiz={`/app/${org}`} org={org} acoes={org} nome={s.acesso.nome} email={s.acesso.email} orgs={ativas}>{children}</Moldura>;
}

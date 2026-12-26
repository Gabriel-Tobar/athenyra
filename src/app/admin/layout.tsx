import { redirect } from 'next/navigation';
import { Moldura } from '@/componentes/casca';
import { pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { ADMIN } from '@/modules/menus';
export default async function Area({ children }: { children: React.ReactNode }) {
  const s = await sessao(); if (!s) redirect('/entrar'); if (!s.acesso.equipe || !s.acesso.interna) redirect('/'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const pode = await permissoes(s.claims, s.acesso.interna);
  return <Moldura menu={ADMIN.filter((m) => !m[3] || pode[m[3]])} raiz="/admin" org="todas" acoes={s.acesso.interna} nome={s.acesso.nome} email={s.acesso.email} orgs={[]}>{children}</Moldura>;
}

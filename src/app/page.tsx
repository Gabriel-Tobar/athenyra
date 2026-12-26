import { redirect } from 'next/navigation';
import { pendencia2fa, sessao } from '@/lib/sessao';
export default async function Inicio() {
  const s = await sessao(); if (!s) redirect('/entrar'); if (pendencia2fa(s.acesso)) redirect('/verificacao'); if (s.acesso.equipe) redirect('/admin');
  const o = s.acesso.organizacoes.find((x) => x.status === 'active'); redirect(o ? `/app/${o.id}` : '/sem-acesso');
}

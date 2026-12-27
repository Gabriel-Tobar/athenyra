import { notFound, redirect } from 'next/navigation';
import { Conteudo } from '@/componentes/casca';
import { painel, pendencia2fa, permissoes, sessao } from '@/lib/sessao';
import { ADMIN, QUADRO } from '@/modules/menus';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export default async function Pagina({ params }: { params: Promise<{ modulo?: string[] }> }) {
  const { modulo = [] } = await params; const s = await sessao(); if (!s) redirect('/entrar'); if (!s.acesso.equipe || !s.acesso.interna) redirect('/'); if (pendencia2fa(s.acesso)) redirect('/verificacao');
  const [nome = 'dashboard', cliente, secao] = modulo; const item = ADMIN.find((m) => m[0] === nome); if (!item) notFound();
  if (cliente && (nome !== 'clientes' || modulo.length > 3 || !UUID.test(cliente) || cliente === s.acesso.interna || (secao && !QUADRO.some((q) => q[0] === secao)))) notFound();
  const pode = await permissoes(s.claims, s.acesso.interna); const noCliente = cliente ? await permissoes(s.claims, cliente) : undefined; // dentro do quadro valem as permissões naquele cliente
  return <Conteudo ctx={{ org: s.acesso.interna, pode, equipe: s.acesso.equipe, interna: s.acesso.interna, eu: s.acesso.id }} atual={item[0]} titulo={item[1]} nome={s.acesso.nome} temMfa={s.acesso.temMfa} negado={(!!item[3] && !pode[item[3]]) || (!!noCliente && !noCliente['clients.view'])} quadro={cliente && noCliente ? { id: cliente, pode: noCliente, painel: await painel(s.claims, cliente) } : undefined} />;
}

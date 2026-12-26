import { T } from '@/componentes/idioma';
import { redirect } from 'next/navigation';
import { Porta, Sair } from '@/componentes/acesso';
import { sessao } from '@/lib/sessao';
export default async function P() {
  const s = await sessao(); if (!s) redirect('/entrar'); if (s.acesso.equipe || s.acesso.organizacoes.some((o) => o.status === 'active')) redirect('/');
  const nova = !s.acesso.organizacoes.length;
  return <Porta><div className="corpo"><h1><T>{nova ? 'Conta criada, falta liberar' : 'Sua conta não tem acesso ativo'}</T></h1><p className="mut"><T>{nova ? 'A equipe Athenyra vai liberar o seu acesso. Quando isso acontecer, é só atualizar esta página.' : 'O acesso da sua empresa pode estar suspenso. Fale com quem administra a conta.'}</T></p><a className="btn" href="/"><T>Atualizar</T></a><Sair /></div></Porta>;
}

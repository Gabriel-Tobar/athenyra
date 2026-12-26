import { T } from '@/componentes/idioma';
import Link from 'next/link';
import { Aceitar, Convidado, Porta } from '@/componentes/acesso';
import { hash } from '@/lib/cripto';
import { sistema } from '@/lib/db';
import { sessao } from '@/lib/sessao';
export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params; const [c] = await sistema<{ email: string; role: string; organization: string }>('select * from private.read_invitation($1)', [hash(token)]); const s = await sessao();
  if (!c) return <Porta><div className="corpo"><h1><T>Este convite não é mais válido</T></h1><p className="mut"><T>Ele pode ter expirado ou já ter sido usado. Peça um novo a quem convidou você.</T></p><Link className="btn" href="/entrar"><T>Ir para o login</T></Link></div></Porta>;
  if (s?.acesso.email === c.email) return <Porta><Aceitar token={token} organizacao={c.organization} /></Porta>;
  if (s) return <Porta><div className="corpo"><h1><T>Convite para outro e-mail</T></h1><p className="mut"><T v={[c.email]}>{'Este convite é para {0}. Saia da conta atual e abra o link de novo.'}</T></p><Link className="btn" href="/"><T>Voltar</T></Link></div></Porta>;
  return <Porta><Convidado token={token} organizacao={c.organization} email={c.email} cargo={c.role} /></Porta>;
}

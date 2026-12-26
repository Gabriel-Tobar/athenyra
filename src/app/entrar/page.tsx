import { redirect } from 'next/navigation';
import { Entrada, Porta } from '@/componentes/acesso';
import { sessao } from '@/lib/sessao';
export default async function Entrar({ searchParams }: { searchParams: Promise<{ aviso?: string; convite?: string; criar?: string }> }) {
  const { aviso, convite, criar } = await searchParams; const volta = convite && /^[\w-]{43}$/.test(convite) ? `/convite/${convite}` : '/'; if (await sessao()) redirect(volta);
  return <Porta><Entrada volta={volta} criar={criar === '1'} aviso={aviso === 'link' ? 'O link expirou ou já foi usado. Peça um novo ou entre com sua senha.' : undefined} /></Porta>;
}

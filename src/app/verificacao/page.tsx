import { redirect } from 'next/navigation';
import { Porta, Verificacao } from '@/componentes/acesso';
import { sessao } from '@/lib/sessao';
export default async function Pagina() { const s = await sessao(); if (!s) redirect('/entrar'); if (s.acesso.mfa) redirect('/'); return <Porta><Verificacao ativa={s.acesso.temMfa} obrigatoria={!!s.acesso.equipe} /></Porta>; }

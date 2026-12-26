import { redirect } from 'next/navigation';
import { FormAcesso, Porta, Verificacao } from '@/componentes/acesso';
import { sessao } from '@/lib/sessao';
export default async function Redefinir() { const s = await sessao(); if (!s) redirect('/entrar?aviso=link'); return <Porta>{s.acesso.temMfa && !s.acesso.mfa ? <Verificacao ativa obrigatoria /> : <FormAcesso titulo="Crie uma nova senha" acao="nova-senha" destino="/" botao="Salvar senha" campos={[{ nome: 'senha', rotulo: 'Nova senha', tipo: 'password', auto: 'new-password', ajuda: 'Pelo menos 10 caracteres.' }]} />}</Porta>; }

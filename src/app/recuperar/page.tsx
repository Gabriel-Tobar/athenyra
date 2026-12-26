import { T } from '@/componentes/idioma';
import Link from 'next/link';
import { FormAcesso, Porta } from '@/componentes/acesso';
export default function Recuperar() { return <Porta><FormAcesso titulo="Recupere sua senha" texto="Enviaremos um link para você criar uma nova senha." acao="recuperar" botao="Enviar link" sucesso="Se este e-mail tiver uma conta, o link chegará em alguns minutos." campos={[{ nome: 'email', rotulo: 'E-mail', tipo: 'email', auto: 'username' }]}><Link className="lnk" href="/entrar"><T>Voltar para o login</T></Link></FormAcesso></Porta>; }

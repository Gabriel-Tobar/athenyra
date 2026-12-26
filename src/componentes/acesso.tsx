'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Fundo } from './fundo';
import { CARGOS } from '@/modules/cargos';
import { t, usePronto } from './idioma';
import { api, Carregando, Falha, Ic, Marca } from './ui';
export const Porta = ({ children }: { children: ReactNode }) => <div className="porta"><Fundo />{usePronto() && <div className="cx"><Marca />{children}</div>}</div>;
type C = { nome: string; rotulo: string; tipo?: string; auto?: string; ajuda?: string };
const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function FormAcesso({ titulo, texto, acao, campos, botao, destino, fixo, sucesso, aceite, children }: { titulo: string; texto?: string; acao: string; campos: C[]; botao: string; destino?: string; fixo?: object; sucesso?: string; aceite?: string; children?: ReactNode }) {
  const [erro, setErro] = useState<Falha | null>(null); const [indo, setIndo] = useState(false); const [ok, setOk] = useState(''); const [ver, setVer] = useState(false); const [entrando, setEntrando] = useState(false);
  const ir = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setErro(null); setIndo(true); const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await api(`/api/auth/${acao}`, 'POST', { ...d, ...(aceite ? { aceite: d.aceite === 'on' } : {}), ...fixo });
      if (r.confirmarEmail) setOk(t('Enviamos um link de confirmação para o seu e-mail. Abra-o para continuar.'));
      else if (destino) { if (['entrar', '2fa-confirmar'].includes(acao) && destino === '/' && !r.verificacao) { setEntrando(true); if (!calmo()) await new Promise((x) => setTimeout(x, 1500)); } return location.assign(destino); }
      else setOk(t(sucesso!));
      setIndo(false);
    } catch (x) { setErro(x as Falha); setIndo(false); }
  };
  return <>{entrando && createPortal(<div className="cortina"><Carregando cheia texto="Preparando seu espaço" /></div>, document.body)}<form onSubmit={ir} noValidate><div><h1>{t(titulo)}</h1>{texto && <p className="mut" style={{ marginTop: 6 }}>{t(texto)}</p>}</div>{erro && <p className="aviso bad" role="alert">{erro.message}</p>}{ok ? <p className="aviso ok" role="status">{ok}</p> : <>
    {campos.map((c) => { const e = erro?.campos?.[c.nome]; const campo = <input id={c.nome} name={c.nome} type={c.tipo === 'password' && ver ? 'text' : c.tipo ?? 'text'} autoComplete={c.auto} inputMode={c.nome === 'codigo' ? 'numeric' : undefined} aria-invalid={!!e} aria-describedby={e ? `${c.nome}-e` : undefined} />;
      return <div className="campo" key={c.nome}><label htmlFor={c.nome}>{t(c.rotulo)}</label>{c.tipo === 'password' ? <div className="senha">{campo}<button type="button" aria-label={ver ? t('Esconder senha') : t('Mostrar senha')} title={ver ? t('Esconder senha') : t('Mostrar senha')} onClick={() => setVer(!ver)}><Ic n={ver ? 'olhofechado' : 'olho'} /></button></div> : campo}{c.ajuda && <span className="mut sm">{t(c.ajuda)}</span>}{e && <span className="erro" id={`${c.nome}-e`}>{e}</span>}</div>; })}
    {aceite && <div className="campo"><div className="campo sim"><input type="checkbox" id="aceite" name="aceite" /><label htmlFor="aceite">{t(aceite)}</label></div><a className="sm" href="/privacidade" target="_blank" rel="noopener">{t('Ler a política de privacidade')}</a>{erro?.campos?.aceite && <span className="erro">{erro.campos.aceite}</span>}</div>}<button className="btn" disabled={indo}>{indo ? t('Aguarde...') : t(botao)}</button></>}{children}</form></>;
}
/** Tela de entrada: Entrar e Criar conta no mesmo quadro. */
export function Entrada({ aviso, volta, criar }: { aviso?: string; volta: string; criar?: boolean }) {
  const [nova, setNova] = useState(!!criar);
  return <><div className={`guias ${nova ? 'dois' : ''}`} role="tablist" aria-label={t('Acesso')}>{([[false, t('Entrar')], [true, t('Criar conta')]] as const).map(([v, n]) => <button key={n} type="button" role="tab" aria-selected={nova === v} onClick={() => setNova(v)}>{n}</button>)}</div>
    <div className="troca" key={String(nova)}>{nova ? <FormAcesso titulo={t('Crie sua conta')} texto={t('Depois do cadastro, a equipe Athenyra libera o seu acesso.')} acao="criar-conta" destino="/" botao={t('Criar conta')} aceite={t('Concordo com o uso dos meus dados para acessar o sistema')} campos={[{ nome: 'nome', rotulo: t('Nome'), auto: 'name' }, { nome: 'telefone', rotulo: t('Telefone'), tipo: 'tel', auto: 'tel' }, { nome: 'email', rotulo: 'E-mail', tipo: 'email', auto: 'username' }, { nome: 'senha', rotulo: t('Senha'), tipo: 'password', auto: 'new-password', ajuda: t('Pelo menos 10 caracteres.') }, { nome: 'confirmar', rotulo: t('Repita a senha'), tipo: 'password', auto: 'new-password' }]} />
      : <FormAcesso titulo={t('Boas-vindas')} texto={aviso} acao="entrar" destino={volta} botao={t('Entrar')} campos={[{ nome: 'email', rotulo: 'E-mail', tipo: 'email', auto: 'username' }, { nome: 'senha', rotulo: t('Senha'), tipo: 'password', auto: 'current-password' }]}><a className="lnk" href="/recuperar">{t('Esqueci minha senha')}</a></FormAcesso>}</div></>;
}
export function Verificacao({ ativa, obrigatoria }: { ativa: boolean; obrigatoria: boolean }) {
  const [f, setF] = useState<{ fator: string; chave: string; qr: string } | null>(null); const [erro, setErro] = useState(''); const sair = <button type="button" className="lnk" onClick={() => void api('/api/auth/sair', 'POST', {}).finally(() => location.assign('/entrar'))}>{t('Sair')}</button>; const codigo = [{ nome: 'codigo', rotulo: t('Código de 6 números'), auto: 'one-time-code' }];
  if (ativa) return <FormAcesso titulo={t('Verificação em duas etapas')} texto={t('Digite o código do seu aplicativo autenticador.')} acao="2fa-confirmar" campos={codigo} botao={t('Confirmar')} destino="/">{sair}</FormAcesso>;
  if (f) return <FormAcesso titulo={t('Leia o código com o celular')} texto={t('Use um aplicativo como Google Authenticator ou Microsoft Authenticator e digite o código que aparecer.')} acao="2fa-confirmar" fixo={{ fator: f.fator }} campos={codigo} botao={t('Ativar')} destino="/"><img src={f.qr} width={220} height={220} alt={t('Código QR para o aplicativo autenticador')} style={{ borderRadius: 9, order: -1 }} /><p className="sm mut" style={{ overflowWrap: 'anywhere' }}>{t('Sem câmera? Digite esta chave no aplicativo:')} {f.chave}</p></FormAcesso>;
  return <div className="corpo"><h1>{t('Proteja sua conta')}</h1><p className="mut">{obrigatoria ? t('A equipe Athenyra precisa da verificação em duas etapas para acessar o sistema.') : t('Além da senha, o acesso vai pedir um código do seu celular.')}</p>{erro && <p className="aviso bad" role="alert">{erro}</p>}<button className="btn" onClick={() => void api('/api/auth/2fa-iniciar', 'POST', {}).then(setF, (e: Error) => setErro(e.message))}>{t('Começar')}</button>{obrigatoria ? sair : <a className="lnk" href="/">{t('Voltar')}</a>}</div>;
}
/** Primeira entrada por convite. */
export function Convidado({ token, organizacao, email, cargo }: { token: string; organizacao: string; email: string; cargo: string }) { return <FormAcesso titulo={t('Você foi convidado para {0}', organizacao)} texto={t('Crie sua conta com {0}. Cargo: {1}.', email, t(CARGOS[cargo] ?? ''))} acao="cadastro" fixo={{ token }} destino={`/convite/${token}`} botao="Criar conta" aceite="Concordo com o uso dos meus dados para acessar o sistema" campos={[{ nome: 'nome', rotulo: 'Seu nome', auto: 'name' }, { nome: 'senha', rotulo: 'Crie uma senha', tipo: 'password', auto: 'new-password', ajuda: 'Pelo menos 10 caracteres.' }]}><a className="lnk" href={`/entrar?convite=${token}`}>{t('Já tenho conta')}</a></FormAcesso>; }
export function Aceitar({ token, organizacao }: { token: string; organizacao: string }) { return <FormAcesso titulo={t('Entrar em {0}', organizacao)} texto={t('Confirme para acessar com a conta em que você já está.')} acao="aceitar-convite" fixo={{ token }} campos={[]} botao={t('Aceitar convite')} destino="/" />; }
export const Sair = () => <button className="btn sec" onClick={() => void api('/api/auth/sair', 'POST', {}).finally(() => location.assign('/entrar'))}>{t('Entrar com outra conta')}</button>;

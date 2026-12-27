'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Item } from '@/modules/menus';
import type { Ctx } from './lista';
import { Agenda } from './agenda';
import { Hoje } from './clinica';
import { Criar } from './criar';
import { aviso, t, usePronto } from './idioma';
import { Caixa } from './caixa';
import { Pacientes } from './pacientes';
import * as M from './modulos';
import * as P from './paineis';
import { Relatorios } from './relatorios';
import { Seletor } from './seletor';
import { api, avisar, Ic, iniciais, Ir, Carregando, CARGOS, Marca, useDados, useFora, Vazio } from './ui';

/** Logo e perfil em cima, páginas na barra flutuante de baixo. Permanece montada enquanto as páginas trocam. */
type Quadro = { menu: Item[]; raiz: string; org: string; acoes: string; nome: string; email: string; orgs: { id: string; nome: string }[]; previa?: string; cargos?: { manager?: string }; ctx?: Ctx; children: ReactNode };
export const Moldura = (p: Quadro) => (usePronto() ? <Armacao {...p} /> : <Carregando cheia texto="Preparando seu espaço" />);
function Armacao({ menu, raiz, org, acoes, nome, email, orgs, previa, cargos, ctx, children }: Quadro) {
  const inicio = (menu.find((m) => m[4] === 'barra') ?? menu[0])?.[0] ?? 'dashboard'; const caminho = usePathname(); const partes = caminho.slice(raiz.length).split('/'); const atual = partes[1] || inicio; const [conta, setConta] = useState(false); const [avisos, setAvisos] = useState(false); const caixa = useFora(conta, () => setConta(false)); const sino = useFora(avisos, () => setAvisos(false));
  const nots = useDados(previa ? null : `/api/orgs/${org}/r/notificacoes?limite=20`); const novas = nots.dados?.itens.filter((n: { read_at: string | null }) => !n.read_at).length ?? 0;
  const ultima = useRef<string | null>(null); // só avisa na tela o que chegou depois de abrir o sistema
  useEffect(() => { const xs = nots.dados?.itens; if (!xs) return; const id = xs[0]?.id ?? ''; if (ultima.current !== null && id && id !== ultima.current && !xs[0].read_at) avisar(aviso(xs[0].title)); ultima.current = id; }, [nots.dados]);
  useEffect(() => { if (previa) return; const r = setInterval(() => { if (!document.hidden) nots.recarregar(); }, 45_000); return () => clearInterval(r); }, [previa, nots.recarregar]);
  const barra = menu.filter((m) => m[4] === 'barra'); const pos = barra.findIndex((m) => m[0] === atual); const para = (m: Item) => (m[0] === inicio ? raiz : `${raiz}/${m[0]}`);
  useEffect(() => { setConta(false); setAvisos(false); }, [caminho]);
  return <>{previa && <div className="faixa" role="status"><Ic n="olho" /><span>{t('Você está vendo como')} <b>{nome}</b>{t('. Os botões são os mesmos do cliente, mas nada é salvo.')}</span><Seletor aria-label={t('Tipo de conta')} valor={previa} mudar={(v) => location.assign(`/ver/${org}/${v}`)} opcoes={['owner', 'manager'].map((c) => [c, t((c === 'manager' && cargos?.manager) || CARGOS[c]!)] as const)} /><Ir className="btn" href={`/admin/clientes/${org}`}>{t('Sair da visualização')}</Ir></div>}<header className="topo"><Marca para={raiz} />
      {ctx && <Criar ctx={ctx} menu={menu} />}{!previa && <div className="conta" ref={sino}><button className="icb" aria-label={novas ? t('Notificações, {0} novas', novas) : t('Notificações')} aria-expanded={avisos} onClick={() => setAvisos(!avisos)}><Ic n="sino" />{novas > 0 && <span className="ponto" />}</button>{avisos && <div className="gaveta sininho"><h2>{t('Notificações')}</h2><M.Notificacoes org={org} acoes={acoes} aoLer={nots.recarregar} /></div>}</div>}
      <div className="conta" ref={caixa}><button className="avatar" aria-label={t('Meu perfil e outras páginas')} aria-expanded={conta} onClick={() => setConta(!conta)}>{iniciais(nome || email)}</button>
        {conta && <div className="gaveta"><div className="quem"><span className="avatar" aria-hidden="true">{iniciais(nome || email)}</span><div><b>{nome || t('Sem nome')}</b><span className="mut sm">{orgs.length === 1 ? orgs[0]!.nome : email}</span></div></div>
          {orgs.length > 1 && <div className="campo"><label htmlFor="empresa">{t('Empresa')}</label><Seletor id="empresa" valor={org} mudar={(v) => location.assign(`/app/${v}`)} opcoes={orgs.map((o) => [o.id, o.nome] as const)} /></div>}
          <nav aria-label={t('Perfil e outras páginas')}>{menu.filter((m) => m[4] === 'perfil').map((m) => <Ir key={m[0]} href={para(m)} aria-current={m[0] === atual ? 'page' : undefined}><Ic n={m[2]} />{t(m[1])}</Ir>)}</nav>
          {!previa && <button className="sair" onClick={() => void api('/api/auth/sair', 'POST', {}).finally(() => location.assign('/entrar'))}><Ic n="sai" />{t('Sair')}</button>}</div>}</div></header>
    <main key={[raiz, atual, partes[2]].join('/')}>{children}</main>
    <nav className="doca" aria-label={t('Páginas principais')} style={{ '--i': pos } as CSSProperties}>{pos >= 0 && <span className="bola" />}{barra.map((m) => <Ir key={m[0]} href={para(m)} aria-label={t(m[1])} aria-current={m[0] === atual ? 'page' : undefined}><Ic n={m[2]} /><span className="nome" aria-hidden="true">{t(m[1])}</span></Ir>)}</nav>
    <div id="avisos" role="status" /></>;
}
export function Conteudo({ ctx, atual, titulo: chave, nome, temMfa, negado, quadro }: { ctx: Ctx; atual: string; titulo: string; nome: string; temMfa: boolean; negado?: boolean; quadro?: { id: string; pode: Ctx['pode']; painel: Ctx['painel'] } }) {
  if (negado) return <Vazio titulo={t('Você não tem acesso a esta página')} texto={t('Peça a permissão a quem administra a sua conta.')} />;
  const titulo = t(chave); const adm = !!ctx.equipe; const todas = adm ? { ...ctx, org: 'todas' } : ctx;
  switch (atual) {
    case 'clientes': return quadro ? <P.Cliente ctx={{ ...ctx, org: quadro.id, pode: quadro.pode, painel: quadro.painel }} /> : <P.Clientes ctx={ctx} />;
    case 'hoje': return <Hoje ctx={ctx} titulo={titulo} />; case 'pacientes': return <Pacientes ctx={ctx} titulo={titulo} />; case 'caixa': return <Caixa ctx={ctx} titulo={titulo} />;
    case 'automacoes': return <P.Automacoes ctx={todas} />; case 'crm': return <M.Crm ctx={ctx} titulo={titulo} />; case 'conversas': return <M.Conversas ctx={ctx} titulo={titulo} />; case 'agenda': return <Agenda ctx={ctx} />; case 'tarefas': return <M.Tarefas ctx={ctx} />;
    case 'equipe': return <P.Equipe ctx={ctx} />; case 'usuarios': return <P.Equipe ctx={ctx} interna />; case 'relatorios': return <Relatorios ctx={ctx} titulo={titulo} />; case 'documentos': return <><M.Cab titulo={titulo} /><M.Documentos ctx={ctx} /></>;
    case 'notificacoes': return <><M.Cab titulo={titulo} /><section className="card"><M.Notificacoes org={todas.org} acoes={ctx.org} /></section></>; case 'suporte': return <M.Suporte ctx={ctx} titulo={titulo} />; case 'financeiro': return <M.Financeiro ctx={todas} />;
    case 'auditoria': return <M.Simples titulo={titulo} nome="auditoria" ctx={todas} />; case 'perfil': return <M.Perfil ctx={ctx} nome={nome} />; case 'configuracoes': return <M.Configuracoes ctx={ctx} temMfa={temMfa} />; default: return <P.Dashboard ctx={todas} nome={nome} />;
  }
}

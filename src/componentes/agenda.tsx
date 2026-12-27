'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { local, t } from './idioma';
import { Formulario, Lista, type Ctx } from './lista';
import { temPacientes } from '@/modules/quadros';
import { Abas, Estado, Ic, useDados, type Dado } from './ui';

const ALTURA = 52; // uma hora, em pixels
const zero = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }; const mais = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; }; const mesmo = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const escreve = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(local(), o).replace(/^./, (l) => l.toUpperCase()); const hora = (d: Date) => d.toLocaleTimeString(local(), { hour: local() === 'pt-BR' ? '2-digit' : 'numeric', minute: '2-digit' }); const rotuloHora = (d: Date) => (local() === 'pt-BR' ? hora(d) : d.toLocaleTimeString(local(), { hour: 'numeric' }));
const inicioGrade = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), 1); return mais(x, -x.getDay()); };
type Bloco = { x: Dado; de: number; ate: number; col: number; cols: number };
/** Recorta os eventos no dia e põe lado a lado os que se sobrepõem. Tudo em minutos. */
function arrumar(itens: Dado[], dia: Date): Bloco[] {
  const a = dia.getTime(), fim = mais(dia, 1).getTime(); const minutos = (v: number) => { const d = new Date(v); return d.getHours() * 60 + d.getMinutes(); };
  const bs = itens.map((x) => ({ x, i: Date.parse(x.starts_at), f: Date.parse(x.ends_at) })).filter((e) => e.i < fim && e.f > a).map(({ x, i, f }) => { const de = i <= a ? 0 : minutos(i); return { x, de, ate: Math.max(f >= fim ? 1440 : minutos(f), de + 25), col: 0, cols: 1 }; }).sort((p, q) => p.de - q.de || q.ate - p.ate);
  let grupo: Bloco[] = [], limite = -1; const fecha = () => { const livres: number[] = []; for (const b of grupo) { let c = livres.findIndex((l) => l <= b.de); if (c < 0) c = livres.length; livres[c] = b.ate; b.col = c; } for (const b of grupo) b.cols = livres.length; };
  for (const b of bs) { if (b.de >= limite) { fecha(); grupo = []; } grupo.push(b); limite = Math.max(limite, b.ate); } fecha(); return bs;
}
function MiniMes({ base, escolher }: { base: Date; escolher: (d: Date) => void }) {
  const [mes, setMes] = useState(base); useEffect(() => setMes(base), [base]); const ini = inicioGrade(mes); const anda = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  return <div className="mini"><div className="linha"><b>{escreve(mes, { month: 'long', year: 'numeric' })}</b><button className="icb" aria-label={t('Mês anterior')} onClick={() => anda(-1)}><Ic n="antes" /></button><button className="icb" aria-label={t('Próximo mês')} onClick={() => anda(1)}><Ic n="depois" /></button></div>
    <div className="mini-dias">{Array.from({ length: 7 }, (_, i) => <span key={i}>{escreve(mais(ini, i), { weekday: 'narrow' })}</span>)}{Array.from({ length: 42 }, (_, i) => { const d = mais(ini, i); return <button key={i} aria-label={escreve(d, { day: 'numeric', month: 'long' })} aria-current={mesmo(d, new Date()) ? 'date' : undefined} className={`${mesmo(d, base) ? 'sel' : ''} ${d.getMonth() !== mes.getMonth() ? 'fora' : ''}`} onClick={() => escolher(d)}>{d.getDate()}</button>; })}</div></div>;
}
type GCalStatus = { conectado: boolean; disponivel?: boolean; google_email?: string; eventos?: Dado[]; erro?: string };

export function Agenda({ ctx }: { ctx: Ctx }) {
  const clinica = temPacientes(ctx.painel); const recurso = clinica ? 'consultas' : 'horarios';
  const adm = !!ctx.equipe && ctx.org === ctx.interna && ctx.pode['agenda.edit'] === 'all'; const org = adm ? 'todas' : ctx.org; const cria = !!ctx.pode['agenda.edit'];
  const [aba, setAba] = useState(() => (innerWidth < 700 ? 'dia' : 'semana')); const [base, setBase] = useState(() => zero(new Date())); const [aberto, setAberto] = useState<Dado | null>(null); const [novo, setNovo] = useState<Dado | null>(null); const [ocultos, setOcultos] = useState<string[]>([]); const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const r = setInterval(() => setAgora(new Date()), 60_000); return () => clearInterval(r); }, []);
  const cal = ['dia', 'semana', 'mes'].includes(aba); const [ini, total] = useMemo(() => (aba === 'mes' ? [inicioGrade(base), 42] : aba === 'dia' ? [base, 1] : [mais(base, -base.getDay()), 7]) as [Date, number], [base, aba]);
  const de = useDados(cal ? `/api/orgs/${org}/r/${recurso}?limite=200&de=${ini.toISOString()}&ate=${mais(ini, total).toISOString()}` : null); const donos = useDados<Dado[]>(adm ? '/api/orgs/todas/indicadores?tipo=clientes' : `/api/orgs/${ctx.org}/indicadores?tipo=pessoas`);

  // --- Google Calendar ---
  const gcalOrg = adm ? ctx.interna! : ctx.org;
  const gcalStatus = useDados<GCalStatus>(`/api/orgs/${gcalOrg}/google-calendar`);
  const gcalEventos = useDados<GCalStatus>(cal && gcalStatus.dados?.conectado ? `/api/orgs/${gcalOrg}/google-calendar?de=${ini.toISOString()}&ate=${mais(ini, total).toISOString()}` : null);
  const [gcalMsg, setGcalMsg] = useState('');
  useEffect(() => { const p = new URLSearchParams(location.search); const v = p.get('gcal'); if (v === 'conectado') { setGcalMsg(t('Google Calendar conectado.')); gcalStatus.recarregar(); history.replaceState(null, '', location.pathname); } else if (v === 'erro') { setGcalMsg(t('Erro ao conectar o Google Calendar.')); history.replaceState(null, '', location.pathname); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const desconectarGcal = useCallback(async () => {
    if (!confirm(t('Desconectar o Google Calendar? Os eventos do Google deixam de aparecer na agenda.'))) return;
    await fetch(`/api/orgs/${gcalOrg}/google-calendar`, { method: 'DELETE' });
    setGcalMsg(t('Google Calendar desconectado.')); gcalStatus.recarregar();
  }, [gcalOrg, gcalStatus]);

  // Uma cor por agenda: para o admin, cada cliente; nas demais, cada pessoa.
  const agendas = [...(adm ? [{ id: ctx.interna!, nome: t('Nossa equipe') }] : []), ...(donos.dados ?? []).filter((d) => !clinica || ['collaborator', 'owner'].includes(d.cargo)).map((d) => ({ id: d.id as string, nome: d.nome as string })), ...(adm ? [] : [{ id: '', nome: clinica ? t('Outros') : t('Sem responsável') }])]; const dono = (x: Dado): string => (adm ? x.organization_id : agendas.some((a) => a.id === x.assigned_to) ? x.assigned_to : ''); const nomeEv = (x: Dado): string => x._gcal ? (x.title || '(Google)') : ((clinica && x.contact_name) || x.title); const cor = (x: Dado) => x._gcal ? 'gcal' : `e${Math.max(0, agendas.findIndex((a) => a.id === dono(x))) % 8}`;
  const eventosGoogle: Dado[] = (gcalEventos.dados?.eventos ?? []).map((e: Dado) => ({ ...e, id: e.google_event_id ?? e.id, _gcal: true }));
  const todosItens: Dado[] = [...(de.dados?.itens ?? []), ...eventosGoogle].filter((x: Dado) => x._gcal || !ocultos.includes(dono(x)));
  const itens = todosItens; const anda = (n: number) => setBase(aba === 'mes' ? new Date(base.getFullYear(), base.getMonth() + n, 1) : mais(base, n * total));
  const abrirNovo = (i: Date) => cria && setNovo({ starts_at: i.toISOString(), ends_at: new Date(i.getTime() + 3_600_000).toISOString() }); const proxima = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); if (!mesmo(base, new Date())) { d.setTime(base.getTime()); d.setHours(9); } return d; };
  const rolo = useRef<HTMLDivElement>(null); const pronto = !!de.dados; useEffect(() => { if (rolo.current) rolo.current.scrollTop = 7 * ALTURA; }, [aba, pronto]);
  const clicar = (dia: Date) => (e: MouseEvent<HTMLDivElement>) => { if (e.target !== e.currentTarget) return; const m = Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / (ALTURA / 2)) * 30; const d = new Date(dia); d.setHours(0, m); abrirNovo(d); };
  const classe = (x: Dado) => `ev ${cor(x)} ${['cancelled', 'no_show'].includes(x.status) ? 'riscado' : ''}`; const detalhe = (x: Dado) => x._gcal ? 'Google Calendar' : [clinica ? x.assigned_to_name : x.contact_name, adm && x.organization_id !== ctx.interna && x.organization_name].filter(Boolean).join(', ');
  const abrirEvento = (x: Dado) => { if (x._gcal && x.google_link) { window.open(x.google_link, '_blank', 'noopener'); } else if (!x._gcal) { setAberto(x); } };
  const dias = Array.from({ length: total }, (_, i) => mais(ini, i));
  return <div className="gc"><h1 className="sr">{t('Agenda')}</h1><aside className="gc-lado">{cria && <button className="btn gc-criar" onClick={() => abrirNovo(proxima())}><Ic n="mais" />{t('Criar')}</button>}<MiniMes base={base} escolher={(d) => { setBase(d); if (!cal) setAba('dia'); }} />
      <fieldset className="gc-agendas"><legend>{adm ? t('Agendas') : clinica && ctx.painel?.cargos?.collaborator ? t(ctx.painel.cargos.collaborator) : t('Pessoas')}</legend>{agendas.map((a, i) => <label key={a.id} className={`e${i % 8}`}><input type="checkbox" checked={!ocultos.includes(a.id)} onChange={(e) => setOcultos((o) => (e.target.checked ? o.filter((x) => x !== a.id) : [...o, a.id]))} /><span>{a.nome}</span></label>)}</fieldset></aside>
    <section className="card gc-quadro"><header className="gc-barra">{cal && <><button className="btn sec" onClick={() => setBase(zero(new Date()))}>{t('Hoje')}</button><button className="icb" aria-label={t('Anterior')} onClick={() => anda(-1)}><Ic n="antes" /></button><button className="icb" aria-label={t('Próximo')} onClick={() => anda(1)}><Ic n="depois" /></button></>}<h2>{cal ? escreve(base, aba === 'dia' ? { weekday: 'long', day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' }) : t('Agenda')}</h2><Abas rotulo={t('Visualização')} valor={aba} mudar={setAba} itens={[['dia', t('Dia')], ['semana', t('Semana')], ['mes', t('Mês')], ['lista', t('Lista')], ...(ctx.pode['agenda.edit'] === 'all' || gcalStatus.dados?.disponivel !== false ? [['ajustes', t('Ajustes')] as const] : [])]} /></header>
      {cal && <Estado de={de}>{(d) => <>{d.total > d.itens.length && <p className="aviso warn" style={{ margin: 12 }}>{t('Há eventos demais neste período. Veja todos em Lista.')}</p>}{aba === 'mes'
        ? <div className="gc-mes">{dias.slice(0, 7).map((x) => <span className="gc-sem" key={+x}>{escreve(x, { weekday: 'short' })}</span>)}{dias.map((x) => { const xs = arrumar(itens, x); return <div key={+x} className={`${x.getMonth() !== base.getMonth() ? 'fora' : ''} ${mesmo(x, agora) ? 'hoje' : ''}`} onClick={(e) => { if (e.target !== e.currentTarget) return; const i = new Date(x); i.setHours(9); abrirNovo(i); }}><button className="num-dia" aria-label={escreve(x, { day: 'numeric', month: 'long' })} onClick={() => { setBase(x); setAba('dia'); }}>{x.getDate()}</button>{xs.slice(0, 3).map(({ x: v }) => <button key={v.id} className={classe(v)} onClick={() => abrirEvento(v)}>{hora(new Date(v.starts_at))} {nomeEv(v)}</button>)}{xs.length > 3 && <button className="gc-mais" onClick={() => { setBase(x); setAba('dia'); }}>{t('Mais {0}', xs.length - 3)}</button>}</div>; })}</div>
        : <div className="gc-rolo" ref={rolo} style={{ '--d': total } as CSSProperties}><div className="gc-dias"><span />{dias.map((x) => <button key={+x} className={mesmo(x, agora) ? 'hoje' : ''} onClick={() => { setBase(x); setAba('dia'); }}>{escreve(x, { weekday: 'short' })}<b>{x.getDate()}</b></button>)}</div>
          <div className="gc-corpo" style={{ '--h': `${ALTURA}px` } as CSSProperties}><div className="gc-horas" aria-hidden="true">{Array.from({ length: 23 }, (_, i) => <span key={i}>{rotuloHora(new Date(2026, 0, 1, i + 1))}</span>)}</div>{dias.map((x) => <div key={+x} className="gc-dia" onClick={clicar(x)}>{mesmo(x, agora) && <i className="gc-agora" style={{ top: ((agora.getHours() * 60 + agora.getMinutes()) / 60) * ALTURA }} />}{arrumar(itens, x).map((b) => <button key={b.x.id} className={classe(b.x)} style={{ top: (b.de / 60) * ALTURA, height: ((b.ate - b.de) / 60) * ALTURA - 2, left: `${(b.col / b.cols) * 100}%`, width: `calc(${100 / b.cols}% - 3px)` }} onClick={() => abrirEvento(b.x)}><b>{nomeEv(b.x)}</b><span>{hora(new Date(b.x.starts_at))} – {hora(new Date(b.x.ends_at))}</span>{detalhe(b.x) && <span>{detalhe(b.x)}</span>}</button>)}</div>)}</div></div>}</>}</Estado>}
      {aba === 'lista' && <Lista nome={recurso} ctx={ctx} org={org} />}{aba === 'ajustes' && <div className="pilha">{adm && <p className="mut">{t('Estes ajustes são da nossa equipe. Os de cada cliente ficam no quadro dele.')}</p>}
        {gcalStatus.dados?.disponivel !== false && <><h2>{t('Google Calendar')}</h2><div className="card" style={{ padding: 16 }}>{gcalMsg && <p className="aviso ok" style={{ marginBottom: 12 }}>{gcalMsg}</p>}{gcalStatus.dados?.conectado ? <div className="linha" style={{ gap: 12 }}><Ic n="ok" /><span>{t('Conectado como {0}', gcalStatus.dados.google_email ?? '')}</span><button className="btn sec sm" onClick={desconectarGcal}>{t('Desconectar')}</button></div> : <a className="btn" href={`/api/auth/google?org=${gcalOrg}`}><Ic n="mais" />{t('Conectar Google Calendar')}</a>}</div></>}
        {adm && <><h2>{t('Horário de funcionamento')}</h2><Lista nome="funcionamento" ctx={ctx} /><h2>{t('Bloqueios')}</h2><Lista nome="bloqueios" ctx={ctx} /></>}</div>}</section>
    {(aberto || novo) && <Formulario key={aberto?.id ?? 'novo'} nome={recurso} ctx={ctx} org={org} item={aberto ?? undefined} inicial={novo ?? undefined} pronto={de.recarregar} fechar={() => { setAberto(null); setNovo(null); }} />}</div>;
}

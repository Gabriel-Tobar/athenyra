'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { linkWhatsapp } from '@/modules/avisos';
import { t } from './idioma';
import { Fio, Formulario, Lista, type Ctx } from './lista';
import { Cab } from './modulos';
import { Abas, api, avisar, data, dataHora, emPrevia, Estado, Etiqueta, Ic, iniciais, num, ordem, useDados, Vazio, type Dado } from './ui';

const SITUACAO: Record<string, string> = { scheduled: 'Agendada', confirmed: 'Confirmada', done: 'Realizada', no_show: 'Faltou', cancelled: 'Cancelada' };
const idade = (v: string) => { const [a, m, d] = v.split('-').map(Number) as [number, number, number]; const h = new Date(); return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0); };
/** A ficha aberta fica no endereço: dá para voltar, atualizar e mandar o link para um colega. */
const irPara = (id?: string) => window.history.pushState(null, '', location.pathname + (id ? `?ficha=${id}` : ''));

export function Pacientes({ ctx, titulo }: { ctx: Ctx; titulo: string }) {
  const ficha = useSearchParams().get('ficha'); return ficha && /^[0-9a-f-]{36}$/.test(ficha) ? <Ficha key={ficha} id={ficha} ctx={ctx} titulo={titulo} /> : <Todos ctx={ctx} titulo={titulo} />;
}
function Todos({ ctx, titulo }: { ctx: Ctx; titulo: string }) {
  const arq = useRef<HTMLInputElement>(null); const [vista, setVista] = useState('quadros'); const [q, setQ] = useState(''); const [busca, setBusca] = useState(''); const [pagina, setPagina] = useState(1); const [novo, setNovo] = useState(false);
  useEffect(() => { const r = setTimeout(() => { setBusca(q.trim()); setPagina(1); }, 300); return () => clearTimeout(r); }, [q]);
  const de = useDados(vista === 'quadros' ? `/api/orgs/${ctx.org}/r/pacientes?limite=48&pagina=${pagina}${busca ? `&q=${encodeURIComponent(busca)}` : ''}` : null); const cria = !!ctx.pode['crm.edit'];
  const importar = async (f: File, rec: () => void) => { try { const r = await api(`/api/orgs/${ctx.org}/acoes/importar-contatos`, 'POST', { csv: await f.text(), pacientes: true }); avisar(t('{0} importados, {1} ignorados.', r.importados, r.ignorados)); rec(); } catch (x) { avisar((x as Error).message); } };
  const planilha = (rec: () => void) => ctx.pode['crm.transfer'] && <><input ref={arq} type="file" accept=".csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importar(f, rec); }} /><button className="btn sec" onClick={() => arq.current?.click()}>{t('Importar')}</button><a className="btn sec" href={`/api/orgs/${ctx.org}/exportar/pacientes`}>{t('Exportar')}</a></>;
  const dica = t('Adicione um paciente ou importe uma planilha CSV com as colunas nome, telefone, e-mail e data de nascimento.');
  return <><Cab titulo={titulo} texto={t('Cadastro e histórico de consultas de cada pessoa.')}><Abas rotulo={t('Visualização')} valor={vista} mudar={setVista} itens={[['quadros', t('Quadros')], ['lista', t('Lista')]]} />{vista === 'quadros' && cria && <button className="btn" onClick={() => setNovo(true)}><Ic n="mais" />{t('Novo paciente')}</button>}</Cab>
    {vista === 'lista' ? <Lista nome="pacientes" ctx={ctx} vazio={dica} abrir={irPara} acoes={planilha} /> : <><div className="filtros"><div className="busca"><input type="search" aria-label={t('Buscar')} placeholder={t('Buscar por nome ou telefone')} value={q} onChange={(e) => setQ(e.target.value)} /></div><span className="linha" style={{ marginLeft: 'auto' }}>{planilha(de.recarregar)}</span></div>
      <Estado de={de}>{(d) => d.itens.length ? <><div className="grade pac">{d.itens.map((x: Dado, i: number) => <button key={x.id} className="card pac-c" style={ordem(i)} onClick={() => irPara(x.id)}><span className="linha topo-c"><span className="avatar g" aria-hidden="true">{iniciais(x.name)}</span><span><b>{x.name}</b><span className="mut sm">{x.phone || t('Sem telefone')}</span></span></span>
          <span className="pac-d"><span><i>{t('Última consulta')}</i>{data(x.last_visit_at)}</span><span><i>{t('Próxima consulta')}</i>{data(x.next_visit_at)}</span></span>{!!x.tags?.length && <span className="linha chips">{x.tags.slice(0, 4).map((e: string) => <span key={e} className="tag">{e}</span>)}</span>}</button>)}</div>
        {d.total > d.porPagina && <div className="pe"><span className="mut sm esq">{num(d.total)} {t('registros')}</span><button className="btn sec" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>{t('Anterior')}</button><button className="btn sec" disabled={pagina * d.porPagina >= d.total} onClick={() => setPagina(pagina + 1)}>{t('Próxima')}</button></div>}</>
        : <section className="card"><Vazio titulo={busca ? t('Nada encontrado') : t('Nenhum paciente ainda')} texto={busca ? t('Tente outro nome.') : dica} /></section>}</Estado></>}
    {novo && <Formulario nome="pacientes" ctx={ctx} org={ctx.org} pronto={(id) => id && irPara(id)} fechar={() => setNovo(false)} />}</>;
}

/** Página do paciente: propriedades em cima, conversa da equipe e um espaço livre embaixo. */
function Ficha({ id, ctx, titulo }: { id: string; ctx: Ctx; titulo: string }) {
  const de = useDados(`/api/orgs/${ctx.org}/r/pacientes/${id}`); const [janela, setJanela] = useState(''); const agenda = !!ctx.pode['agenda.view']; const consultas = useDados(agenda ? `/api/orgs/${ctx.org}/r/consultas?contact_id=${id}&limite=100` : null);
  const proxima = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return { starts_at: d.toISOString(), ends_at: new Date(+d + 3_600_000).toISOString() }; };
  return <><button className="volta" onClick={() => irPara()}><Ic n="seta" />{titulo}</button><Estado de={de}>{(x) => { const edita = ctx.pode['crm.edit'] === 'all' || (!!ctx.pode['crm.edit'] && x.owner_id === ctx.eu); const zap = !x.no_messages && !emPrevia() && linkWhatsapp(x.phone, ''); const vazio = <span className="mut">{t('Vazio')}</span>;
    const linhas: [string, string, ReactNode][] = [['relogio', t('Criado em'), dataHora(x.created_at)], ['fone', t('Telefone'), x.phone || vazio], ['chat', t('E-mail'), x.email || vazio], ['agenda', t('Data de nascimento'), x.birth_date ? `${data(x.birth_date)}, ${t('{0} anos', idade(x.birth_date))}` : vazio], ['lista', t('Etiquetas'), x.tags?.length ? <span className="linha chips">{x.tags.map((e: string) => <span key={e} className="tag">{e}</span>)}</span> : vazio], ['sino', t('Mensagens'), x.no_messages ? t('Não quer mensagens') : t('Pode receber')],
      ...(agenda ? [['certo', t('Última consulta'), x.last_visit_at ? dataHora(x.last_visit_at) : vazio], ['sol', t('Próxima consulta'), x.next_visit_at ? dataHora(x.next_visit_at) : vazio]] as [string, string, ReactNode][] : [])];
    return <article className="card ficha"><header><span className="avatar g" aria-hidden="true">{iniciais(x.name)}</span><div className="linha">{zap && <a className="btn sec" href={zap} target="_blank" rel="noopener noreferrer"><Ic n="zap" />WhatsApp</a>}{ctx.pode['agenda.edit'] && <button className="btn sec" onClick={() => setJanela('consulta')}><Ic n="mais" />{t('Nova consulta')}</button>}{edita && <button className="btn" onClick={() => setJanela('editar')}><Ic n="lapis" />{t('Editar')}</button>}</div></header>
      <h1>{x.name}</h1><dl className="props">{linhas.map(([i, n, v], k) => <div key={n}><dt><Ic n={i} />{n}</dt><dd>{edita && k > 0 && k < 6 ? <button onClick={() => setJanela('editar')}>{v}</button> : v}</dd></div>)}</dl>
      <Fio nome="interacoes" org={ctx.org} campo="contact_id" id={id} titulo={t('Comentários')} eu={ctx.eu} podeEscrever={!!ctx.pode['crm.edit']} />
      <Corpo key={x.updated_at} x={x} ctx={ctx} edita={edita} />
      {agenda && <section className="ficha-s"><h3>{t('Histórico de consultas')}</h3><Estado de={consultas}>{(d) => { const n = (s: string) => d.itens.filter((c: Dado) => c.status === s).length; return d.itens.length ? <><p className="mut sm" style={{ margin: '4px 0 8px' }}>{t('{0} realizadas, {1} faltas, {2} canceladas', n('done'), n('no_show'), n('cancelled'))}</p><ul className="lst">{d.itens.map((c: Dado) => <li key={c.id}><div><b>{dataHora(c.starts_at)}</b><span className="mut sm">{c.assigned_to_name}</span></div><Etiqueta v={c.status} texto={t(SITUACAO[c.status]!)} /></li>)}</ul></> : <p className="mut sm">{t('Nenhuma consulta ainda.')}</p>; }}</Estado></section>}
      {janela === 'editar' && <Formulario nome="pacientes" ctx={ctx} org={ctx.org} item={x} fixo={{ notes: '' }} pronto={() => void api(`/api/orgs/${ctx.org}/r/pacientes/${id}`).then(de.recarregar, () => irPara())} fechar={() => setJanela('')} />}{janela === 'consulta' && <Formulario nome="consultas" ctx={ctx} org={ctx.org} inicial={{ contact_id: id, contact_name: x.name, ...proxima() }} pronto={() => { consultas.recarregar(); de.recarregar(); }} fechar={() => setJanela('')} />}</article>; }}</Estado></>;
}
/** Anotações livres. Salva sozinho ao parar de escrever e ao sair do campo. */
function Corpo({ x, ctx, edita }: { x: Dado; ctx: Ctx; edita: boolean }) {
  const [v, setV] = useState<string>(x.notes ?? ''); const [estado, setEstado] = useState(''); const gravado = useRef<string>(x.notes ?? ''); const area = useRef<HTMLTextAreaElement>(null); const atual = useRef(v); atual.current = v;
  const salvar = async () => { const s = atual.current; if (s === gravado.current) return; setEstado(t('Salvando...')); try { await api(`/api/orgs/${ctx.org}/r/pacientes/${x.id}`, 'PATCH', { notes: s }); gravado.current = s; setEstado(t('Salvo')); } catch (e) { setEstado((e as Error).message); } };
  useEffect(() => { if (v === gravado.current) return; const r = setTimeout(() => void salvar(), 1200); return () => clearTimeout(r); }, [v]); useEffect(() => () => void salvar(), []);
  useEffect(() => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight + 2}px`; } }, [v]);
  return <section className="ficha-s"><div className="linha"><h3>{t('Anotações')}</h3><span className="mut sm" role="status">{estado}</span></div><textarea ref={area} className="corpo-l" aria-label={t('Anotações')} readOnly={!edita || emPrevia()} maxLength={5000} value={v} placeholder={edita ? t('Escreva aqui o que ajuda no atendimento: preferências de horário, como prefere ser chamado, combinados.') : t('Vazio')} onChange={(e) => setV(e.target.value)} onBlur={() => void salvar()} />
    <p className="mut sm">{t('Não escreva detalhes do tratamento: é informação de saúde.')}</p></section>;
}

'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { SeletorData } from './data';
import { t } from './idioma';
import type { Painel } from '@/modules/quadros';
import { recurso, type Campo, type NomeRecurso } from '@/modules/recursos';
import { Seletor, type Opcao } from './seletor';
import { Acao, api, avisar, data, dataHora, dinheiro, Estado, Etiqueta, Falha, Ic, Modal, num, useDados, Vazio, type Dado } from './ui';

export type Ctx = { org: string; pode: Record<string, 'all' | 'own'>; equipe: string | null; interna: string | null; eu: string; painel?: Painel | null };
const local = (iso: unknown) => { if (!iso) return ''; const d = new Date(iso as string | number); if (isNaN(+d)) return ''; return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const paraTela = (c: Campo, v: any) => (v == null ? (c.tipo === 'sim' ? false : '') : c.tipo === 'dinheiro' ? (v / 100).toFixed(2).replace('.', ',') : c.tipo === 'datahora' ? local(v) : c.tipo === 'hora' ? String(v).slice(0, 5) : c.tipo === 'etiquetas' ? v.join(', ') : c.tipo === 'json' ? JSON.stringify(v, null, 2) : v);
function paraApi(c: Campo, v: any) {
  if (c.tipo === 'sim') return !!v; if (c.tipo === 'etiquetas') return String(v).split(',').map((x) => x.trim()).filter(Boolean);
  if (v === '') return c.obrigatorio ? (['texto', 'longo'].includes(c.tipo) ? '' : undefined) : c.padrao !== undefined || ['starts_on', 'paid_on', 'incurred_on'].includes(c.nome) ? undefined : null;
  if (c.tipo === 'dinheiro') return Math.round(Number(String(v).replace(/\./g, '').replace(',', '.')) * 100); if (c.tipo === 'numero') return Number(v); if (c.tipo === 'datahora') return new Date(v).toISOString();
  if (c.tipo === 'json') { try { return JSON.parse(v); } catch { throw new Falha(t('Confira os campos destacados.'), { [c.nome]: t('JSON inválido') }); } } return v;
}
/** Clínicas chamam o profissional de "Dentista"; outro negócio, do nome que escolher. */
export const rotuloDe = (c: Campo | undefined, ctx: Ctx) => (c?.cargos && ctx.painel?.cargos?.collaborator ? t(ctx.painel.cargos.collaborator) : c ? t(c.rotulo) : '');
/** Lista de pacientes pode ser grande: escolhe digitando o nome ou o telefone. */
function Buscavel({ c, org, valor, mudar, props, atual }: { c: Campo; org: string; valor: string; mudar: (v: string) => void; props: { id: string }; atual?: string }) {
  const [q, setQ] = useState(''); const [busca, setBusca] = useState(''); const [nomes, setNomes] = useState<Record<string, string>>({}); useEffect(() => { const r = setTimeout(() => setBusca(q.trim()), 250); return () => clearTimeout(r); }, [q]);
  const { dados } = useDados(`/api/orgs/${org}/r/${c.rel}?limite=50${busca ? `&q=${encodeURIComponent(busca)}` : ''}`); const itens: Dado[] = dados?.itens ?? []; const nome = nomes[valor] ?? atual; const vai = (v: string) => { const x = itens.find((i) => i.id === v); if (x) setNomes((n) => ({ ...n, [v]: x.name })); mudar(v); };
  return <Seletor {...props} valor={valor} mudar={vai} escolhido={valor ? nome ?? t('Escolhido') : ''} opcoes={[...(c.obrigatorio || busca ? [] : [['', t('Nenhum')] as const]), ...itens.map((i) => [i.id, i.phone ? `${i.name}, ${i.phone}` : i.name] as const)]} busca={{ texto: q, mudar: setQ, rotulo: t('Buscar por nome ou telefone') }}
    rodape={dados?.total > 50 && <p className="mut sm">{t('Há mais resultados. Digite mais letras.')}</p>} />;
}
function Escolha({ c, org, valor, mudar, props, f }: { c: Campo; org: string; valor: string; mudar: (v: string) => void; props: object; f: Dado }) {
  const { dados } = useDados(c.tipo === 'pessoa' ? `/api/orgs/${org}/indicadores?tipo=pessoas` : `/api/orgs/${org}/r/${c.rel}?limite=200${c.rel === 'etapas' && f.pipeline_id ? `&pipeline_id=${f.pipeline_id}` : ''}`);
  const itens: Dado[] = c.tipo === 'pessoa' ? (dados ?? []).filter((p: Dado) => !c.cargos || c.cargos.includes(p.cargo) || p.id === valor) : dados?.itens ?? [];
  useEffect(() => { if (dados && c.obrigatorio && itens.length && (!c.cargos || itens.length === 1) && !itens.some((i) => i.id === valor)) mudar(itens[0]!.id); }, [dados]); // funil único já vem escolhido
  return <Seletor {...props} valor={valor} mudar={mudar} opcoes={[['', !dados ? t('Carregando...') : c.cargos ? t('Escolha') : t('Nenhum')], ...itens.filter((i) => i.id !== f.id).map((i): Opcao => [i.id, i.nome || i.name || i.title || i.subject || i.description])]} rodape={c.rel === 'contatos' && dados && !itens.length && <p className="mut sm">{t('Nenhum contato cadastrado para este cliente. Cadastre no CRM dele.')}</p>} />;
}
export function Formulario({ nome, ctx, org, item, inicial, fixo = {}, pronto, fechar, extra }: { nome: NomeRecurso; ctx: Ctx; org: string; item?: Dado; inicial?: Dado; fixo?: Dado; pronto: (id?: string) => void; fechar: () => void; extra?: ReactNode }) {
  const r = recurso(nome)!; const novo = !item; const semOrg = org === 'todas'; const [destino, setDestino] = useState('');
  const campos = r.campos.filter((c) => !(novo ? c.soEditar : c.soCriar) && !(c.nome in fixo) && !(c.soEquipe && !ctx.equipe) && !(nome === 'cobrancas' && c.nome === 'status' && item?.status === 'paid'));
  const [f, setF] = useState<Dado>(() => ({ id: item?.id, ...Object.fromEntries(campos.map((c) => [c.nome, paraTela(c, item ? item[c.nome] : inicial?.[c.nome] ?? c.padrao)])) })); const [erros, setErros] = useState<Record<string, string>>({}); const [geral, setGeral] = useState(''); const [indo, setIndo] = useState(false);
  const alvo = item?.organization_id ?? (semOrg ? destino : org); const pode = novo || !!ctx.pode[`${r.modulo}.${nome === 'chamados' ? 'manage' : 'edit'}`]; const travado = !pode || (!!r.semEditar && !novo);
  const salvar = async (e: FormEvent) => {
    e.preventDefault(); setErros({}); setGeral('');
    try {
      if (!alvo) throw new Falha(t('Escolha o cliente.')); if (novo && campos.some((c) => c.rel === 'pacientes' && c.obrigatorio && !f[c.nome])) throw new Falha(t('Confira os campos destacados.'), { contact_id: t('Escolha o paciente') }); if (novo && campos.some((c) => c.cargos && !f[c.nome])) throw new Falha(t('Confira os campos destacados.'), { assigned_to: t('Escolha quem vai atender') }); const d: Dado = novo ? { ...fixo } : {};
      for (const c of campos) { const v = paraApi(c, f[c.nome]); if (v !== undefined && (novo || JSON.stringify(f[c.nome]) !== JSON.stringify(paraTela(c, item[c.nome])))) d[c.nome] = v; }
      if (!novo && !Object.keys(d).length) return fechar(); setIndo(true);
      const feito = await api(`/api/orgs/${alvo}/r/${nome}${novo ? '' : '/' + item.id}`, novo ? 'POST' : 'PATCH', d); avisar(novo ? t('{0}: criado com sucesso.', t(r.um)) : t('Alterações salvas.')); pronto(novo ? feito?.id : item.id); fechar();
    } catch (x) { setGeral((x as Error).message); if (x instanceof Falha) setErros(x.campos); } finally { setIndo(false); }
  };
  return <Modal titulo={novo ? t('Novo registro: {0}', t(r.um).toLowerCase()) : t(r.um)} fechar={fechar}><form onSubmit={salvar} noValidate>{geral && <p className="aviso bad" role="alert" style={{ marginBottom: 16 }}>{geral}</p>}
    <fieldset disabled={travado} style={{ border: 0, margin: 0, padding: 0 }}><div className="form">{novo && semOrg && <SeletorCliente valor={destino} mudar={setDestino} interna={nome === 'horarios' ? ctx.interna : null} />}{(alvo || !campos.some((c) => ['rel', 'pessoa'].includes(c.tipo))) && campos.map((c) => { const id = `f-${nome}-${c.nome}`; const mudar = (v: any) => setF((a) => ({ ...a, [c.nome]: v, ...(c.nome === 'starts_at' && v && a.starts_at && a.ends_at ? { ends_at: local(Date.parse(a.ends_at) + Date.parse(v) - Date.parse(a.starts_at)) } : {}) })); /* mudar o início leva o fim junto */ const v = f[c.nome];
      const props = { id, 'aria-invalid': !!erros[c.nome], 'aria-describedby': erros[c.nome] ? id + '-e' : undefined, required: c.obrigatorio }; const comum = { ...props, value: v, onChange: (e: { target: { value: string } }) => mudar(e.target.value) };
      const erro = erros[c.nome] && <span className="erro" id={id + '-e'}>{erros[c.nome]}</span>;
      if (c.tipo === 'sim') return <div key={c.nome} className="campo sim toda"><input type="checkbox" id={id} checked={!!v} onChange={(e) => mudar(e.target.checked)} /><label htmlFor={id}>{t(c.rotulo)}</label></div>;
      return <div key={c.nome} className={`campo ${['longo', 'json'].includes(c.tipo) ? 'toda' : ''}`}><label htmlFor={id}>{rotuloDe(c, ctx)}{c.obrigatorio && ' *'}</label>
        {c.tipo === 'opcao' ? <Seletor {...props} valor={String(v)} mudar={mudar} opcoes={[...(c.obrigatorio && novo || v === '' ? [['', t('Escolha')] as const] : []), ...Object.entries(c.opcoes!).map(([k, n]): Opcao => [k, t(n)])]} />
          : c.rel === 'pacientes' ? <Buscavel c={c} org={alvo} valor={v} mudar={mudar} props={props} atual={item?.contact_name ?? inicial?.contact_name} /> : ['rel', 'pessoa'].includes(c.tipo) ? <Escolha c={c} org={alvo} valor={v} mudar={mudar} props={props} f={f} /> : ['longo', 'json'].includes(c.tipo) ? <textarea {...comum} />
          : ['data', 'datahora', 'hora'].includes(c.tipo) ? <SeletorData {...props} tipo={c.tipo as 'data'} valor={v} mudar={mudar} />
          : <input {...comum} type={({ email: 'email', telefone: 'tel', numero: 'number' } as Dado)[c.tipo] ?? 'text'} inputMode={c.tipo === 'dinheiro' ? 'decimal' : undefined} placeholder={c.tipo === 'etiquetas' ? t('Separe por vírgulas') : c.tipo === 'dinheiro' ? '0,00' : undefined} />}{erro}</div>; })}</div></fieldset>
    {extra}<div className="pe">{!novo && !r.semExcluir && (ctx.pode[`${r.modulo}.delete`] === 'all') && <span className="esq"><Acao className="btn perigo" confirmar={t('Excluir este registro? Isso não pode ser desfeito.')} ok={t('Registro excluído.')} fazer={async () => { await api(`/api/orgs/${alvo}/${nome === 'documentos' ? 'arquivos' : nome === 'relatorios' ? nome : 'r/' + nome}/${item.id}`, 'DELETE'); pronto(); fechar(); }}>{t('Excluir')}</Acao></span>}
      <button type="button" className="btn sec" onClick={fechar}>{t('Fechar')}</button>{!travado && campos.length > 0 && <button className="btn" disabled={indo}>{indo ? t('Salvando...') : t('Salvar')}</button>}</div></form></Modal>;
}
export function SeletorCliente({ valor, mudar, interna }: { valor: string; mudar: (v: string) => void; interna?: string | null }) {
  const { dados } = useDados<Dado[]>('/api/orgs/todas/indicadores?tipo=clientes');
  return <div className="campo toda"><label htmlFor="cliente">{interna ? t('Para quem *') : t('Cliente *')}</label><Seletor id="cliente" valor={valor} mudar={mudar} opcoes={[['', t('Escolha o cliente')], ...(interna ? [[interna, t('Nossa equipe')] as const] : []), ...(dados ?? []).map((c): Opcao => [c.id, c.nome])]} /></div>;
}
const ENTIDADE: Record<string, string> = { insert: 'Criou', update: 'Alterou', delete: 'Excluiu' };
export function Celula({ nome, col, x }: { nome: NomeRecurso; col: string; x: Dado }) {
  const c = recurso(nome)!.campos.find((k) => k.nome === col); const v = x[col];
  if (nome === 'cobrancas' && col === 'status') return x.overdue ? <Etiqueta v="overdue" texto={t('Vencida')} /> : <Etiqueta v={v} texto={v === 'paid' ? t('Paga') : v === 'void' ? t('Anulada') : t('Em aberto')} />;
  if (c?.tipo === 'opcao') { const n = t(c.opcoes![String(v)] ?? '–'); return ['status', 'priority'].includes(col) ? <Etiqueta v={v} texto={n} /> : <>{n}</>; }
  if (col.endsWith('_id') || col === 'created_by' || col === 'assigned_to') return <>{x[({ contact_id: 'contact_name', organization_id: 'organization_name', project_id: 'project_name', channel_id: 'channel_name' } as Dado)[col] ?? col + '_name'] || '–'}</>;
  if (c?.tipo === 'dinheiro') return <>{dinheiro(v)}</>; if (c?.tipo === 'data') return <>{data(v)}</>; if (/_at$/.test(col)) return <>{dataHora(v)}</>; if (c?.tipo === 'hora') return <>{String(v).slice(0, 5)}</>; if (col === 'size_bytes') return <>{num(v / 1024)} KB</>;
  if (Array.isArray(v)) return <>{v.join(', ') || '–'}</>;
  if (typeof v === 'boolean') return <Etiqueta v={v ? 'active' : col === 'success' ? 'error' : ''} texto={col === 'success' ? (v ? t('Sucesso') : t('Falha')) : v ? t('Sim') : t('Não')} />;
  if (nome === 'auditoria' && col === 'actor_id') return <>{x.actor_id_name || '–'}{x.actor_login && <span className="mut sm" style={{ display: 'block' }}>{x.actor_login}</span>}</>;
  if (nome === 'auditoria' && col === 'action') return <>{t(ENTIDADE[v] ?? v)}</>; if (col === 'changes') return <>{Object.keys(v).join(', ') || '–'}</>; return <>{v == null || v === '' ? '–' : String(v)}</>;
}
const CAB: Record<string, string> = { last_visit_at: 'Última consulta', organization_id: 'Cliente', created_at: 'Quando', started_at: 'Quando', protocol: 'Protocolo', size_bytes: 'Tamanho', created_by: 'Autor', actor_id: 'Quem', action: 'Ação', entity: 'Tabela', changes: 'Campos', success: 'Resultado', result: 'Detalhe', message: 'Ocorrência' };
export function Lista({ nome, ctx, org = ctx.org, fixo, filtro, inicial, acoes, detalhe, vazio, semFiltro, abrir, mudou }: { nome: NomeRecurso; inicial?: Dado; abrir?: (id: string) => void; mudou?: () => void; ctx: Ctx; org?: string; fixo?: Dado; filtro?: Record<string, string>; acoes?: (recarregar: () => void) => ReactNode; detalhe?: (x: Dado, recarregar: () => void) => ReactNode; vazio?: string; semFiltro?: boolean }) {
  const r = recurso(nome)!; const [q, setQ] = useState(''); const [busca, setBusca] = useState(''); const [filtros, setFiltros] = useState<Record<string, string>>({}); const [pagina, setPagina] = useState(1); const [aberto, setAberto] = useState<Dado | 'novo' | null>(null);
  useEffect(() => { const espera = setTimeout(() => { setBusca(q); setPagina(1); }, 300); return () => clearTimeout(espera); }, [q]);
  const p = new URLSearchParams({ pagina: String(pagina), ...(busca ? { q: busca } : {}), ...filtros, ...fixo, ...filtro }); const de = useDados(`/api/orgs/${org}/r/${nome}?${p}`);
  const cols = (r.colunas ?? r.campos.map((c) => c.nome)).filter((c) => c !== 'organization_id' || org === 'todas'); const rotulo = (c: string) => { const k = r.campos.find((x) => x.nome === c); return k?.cargos ? rotuloDe(k, ctx) : t(k?.rotulo.replace(/ \(.*/, '') ?? CAB[c] ?? c); }; const opcoes = r.campos.filter((c) => c.tipo === 'opcao' && cols.includes(c.nome));
  const cria = !r.semCriar && ctx.pode[`${r.modulo}.edit`]; const numero = (c: string) => ['dinheiro', 'numero'].includes(r.campos.find((k) => k.nome === c)?.tipo ?? '') || c === 'size_bytes'; const abre = !!r.campos.length && !r.semEditar || !!detalhe;
  return <section className="card">{!semFiltro && <div className="filtros">{r.busca && <div className="busca"><input type="search" aria-label={t('Buscar')} placeholder={t('Buscar')} value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {opcoes.map((c) => <Seletor key={c.nome} aria-label={t(c.rotulo)} valor={filtros[c.nome] ?? ''} mudar={(v) => { setPagina(1); setFiltros(({ [c.nome]: _, ...o }) => (v ? { ...o, [c.nome]: v } : o)); }} opcoes={[['', t(c.rotulo) + t(': todos')], ...Object.entries(c.opcoes!).map(([k, n]): Opcao => [k, t(n)])]} />)}
      <span className="linha" style={{ marginLeft: 'auto' }}>{acoes?.(de.recarregar)}{cria && <button className="btn" onClick={() => setAberto('novo')}><Ic n="mais" />{t('Adicionar')}</button>}</span></div>}
    <Estado de={de}>{(d) => d.itens.length ? <><div className="rol"><table className="tabela"><thead><tr>{cols.map((c) => <th key={c} className={numero(c) ? 'num' : ''}>{rotulo(c)}</th>)}</tr></thead><tbody>{d.itens.map((x: Dado) => <tr key={x.id} className={abre ? 'clica' : ''}>{cols.map((c, i) => <td key={c} data-l={rotulo(c)} className={numero(c) ? 'num' : ''}>{i === 0 && abre ? <button className="nome" onClick={() => (abrir ? abrir(x.id) : setAberto(x))}><Celula nome={nome} col={c} x={x} /></button> : <Celula nome={nome} col={c} x={x} />}</td>)}</tr>)}</tbody></table></div>
      {d.total > d.porPagina && <div className="pe"><span className="mut sm esq">{num(d.total)} {t('registros')}</span><button className="btn sec" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>{t('Anterior')}</button><button className="btn sec" disabled={pagina * d.porPagina >= d.total} onClick={() => setPagina(pagina + 1)}>{t('Próxima')}</button></div>}</>
      : <Vazio titulo={busca || Object.keys(filtros).length ? t('Nada encontrado') : t('Nada por aqui ainda')} texto={busca || Object.keys(filtros).length ? t('Tente outra busca ou limpe os filtros.') : vazio}>{cria && !busca && semFiltro && <button className="btn" onClick={() => setAberto('novo')}>{t('Adicionar')}</button>}</Vazio>}</Estado>
    {aberto && <Formulario key={aberto === 'novo' ? 'novo' : aberto.id} nome={nome} ctx={ctx} org={org} item={aberto === 'novo' ? undefined : aberto} inicial={inicial} fixo={fixo} pronto={(id) => { de.recarregar(); mudou?.(); if (aberto === 'novo' && id) abrir?.(id); }} fechar={() => setAberto(null)} extra={aberto !== 'novo' && detalhe?.(aberto, de.recarregar)} />}</section>;
}
/** Conversa presa a um registro: comentários, respostas, notas e interações. */
export function Fio({ nome, org, campo, id, titulo, podeEscrever = true, eu, aoEnviar }: { nome: NomeRecurso; org: string; campo: string; id: string; titulo: string; podeEscrever?: boolean; eu: string; aoEnviar?: () => void }) {
  const de = useDados(`/api/orgs/${org}/r/${nome}?${campo}=${id}&limite=200`); const [novo, setNovo] = useState(''); const cid = `fio-${nome}`;
  return <section style={{ marginTop: 22 }}><h3>{titulo}</h3><Estado de={de}>{(d) => d.itens.length ? <div className="falas" tabIndex={0} role="log" aria-label={titulo}>{d.itens.map((m: Dado) => <div key={m.id} className={`fala ${m.created_by === eu ? 'eu' : ''}`}><span className="mut sm">{m.author_name || m.created_by_name || (m.author === 'ai' ? t('IA') : t('Contato'))}, {dataHora(m.created_at)}</span><br />{m.body}</div>)}</div> : <p className="mut sm">{t('Nenhuma mensagem ainda.')}</p>}</Estado>
    {podeEscrever && <div className="campo" style={{ marginTop: 10 }}><label className="sr" htmlFor={cid}>{titulo}</label><textarea id={cid} value={novo} maxLength={5000} onChange={(e) => setNovo(e.target.value)} placeholder={t('Escreva aqui')} /><div className="pe" style={{ marginTop: 4 }}><Acao fazer={async () => { if (!novo.trim()) return; await api(`/api/orgs/${org}/r/${nome}`, 'POST', { [campo]: id, body: novo }); setNovo(''); de.recarregar(); aoEnviar?.(); }}>{t('Enviar')}</Acao></div></div>}</section>;
}

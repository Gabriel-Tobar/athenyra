'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { local, t } from './idioma';
import { Formulario, type Ctx } from './lista';
import { Cab, Numeros } from './modulos';
import { Seletor, type Opcao } from './seletor';
import { Abas, api, avisar, Carregando, data, Estado, Falha, Ic, Modal, num, ordem, useDados, Vazio, type Dado } from './ui';

const dia = (iso: string) => new Date(`${iso}T12:00:00`); const iso = (d: Date) => d.toLocaleDateString('sv');
const nomeMes = (m: string) => dia(`${m.slice(0, 7)}-01`).toLocaleDateString(local(), { month: 'long', year: 'numeric' }).replace(/^./, (l) => l.toUpperCase());
const nomeSemana = (ini: string) => { const f = dia(ini); f.setDate(f.getDate() + 6); return new Intl.DateTimeFormat(local(), { day: 'numeric', month: 'short' }).formatRange(dia(ini), f); };
const quando = (x: Dado) => (x.period === 'month' ? nomeMes(x.starts_on) : `${nomeSemana(x.starts_on)} ${x.starts_on.slice(0, 4)}`);
const TIPO: Record<string, string> = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WEBP', 'text/csv': 'CSV', 'text/plain': 'TXT' }; const tipo = (m: string) => TIPO[m] ?? (m.includes('sheet') ? 'Excel' : 'Word');
const abre = (m: string) => m === 'application/pdf' || m.startsWith('image/'); const link = (x: Dado) => `/api/orgs/${x.organization_id}/relatorios/${x.id}`;

/** Relatórios que a Athenyra envia, e os números calculados pelo sistema. */
export function Relatorios({ ctx, titulo }: { ctx: Ctx; titulo: string }) {
  const [aba, setAba] = useState('arquivos'); const abas = <Abas rotulo={titulo} valor={aba} mudar={setAba} itens={[['arquivos', t('Relatórios')], ['numeros', t('Números')]]} />;
  return aba === 'numeros' ? <Numeros ctx={ctx} titulo={titulo} abas={abas} /> : <Enviados ctx={ctx} titulo={titulo} abas={abas} />;
}
function Enviados({ ctx, titulo, abas }: { ctx: Ctx; titulo: string; abas: React.ReactNode }) {
  const [q, setQ] = useState(''); const [busca, setBusca] = useState(''); const [mes, setMes] = useState(''); const [semana, setSemana] = useState(''); const [pagina, setPagina] = useState(1); const [ver, setVer] = useState<Dado | null>(null); const [edita, setEdita] = useState<Dado | null>(null); const [envia, setEnvia] = useState(false);
  useEffect(() => { const r = setTimeout(() => { setBusca(q.trim()); setPagina(1); }, 300); return () => clearTimeout(r); }, [q]);
  const p = new URLSearchParams({ limite: '24', pagina: String(pagina), ...(busca ? { q: busca } : {}), ...(mes ? { mes } : {}), ...(semana ? { semana } : {}) }); const de = useDados(`/api/orgs/${ctx.org}/r/relatorios?${p}`); const per = useDados<Dado[]>(`/api/orgs/${ctx.org}/indicadores?tipo=periodos`);
  const meses = [...new Set((per.dados ?? []).flatMap((x) => [x.starts_on.slice(0, 7), x.ends_on.slice(0, 7)]))].sort().reverse(); const semanas = (per.dados ?? []).filter((x) => x.period === 'week' && (!mes || [x.starts_on, x.ends_on].some((d) => d.startsWith(mes)))); const filtra = !!(busca || mes || semana);
  const cria = !!ctx.equipe && ctx.pode['reports.edit'] === 'all'; const rec = () => { de.recarregar(); per.recarregar(); };
  const botoes = (x: Dado) => <div className="linha">{abre(x.mime) && <button className="btn" onClick={() => setVer(x)}><Ic n="olho" />{t('Ver')}</button>}<a className="btn sec" href={link(x)}><Ic n="baixa" />{t('Baixar')}</a>{cria && <button className="icb" aria-label={t('Editar {0}', x.name)} onClick={() => setEdita(x)}><Ic n="lapis" /></button>}</div>;
  const detalhes = (x: Dado) => <span className="mut sm">{[tipo(x.mime), x.size_bytes >= 1048576 ? `${num(x.size_bytes / 1048576)} MB` : `${num(Math.max(1, Math.round(x.size_bytes / 1024)))} KB`, t('enviado em {0}', data(x.created_at))].join(', ')}</span>;
  const Capa = ({ x }: { x: Dado }) => <div className={`rel-capa ${x.period}`} aria-hidden="true"><span className="tag">{x.period === 'month' ? t('Mensal') : t('Semanal')}</span><b>{x.period === 'month' ? dia(x.starts_on).toLocaleDateString(local(), { month: 'long' }) : nomeSemana(x.starts_on)}</b><i>{x.starts_on.slice(0, 4)}</i></div>;
  return <><Cab titulo={titulo} texto={t('Os resultados da sua empresa, preparados pela equipe Athenyra.')}>{abas}{cria && <button className="btn" onClick={() => setEnvia(true)}><Ic n="mais" />{t('Enviar relatório')}</button>}</Cab>
    <div className="filtros"><div className="busca"><input type="search" aria-label={t('Buscar relatório')} placeholder={t('Buscar pelo nome')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Seletor aria-label={t('Mês')} valor={mes} mudar={(v) => { setMes(v); setSemana(''); setPagina(1); }} opcoes={[['', t('Todos os meses')], ...meses.map((m): Opcao => [m, nomeMes(m)])]} /><Seletor aria-label={t('Semana')} valor={semana} mudar={(v) => { setSemana(v); setPagina(1); }} opcoes={[['', t('Todas as semanas')], ...semanas.map((x): Opcao => [x.starts_on, quando(x)])]} />
      {filtra && <button className="btn sec" onClick={() => { setQ(''); setBusca(''); setMes(''); setSemana(''); setPagina(1); }}>{t('Limpar filtros')}</button>}</div>
    <Estado de={de}>{(d) => { const xs: Dado[] = d.itens; const topo = !filtra && pagina === 1 ? xs[0] : undefined; const resto = topo ? xs.slice(1) : xs; if (!xs.length) return <section className="card"><Vazio titulo={filtra ? t('Nenhum relatório encontrado') : t('Nenhum relatório ainda')} texto={filtra ? t('Tente outro nome, mês ou semana.') : cria ? t('Envie o primeiro. O cliente recebe um aviso.') : t('Quando a equipe Athenyra enviar um relatório, ele aparece aqui.')} /></section>;
      return <>{topo && <section className="card rel-topo"><Capa x={topo} /><div><span className="tag ok">{t('Mais recente')}</span><h2>{topo.name}</h2><p>{quando(topo)}</p>{detalhes(topo)}{botoes(topo)}</div></section>}
        <div className="grade">{resto.map((x, i) => <section key={x.id} className="card rel" style={ordem(i)}><Capa x={x} /><div><h2>{x.name}</h2>{detalhes(x)}</div>{botoes(x)}</section>)}</div>
        {d.total > d.porPagina && <div className="pe"><button className="btn sec" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>{t('Anterior')}</button><button className="btn sec" disabled={pagina * d.porPagina >= d.total} onClick={() => setPagina(pagina + 1)}>{t('Próxima')}</button></div>}</>; }}</Estado>
    {ver && <Modal titulo={ver.name} className="leitor" fechar={() => setVer(null)}><div className="leitor-info"><span className="mut sm">{quando(ver)}</span><a className="btn sec p" href={link(ver)}><Ic n="baixa" />{t('Baixar {0}', tipo(ver.mime))}</a></div>{ver.mime === 'application/pdf' ? <LeitorPdf url={link(ver)} nome={ver.name} /> : <div className="folhas" tabIndex={0}><img src={link(ver)} alt={ver.name} /></div>}</Modal>}
    {edita && <Formulario nome="relatorios" ctx={ctx} org={ctx.org} item={edita} pronto={rec} fechar={() => setEdita(null)} />}{envia && <Enviar org={ctx.org} pronto={rec} fechar={() => setEnvia(false)} />}</>;
}

/** Mostra o PDF folha por folha, com o visual do sistema e igual em qualquer aparelho. */
function LeitorPdf({ url, nome }: { url: string; nome: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null); const [erro, setErro] = useState(''); const [largura, setLargura] = useState(0); const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let vivo = true; let fim = () => {};
    void (async () => {
      const [pdf, r] = await Promise.all([import('pdfjs-dist'), fetch(url)]); if (!r.ok) throw new Error(); pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      const tarefa = pdf.getDocument({ data: new Uint8Array(await r.arrayBuffer()) }); fim = () => void tarefa.destroy(); if (!vivo) return fim(); const d = await tarefa.promise; if (vivo) setDoc(d);
    })().catch((e) => { if (vivo) { console.error('[pdf]', (e as Error).message); setErro(t('Não foi possível mostrar este arquivo aqui. Baixe para abrir no seu aparelho.')); } });
    return () => { vivo = false; fim(); };
  }, [url]);
  useEffect(() => { const c = caixa.current; if (!c) return; let espera: ReturnType<typeof setTimeout>; const o = new ResizeObserver(() => { clearTimeout(espera); espera = setTimeout(() => setLargura(Math.min(900, c.clientWidth - (c.clientWidth < 600 ? 20 : 48))), 120); }); o.observe(c); return () => { clearTimeout(espera); o.disconnect(); }; }, []);
  return <div className="folhas" ref={caixa} tabIndex={0} aria-label={nome}>{erro ? <p className="aviso bad" role="alert">{erro}</p> : !doc || !largura ? <Carregando texto="Abrindo relatório" /> : Array.from({ length: doc.numPages }, (_, i) => <Folha key={i} doc={doc} n={i + 1} largura={largura} />)}</div>;
}
/** Desenha a folha só quando ela está perto de aparecer. O texto vai junto, para leitores de tela. */
function Folha({ doc, n, largura }: { doc: PDFDocumentProxy; n: number; largura: number }) {
  const tela = useRef<HTMLCanvasElement>(null); const [perto, setPerto] = useState(n < 3); const [alto, setAlto] = useState(largura * 1.414); const [texto, setTexto] = useState('');
  useEffect(() => { const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setPerto(true); }, { rootMargin: '800px' }); o.observe(tela.current!); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!perto) return; let vivo = true; let parar = () => {};
    void (async () => {
      const pg = await doc.getPage(n); const base = pg.getViewport({ scale: 1 }); const escala = largura / base.width; const nitidez = Math.min(2, devicePixelRatio || 1); const v = pg.getViewport({ scale: escala * nitidez }); const c = tela.current; if (!vivo || !c) return;
      setAlto(base.height * escala); c.width = Math.floor(v.width); c.height = Math.floor(v.height); const r = pg.render({ canvas: c, viewport: v }); parar = () => r.cancel(); await r.promise;
      const x = await pg.getTextContent(); if (vivo) setTexto(x.items.map((i) => ('str' in i ? i.str : '')).join(' '));
    })().catch((e) => { if (vivo && (e as Error).name !== 'RenderingCancelledException') console.error('[pdf]', (e as Error).message); });
    return () => { vivo = false; parar(); };
  }, [perto, largura, doc, n]);
  return <figure><canvas ref={tela} style={{ width: largura, height: alto }} aria-hidden="true" /><figcaption>{t('Página {0} de {1}', n, doc.numPages)}</figcaption><p className="sr">{texto}</p></figure>;
}

function Enviar({ org, pronto, fechar }: { org: string; pronto: () => void; fechar: () => void }) {
  const [arq, setArq] = useState<File | null>(null); const [nome, setNome] = useState(''); const [per, setPer] = useState<'month' | 'week'>('month'); const [erro, setErro] = useState<Falha | null>(null); const [indo, setIndo] = useState(false); const [sobre, setSobre] = useState(false); const campo = useRef<HTMLInputElement>(null);
  const [listas] = useState(() => { const h = new Date(); const seg = new Date(h); seg.setDate(h.getDate() - ((h.getDay() + 6) % 7)); return { month: Array.from({ length: 24 }, (_, i): Opcao => { const m = iso(new Date(h.getFullYear(), h.getMonth() - i, 1)); return [m, nomeMes(m)]; }), week: Array.from({ length: 53 }, (_, i): Opcao => { const s = new Date(seg); s.setDate(seg.getDate() - i * 7); const x = iso(s); return [x, `${nomeSemana(x)} ${x.slice(0, 4)}`]; }) }; });
  const [inicio, setInicio] = useState(listas.month[0]![0]); const escolher = (f?: File | null) => { if (!f) return; setArq(f); setErro(null); setNome((n) => n || f.name.replace(/\.[^.]+$/, '').slice(0, 160)); };
  const enviar = async (e: FormEvent) => { e.preventDefault(); setErro(null); if (!arq) return setErro(new Falha(t('Escolha um arquivo.'))); const f = new FormData(); f.set('arquivo', arq); f.set('nome', nome); f.set('periodo', per); f.set('inicio', inicio); setIndo(true); try { await api(`/api/orgs/${org}/relatorios`, 'POST', f); avisar(t('Relatório enviado.')); pronto(); fechar(); } catch (x) { setErro(x as Falha); } finally { setIndo(false); } };
  const solta = (e: DragEvent) => { e.preventDefault(); setSobre(false); escolher(e.dataTransfer.files[0]); };
  return <Modal titulo={t('Enviar relatório')} fechar={fechar}><form onSubmit={enviar} noValidate>{erro && <p className="aviso bad" role="alert" style={{ marginBottom: 14 }}>{erro.message}</p>}
    <input ref={campo} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.csv,.txt" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
    <button type="button" className={`solta ${sobre ? 'sobre' : ''}`} onClick={() => campo.current?.click()} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={solta}><Ic n={arq ? 'doc' : 'sobenuvem'} /><b>{arq ? arq.name : t('Clique ou solte o arquivo aqui')}</b><span className="mut sm">{arq ? t('Clique para trocar') : t('PDF e imagem abrem na tela. Word, Excel, CSV e texto são para baixar.')}</span></button>
    <div className="form" style={{ marginTop: 16 }}><div className="campo toda"><label htmlFor="rel-nome">{t('Nome')} *</label><input id="rel-nome" maxLength={160} value={nome} aria-invalid={!!erro?.campos?.nome} onChange={(e) => setNome(e.target.value)} />{erro?.campos?.nome && <span className="erro">{erro.campos.nome}</span>}</div>
      <div className="campo"><span className="rotulo">{t('Período')}</span><Abas rotulo={t('Período')} valor={per} mudar={(v) => { setPer(v); setInicio(listas[v][0]![0]); }} itens={[['month', t('Mensal')], ['week', t('Semanal')]]} /></div>
      <div className="campo"><label htmlFor="rel-ini">{per === 'month' ? t('Mês') : t('Semana')}</label><Seletor key={per} id="rel-ini" valor={inicio} mudar={setInicio} opcoes={listas[per]} /></div></div>
    <div className="pe"><button type="button" className="btn sec" onClick={fechar}>{t('Fechar')}</button><button className="btn" disabled={indo}>{indo ? t('Enviando...') : t('Enviar')}</button></div></form></Modal>;
}

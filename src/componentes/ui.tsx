'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { Fundo } from './fundo';
import { local, mensagem, t, usePronto } from './idioma';

export type Dado = Record<string, any>;
export class Falha extends Error { constructor(m: string, public campos: Record<string, string> = {}, public status = 0) { super(m); } }
/** "Ver como cliente": nada é gravado, e o servidor devolve só o que o cliente veria. */
export const emPrevia = () => typeof location !== 'undefined' && location.pathname.startsWith('/ver/');
export async function api<T = any>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  if (emPrevia()) { if (metodo !== 'GET') throw new Falha(t('Você está só visualizando. Para alterar, saia da visualização.')); caminho += `${caminho.includes('?') ? '&' : '?'}como=cliente`; }
  const form = corpo instanceof FormData; let r: Response;
  try { r = await fetch(caminho, { method: metodo, body: form ? corpo : corpo === undefined ? undefined : JSON.stringify(corpo), headers: corpo !== undefined && !form ? { 'content-type': 'application/json' } : {} }); }
  catch { throw new Falha(t('Sem conexão. Verifique sua internet e tente de novo.')); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && !caminho.startsWith('/api/auth')) location.assign('/entrar'); throw new Falha(mensagem(d.erro ?? (r.status === 413 ? 'O arquivo é grande demais.' : 'Algo deu errado. Tente de novo.')), Object.fromEntries(Object.entries((d.campos ?? {}) as Record<string, string>).map(([k, v]) => [k, mensagem(v)])), r.status); }
  return d;
}
/** Avisa as telas abertas de que algo foi criado fora delas, para buscarem de novo. */
export const mudou = () => void dispatchEvent(new Event('athenyra:dados'));
/** Fecha ao clicar fora ou apertar Esc. */
export function useFora(aberto: boolean, fechar: () => void) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!aberto) return; const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { fechar(); caixa.current?.querySelector('button')?.focus(); } }; const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) fechar(); }; addEventListener('keydown', tecla); addEventListener('pointerdown', fora); return () => { removeEventListener('keydown', tecla); removeEventListener('pointerdown', fora); }; }, [aberto]);
  return caixa;
}
export function useDados<T = any>(caminho: string | null) {
  const [e, setE] = useState<{ de: string | null; dados?: T; erro?: string }>({ de: null }); const [n, setN] = useState(0);
  useEffect(() => { if (!caminho) return; let vivo = true; api<T>(caminho).then((dados) => vivo && setE({ de: caminho, dados }), (x: Error) => vivo && setE({ de: caminho, erro: x.message })); return () => { vivo = false; }; }, [caminho, n]);
  useEffect(() => { const de = () => setN((x) => x + 1); addEventListener('athenyra:dados', de); return () => removeEventListener('athenyra:dados', de); }, []);
  return { dados: e.dados, erro: e.erro, carregando: !!caminho && e.de !== caminho, recarregar: useCallback(() => setN((x) => x + 1), []) };
}
let tempo: ReturnType<typeof setTimeout>;
export function avisar(texto: string) { const el = document.getElementById('avisos'); if (!el) return; const d = document.createElement('div'); d.textContent = texto; el.replaceChildren(d); clearTimeout(tempo); tempo = setTimeout(() => el.replaceChildren(), 3500); }

const I: Record<string, ReactNode> = {
  sol: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400" /></>, zap: <><path d="M4 20l1.300-4A8 8 0 1 1 8.400 19Z" /><path d="M9 9.500c.3 2.800 2.700 5.200 5.500 5.500" /></>, certo: <path d="m5 12.500 4.500 4.500L19 7.500" />, sobe: <path d="m6 14.500 6-6 6 6" />, desce: <path d="m6 9.500 6 6 6-6" />, molde: <><rect x="3" y="7" width="14" height="14" rx="3" /><path d="M8 3h10a3 3 0 0 1 3 3v10" /></>, lapis: <path d="M4 20l1-4.500L16.500 4 20 7.500 8.500 19ZM14 6.500 17.500 10" />,
  painel: <><rect x="3" y="3" width="8" height="10" rx="2" /><rect x="13" y="3" width="8" height="6" rx="2" /><rect x="13" y="11" width="8" height="10" rx="2" /><rect x="3" y="15" width="8" height="6" rx="2" /></>, raio: <path d="M13 2 4 14h7l-1 8 9-12h-7Z" />, funil: <path d="M3 5h18l-7 8.500V20l-4-2v-4.500Z" />, chat: <path d="M4 5h16v11H9l-5 4Z" />,
  agenda: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>, tarefa: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="m8 12 3 3 5-6" /></>, equipe: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500" /></>, graf: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />, doc: <><path d="M6 3h8l5 5v13H6Z" /><path d="M14 3v5h5" /></>,
  sino: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4" />, ajuda: <><circle cx="12" cy="12" r="9" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.800v.1" /></>, eng: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>, predio: <path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3" />, escudo: <path d="M12 3 4 6v6c0 5 3.500 7.500 8 9 4.500-1.500 8-4 8-9V6Z" />,
  moeda: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9 9.500h4.500a1.500 1.500 0 0 1 0 3h-3a1.500 1.500 0 0 0 0 3H15" /></>, plug: <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0ZM12 17v4" />, robo: <><rect x="4" y="8" width="16" height="12" rx="3" /><path d="M12 8V4M9 13v1.500M15 13v1.500" /></>, pulso: <path d="M3 12h4l3-8 4 16 3-8h4" />, lista: <path d="M8 6h12M8 12h12M8 18h12M4 6v.1M4 12v.1M4 18v.1" />,
  quadros: <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="10" rx="1.5" /><rect x="17" y="4" width="4" height="13" rx="1.5" /></>, pessoa: <><circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6" /></>, olho: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="3" /></>, olhofechado: <path d="M3 9c2 3.500 5.300 5.500 9 5.500S19 12.500 21 9M7 13.500 5.500 16.500M12 14.500V18M17 13.500l1.500 3" />, seta: <path d="M5 12h14M13 6l6 6-6 6" />,
  relogio: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.500l3.500 2" /></>, caderno: <path d="M6 3h12v18H6ZM9 8h6M9 12h6M9 16h3" />, lupa: <><circle cx="10.500" cy="10.500" r="6.500" /><path d="m15.500 15.500 5 5" /></>, menos: <path d="M5 12h14" />, fone: <path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4c0 1-1 1.500-2 1.500C10 20 4 14 3.500 6 3.500 5 4 4 5 4Z" />, estrela: <path d="m12 3.500 2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6-4.400-4.200 6-.8Z" />, divide: <path d="M12 3 21 12l-9 9-9-9ZM12 8.500v4M12 15.500v.1" />,
  baixa: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />, sobenuvem: <path d="M12 16V6M8 10l4-4 4 4M5 15v4h14v-4" />, x: <path d="M6 6l12 12M18 6 6 18" />, menu: <path d="M4 7h16M4 12h16M4 17h16" />, sai: <path d="M14 4h5v16h-5M4 12h10M10 8l4 4-4 4" />, mais: <path d="M12 5v14M5 12h14" />, antes: <path d="m14.500 6-6 6 6 6" />, depois: <path d="m9.500 6 6 6-6 6" /> };
export const Ic = ({ n }: { n: string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{I[n]}</svg>;
export const Marca = ({ para }: { para?: string }) => (para ? <Ir className="marca" href={para}>Athenyra</Ir> : <span className="marca">Athenyra</span>);
/** Link que anima a saída da página atual antes de abrir a próxima. */
export function Ir({ href, onClick, ...p }: ComponentProps<typeof Link> & { href: string }) {
  const rota = useRouter(); const aqui = usePathname();
  return <Link prefetch={false} {...p} href={href} onClick={(e) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (href === aqui) return; const m = document.querySelector('main'); m?.classList.add('sai'); setTimeout(() => rota.push(href), 130); setTimeout(() => m?.classList.remove('sai'), 6000); }} />;
}
const Giro = () => <svg className="giro" viewBox="0 0 100 100" aria-hidden="true" fill="none" strokeLinecap="round"><circle cx="50" cy="50" r="44" stroke="var(--line)" strokeWidth="3" /><path className="a1" d="M50 6a44 44 0 0 1 44 44" stroke="var(--pri)" strokeWidth="6" /><path className="a2" d="M50 85a35 35 0 0 1-35-35" stroke="var(--ink)" strokeWidth="4" /><g className="orb"><circle cx="50" cy="6" r="4.500" fill="var(--ink)" /><circle cx="50" cy="94" r="3" fill="var(--pri)" /></g><g className="caixa"><rect x="29" y="29" width="42" height="42" rx="13" fill="var(--noite)" /><path className="letra" d="m50 38.500 3.600 7.600 8.200 1-6 5.700 1.500 8.200-7.300-4-7.300 4 1.500-8.200-6-5.700 8.200-1Z" stroke="var(--pri)" strokeWidth="3.500" strokeLinejoin="round" /></g></svg>;
export const Carregando = ({ cheia, texto = 'Carregando' }: { cheia?: boolean; texto?: string }) => { const p = usePronto(); return <div className={cheia ? 'carga cheia' : 'carga'} role="status">{cheia && <Fundo />}<Giro /><span>{p ? t(texto) : texto}</span></div>; };
export const iniciais = (nome: string) => { const p = nome.trim().split(/[\s@.]+/).filter(Boolean); return ((p[0]?.[0] ?? 'A') + (p.length > 1 ? p.at(-1)![0] : '')).toUpperCase(); };
export const ordem = (n: number) => ({ '--n': Math.min(n, 12) }) as CSSProperties;
/** Número que conta até o valor. Leitores de tela recebem só o valor final. */
export function Conta({ v, f = num }: { v: number; f?: (n: number) => string }) {
  const [x, setX] = useState(0); const de = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { de.current = v; setX(v); return; }
    const a = de.current, t0 = performance.now(); let q = 0; const passo = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 1100)); const n = k === 1 ? v : a + (v - a) * (1 - (1 - k) ** 4); de.current = n; setX(Number.isInteger(v) && k < 1 ? Math.round(n) : n); if (k < 1) q = requestAnimationFrame(passo); };
    q = requestAnimationFrame(passo); return () => cancelAnimationFrame(q);
  }, [v]);
  return <><span aria-hidden="true">{f(x)}</span><span className="sr">{f(v)}</span></>;
}
export const Vazio = ({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) => <div className="vazio"><h2>{titulo}</h2>{texto && <p className="mut">{texto}</p>}{children}</div>;
/** Carregando, erro e conteúdo, sempre do mesmo jeito. */
export function Estado<T>({ de, children }: { de: { dados?: T; erro?: string; carregando: boolean; recarregar: () => void }; children: (d: T) => ReactNode }) {
  if (de.erro) return <Vazio titulo={t('Não foi possível carregar')} texto={de.erro}><button className="btn sec" onClick={de.recarregar}>{t('Tentar de novo')}</button></Vazio>;
  return de.dados === undefined ? <Carregando /> : <>{children(de.dados)}</>;
}
export function Modal({ titulo, fechar, children, className }: { titulo: string; className?: string; fechar: () => void; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null); const id = useId(); useLayoutEffect(() => {
    const d = r.current!; if (!d.open) d.showModal();
    return () => { // ao fechar, uma cópia sem interação faz a animação de saída
      const g = d.cloneNode(true) as HTMLDialogElement; d.close();
      queueMicrotask(() => { if (d.isConnected) return; g.className = `fantasma ${className ?? ''}`; g.inert = true; g.setAttribute('aria-hidden', 'true'); document.body.append(g); setTimeout(() => g.remove(), 180); });
    };
  }, []);
  return <dialog ref={r} className={className} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); fechar(); }}><div className="sup"><h2 id={id}>{titulo}</h2><button type="button" className="icb" aria-label={t('Fechar')} onClick={fechar}><Ic n="x" /></button></div>{children}</dialog>;
}
export function Abas<T extends string>({ itens, valor, mudar, rotulo = t('Seções') }: { itens: (readonly [T, string])[]; valor: T; mudar: (v: T) => void; rotulo?: string }) { return itens.length > 1 ? <div className="seg" role="group" aria-label={rotulo}>{itens.map(([v, n]) => <button type="button" key={v} aria-pressed={v === valor} onClick={() => mudar(v)}>{n}</button>)}</div> : null; }
/** Botão que espera a ação terminar e mostra o erro, se houver. */
export function Acao({ fazer, children, className = 'btn sec', confirmar, ok }: { fazer: () => Promise<unknown>; children: ReactNode; className?: string; confirmar?: string; ok?: string }) {
  const [indo, setIndo] = useState(false); const [pede, setPede] = useState(false);
  const ir = async () => { setIndo(true); setPede(false); try { await fazer(); if (ok) avisar(ok); } catch (e) { avisar((e as Error).message); } finally { setIndo(false); } };
  return <><button type="button" className={className} disabled={indo} onClick={() => (confirmar ? setPede(true) : void ir())}>{indo ? t('Aguarde...') : children}</button>{pede && <Modal titulo={t('Confirmar')} fechar={() => setPede(false)}><p>{confirmar}</p><div className="pe"><button className="btn sec" onClick={() => setPede(false)}>{t('Voltar')}</button><button className="btn" onClick={() => void ir()}>{children}</button></div></Modal>}</>;
}
export const dinheiro = (c: unknown) => (Number(c ?? 0) / 100).toLocaleString(local(), { style: 'currency', currency: 'BRL' });
export const num = (n: unknown) => Number(n ?? 0).toLocaleString(local(), { maximumFractionDigits: 1 });
export const data = (v: unknown) => (v ? new Date(String(v).length === 10 ? `${String(v)}T12:00:00` : String(v)).toLocaleDateString(local()) : '–');
export const dataHora = (v: unknown) => (v ? new Date(String(v)).toLocaleString(local(), { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–');
export { CARGOS } from '@/modules/cargos';
const BOM = ['active', 'won', 'done', 'confirmed', 'paid', 'connected', 'resolved', 'customer'], RUIM = ['lost', 'urgent', 'error', 'no_show', 'suspended', 'blocked', 'overdue'], MEIO = ['paused', 'high', 'pending', 'open', 'waiting_client', 'scheduled', 'doing', 'in_progress'];
export const Etiqueta = ({ v, texto }: { v: string; texto: string }) => <span className={`tag ${BOM.includes(v) ? 'ok' : RUIM.includes(v) ? 'bad' : MEIO.includes(v) ? 'warn' : ''}`}>{texto}</span>;

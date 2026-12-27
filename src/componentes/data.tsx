'use client';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { local, t } from './idioma';
import { Ic } from './ui';

export const zero = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const mais = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const mesmo = (a: Date, b: Date) => a.toDateString() === b.toDateString();
export const escreve = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(local(), o).replace(/^./, (l) => l.toUpperCase());
export const inicioGrade = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), 1); return mais(x, -x.getDay()); };
export const isoDia = (d: Date) => `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Tipo = 'data' | 'datahora' | 'hora';
type Props = { tipo: Tipo; valor: string; mudar: (v: string) => void; id?: string; required?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string; 'aria-label'?: string };
const mesAntes = () => local() === 'en-US'; const dois = (n: number) => String(n).padStart(2, '0');
/** O valor é o mesmo do campo do navegador: 2026-01-31, 2026-01-31T14:30 ou 14:30. */
export function mostrar(tipo: Tipo, v: string) {
  if (!v) return ''; if (tipo === 'hora') return v.slice(0, 5); const [a, m, d] = v.slice(0, 10).split('-'); const dia = mesAntes() ? `${m}/${d}/${a}` : `${d}/${m}/${a}`; return tipo === 'data' ? dia : `${dia} ${v.slice(11, 16)}`;
}
/** null enquanto não estiver completo ou se a data não existir. */
export function ler(tipo: Tipo, texto: string): string | null {
  const n = texto.replace(/\D/g, ''); const h = tipo === 'data' ? '' : n.slice(tipo === 'hora' ? 0 : 8); if (tipo !== 'data' && !/^([01]\d|2[0-3])[0-5]\d$/.test(h)) return null; const hora = `${h.slice(0, 2)}:${h.slice(2)}`; if (tipo === 'hora') return hora;
  const d = n.slice(0, 8); if (d.length < 8 || (tipo === 'data' && n.length > 8)) return null; const [dia, mes, ano] = mesAntes() ? [+d.slice(2, 4), +d.slice(0, 2), +d.slice(4)] : [+d.slice(0, 2), +d.slice(2, 4), +d.slice(4)]; const x = new Date(ano, mes - 1, dia); if (ano < 1000 || x.getMonth() !== mes - 1 || x.getDate() !== dia) return null;
  return tipo === 'data' ? isoDia(x) : `${isoDia(x)}T${hora}`;
}
function mascara(tipo: Tipo, s: string) {
  const n = s.replace(/\D/g, '').slice(0, { data: 8, datahora: 12, hora: 4 }[tipo]); if (tipo === 'hora') return n.length > 2 ? `${n.slice(0, 2)}:${n.slice(2)}` : n;
  let r = n.slice(0, 2); if (n.length > 2) r += '/' + n.slice(2, 4); if (n.length > 4) r += '/' + n.slice(4, 8); if (n.length > 8) r += ' ' + n.slice(8, 10); if (n.length > 10) r += ':' + n.slice(10); return r;
}

/** Escolha de data e hora com o visual do sistema: dá para digitar ou abrir o calendário. */
export function SeletorData({ tipo, valor, mudar, id, required, ...aria }: Props) {
  const [texto, setTexto] = useState(() => mostrar(tipo, valor)); const [aberto, setAberto] = useState(false); const [vista, setVista] = useState<'dias' | 'meses' | 'anos'>('dias'); const caixa = useRef<HTMLDivElement>(null); const painel = useRef<HTMLDivElement>(null); const campo = useRef<HTMLInputElement>(null);
  const comData = tipo !== 'hora'; const atual = comData && valor ? new Date(`${valor.slice(0, 10)}T12:00`) : null; const [mes, setMes] = useState(() => atual ?? new Date()); const hora = tipo === 'hora' ? valor.slice(0, 5) : valor.slice(11, 16);
  useEffect(() => { setTexto(mostrar(tipo, valor)); if (atual) setMes(atual); }, [valor]);
  const fechar = () => { setAberto(false); setVista('dias'); }; const abrir = () => { setMes(atual ?? new Date()); setVista('dias'); setAberto(true); };
  const digitar = (s: string) => { const m = mascara(tipo, s); setTexto(m); if (!m) return mudar(''); const v = ler(tipo, m); if (v && v !== valor) mudar(v); };
  const porDia = (d: Date) => { mudar(tipo === 'data' ? isoDia(d) : `${isoDia(d)}T${hora || '09:00'}`); if (tipo === 'data') fechar(); };
  const porHora = (h: string) => mudar(tipo === 'hora' ? h : `${isoDia(atual ?? new Date())}T${h}`);

  useLayoutEffect(() => {
    if (!aberto) return; const p = painel.current!, b = caixa.current!;
    const por = () => { const r = b.getBoundingClientRect(); const l = p.offsetWidth, a = p.offsetHeight; const cabe = r.bottom + 6 + a <= innerHeight - 8; const topo = cabe ? r.bottom + 6 : r.top - 6 - a >= 8 ? r.top - 6 - a : Math.max(8, innerHeight - a - 8); Object.assign(p.style, { left: `${Math.max(8, Math.min(r.left, innerWidth - l - 8))}px`, top: `${topo}px` }); };
    p.showPopover(); por(); const muda = new ResizeObserver(por); muda.observe(p); for (const c of p.querySelectorAll('.dh-horas [aria-pressed=true]')) c.scrollIntoView({ block: 'center' });
    const fora = (e: Event) => { if (!p.contains(e.target as Node) && !b.contains(e.target as Node)) fechar(); }; const rola = (e: Event) => { if (!p.contains(e.target as Node)) por(); };
    addEventListener('pointerdown', fora, true); addEventListener('focusin', fora); addEventListener('scroll', rola, true); addEventListener('resize', por);
    return () => { muda.disconnect(); removeEventListener('pointerdown', fora, true); removeEventListener('focusin', fora); removeEventListener('scroll', rola, true); removeEventListener('resize', por); };
  }, [aberto]);
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && aberto) { e.preventDefault(); e.stopPropagation(); fechar(); campo.current?.focus(); return; } if (e.target !== campo.current) return;
    if (e.key === 'Tab') return fechar(); if (!aberto) { if (e.key === 'ArrowDown') { e.preventDefault(); abrir(); } return; }
    if (e.key === 'Enter') { e.preventDefault(); fechar(); return; } const passo = ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key]; const salto = ({ PageUp: -1, PageDown: 1 } as Record<string, number>)[e.key]; if (!comData || (!passo && !salto)) return; e.preventDefault();
    const b = atual ?? new Date(); const d = passo ? mais(b, passo) : new Date(b.getFullYear(), b.getMonth() + salto!, Math.min(b.getDate(), new Date(b.getFullYear(), b.getMonth() + salto! + 1, 0).getDate())); mudar(tipo === 'data' ? isoDia(d) : `${isoDia(d)}T${hora || '09:00'}`);
  };
  const ano = mes.getFullYear(), decada = Math.floor(ano / 12) * 12; const anda = (n: number) => setMes(vista === 'dias' ? new Date(ano, mes.getMonth() + n, 1) : new Date(ano + n * (vista === 'meses' ? 1 : 12), mes.getMonth(), 1)); const ini = inicioGrade(mes); const hoje = new Date();
  const coluna = (nome: string, total: number, passo: number, sel: string, por: (v: string) => void) => <div role="group" aria-label={nome}>{Array.from({ length: total / passo }, (_, i) => dois(i * passo)).map((v) => <button key={v} type="button" aria-pressed={v === sel} onClick={() => por(v)}>{v}</button>)}</div>;
  return <div className="sel sel-data" ref={caixa} onKeyDown={tecla}><input ref={campo} type="text" id={id} inputMode="numeric" autoComplete="off" aria-required={required || undefined} {...aria} value={texto} placeholder={tipo === 'hora' ? '00:00' : t(mesAntes() ? 'mm/dd/aaaa' : 'dd/mm/aaaa') + (tipo === 'datahora' ? ' 00:00' : '')} onChange={(e) => digitar(e.target.value)} onClick={() => !aberto && abrir()} onBlur={() => setTexto(mostrar(tipo, valor))} />
    <button type="button" className="icb" aria-label={tipo === 'hora' ? t('Escolher hora') : t('Abrir calendário')} aria-expanded={aberto} onClick={() => { if (aberto) fechar(); else abrir(); campo.current?.focus(); }}><Ic n={tipo === 'hora' ? 'relogio' : 'agenda'} /></button>
    {aberto && <div ref={painel} popover="manual" className="dh" role="dialog" aria-label={tipo === 'hora' ? t('Escolher hora') : t('Abrir calendário')} onMouseDown={(e) => e.preventDefault()}><div className="dh-corpo">
      {comData && <div className="dh-cal"><div className="dh-topo"><button type="button" className="dh-tit" onClick={() => setVista(vista === 'dias' ? 'anos' : 'dias')}>{vista === 'dias' ? escreve(mes, { month: 'long', year: 'numeric' }) : vista === 'meses' ? ano : `${decada} – ${decada + 11}`}<Ic n={vista === 'dias' ? 'desce' : 'sobe'} /></button><button type="button" className="icb" aria-label={t('Anterior')} onClick={() => anda(-1)}><Ic n="antes" /></button><button type="button" className="icb" aria-label={t('Próximo')} onClick={() => anda(1)}><Ic n="depois" /></button></div>
        {vista === 'dias' ? <div className="dh-dias">{Array.from({ length: 7 }, (_, i) => <span key={i}>{escreve(mais(ini, i), { weekday: 'narrow' })}</span>)}{Array.from({ length: 42 }, (_, i) => { const d = mais(ini, i); return <button key={i} type="button" aria-label={escreve(d, { day: 'numeric', month: 'long', year: 'numeric' })} aria-pressed={!!atual && mesmo(d, atual)} aria-current={mesmo(d, hoje) ? 'date' : undefined} className={d.getMonth() !== mes.getMonth() ? 'fora' : ''} onClick={() => porDia(d)}>{d.getDate()}</button>; })}</div>
          : <div className="dh-blocos">{Array.from({ length: 12 }, (_, i) => vista === 'anos' ? <button key={i} type="button" aria-pressed={decada + i === ano} onClick={() => { setMes(new Date(decada + i, mes.getMonth(), 1)); setVista('meses'); }}>{decada + i}</button> : <button key={i} type="button" aria-pressed={i === mes.getMonth()} onClick={() => { setMes(new Date(ano, i, 1)); setVista('dias'); }}>{escreve(new Date(ano, i, 1), { month: 'short' }).replace('.', '')}</button>)}</div>}</div>}
      {tipo !== 'data' && <div className="dh-horas">{coluna(t('Hora'), 24, 1, hora.slice(0, 2), (v) => porHora(`${v}:${hora.slice(3) || '00'}`))}{coluna(t('Minutos'), 60, 5, hora.slice(3), (v) => porHora(`${hora.slice(0, 2) || '09'}:${v}`))}</div>}</div>
      <div className="dh-pe">{!required && <button type="button" className="lnk" onClick={() => { mudar(''); fechar(); }}>{t('Limpar')}</button>}{comData && <button type="button" className="lnk" onClick={() => porDia(new Date())}>{t('Hoje')}</button>}{tipo !== 'data' && <button type="button" className="btn p" onClick={fechar}>{t('Pronto')}</button>}</div></div>}</div>;
}

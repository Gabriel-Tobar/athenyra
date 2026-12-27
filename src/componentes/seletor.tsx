'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { t } from './idioma';
import { Ic } from './ui';

export type Opcao = readonly [valor: string, nome: string];
type Props = { opcoes: readonly Opcao[]; valor?: string; padrao?: string; mudar?: (v: string) => void; id?: string; name?: string; className?: string; style?: CSSProperties; escolhido?: string; rodape?: ReactNode;
  busca?: { texto: string; mudar: (v: string) => void; rotulo: string }; required?: boolean; 'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string };
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LONGA = 10; // a partir daqui a lista ganha um campo de busca

/** Lista de escolha com o visual do sistema, no lugar do <select> do navegador. A lista abre na camada de cima, então nunca é cortada por janelas ou painéis.
    `busca` é para listas filtradas pelo servidor; as outras longas filtram aqui mesmo. `escolhido` é o nome do valor atual quando ele não está nas opções. */
export function Seletor({ opcoes, valor, padrao, mudar, id, name, className = '', style, escolhido, rodape, busca, required, ...aria }: Props) {
  const [proprio, setProprio] = useState(padrao ?? opcoes[0]?.[0] ?? ''); const v = valor ?? proprio; const [aberto, setAberto] = useState(false); const [foco, setFoco] = useState(0); const [filtro, setFiltro] = useState('');
  const botao = useRef<HTMLButtonElement>(null); const painel = useRef<HTMLDivElement>(null); const campo = useRef<HTMLInputElement>(null); const uid = useId(); const letras = useRef({ s: '', em: 0 });
  const local = !busca && opcoes.length > LONGA; const itens = local && filtro ? opcoes.filter(([, n]) => simples(n).includes(simples(filtro))) : opcoes; const nome = opcoes.find((o) => o[0] === v)?.[1] ?? escolhido ?? '';
  const abrir = () => { setFiltro(''); setFoco(Math.max(0, opcoes.findIndex((o) => o[0] === v))); setAberto(true); };
  const fechar = (volta = true) => { setAberto(false); busca?.mudar(''); if (volta) botao.current?.focus(); };
  const escolher = (o?: Opcao) => { if (!o) return; setProprio(o[0]); if (o[0] !== v) mudar?.(o[0]); fechar(); };

  useLayoutEffect(() => {
    if (!aberto) return; const p = painel.current!, b = botao.current!;
    const por = () => { const r = b.getBoundingClientRect(); const baixo = innerHeight - r.bottom - 16, cima = r.top - 16; const sobe = baixo < 240 && cima > baixo; const l = Math.min(Math.max(r.width, 190), innerWidth - 16);
      Object.assign(p.style, { width: `${l}px`, left: `${Math.max(8, Math.min(r.left, innerWidth - l - 8))}px`, maxHeight: `${Math.min(340, sobe ? cima : baixo)}px`, top: sobe ? 'auto' : `${r.bottom + 6}px`, bottom: sobe ? `${innerHeight - r.top + 6}px` : 'auto' }); };
    p.showPopover(); por(); campo.current?.focus({ preventScroll: true });
    const fora = (e: Event) => { if (!p.contains(e.target as Node) && !b.contains(e.target as Node)) fechar(false); }; const rola = (e: Event) => { if (!p.contains(e.target as Node)) por(); };
    addEventListener('pointerdown', fora, true); addEventListener('focusin', fora); addEventListener('scroll', rola, true); addEventListener('resize', por);
    return () => { removeEventListener('pointerdown', fora, true); removeEventListener('focusin', fora); removeEventListener('scroll', rola, true); removeEventListener('resize', por); };
  }, [aberto]);
  useEffect(() => { if (aberto) painel.current?.querySelector('[data-foco]')?.scrollIntoView({ block: 'nearest' }); }, [foco, aberto, filtro]);
  useEffect(() => { if (aberto && (busca?.texto || filtro)) setFoco(0); }, [busca?.texto, filtro]);

  const tecla = (e: KeyboardEvent) => {
    const digita = e.target === campo.current; const vai = (n: number) => { e.preventDefault(); setFoco(Math.max(0, Math.min(itens.length - 1, n))); };
    if (!aberto) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } else if (e.key === 'Tab') fechar(); else if (e.key === 'ArrowDown') vai(foco + 1); else if (e.key === 'ArrowUp') vai(foco - 1);
    else if (e.key === 'Enter' || (e.key === ' ' && !digita)) { e.preventDefault(); escolher(itens[foco]); } else if (digita) return; else if (e.key === 'Home') vai(0); else if (e.key === 'End') vai(itens.length - 1);
    else if (e.key.length === 1) { const l = letras.current; l.s = e.timeStamp - l.em > 700 ? e.key : l.s + e.key; l.em = e.timeStamp; const i = itens.findIndex(([, n]) => simples(n).startsWith(simples(l.s))); if (i >= 0) vai(i); }
  };
  const ativo = aberto && itens[foco] ? `${uid}-${foco}` : undefined;
  return <div className={`sel ${className}`} style={style} onKeyDown={tecla}>{name && <input type="hidden" name={name} value={v} />}
    <button ref={botao} type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={aberto} aria-controls={`${uid}-l`} aria-activedescendant={ativo} aria-required={required || undefined} {...aria} onClick={() => (aberto ? fechar() : abrir())}><span className={nome ? '' : 'mut'}>{nome || t('Escolha')}</span><Ic n="desce" /></button>
    {aberto && <div ref={painel} popover="manual" className="sel-lista" onMouseDown={(e) => { if (e.target !== campo.current) e.preventDefault(); /* sem isto o foco vai para a janela em volta e a lista fecha antes do clique */ }}>{(busca || local) && <input ref={campo} type="search" aria-label={busca?.rotulo ?? t('Buscar')} placeholder={busca?.rotulo ?? t('Buscar')} aria-controls={`${uid}-l`} aria-activedescendant={ativo} autoComplete="off" value={busca ? busca.texto : filtro} onChange={(e) => (busca ? busca.mudar(e.target.value) : setFiltro(e.target.value))} />}
      <div role="listbox" id={`${uid}-l`} aria-label={aria['aria-label'] ?? t('Opções')}>{itens.map((o, i) => <div key={o[0]} id={`${uid}-${i}`} role="option" aria-selected={o[0] === v} data-foco={i === foco || undefined} onPointerMove={() => i !== foco && setFoco(i)} onClick={() => escolher(o)}><span>{o[1]}</span>{o[0] === v && <Ic n="certo" />}</div>)}{!itens.length && <p className="mut sm">{t('Nada encontrado')}</p>}</div>{rodape}</div>}</div>;
}

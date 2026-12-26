'use client';
import { useEffect, useRef } from 'react';
/** Fundo das telas de entrada e de carregamento: manchas desfocadas, uma delas acompanha o mouse. */
export function Fundo() {
  const r = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = r.current!; let x = innerWidth * 0.68, y = innerHeight * 0.62, ax = x, ay = y, q = 0; const pinta = () => { el.style.transform = `translate(${x}px,${y}px)`; }; pinta();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const passo = () => { x += (ax - x) * 0.07; y += (ay - y) * 0.07; pinta(); q = Math.abs(ax - x) + Math.abs(ay - y) > 0.5 ? requestAnimationFrame(passo) : 0; };
    const move = (e: PointerEvent) => { ax = e.clientX; ay = e.clientY; if (!q) q = requestAnimationFrame(passo); };
    addEventListener('pointermove', move); return () => { removeEventListener('pointermove', move); cancelAnimationFrame(q); };
  }, []);
  return <div className="fundo" aria-hidden="true"><i /><i /><i /><i className="segue" ref={r} /></div>;
}

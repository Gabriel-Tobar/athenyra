'use client';
import { useSyncExternalStore, type ReactNode } from 'react';
/** Os textos do código são em português e servem de chave; a tradução fica em src/modules/idiomas.ts.
    O dicionário é do navegador, nunca do servidor, que atende várias pessoas ao mesmo tempo. */
let dicionario: Record<string, string> | null = null; let regiao = 'pt-BR';
export function Idioma({ textos, local, children }: { textos: Record<string, string> | null; local: string; children: ReactNode }) { if (typeof window !== 'undefined') { dicionario = textos; regiao = local; } return <>{children}</>; }
export const t = (texto: string, ...v: unknown[]) => { const s = dicionario && Object.hasOwn(dicionario, texto) ? dicionario[texto]! : texto; return v.length ? s.replace(/\{(\d)\}/g, (_, i) => String(v[Number(i)] ?? '')) : s; };
/** Mensagens que vêm do servidor, algumas com um pedaço variável. */
export const mensagem = (m: string) => { const c = /^(Preencha|Mínimo|Máximo): (.+)$/.exec(m); if (c) return `${t(c[1]!)}: ${t(c[2]!)}`; const n = /^Máximo de (\d+) caracteres$/.exec(m); return n ? t('Máximo de {0} caracteres', n[1]) : t(m); };
/** "Prefixo: resto" com o prefixo fixo e o resto escrito pelas pessoas, como nas notificações. */
export const aviso = (m: string) => { const c = /^([^:]+): ([\s\S]*)$/.exec(m); if (c) return `${t(c[1]!)}: ${c[2]}`; const n = /^Nova resposta no chamado (\d+)$/.exec(m); return n ? t('Nova resposta no chamado {0}', n[1]) : t(m); };
export const local = () => regiao;
const nada = () => () => {};
/** Falso no servidor e na primeira passada do navegador; os textos traduzidos aparecem depois disso. */
export const usePronto = () => useSyncExternalStore(nada, () => true, () => false);
export const T = ({ children, v = [] }: { children: string; v?: string[] }) => <>{t(children, ...v)}</>;

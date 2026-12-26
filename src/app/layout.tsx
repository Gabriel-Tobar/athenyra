import type { Metadata } from 'next';
import { Instrument_Sans, Source_Serif_4 } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import { Idioma } from '@/componentes/idioma';
import { dicionario, idiomaDe, REGIAO } from '@/modules/idiomas';
import './estilos.css';
// Baixadas na compilação e servidas por nós.
const texto = Instrument_Sans({ subsets: ['latin'], variable: '--fonte' }); const titulo = Source_Serif_4({ subsets: ['latin'], variable: '--fonte-titulo' });
export const metadata: Metadata = { title: 'Athenyra', robots: { index: false, follow: false } };
export default async function Raiz({ children }: { children: React.ReactNode }) {
  await headers(); // cada resposta tem seu próprio código de segurança para scripts
  const pote = await cookies(); const tema = pote.get('tema')?.value ?? ''; const idioma = idiomaDe(pote.get('idioma')?.value);
  return <html lang={REGIAO[idioma]} data-tema={['escuro', 'auto'].includes(tema) ? tema : 'claro'} className={`${texto.variable} ${titulo.variable}`}><body><Idioma textos={dicionario(idioma)} local={REGIAO[idioma]}>{children}</Idioma></body></html>;
}

'use client';
import { T } from '@/componentes/idioma';
import { Porta } from '@/componentes/acesso';
export default function E({ reset }: { reset: () => void }) { return <Porta><div className="corpo"><h1><T>Algo deu errado</T></h1><p className="mut"><T>O problema é do nosso lado. Tente de novo em instantes.</T></p><button className="btn" onClick={reset}><T>Tentar de novo</T></button></div></Porta>; }

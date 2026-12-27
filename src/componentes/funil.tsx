'use client';
import { useState } from 'react';
import { linkWhatsapp } from '@/modules/avisos';
import { SeletorData } from './data';
import { t } from './idioma';
import type { Ctx } from './lista';
import { api, avisar, data, emPrevia, Estado, Falha, Ic, Modal, useDados, Vazio, type Dado } from './ui';

export const parado = (v: string) => Math.floor((Date.now() - Date.parse(v)) / 86_400_000);
export const tempo = (v: string) => { const n = parado(v); return n < 1 ? t('contato hoje') : n === 1 ? t('sem contato há 1 dia') : t('sem contato há {0} dias', n); };
/** Interessado que chegou por telefone, indicação ou balcão. O do WhatsApp entra sozinho quando a automação estiver ligada. */
export function NovoLead({ ctx, pronto, fechar }: { ctx: Ctx; pronto: () => void; fechar: () => void }) {
  const [f, setF] = useState({ nome: '', telefone: '', origem: '', anotacao: '' }); const [erros, setErros] = useState<Record<string, string>>({}); const [geral, setGeral] = useState(''); const [indo, setIndo] = useState(false);
  const campo = (n: keyof typeof f, rotulo: string, tipo = 'text') => <div className="campo"><label htmlFor={`l-${n}`}>{rotulo}</label><input id={`l-${n}`} type={tipo} value={f[n]} aria-invalid={!!erros[n]} onChange={(e) => setF({ ...f, [n]: e.target.value })} />{erros[n] && <span className="erro">{erros[n]}</span>}</div>;
  return <Modal titulo={t('Novo interessado')} fechar={fechar}><form noValidate onSubmit={async (e) => { e.preventDefault(); setIndo(true); setErros({}); setGeral(''); try { await api(`/api/orgs/${ctx.org}/acoes/novo-lead`, 'POST', f); avisar(t('Interessado adicionado ao funil.')); pronto(); fechar(); } catch (x) { setGeral((x as Error).message); if (x instanceof Falha) setErros(x.campos); } finally { setIndo(false); } }}>
    {geral && <p className="aviso bad" role="alert" style={{ marginBottom: 16 }}>{geral}</p>}<div className="form">{campo('nome', t('Nome') + ' *')}{campo('telefone', t('Telefone') + ' *', 'tel')}{campo('origem', t('Origem'))}<div className="campo toda"><label htmlFor="l-anotacao">{t('O que a pessoa procura')}</label><textarea id="l-anotacao" maxLength={5000} value={f.anotacao} onChange={(e) => setF({ ...f, anotacao: e.target.value })} /></div></div>
    <div className="pe"><button type="button" className="btn sec" onClick={fechar}>{t('Fechar')}</button><button className="btn" disabled={indo}>{indo ? t('Salvando...') : t('Salvar')}</button></div></form></Modal>;
}
/** Quem parou no meio da conversa ou tem um retorno combinado para hoje. */
export function FollowUps({ ctx }: { ctx: Ctx }) {
  const de = useDados(`/api/orgs/${ctx.org}/r/followups?limite=100`); const [sel, setSel] = useState<Dado | null>(null);
  return <><p className="mut" style={{ marginBottom: 14 }}>{t('Aparece aqui quem está no funil e ficou mais de dois dias sem contato, ou tem um retorno marcado para hoje.')}</p><section className="card"><Estado de={de}>{(d) => d.itens.length ? <ul className="lst fila">{d.itens.map((x: Dado) => { const nome = (x.contact_name ?? x.title) as string; const link = !x.contact_no_messages && !emPrevia() && linkWhatsapp(x.contact_phone, t('Oi, {0}! Tudo bem? Você falou com a gente e queria saber se ainda posso ajudar.', nome.split(' ')[0]));
    return <li key={x.id}><div className="quem-c"><b>{nome}</b><span className="mut sm">{[x.stage_name, x.owner_id_name, x.next_contact_on ? t('retorno marcado para {0}', data(x.next_contact_on)) : tempo(x.last_contact_at)].filter(Boolean).join(', ')}</span></div>{x.handled_by === 'ai' && <span className="tag"><Ic n="robo" />{t('IA atendendo')}</span>}<span className="acoes">{link && <a className="btn p" href={link} target="_blank" rel="noopener noreferrer"><Ic n="zap" />WhatsApp</a>}{ctx.pode['crm.edit'] && <button className="btn sec p" onClick={() => setSel(x)}>{t('Registrar contato')}</button>}</span></li>; })}</ul> : <Vazio titulo={t('Ninguém esperando retorno')} texto={t('Quando um interessado parar de responder, ele aparece aqui.')} />}</Estado></section>
    {sel && <Registrar x={sel} ctx={ctx} pronto={de.recarregar} fechar={() => setSel(null)} />}</>;
}
function Registrar({ x, ctx, pronto, fechar }: { x: Dado; ctx: Ctx; pronto: () => void; fechar: () => void }) {
  const [anotacao, setAnotacao] = useState(''); const [proximo, setProximo] = useState(''); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false);
  return <Modal titulo={x.contact_name ?? x.title} fechar={fechar}><form onSubmit={async (e) => { e.preventDefault(); setIndo(true); setErro(''); try { await api(`/api/orgs/${ctx.org}/acoes/follow-up`, 'POST', { id: x.id, anotacao, proximo }); avisar(t('Contato registrado.')); pronto(); fechar(); } catch (y) { setErro((y as Error).message); } finally { setIndo(false); } }}>{erro && <p className="aviso bad" role="alert" style={{ marginBottom: 16 }}>{erro}</p>}
    <div className="form"><div className="campo toda"><label htmlFor="r-nota">{t('O que foi conversado')}</label><textarea id="r-nota" maxLength={5000} value={anotacao} onChange={(e) => setAnotacao(e.target.value)} /></div><div className="campo"><label htmlFor="r-prox">{t('Próximo contato')}</label><SeletorData id="r-prox" tipo="data" valor={proximo} mudar={setProximo} /></div></div>
    <div className="pe"><button type="button" className="btn sec" onClick={fechar}>{t('Fechar')}</button><button className="btn" disabled={indo}>{indo ? t('Salvando...') : t('Salvar')}</button></div></form></Modal>;
}

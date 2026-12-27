'use client';
import { useRef, useState } from 'react';
import type { Item } from '@/modules/menus';
import { temPacientes } from '@/modules/quadros';
import type { NomeRecurso } from '@/modules/recursos';
import { isoDia } from './data';
import { t } from './idioma';
import { Formulario, type Ctx } from './lista';
import { Ic, mudou, useFora, type Dado } from './ui';

/** Próxima hora cheia, com uma hora de duração. */
const proxima = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return { starts_at: d.toISOString(), ends_at: new Date(+d + 3_600_000).toISOString() }; };
/** Criar qualquer coisa a partir de qualquer página. Só mostra o que a pessoa pode criar e as páginas que a empresa usa. */
export function Criar({ ctx, menu }: { ctx: Ctx; menu: Item[] }) {
  const [aberto, setAberto] = useState(false); const [form, setForm] = useState<{ nome: NomeRecurso; inicial?: Dado } | null>(null); const caixa = useFora(aberto, () => setAberto(false)); const botao = useRef<HTMLButtonElement>(null); const clinica = temPacientes(ctx.painel);
  const tem = (pagina: string, permissao: string, todos = false) => menu.some((m) => m[0] === pagina) && (todos ? ctx.pode[permissao] === 'all' : !!ctx.pode[permissao]);
  const itens = ([[tem('pacientes', 'crm.edit'), 'pacientes', 'Novo paciente', 'pessoa'], [tem('agenda', 'agenda.edit') || tem('hoje', 'agenda.edit'), clinica ? 'consultas' : 'horarios', clinica ? 'Nova consulta' : 'Novo horário', 'agenda'], [tem('tarefas', 'tasks.edit'), 'tarefas', 'Nova tarefa', 'tarefa'], [tem('tarefas', 'tasks.edit', true), 'projetos', 'Novo projeto', 'quadros'],
    [tem('crm', 'crm.edit'), 'contatos', 'Novo contato', 'pessoa'], [tem('crm', 'crm.edit'), 'oportunidades', 'Nova oportunidade', 'funil'], [tem('conversas', 'conversations.edit'), 'conversas', 'Nova conversa', 'chat'], [tem('caixa', 'cash.edit', true), 'entradas', 'Nova entrada', 'moeda'], [tem('caixa', 'cash.edit', true), 'saidas', 'Nova saída', 'moeda']] as [boolean, NomeRecurso, string, string][]).filter((i) => i[0]);
  if (!itens.length) return null;
  return <div className="conta" ref={caixa}><button ref={botao} className="btn criar" aria-label={t('Criar')} aria-expanded={aberto} onClick={() => setAberto(!aberto)}><Ic n="mais" /><span>{t('Criar')}</span></button>
    {aberto && <div className="gaveta"><nav aria-label={t('Criar')}>{itens.map(([, r, n, i]) => <button key={r} className="item" onClick={() => { setAberto(false); setForm({ nome: r, inicial: ['consultas', 'horarios'].includes(r) ? proxima() : ['entradas', 'saidas'].includes(r) ? { due_date: isoDia(new Date()) } : undefined }); }}><Ic n={i} />{t(n)}</button>)}</nav></div>}
    {form && <Formulario nome={form.nome} ctx={ctx} org={ctx.org} inicial={form.inicial} pronto={mudou} fechar={() => { setForm(null); botao.current?.focus(); }} />}</div>;
}

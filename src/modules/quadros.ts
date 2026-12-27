// Quais páginas cada cliente tem, em que ordem e com que nome. Vale para o cliente e para o quadro dele no admin.
import { z } from 'zod';
import { QUADRO, type Item } from './menus';

export type Painel = { paginas: { id: string; nome?: string; oculta?: boolean }[]; cargos?: { manager?: string; collaborator?: string } };
/** Mesma página, nomes diferentes nos dois lados. */
const NO_QUADRO: Record<string, string> = { dashboard: 'geral', equipe: 'pessoas', suporte: 'chamados' };
/** Só entram quando alguém escolhe: quem não personalizou continua como estava. */
const OPCIONAIS = ['hoje', 'pacientes', 'caixa'];
/** Páginas pessoais do cliente e seções que são da Athenyra: sempre aparecem. */
const FIXAS = ['perfil', 'configuracoes', 'notificacoes', 'financeiro', 'cadastro'];
/** Mais que isto não cabe na barra do celular; o resto vai para o menu do perfil. */
const NA_BARRA = 8;

export const PAGINAS: (readonly [id: string, nome: string, icone: string])[] = [['hoje', 'Hoje', 'sol'], ['dashboard', 'Página inicial', 'painel'], ['agenda', 'Agenda', 'agenda'], ['pacientes', 'Pacientes', 'pessoa'], ['crm', 'CRM Comercial', 'funil'], ['conversas', 'Conversas', 'chat'], ['tarefas', 'Tarefas e projetos', 'tarefa'], ['automacoes', 'Automações', 'raio'], ['caixa', 'Financeiro', 'moeda'], ['relatorios', 'Relatórios', 'graf'], ['documentos', 'Documentos', 'doc'], ['equipe', 'Minha equipe', 'equipe'], ['suporte', 'Suporte', 'ajuda'], ['integracoes', 'Integrações', 'plug']];
const nome = z.string().trim().max(24, 'Máximo de 24 caracteres');
export const ESQUEMA = z.strictObject({
  paginas: z.array(z.strictObject({ id: z.string().refine((v) => PAGINAS.some((p) => p[0] === v), 'Página inválida'), nome: nome.optional(), oculta: z.boolean().optional() })).min(1, 'Escolha pelo menos uma página').max(PAGINAS.length)
    .refine((v) => new Set(v.map((p) => p.id)).size === v.length, 'Página repetida').transform((v) => v.map((p) => ({ id: p.id, ...(p.nome ? { nome: p.nome } : {}), ...(p.oculta ? { oculta: true } : {}) }))),
  cargos: z.strictObject({ manager: nome.optional(), collaborator: nome.optional() }).optional(),
});
/** Clínicas e outros negócios por horário marcado: a agenda e os formulários falam em paciente. */
export const temPacientes = (p?: Painel | null) => !!p?.paginas.some((x) => x.id === 'pacientes');

export function menuDoCliente(menu: Item[], painel: Painel | null, pode: Record<string, unknown>): Item[] {
  const livre = menu.filter((m) => !m[3] || pode[m[3]]); if (!painel) return livre.filter((m) => !OPCIONAIS.includes(m[0]));
  const doPainel = paginasVisiveis(painel).flatMap((p) => { const m = livre.find((x) => x[0] === p.id); return m ? [[m[0], p.nome ?? m[1], m[2], m[3], m[4]] as Item] : []; });
  let n = 0; return [...doPainel.map((m): Item => (m[4] === 'barra' && ++n > NA_BARRA ? [m[0], m[1], m[2], m[3], 'perfil'] : m)), ...livre.filter((m) => FIXAS.includes(m[0]))];
}
/** "Oculta" foi escondida pelo próprio cliente: some do menu dele e continua no quadro do admin. */
export const paginasVisiveis = (p: Painel) => p.paginas.filter((x) => !x.oculta);
/** A página pedida pelo endereço. Página que não faz parte do quadro não existe; sem permissão, a tela explica. */
export function abrirPagina(menu: Item[], painel: Painel | null, pode: Record<string, unknown>, pedida?: string) {
  const vistas = menuDoCliente(menu, painel, pode); if (!pedida) { const item = vistas.find((m) => m[4] === 'barra') ?? vistas[0]; return item ? { item, negado: false } : null; }
  const item = vistas.find((m) => m[0] === pedida); if (item) return { item, negado: false };
  const fora = menuDoCliente(menu, painel, Object.fromEntries(menu.map((m) => [m[3], 'all']))).find((m) => m[0] === pedida); return fora ? { item: fora, negado: true } : null;
}
export function secoesDoQuadro(painel: Painel | null, pode: Record<string, unknown>) {
  const livre = QUADRO.filter((s) => !s[3] || pode[s[3]]); if (!painel) return livre.filter((s) => !OPCIONAIS.includes(s[0]));
  return [...painel.paginas.flatMap((p) => { const s = livre.find((x) => x[0] === (NO_QUADRO[p.id] ?? p.id)); return s ? [[s[0], p.nome ?? s[1], s[2], s[3]] as typeof s] : []; }), ...livre.filter((s) => FIXAS.includes(s[0]))];
}
/** O que fica guardado para quem nunca personalizou, ao abrir a janela de personalizar. */
export const PADRAO: Painel = { paginas: PAGINAS.filter((p) => !OPCIONAIS.includes(p[0])).map((p) => ({ id: p[0] })) };

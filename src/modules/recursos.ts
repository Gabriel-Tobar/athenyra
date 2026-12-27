// Definição única de cada recurso. O servidor gera daqui a validação e as consultas; a tela, os formulários e as listas.
import { z } from 'zod';
export type Opcoes = Record<string, string>;
export type Campo = { nome: string; rotulo: string; tipo: 'texto' | 'longo' | 'email' | 'telefone' | 'dinheiro' | 'numero' | 'data' | 'datahora' | 'hora' | 'opcao' | 'sim' | 'etiquetas' | 'rel' | 'pessoa' | 'json';
  obrigatorio?: boolean; opcoes?: Opcoes; rel?: string; cargos?: string[]; padrao?: string | number | boolean; min?: number; max?: number; soCriar?: boolean; soEditar?: boolean; soEquipe?: boolean };
export type Recurso = { tabela: string; modulo: string; um: string; campos: Campo[]; busca?: string[]; ordem?: string; extras?: string; colunas?: string[]; semEditar?: boolean; semExcluir?: boolean; semCriar?: boolean; fixos?: Record<string, string>; onde?: string };

const c = (nome: string, rotulo: string, tipo: Campo['tipo'] = 'texto', x: Partial<Campo> = {}): Campo => ({ nome, rotulo, tipo, ...x });
const ob = { obrigatorio: true };
export const PRIORIDADE = { low: 'Baixa', normal: 'Normal', high: 'Alta', urgent: 'Urgente' };
const contato = `(select name from contacts x where x.id=t.contact_id) contact_name`;
const pessoa = (col: string) => `(select full_name from profiles x where x.id=t.${col}) ${col}_name`;
const org = `(select name from organizations x where x.id=t.organization_id) organization_name`;
const nota = (tabela: string, modulo: string, pai: string, rel: string): Recurso => ({ tabela, modulo, um: 'Mensagem', campos: [c(pai, 'Registro', 'rel', { ...ob, rel, soCriar: true }), c('body', 'Texto', 'longo', ob)], ordem: 'created_at', extras: pessoa('created_by') });

export const RECURSOS = {
  contatos: { tabela: 'contacts', modulo: 'crm', um: 'Contato', busca: ['name', 'email', 'phone', 'company'], colunas: ['name', 'kind', 'phone', 'email', 'source', 'owner_id'], extras: pessoa('owner_id'), campos: [
    c('name', 'Nome', 'texto', ob), c('kind', 'Tipo', 'opcao', { opcoes: { lead: 'Lead', customer: 'Cliente' }, padrao: 'lead' }), c('phone', 'Telefone', 'telefone'), c('email', 'E-mail', 'email'), c('company', 'Empresa'), c('source', 'Origem'), c('owner_id', 'Responsável', 'pessoa'), c('tags', 'Etiquetas', 'etiquetas'), c('notes', 'Observações', 'longo')] },
  /** Paciente é um contato do tipo cliente, com uma ficha mais curta. Sem campo de observação: dado de saúde não entra aqui. */
  pacientes: { tabela: 'contacts', modulo: 'crm', um: 'Paciente', busca: ['name', 'phone', 'email'], ordem: 'name', colunas: ['name', 'phone', 'birth_date', 'last_visit_at'], fixos: { kind: 'customer' }, onde: `t.kind='customer'`,
    extras: `(select max(a.starts_at) from appointments a where a.contact_id=t.id and a.status='done') last_visit_at`, campos: [
    c('name', 'Nome', 'texto', ob), c('phone', 'Telefone', 'telefone', ob), c('birth_date', 'Data de nascimento', 'data'), c('email', 'E-mail', 'email'), c('no_messages', 'Não quer receber mensagens', 'sim', { padrao: false })] },
  oportunidades: { tabela: 'deals', modulo: 'crm', um: 'Oportunidade', busca: ['title'], colunas: ['title', 'contact_id', 'amount_cents', 'status', 'owner_id'], extras: `${contato}, ${pessoa('owner_id')}`, campos: [
    c('title', 'Título', 'texto', ob), c('contact_id', 'Contato', 'rel', { rel: 'contatos' }), c('amount_cents', 'Valor', 'dinheiro', { padrao: 0 }), c('pipeline_id', 'Funil', 'rel', { rel: 'funis', ...ob }), c('stage_id', 'Etapa', 'rel', { rel: 'etapas', ...ob }), c('owner_id', 'Responsável', 'pessoa'), c('expected_on', 'Previsão', 'data'),
    c('status', 'Situação', 'opcao', { opcoes: { open: 'Em aberto', won: 'Ganha', lost: 'Perdida' }, padrao: 'open' }), c('loss_reason_id', 'Motivo da perda', 'rel', { rel: 'motivos' })] },
  funis: { tabela: 'pipelines', modulo: 'crm', um: 'Funil', ordem: 'position, created_at', campos: [c('name', 'Nome', 'texto', ob), c('position', 'Posição', 'numero', { padrao: 0 })] },
  etapas: { tabela: 'pipeline_stages', modulo: 'crm', um: 'Etapa', ordem: 'position, created_at', campos: [c('name', 'Nome', 'texto', ob), c('pipeline_id', 'Funil', 'rel', { rel: 'funis', ...ob, soCriar: true }), c('position', 'Posição', 'numero', { padrao: 0 })] },
  motivos: { tabela: 'loss_reasons', modulo: 'crm', um: 'Motivo de perda', ordem: 'name', campos: [c('name', 'Nome', 'texto', ob)] },
  interacoes: { tabela: 'interactions', modulo: 'crm', um: 'Interação', ordem: 'created_at', extras: pessoa('created_by'), campos: [c('contact_id', 'Contato', 'rel', { rel: 'contatos', ...ob, soCriar: true }), c('kind', 'Tipo', 'opcao', { opcoes: { note: 'Anotação', call: 'Ligação', email: 'E-mail', meeting: 'Reunião', message: 'Mensagem' }, padrao: 'note' }), c('body', 'Texto', 'longo', ob)] },
  horarios: { tabela: 'appointments', modulo: 'agenda', um: 'Horário', busca: ['title'], ordem: 'starts_at', colunas: ['starts_at', 'title', 'organization_id', 'contact_id', 'assigned_to', 'status'], extras: `${org}, ${contato}, ${pessoa('assigned_to')}`, campos: [
    c('title', 'Título', 'texto', ob), c('contact_id', 'Contato', 'rel', { rel: 'contatos' }), c('assigned_to', 'Responsável', 'pessoa'), c('starts_at', 'Início', 'datahora', ob), c('ends_at', 'Fim', 'datahora', ob), c('status', 'Situação', 'opcao', { opcoes: { scheduled: 'Agendado', confirmed: 'Confirmado', done: 'Realizado', cancelled: 'Cancelado', no_show: 'Faltou' }, padrao: 'scheduled' }), c('notes', 'Observações', 'longo')] },
  /** O mesmo horário da agenda, com os nomes de quem atende paciente. */
  consultas: { tabela: 'appointments', modulo: 'agenda', um: 'Consulta', ordem: 'starts_at desc', colunas: ['starts_at', 'contact_id', 'assigned_to', 'status'], fixos: { title: 'Consulta' }, extras: `${contato}, ${pessoa('assigned_to')}`, campos: [
    c('contact_id', 'Paciente', 'rel', { rel: 'pacientes', ...ob }), c('assigned_to', 'Profissional', 'pessoa', { ...ob, cargos: ['collaborator', 'owner'] }), c('starts_at', 'Início', 'datahora', ob), c('ends_at', 'Fim', 'datahora', ob), c('status', 'Situação', 'opcao', { opcoes: { scheduled: 'Agendada', confirmed: 'Confirmada', done: 'Realizada', no_show: 'Faltou', cancelled: 'Cancelada' }, padrao: 'scheduled' })] },
  avisos: { tabela: 'reminders', modulo: 'agenda', um: 'Aviso', semCriar: true, semExcluir: true, ordem: 'kind', campos: [c('active', 'Ligado', 'sim'), c('amount', 'Prazo', 'numero', { min: 1, max: 60 }), c('template', 'Mensagem', 'longo', ob)] },
  bloqueios: { tabela: 'calendar_blocks', modulo: 'agenda', um: 'Bloqueio', ordem: 'starts_at desc', colunas: ['starts_at', 'ends_at', 'reason', 'user_id'], extras: pessoa('user_id'), campos: [c('reason', 'Motivo'), c('user_id', 'Pessoa (vazio = todos)', 'pessoa'), c('starts_at', 'Início', 'datahora', ob), c('ends_at', 'Fim', 'datahora', ob)] },
  funcionamento: { tabela: 'business_hours', modulo: 'agenda', um: 'Horário de funcionamento', ordem: 'weekday, opens', colunas: ['weekday', 'opens', 'closes'], campos: [c('weekday', 'Dia', 'opcao', { ...ob, opcoes: { 0: 'Domingo', 1: 'Segunda', 2: 'Terça', 3: 'Quarta', 4: 'Quinta', 5: 'Sexta', 6: 'Sábado' } }), c('opens', 'Abre', 'hora', ob), c('closes', 'Fecha', 'hora', ob)] },
  tarefas: { tabela: 'tasks', modulo: 'tasks', um: 'Tarefa', busca: ['title'], ordem: 'due_date nulls last, created_at desc', colunas: ['title', 'organization_id', 'status', 'priority', 'due_date', 'project_id', 'assigned_to'], extras: `${org}, (select name from projects x where x.id=t.project_id) project_name, ${pessoa('assigned_to')}`, campos: [
    c('title', 'Título', 'texto', ob), c('description', 'Descrição', 'longo'), c('assigned_to', 'Responsável', 'pessoa'), c('priority', 'Prioridade', 'opcao', { opcoes: PRIORIDADE, padrao: 'normal' }), c('status', 'Situação', 'opcao', { opcoes: { todo: 'A fazer', doing: 'Fazendo', done: 'Concluída' }, padrao: 'todo' }), c('due_date', 'Prazo', 'data'), c('project_id', 'Projeto', 'rel', { rel: 'projetos' }), c('parent_id', 'Subtarefa de', 'rel', { rel: 'tarefas' })] },
  projetos: { tabela: 'projects', modulo: 'tasks', um: 'Projeto', busca: ['name'], colunas: ['name', 'organization_id', 'status', 'created_at'], extras: org, campos: [c('name', 'Nome', 'texto', ob), c('description', 'Descrição', 'longo'), c('status', 'Situação', 'opcao', { opcoes: { active: 'Ativo', done: 'Concluído', archived: 'Arquivado' }, padrao: 'active' })] },
  comentarios: nota('task_comments', 'tasks', 'task_id', 'tarefas'),
  canais: { tabela: 'channels', modulo: 'conversations', um: 'Canal', colunas: ['name', 'kind', 'active'], campos: [c('name', 'Nome', 'texto', ob), c('kind', 'Tipo', 'opcao', { ...ob, opcoes: { site: 'Chat do site', whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger', email: 'E-mail' } }), c('active', 'Ativo', 'sim', { padrao: true })] },
  conversas: { tabela: 'conversations', modulo: 'conversations', um: 'Conversa', busca: ['subject'], ordem: 'last_message_at desc', colunas: ['subject', 'channel_id', 'contact_id', 'handled_by', 'status', 'assigned_to'], extras: `${contato}, ${pessoa('assigned_to')}, (select name from channels x where x.id=t.channel_id) channel_name`, campos: [
    c('subject', 'Assunto', 'texto', ob), c('channel_id', 'Canal', 'rel', { rel: 'canais', ...ob }), c('contact_id', 'Contato', 'rel', { rel: 'contatos' }), c('assigned_to', 'Responsável', 'pessoa'), c('handled_by', 'Atendida por', 'opcao', { opcoes: { human: 'Equipe', ai: 'IA' }, padrao: 'human' }), c('status', 'Situação', 'opcao', { opcoes: { open: 'Aberta', pending: 'Pendente', closed: 'Encerrada' }, padrao: 'open' }), c('tags', 'Etiquetas', 'etiquetas')] },
  mensagens: { ...nota('messages', 'conversations', 'conversation_id', 'conversas'), semEditar: true, semExcluir: true },
  notas: nota('conversation_notes', 'conversations', 'conversation_id', 'conversas'),
  chamados: { tabela: 'tickets', modulo: 'support', um: 'Chamado', busca: ['subject', 'protocol::text'], ordem: 'updated_at desc', colunas: ['protocol', 'subject', 'organization_id', 'category', 'priority', 'status', 'assigned_to'], extras: `${org}, ${pessoa('assigned_to')}`, campos: [
    c('subject', 'Assunto', 'texto', ob), c('category', 'Categoria', 'opcao', { opcoes: { question: 'Dúvida', problem: 'Problema', automation_change: 'Alteração em automação', billing: 'Cobrança' }, padrao: 'question' }), c('priority', 'Prioridade', 'opcao', { opcoes: PRIORIDADE, padrao: 'normal' }), c('status', 'Situação', 'opcao', { soEditar: true, opcoes: { open: 'Aberto', in_progress: 'Em andamento', waiting_client: 'Aguardando cliente', resolved: 'Resolvido', closed: 'Encerrado' } }), c('assigned_to', 'Responsável', 'pessoa', { soEditar: true, soEquipe: true })], semExcluir: true },
  respostas: { ...nota('ticket_messages', 'support', 'ticket_id', 'chamados'), extras: undefined, semEditar: true, semExcluir: true },
  notaschamado: nota('ticket_notes', 'support_notes', 'ticket_id', 'chamados'),
  documentos: { tabela: 'documents', modulo: 'documents', um: 'Documento', busca: ['name', 'category'], colunas: ['name', 'category', 'size_bytes', 'created_at'], semCriar: true, campos: [c('name', 'Nome', 'texto', ob), c('category', 'Categoria', 'texto', ob), c('internal', 'Só para a equipe Athenyra', 'sim', { soEquipe: true })] },
  /** Enviados pela equipe Athenyra; o cliente só vê e baixa. O arquivo entra e sai por /relatorios. */
  relatorios: { tabela: 'reports', modulo: 'reports', um: 'Relatório', busca: ['name'], ordem: 'starts_on desc, created_at desc', colunas: ['name', 'period', 'starts_on'], semCriar: true, campos: [c('name', 'Nome', 'texto', ob), c('period', 'Período', 'opcao', { soCriar: true, opcoes: { month: 'Mensal', week: 'Semanal' } })] },
  automacoes: { tabela: 'automations', modulo: 'automations', um: 'Automação', busca: ['name'], colunas: ['name', 'organization_id', 'type', 'status'], ordem: 'name', extras: `${org}, r.*`, campos: [
    c('name', 'Nome', 'texto', ob), c('description', 'Descrição', 'longo'), c('type', 'Tipo', 'opcao', { opcoes: { ai_chat: 'Chat com IA', follow_up: 'Follow-up', missed_call: 'Ligações perdidas', offers: 'Descontos e mensagens', google_reviews: 'Avaliações do Google', custom: 'Personalizada' }, padrao: 'custom' }), c('minutes_saved', 'Minutos economizados por execução', 'numero', { padrao: 0 })] },
  versoes: { tabela: 'automation_versions', modulo: 'automations_technical', um: 'Versão do fluxo', ordem: 'version desc', colunas: ['version', 'workflow_id', 'created_at'], semEditar: true, campos: [c('automation_id', 'Automação', 'rel', { rel: 'automacoes', ...ob, soCriar: true }), c('version', 'Versão', 'numero', { ...ob, min: 1 }), c('workflow_id', 'ID do fluxo no n8n'), c('definition', 'Fluxo exportado do n8n (JSON)', 'json', ob)] },
  integracoes: { tabela: 'integrations', modulo: 'integrations', um: 'Integração', busca: ['name'], colunas: ['name', 'kind', 'organization_id', 'status'], extras: org, campos: [c('name', 'Nome', 'texto', ob), c('kind', 'Tipo', 'opcao', { ...ob, opcoes: { n8n: 'n8n', whatsapp: 'WhatsApp', google: 'Google', meta: 'Meta', email: 'E-mail', other: 'Outra' } }), c('status', 'Situação', 'opcao', { opcoes: { disconnected: 'Desconectada', connected: 'Conectada', error: 'Com erro' }, padrao: 'disconnected' })] },
  agentes: { tabela: 'ai_agents', modulo: 'agents', um: 'Agente', busca: ['name'], colunas: ['name', 'organization_id', 'purpose', 'active'], extras: org, campos: [c('name', 'Nome', 'texto', ob), c('purpose', 'Objetivo'), c('instructions', 'Instruções', 'longo'), c('active', 'Ativo', 'sim', { padrao: false })] },
  fichas: { tabela: 'client_accounts', modulo: 'clients', um: 'Ficha do cliente', semCriar: true, semExcluir: true, extras: pessoa('manager_id'), campos: [c('contact_name', 'Contato principal'), c('segment', 'Segmento'), c('address', 'Endereço'), c('contracted_at', 'Contratado em', 'data'), c('manager_id', 'Responsável na Athenyra', 'pessoa')] },
  observacoes: { tabela: 'client_notes', modulo: 'notes', um: 'Observação interna', extras: pessoa('created_by'), colunas: ['body', 'created_by', 'created_at'], campos: [c('body', 'Texto', 'longo', ob)] },
  contratos: { tabela: 'contracts', modulo: 'clients', um: 'Contrato', colunas: ['title', 'starts_on', 'ends_on', 'status'], campos: [c('title', 'Título', 'texto', ob), c('starts_on', 'Início', 'data', ob), c('ends_on', 'Fim', 'data'), c('status', 'Situação', 'opcao', { opcoes: { draft: 'Rascunho', active: 'Vigente', ended: 'Encerrado' }, padrao: 'active' })] },
  assinaturas: { tabela: 'subscriptions', modulo: 'finance', um: 'Assinatura', busca: ['description'], colunas: ['organization_id', 'description', 'kind', 'amount_cents', 'billing_day', 'status'], extras: org, campos: [c('description', 'Descrição', 'texto', ob), c('kind', 'Tipo', 'opcao', { opcoes: { plan: 'Plano', addon: 'Serviço adicional' }, padrao: 'plan' }), c('amount_cents', 'Valor mensal', 'dinheiro', ob), c('billing_day', 'Dia do vencimento', 'numero', { padrao: 10, min: 1, max: 28 }), c('starts_on', 'Início', 'data'), c('status', 'Situação', 'opcao', { opcoes: { active: 'Ativa', paused: 'Pausada', cancelled: 'Cancelada' }, padrao: 'active' })] },
  cobrancas: { tabela: 'invoices', modulo: 'finance', um: 'Cobrança', busca: ['description'], ordem: 'due_date desc', colunas: ['organization_id', 'description', 'amount_cents', 'due_date', 'status'], extras: `${org}, (t.status='open' and t.due_date<current_date) overdue, (select coalesce(sum(amount_cents),0) from payments x where x.invoice_id=t.id) paid_cents`, semExcluir: true, campos: [c('description', 'Descrição', 'texto', ob), c('amount_cents', 'Valor', 'dinheiro', { ...ob, min: 1, soCriar: true }), c('due_date', 'Vencimento', 'data', ob), c('status', 'Situação', 'opcao', { soEditar: true, opcoes: { open: 'Em aberto', void: 'Anulada' } })] },
  pagamentos: { tabela: 'payments', modulo: 'finance', um: 'Pagamento', semEditar: true, semExcluir: true, colunas: ['paid_on', 'amount_cents', 'method'], campos: [c('invoice_id', 'Cobrança', 'rel', { rel: 'cobrancas', ...ob, soCriar: true }), c('amount_cents', 'Valor', 'dinheiro', { ...ob, min: 1 }), c('method', 'Forma', 'opcao', { opcoes: { pix: 'Pix', boleto: 'Boleto', card: 'Cartão', transfer: 'Transferência', cash: 'Dinheiro' }, padrao: 'pix' }), c('paid_on', 'Pago em', 'data')] },
  custos: { tabela: 'cost_entries', modulo: 'finance', um: 'Custo', busca: ['description'], ordem: 'incurred_on desc', colunas: ['organization_id', 'description', 'kind', 'amount_cents', 'incurred_on'], extras: org, campos: [c('description', 'Descrição', 'texto', ob), c('kind', 'Tipo', 'opcao', { ...ob, opcoes: { automation: 'Automação', ai: 'IA', other: 'Outro' } }), c('amount_cents', 'Valor', 'dinheiro', { ...ob, min: 1 }), c('incurred_on', 'Data', 'data')] },
  notificacoes: { tabela: 'notifications', modulo: 'pessoal', um: 'Notificação', semCriar: true, semEditar: true, semExcluir: true, colunas: ['title', 'created_at'], campos: [] },
  execucoes: { tabela: 'automation_runs', modulo: 'automations', um: 'Execução', ordem: 'started_at desc', semCriar: true, semEditar: true, semExcluir: true, colunas: ['started_at', 'success', 'result'], campos: [c('automation_id', 'Automação', 'rel', { rel: 'automacoes' })] },
  ocorrencias: { tabela: 'automation_errors', modulo: 'automations', um: 'Ocorrência', semCriar: true, semEditar: true, semExcluir: true, colunas: ['created_at', 'message', 'organization_id'], extras: `${org}, (select detail from automation_error_details x where x.error_id=t.id limit 1) detail, (select name from automations x where x.id=t.automation_id) automation_name`, campos: [c('automation_id', 'Automação', 'rel', { rel: 'automacoes' })] },
  auditoria: { tabela: 'audit_logs', modulo: 'audit', um: 'Registro', ordem: 'id desc', semCriar: true, semEditar: true, semExcluir: true, colunas: ['created_at', 'actor_id', 'action', 'entity', 'organization_id', 'changes'], extras: `${org}, ${pessoa('actor_id')}, (select email from profiles x where x.id=t.actor_id) actor_login`, busca: ['entity', 'action'], campos: [] },
} satisfies Record<string, Recurso>;
export type NomeRecurso = keyof typeof RECURSOS;
export const recurso = (n: string): Recurso | undefined => (Object.hasOwn(RECURSOS, n) ? (RECURSOS as Record<string, Recurso>)[n] : undefined);

const tamanho = (p: Campo) => (p.tipo === 'longo' ? 5000 : 160);
function regra(p: Campo): z.ZodType {
  const falta = `Preencha: ${p.rotulo}`;
  switch (p.tipo) {
    case 'email': return z.email('E-mail inválido').max(200).transform((v) => v.toLowerCase());
    case 'telefone': return z.string().trim().regex(/^[\d\s()+-]{8,20}$/, 'Telefone inválido');
    case 'dinheiro': return z.int('Valor inválido').min(p.min ?? 0, 'Valor muito baixo').max(1e12);
    case 'numero': return z.number('Número inválido').min(p.min ?? 0, `Mínimo: ${p.min ?? 0}`).max(p.max ?? 1e6, `Máximo: ${p.max ?? 1e6}`);
    case 'data': return z.iso.date('Data inválida');
    case 'datahora': return z.iso.datetime({ offset: true, error: 'Data ou hora inválida' });
    case 'hora': return z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$/, 'Hora inválida');
    case 'opcao': return z.coerce.string().refine((v) => Object.hasOwn(p.opcoes!, v), 'Opção inválida');
    case 'sim': return z.boolean();
    case 'etiquetas': return z.array(z.string().trim().min(1).max(40)).max(20, 'Máximo de 20 etiquetas');
    case 'rel': case 'pessoa': return z.guid('Escolha uma opção da lista');
    case 'json': return z.record(z.string(), z.unknown());
    default: return z.string(falta).trim().min(p.obrigatorio ? 1 : 0, falta).max(tamanho(p), `Máximo de ${tamanho(p)} caracteres`);
  }
}
const comPadraoNoBanco = ['starts_on', 'paid_on', 'incurred_on'];
/** Campos desconhecidos são recusados: organization_id, created_by e afins nunca vêm do navegador. */
export function validador(r: Recurso, modo: 'criar' | 'alterar') {
  const forma: Record<string, z.ZodType> = {};
  for (const p of r.campos) {
    if (modo === 'criar' ? p.soEditar : p.soCriar) continue;
    const vazio = !p.obrigatorio && p.padrao === undefined && !comPadraoNoBanco.includes(p.nome) && !['etiquetas', 'sim'].includes(p.tipo);
    let z1: z.ZodType = vazio ? z.preprocess((v) => (v === '' ? null : v), regra(p).nullable()) : regra(p);
    if (modo === 'alterar' || !p.obrigatorio) z1 = z1.optional();
    forma[p.nome] = z1;
  }
  return z.strictObject(forma);
}

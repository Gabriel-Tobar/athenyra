// Mensagens ao paciente. O sistema monta o texto; quem envia é uma pessoa, pelo WhatsApp dela.
export const AVISOS = {
  confirm: { nome: 'Confirmação', quando: 'Pede ao paciente para confirmar ou remarcar.', campo: 'Quantos dias antes' },
  reminder: { nome: 'Lembrete', quando: 'Avisa o horário pouco antes da consulta.', campo: 'Quantas horas antes' },
  missed: { nome: 'Falta', quando: 'Quando alguém falta, cria uma tarefa para a recepção remarcar.', campo: '' },
  return: { nome: 'Retorno', quando: 'Chama de volta quem não vem há algum tempo.', campo: 'Quantos meses depois' },
} as const;
export type Aviso = keyof typeof AVISOS;
/** Só dados de horário. Não existe variável de tratamento, de propósito: a mensagem passa por fora do sistema. */
export const VARIAVEIS = ['{nome}', '{clinica}', '{dia}', '{hora}'];

/** Número no formato do WhatsApp, ou nulo se estiver incompleto. Sem código do país, entende Brasil. */
export function whatsapp(telefone: string | null | undefined): string | null {
  let n = (telefone ?? '').replace(/\D/g, ''); if (!telefone?.trim().startsWith('+')) { n = n.replace(/^0+/, ''); if (n.length === 10 || n.length === 11) n = '55' + n; }
  if (n.startsWith('55')) return n.length === 12 || n.length === 13 ? n : null;
  return telefone?.trim().startsWith('+') && n.length >= 8 && n.length <= 15 ? n : null;
}
export function montar(modelo: string, d: { nome: string; clinica: string; inicio: string; fuso: string }) {
  const q = new Date(d.inicio); const dia = q.toLocaleDateString('pt-BR', { timeZone: d.fuso, weekday: 'long', day: '2-digit', month: '2-digit' }); const hora = q.toLocaleTimeString('pt-BR', { timeZone: d.fuso, hour: '2-digit', minute: '2-digit' });
  const v: Record<string, string> = { '{nome}': d.nome.trim().split(/\s+/)[0]!, '{clinica}': d.clinica, '{dia}': dia, '{hora}': hora };
  return modelo.replace(/\{\w+\}/g, (k) => v[k] ?? k);
}
export const linkWhatsapp = (telefone: string | null | undefined, texto: string) => { const n = whatsapp(telefone); return n && `https://wa.me/${n}?text=${encodeURIComponent(texto)}`; };

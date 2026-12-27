// Mapa de cada tipo de automação, em linguagem de cliente. O fluxo técnico do n8n fica em automation_versions e só a equipe vê.
export type No = { id: string; x: number; y: number; tipo: 'gatilho' | 'ia' | 'acao' | 'decisao'; icone: string; nome: string; texto: string };
export type Mapa = { nos: No[]; ligas: (readonly [de: string, para: string, rotulo?: string])[] };
export type Exemplo = { runs: number; runs_ok: number; customers: number; problems: number; erro?: { no: string; texto: string }; conversas: { nome: string; etapa: string; falas: (readonly ['contato' | 'ia', string])[] }[] };
const n = (id: string, x: number, y: number, tipo: No['tipo'], icone: string, nome: string, texto: string): No => ({ id, x, y, tipo, icone, nome, texto });

const MAPAS: Record<string, Mapa> = {
  ai_chat: { nos: [
    n('chega', 0, 1, 'gatilho', 'zap', 'Mensagem no WhatsApp', 'Começa quando alguém chama no número da empresa.'), n('cadastro', 1, 1, 'acao', 'pessoa', 'Entra no funil', 'Quem é novo vira Interessado no CRM, com nome e telefone.'), n('ia', 2, 1, 'ia', 'robo', 'IA conversa', 'Responde dúvidas sobre serviços, horários e endereço.'), n('decide', 3, 1, 'decisao', 'divide', 'O que a pessoa quer?', 'A IA identifica a intenção e escolhe o caminho.'),
    n('etapa', 4, 0, 'acao', 'funil', 'Move no funil', 'Muda a etapa do interessado conforme a conversa avança.'), n('avisa', 5, 0, 'acao', 'agenda', 'Pede o horário', 'Avisa a recepção para marcar a avaliação.'), n('equipe', 4, 2, 'acao', 'equipe', 'Passa para a equipe', 'Quando a IA não sabe ou a pessoa pede, alguém da equipe assume.')],
    ligas: [['chega', 'cadastro'], ['cadastro', 'ia'], ['ia', 'decide'], ['decide', 'etapa', 'Quer marcar'], ['etapa', 'avisa'], ['decide', 'equipe', 'Precisa de uma pessoa']] },
  follow_up: { nos: [
    n('relogio', 0, 1, 'gatilho', 'relogio', 'Todo dia de manhã', 'Confere o funil uma vez por dia.'), n('busca', 1, 1, 'acao', 'lupa', 'Procura quem parou', 'Separa quem ficou mais de dois dias sem responder.'), n('ia', 2, 1, 'ia', 'robo', 'IA escreve a mensagem', 'Retoma o assunto de onde a conversa parou.'), n('envia', 3, 1, 'acao', 'zap', 'Envia no WhatsApp', 'Manda a mensagem no horário comercial.'), n('decide', 4, 1, 'decisao', 'divide', 'Respondeu?', 'Espera a resposta por dois dias.'),
    n('volta', 5, 0, 'acao', 'funil', 'Volta para a conversa', 'O interessado segue no funil.'), n('fim', 5, 2, 'acao', 'sino', 'Avisa a equipe', 'Aparece em Follow-ups para alguém ligar.')],
    ligas: [['relogio', 'busca'], ['busca', 'ia'], ['ia', 'envia'], ['envia', 'decide'], ['decide', 'volta', 'Sim'], ['decide', 'fim', 'Não']] },
  missed_call: { nos: [
    n('liga', 0, 1, 'gatilho', 'fone', 'Ligação perdida', 'Começa quando ninguém atende o telefone.'), n('espera', 1, 1, 'acao', 'relogio', 'Espera 2 minutos', 'Dá tempo de a recepção retornar.'), n('decide', 2, 1, 'decisao', 'divide', 'Já retornaram?', 'Confere se a equipe ligou de volta.'), n('envia', 3, 1, 'acao', 'zap', 'Chama no WhatsApp', 'Pede desculpas e pergunta como ajudar.'), n('funil', 4, 1, 'acao', 'funil', 'Entra no funil', 'Vira Interessado, com a origem Ligação.'), n('fim', 3, 2, 'acao', 'certo', 'Encerra', 'Nada a fazer: a pessoa já foi atendida.')],
    ligas: [['liga', 'espera'], ['espera', 'decide'], ['decide', 'envia', 'Não'], ['decide', 'fim', 'Sim'], ['envia', 'funil']] },
  google_reviews: { nos: [
    n('consulta', 0, 1, 'gatilho', 'agenda', 'Atendimento realizado', 'Começa quando o horário é marcado como realizado.'), n('espera', 1, 1, 'acao', 'relogio', 'Espera 3 horas', 'Para não chegar na hora da saída.'), n('decide', 2, 1, 'decisao', 'divide', 'Aceita mensagens?', 'Quem pediu para não receber fica de fora.'), n('envia', 3, 1, 'acao', 'zap', 'Pede a avaliação', 'Envia o link do Google pelo WhatsApp.'), n('registra', 4, 1, 'acao', 'estrela', 'Guarda o resultado', 'Anota quem recebeu, para não repetir.')],
    ligas: [['consulta', 'espera'], ['espera', 'decide'], ['decide', 'envia', 'Sim'], ['envia', 'registra']] },
  offers: { nos: [
    n('lista', 0, 1, 'gatilho', 'lista', 'Campanha criada', 'Começa quando a equipe libera uma campanha.'), n('filtra', 1, 1, 'decisao', 'divide', 'Aceita mensagens?', 'Quem pediu para não receber fica de fora.'), n('envia', 2, 1, 'acao', 'zap', 'Envia no WhatsApp', 'Manda a mensagem no horário comercial.'), n('ia', 3, 1, 'ia', 'robo', 'IA conversa', 'Responde quem se interessar.')],
    ligas: [['lista', 'filtra'], ['filtra', 'envia', 'Sim'], ['envia', 'ia']] },
  custom: { nos: [n('inicio', 0, 1, 'gatilho', 'raio', 'Início', 'O que faz a automação começar.'), n('faz', 1, 1, 'acao', 'eng', 'Executa', 'As etapas configuradas pela equipe Athenyra.'), n('fim', 2, 1, 'acao', 'certo', 'Guarda o resultado', 'Registra se deu certo.')], ligas: [['inicio', 'faz'], ['faz', 'fim']] },
};
const EXEMPLOS: Record<string, Exemplo> = {
  ai_chat: { runs: 184, runs_ok: 181, customers: 62, problems: 0, conversas: [
    { nome: 'Exemplo A', etapa: 'Avaliação marcada', falas: [['contato', 'Oi, vocês fazem clareamento?'], ['ia', 'Oi! Fazemos, sim. Antes, a dentista faz uma avaliação para indicar o melhor tipo. Prefere manhã ou tarde?'], ['contato', 'De manhã'], ['ia', 'Combinado. A recepção já vai confirmar o melhor horário com você.']] },
    { nome: 'Exemplo B', etapa: 'Em conversa', falas: [['contato', 'Boa tarde, qual o endereço?'], ['ia', 'Boa tarde! Já te envio a localização. Posso ajudar a marcar uma avaliação?']] },
    { nome: 'Exemplo C', etapa: 'Interessado', falas: [['contato', 'Atende convênio?']] }] },
  follow_up: { runs: 48, runs_ok: 48, customers: 21, problems: 0, conversas: [{ nome: 'Exemplo D', etapa: 'Em conversa', falas: [['ia', 'Oi! Na semana passada você perguntou sobre aparelho. Quer que eu veja um horário para a avaliação?'], ['contato', 'Quero sim, obrigada por lembrar!']] }, { nome: 'Exemplo E', etapa: 'Orçamento enviado', falas: [['ia', 'Oi! Ficou alguma dúvida sobre o orçamento?']] }] },
  missed_call: { runs: 17, runs_ok: 17, customers: 15, problems: 0, conversas: [{ nome: 'Exemplo F', etapa: 'Interessado', falas: [['ia', 'Oi! Vimos que você ligou e não conseguimos atender. Como podemos ajudar?'], ['contato', 'Queria remarcar minha consulta']] }] },
  google_reviews: { runs: 33, runs_ok: 31, customers: 31, problems: 2, erro: { no: 'envia', texto: 'Duas mensagens não foram entregues: o telefone do cadastro está incompleto.' }, conversas: [{ nome: 'Exemplo G', etapa: 'Atendido', falas: [['ia', 'Oi! Como foi seu atendimento hoje? Se puder, conta para a gente no Google.'], ['contato', 'Foi ótimo, já avaliei!']] }] },
};
export const mapaDe = (tipo: string): Mapa => MAPAS[tipo] ?? MAPAS.custom!;
/** Só para automações marcadas como demonstração. Nada disto vai para o banco nem entra nos relatórios. */
export const exemplo = (tipo: string) => { const e: Exemplo = EXEMPLOS[tipo] ?? { runs: 12, runs_ok: 12, customers: 8, problems: 0, conversas: [] }; return { ...e, numeros: { runs: e.runs, runs_ok: e.runs_ok, customers: e.customers, problems: e.problems } }; };
export const TEXTOS_DO_MAPA = [...Object.values(MAPAS).flatMap((m) => [...m.nos.flatMap((x) => [x.nome, x.texto]), ...m.ligas.flatMap((l) => (l[2] ? [l[2]] : []))]), ...Object.values(EXEMPLOS).flatMap((e) => [...(e.erro ? [e.erro.texto] : []), ...e.conversas.flatMap((c) => [c.nome, c.etapa, ...c.falas.map((f) => f[1])])])];

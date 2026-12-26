export class Erro extends Error {
  constructor(public status: number, mensagem: string, public campos?: Record<string, string>) { super(mensagem); }
}
type ErroPg = { code?: string; routine?: string; message: string };
/** Traduz erros para algo que a pessoa entende, sem vazar detalhes internos. */
export function traduzir(e: unknown): Erro {
  if (e instanceof Erro) return e;
  const p = e as ErroPg;
  const nosso = p.routine === 'exec_stmt_raise'; // mensagem escrita por nós nas migrations
  switch (p.code) {
    case '42501': return new Erro(403, nosso ? p.message : 'Você não tem permissão para esta ação.');
    case 'P0002': return new Erro(404, nosso ? p.message : 'Registro não encontrado.');
    case '23505': return new Erro(409, nosso ? p.message : 'Já existe um registro com estes dados.');
    case '23P01': return new Erro(409, 'Esta pessoa já tem um compromisso neste horário.');
    case '23503': return new Erro(409, 'Este registro está ligado a outro que não existe ou ainda está em uso.');
    case '23514': case '23502': return new Erro(400, nosso ? p.message : 'Confira os dados informados.');
    case '22P02': case '22007': case '22008': case '22003': return new Erro(400, 'Há um valor em formato inválido.');
  }
  console.error('[erro interno]', p.code ?? '', e instanceof Error ? e.stack : 'desconhecido');
  return new Erro(500, 'Algo deu errado do nosso lado. Tente de novo em instantes.');
}

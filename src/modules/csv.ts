export function lerCsv(texto: string): Record<string, string>[] {
  const linhas: string[][] = []; let campo = '', linha: string[] = [], aspas = false;
  const t = texto.replace(/^\uFEFF/, ''); const sep = (t.split('\n')[0]!.match(/;/g)?.length ?? 0) > (t.split('\n')[0]!.match(/,/g)?.length ?? 0) ? ';' : ',';
  for (let i = 0; i <= t.length; i++) {
    const x = t[i];
    if (aspas && x !== undefined) { if (x === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (x === '"') aspas = false; else campo += x; }
    else if (x === '"') aspas = true;
    else if (x === sep || x === '\n' || x === undefined) { linha.push(campo.trim()); campo = ''; if (x !== sep) { if (linha.some(Boolean)) linhas.push(linha); linha = []; } }
    else if (x !== '\r') campo += x;
  }
  const [cab = [], ...resto] = linhas; const nomes = cab.map((c) => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  return resto.map((l) => Object.fromEntries(nomes.map((n, i) => [n, l[i] ?? ''])));
}
/** Aspas em tudo e bloqueio de fórmula, para a planilha não executar conteúdo vindo de terceiros. */
export function escreverCsv(cab: string[], linhas: unknown[][]) {
  const f = (v: unknown) => { let s = v == null ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
  return '\uFEFF' + [cab, ...linhas].map((l) => l.map(f).join(';')).join('\r\n');
}

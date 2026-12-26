/** Valida CPF e CNPJ (inclusive o CNPJ alfanumérico). Devolve sem pontuação ou null. */
export function documento(tipo: 'company' | 'person', valor: string): string | null {
  const v = valor.toUpperCase().replace(/[.\-/\s]/g, '');
  if (!(tipo === 'person' ? /^\d{11}$/ : /^[A-Z0-9]{12}\d{2}$/).test(v) || new Set(v).size === 1) return null;
  const n = [...v].map((x) => x.charCodeAt(0) - 48); const corpo = v.length - 2;
  for (const tam of [corpo, corpo + 1]) {
    let soma = 0;
    for (let i = 0; i < tam; i++) soma += n[i]! * (tipo === 'person' ? tam + 1 - i : ((tam - 1 - i) % 8) + 2);
    const resto = soma % 11; if (n[tam] !== (resto < 2 ? 0 : 11 - resto)) return null;
  }
  return v;
}

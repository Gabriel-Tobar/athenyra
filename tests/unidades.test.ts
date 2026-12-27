import { createHmac } from 'node:crypto';
import { linkWhatsapp, montar, whatsapp } from '@/modules/avisos';
import { abrirPagina, ESQUEMA, menuDoCliente, PAGINAS, secoesDoQuadro } from '@/modules/quadros';
import { describe, expect, it } from 'vitest';
import { assinaturaValida, cifrar, decifrar } from '@/lib/cripto';
import { escreverCsv, lerCsv } from '@/modules/csv';
import { documento } from '@/modules/documento';
import { mapaDe, TEXTOS_DO_MAPA } from '@/modules/fluxos';
import { dicionario } from '@/modules/idiomas';
import { ler, mostrar } from '@/componentes/data';
import { ADMIN, QUADRO, WORKSPACE } from '@/modules/menus';
import { RECURSOS, validador, type Recurso } from '@/modules/recursos';
Object.assign(process.env, { APP_URL: 'http://x.com', SUPABASE_URL: 'http://x.com', SUPABASE_PUBLISHABLE_KEY: 'x', DATABASE_URL: 'postgres://x', CHAVE_CRIPTOGRAFIA: Buffer.alloc(32, 1).toString('base64') });
describe('regras puras', () => {
  it('CPF e CNPJ', () => {
    expect(documento('person', '529.982.247-25')).toBe('52998224725'); expect(documento('person', '529.982.247-26')).toBeNull(); expect(documento('person', '111.111.111-11')).toBeNull();
    expect(documento('company', '11.222.333/0001-81')).toBe('11222333000181'); expect(documento('company', '12.ABC.345/01DE-35')).toBe('12ABC34501DE35'); expect(documento('company', '11.222.333/0001-82')).toBeNull();
  });
  it('CSV: aspas, separador e fórmula', () => {
    expect(lerCsv('Nome;E-mail\r\n"Ana; ""A""";a@b.c\n')).toEqual([{ nome: 'Ana; "A"', 'e-mail': 'a@b.c' }]); expect(escreverCsv(['a'], [['=1+1']])).toContain(`"'=1+1"`);
  });
  it('segredo cifrado não abre em outro contexto nem alterado', () => {
    const c = cifrar('token', 'a'); expect(c).not.toContain('token'); expect(decifrar(c, 'a')).toBe('token'); expect(() => decifrar(c, 'b')).toThrow();
  });
  it('assinatura do webhook', () => {
    const m = String(Math.floor(Date.now() / 1000)); const a = (t: string) => createHmac('sha256', 's').update(`${t}.{}`).digest('hex');
    expect(assinaturaValida('s', m, '{}', a(m))).toBe(true); expect(assinaturaValida('s', m, '{ }', a(m))).toBe(false); const v = String(Number(m) - 400); expect(assinaturaValida('s', v, '{}', a(v))).toBe(false);
  });
  it('tradução: todo texto dos formulários existe em inglês e espanhol', () => {
    const en = dicionario('en')!, es = dicionario('es')!; expect(dicionario('pt')).toBeNull(); const vars = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
    for (const k of Object.keys(en)) for (const d of [en, es]) { expect(d[k], k).toBeTruthy(); expect(vars(d[k]!), k).toBe(vars(k)); }
    for (const r of Object.values(RECURSOS) as Recurso[]) for (const x of [r.um, ...r.campos.flatMap((c) => [c.rotulo, ...Object.values(c.opcoes ?? {})])]) if (x !== 'n8n') expect(en[x], x).toBeTruthy(); for (const [, n] of [...WORKSPACE, ...ADMIN, ...QUADRO]) expect(en[n], n).toBeTruthy();
  });
  it('data digitada: só vale completa e existente, e volta igual', () => {
    expect(ler('data', '31/01/2026')).toBe('2026-01-31'); expect(['31/02/2026', '1/1', '', '29/02/2025'].map((x) => ler('data', x))).toEqual([null, null, null, null]); expect(ler('datahora', '05/03/2026 14:30')).toBe('2026-03-05T14:30'); expect(ler('datahora', '05/03/2026 25:00')).toBeNull(); expect(ler('hora', '08:05')).toBe('08:05'); expect(mostrar('datahora', '2026-03-05T14:30')).toBe('05/03/2026 14:30');
  });
  it('mapa das automações: ligações existem e textos têm tradução', () => {
    for (const tipo of ['ai_chat', 'follow_up', 'missed_call', 'google_reviews', 'offers', 'custom']) { const m = mapaDe(tipo); for (const [a, c] of m.ligas) for (const x of [a, c]) expect(m.nos.some((n) => n.id === x), x).toBe(true); } for (const x of TEXTOS_DO_MAPA) expect(dicionario('en')![x], x).toBeTruthy();
  });
  it('nenhum recurso aceita campos de controle vindos do navegador', () => {
    for (const r of Object.values(RECURSOS)) for (const k of ['organization_id', 'created_by', 'id', 'storage_path']) expect(validador(r, 'alterar').safeParse({ [k]: 'x' }).success).toBe(false);
  });
});

describe('avisos e quadros', () => {
  it('telefone vira número do WhatsApp só quando está completo', () => {
    expect(['(11) 95555-0000', '011 95555-0000', '+55 11 95555-0000', '5511955550000', '(11) 3555-0000', '+1 415 555 0100'].map(whatsapp)).toEqual(['5511955550000', '5511955550000', '5511955550000', '5511955550000', '551135550000', '14155550100']); expect(['', null, '95555-0000', '55 1234', 'abc'].map((x) => whatsapp(x))).toEqual([null, null, null, null, null]);
  });
  it('mensagem usa o primeiro nome e o fuso da clínica, e vai codificada', () => {
    const d = { nome: 'Ana Souza', clinica: 'Raqui & Cia', inicio: '2027-03-10T17:30:00Z', fuso: 'America/Sao_Paulo' }; expect(montar('{nome}, {clinica}: {dia} às {hora} {x}', d)).toBe('Ana, Raqui & Cia: quarta-feira, 10/03 às 14:30 {x}');
    expect(linkWhatsapp('(11) 95555-0000', 'a & b?')).toBe('https://wa.me/5511955550000?text=a%20%26%20b%3F');
  });
  it('quadro: ordem, nomes, permissão e limite da barra', () => {
    const tudo = Object.fromEntries(WORKSPACE.map((m) => [m[3], 'all'])); const p = { paginas: [{ id: 'pacientes', nome: 'Clientes' }, { id: 'agenda' }] }; const ids = (x: readonly (readonly unknown[])[]) => x.map((m) => m[0]);
    expect(ids(menuDoCliente(WORKSPACE, null, tudo))).not.toContain('hoje'); expect(ids(menuDoCliente(WORKSPACE, p, tudo))).toEqual(['pacientes', 'agenda', 'perfil', 'configuracoes', 'notificacoes']); expect(menuDoCliente(WORKSPACE, p, tudo)[0]![1]).toBe('Clientes'); expect(ids(menuDoCliente(WORKSPACE, p, { 'agenda.view': 'own' }))).toEqual(['agenda', 'perfil', 'configuracoes', 'notificacoes']);
    const oc = { paginas: [{ id: 'agenda', oculta: true }, { id: 'tarefas' }] }; expect(ids(menuDoCliente(WORKSPACE, oc, tudo))).not.toContain('agenda'); expect(ids(secoesDoQuadro(oc, { 'agenda.view': 'all', 'tasks.view': 'all' }))).toContain('agenda');
    expect(abrirPagina(WORKSPACE, p, tudo, 'crm')).toBeNull(); expect(abrirPagina(WORKSPACE, p, { 'agenda.view': 'own' }, 'pacientes')?.negado).toBe(true); expect(abrirPagina(WORKSPACE, p, tudo)?.item[0]).toBe('pacientes');
    const cheio = { paginas: PAGINAS.map((x) => ({ id: x[0] })) }; expect(menuDoCliente(WORKSPACE, cheio, tudo).filter((m) => m[4] === 'barra').length).toBe(8); expect(ESQUEMA.safeParse({ paginas: [{ id: 'agenda' }, { id: 'agenda' }] }).success).toBe(false); expect(ids(secoesDoQuadro(p, Object.fromEntries(QUADRO.map((s) => [s[3], 'all']))))).toEqual(['pacientes', 'agenda', 'financeiro', 'cadastro']);
  });
});

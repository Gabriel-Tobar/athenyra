import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assinaturaValida, cifrar, decifrar } from '@/lib/cripto';
import { escreverCsv, lerCsv } from '@/modules/csv';
import { documento } from '@/modules/documento';
import { dicionario } from '@/modules/idiomas';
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
  it('nenhum recurso aceita campos de controle vindos do navegador', () => {
    for (const r of Object.values(RECURSOS)) for (const k of ['organization_id', 'created_by', 'id', 'storage_path']) expect(validador(r, 'alterar').safeParse({ [k]: 'x' }).success).toBe(false);
  });
});

// Sobe banco, login simulado e o servidor Next de verdade; conversa só por HTTP, como um navegador.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTAS, SENHA, semear } from '../scripts/local/demonstracao';
import { subirSimulador, totp } from '../scripts/local/supabase-simulado';
import { bancoDeTeste, type Banco } from './apoio';
import { subirGoogle } from './google-simulado';
const porta = () => new Promise<number>((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
let google: Awaited<ReturnType<typeof subirGoogle>>; let b: Banco, sim: Awaited<ReturnType<typeof subirSimulador>>, srv: ChildProcess, URL_: string, h: string, t: string, link = ''; let saida = '';
const segredo = 'segredo-de-teste-com-mais-de-32-caracteres';
class Navegador {
  pote = new Map<string, string>();
  async pedir(metodo: string, caminho: string, corpo?: unknown, origem = URL_) {
    const form = corpo instanceof FormData;
    const r = await fetch(URL_ + caminho, { method: metodo, redirect: 'manual', headers: { cookie: [...this.pote].map(([k, v]) => `${k}=${v}`).join('; '), ...(metodo !== 'GET' ? { origin: origem } : {}), ...(corpo && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? corpo : corpo ? JSON.stringify(corpo) : undefined });
    for (const c of r.headers.getSetCookie()) { const [par] = c.split(';'); const i = par!.indexOf('='); const v = par!.slice(i + 1); if (v && !/max-age=0/i.test(c)) this.pote.set(par!.slice(0, i), v); else this.pote.delete(par!.slice(0, i)); }
    const texto = await r.text(); let d: any = texto; try { d = JSON.parse(texto); } catch { /* não é JSON */ } return { s: r.status, d, r };
  }
  entrar = (email: string, senha = SENHA) => this.pedir('POST', '/api/auth/entrar', { email, senha });
}
/** Com a tela de carregamento na frente, o Next manda o redirecionamento e o 404 dentro da resposta. */
const vai = (r: { d: any; r: Response }) => r.r.headers.get('location') ?? /NEXT_REDIRECT;\w+;([^;]+);/.exec(String(r.d))?.[1];
const naoExiste = (r: { s: number; d: any }) => r.s === 404 || String(r.d).includes('NEXT_HTTP_ERROR_FALLBACK;404');
const marina = new Navegador(), tiago = new Navegador(), dono = new Navegador(), admin = new Navegador();
beforeAll(async () => {
  if (!existsSync('.next/BUILD_ID')) throw new Error('Rode "npm run build" antes dos testes de API.');
  b = await bancoDeTeste(); await semear(b.admin); [h, t] = (await b.sql(`select id from organizations where kind<>'internal' order by name`)).map((x) => x.id) as [string, string];
  const [p1, p2] = [await porta(), await porta()]; URL_ = `http://localhost:${p2}`;
  sim = await subirSimulador(b.admin, p1, mkdtempSync(join(tmpdir(), 'athenyra-arq-')), (l) => { link = l; });
  google = await subirGoogle();
  srv = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(p2), '-H', 'localhost'], { env: { ...process.env, NODE_ENV: 'production', APP_URL: URL_, SUPABASE_URL: `http://127.0.0.1:${p1}`, SUPABASE_PUBLISHABLE_KEY: 'x', DATABASE_URL: b.urlApp, CHAVE_CRIPTOGRAFIA: Buffer.alloc(32, 7).toString('base64'), N8N_WEBHOOK_SECRET: segredo, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'segredo', GOOGLE_SIMULADO: google.url, NODE_OPTIONS: `--import ${pathToFileURL('tests/google-desvio.mjs')}` } });
  srv.stdout!.on('data', (x) => { saida += x; }); srv.stderr!.on('data', (x) => { saida += x; });
  for (let i = 0; i < 100; i++) { if (await fetch(URL_ + '/api/saude').then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error('Servidor não subiu: ' + saida);
}, 90_000);
afterAll(async () => { if (srv?.pid) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(srv.pid), '/t', '/f']); else srv.kill(); } await sim?.parar(); await google?.parar(); await b?.fim(); if (saida.includes('[erro interno]')) console.log(saida); });

describe('acesso', () => {
  it('recusa senha errada, origem estranha e quem não entrou', async () => {
    expect((await marina.entrar(CONTAS.proprietaria, 'errada')).s).toBe(401);
    expect((await marina.pedir('POST', '/api/auth/entrar', { email: CONTAS.proprietaria, senha: SENHA }, 'https://mal.com')).s).toBe(403);
    expect((await marina.pedir('GET', `/api/orgs/${h}/r/contatos`)).s).toBe(401);
  });
  it('entra, e o cookie de sessão não é lido por script', async () => {
    const r = await marina.entrar(CONTAS.proprietaria); expect(r.s).toBe(200); expect(r.r.headers.getSetCookie().join()).toMatch(/HttpOnly/i);
    expect((await tiago.entrar(CONTAS.colaborador)).s).toBe(200); expect((await dono.entrar(CONTAS.outra)).s).toBe(200);
  });
  it('equipe interna só acessa depois do 2FA', async () => {
    await admin.entrar(CONTAS.admin); expect((await admin.pedir('GET', '/api/orgs/todas/r/chamados')).s).toBe(401);
    const i = await admin.pedir('POST', '/api/auth/2fa-iniciar', {}); expect(i.d.qr).toMatch(/^data:image/);
    expect((await admin.pedir('POST', '/api/auth/2fa-confirmar', { fator: i.d.fator, codigo: totp(i.d.chave) === '000000' ? '111111' : '000000' })).s).toBe(400);
    expect((await admin.pedir('POST', '/api/auth/2fa-confirmar', { fator: i.d.fator, codigo: totp(i.d.chave) })).s).toBe(200);
    expect((await admin.pedir('GET', '/api/orgs/todas/r/chamados')).d.total).toBe(2);
  });
  it('recupera a senha pelo link e não aceita redirecionamento externo', async () => {
    const n = new Navegador(); expect((await n.pedir('POST', '/api/auth/recuperar', { email: CONTAS.outra })).s).toBe(200); expect((await n.pedir('POST', '/api/auth/recuperar', { email: 'nao@existe.com' })).s).toBe(200);
    const u = new URL(link); expect((await n.pedir('GET', u.pathname + u.search)).r.headers.get('location')).toBe(`${URL_}/redefinir`);
    expect((await n.pedir('POST', '/api/auth/nova-senha', { senha: 'outra-senha-boa' })).s).toBe(200); expect((await dono.pedir('GET', `/api/orgs/${t}/r/contatos`)).s).toBe(401); expect((await dono.entrar(CONTAS.outra, 'outra-senha-boa')).s).toBe(200);
    expect((await n.pedir('GET', '/auth/confirmar?token_hash=x&proximo=//mal.com')).r.headers.get('location')).toBe(`${URL_}/entrar?aviso=link`);
  });
  it('trocar a senha logado exige a atual', async () => { expect((await marina.pedir('POST', '/api/auth/nova-senha', { senha: 'nova-senha-boa', atual: 'x' })).d.campos.atual).toBeTruthy(); });
});
describe('dados', () => {
  it('uma empresa não alcança a outra pela API', async () => {
    const id = (await marina.pedir('GET', `/api/orgs/${h}/r/contatos`)).d.itens[0].id;
    expect((await dono.pedir('GET', `/api/orgs/${h}/r/contatos`)).d.total).toBe(0);
    for (const o of [h, t]) { expect((await dono.pedir('GET', `/api/orgs/${o}/r/contatos/${id}`)).s).toBe(404); expect((await dono.pedir('PATCH', `/api/orgs/${o}/r/contatos/${id}`, { name: 'x' })).s).toBe(404); expect((await dono.pedir('DELETE', `/api/orgs/${o}/r/contatos/${id}`)).s).toBe(403); }
    expect((await dono.pedir('POST', `/api/orgs/${h}/r/contatos`, { name: 'x' })).s).toBe(403); expect((await dono.pedir('GET', '/api/orgs/todas/r/contatos')).s).toBe(404);
    expect((await dono.pedir('GET', `/api/orgs/${h}/exportar/contatos`)).s).toBe(403); expect(Object.values((await dono.pedir('GET', `/api/orgs/${h}/indicadores?tipo=dashboard`)).d.numeros).every((v) => v === 0)).toBe(true);
  });
  it('cria, busca, altera e exclui com validação', async () => {
    const rec = `/api/orgs/${h}/r/contatos`; const ruim = await marina.pedir('POST', rec, { name: '', email: 'x', organization_id: t }); expect(ruim.s).toBe(400); expect(Object.keys(ruim.d.campos).sort()).toContain('email');
    const c = await marina.pedir('POST', rec, { name: 'Zulmira 100%', email: 'Z@X.com', tags: ['vip'] }); expect(c.s).toBe(200);
    expect((await marina.pedir('GET', `${rec}?q=100%25`)).d.total).toBe(1); expect((await marina.pedir('PATCH', `${rec}/${c.d.id}`, { phone: '(11) 5555-0000' })).s).toBe(200);
    expect((await marina.pedir('GET', `${rec}/${c.d.id}`)).d).toMatchObject({ email: 'z@x.com', phone: '(11) 5555-0000' }); expect((await marina.pedir('DELETE', `${rec}/${c.d.id}`)).s).toBe(200); expect((await marina.pedir('GET', `${rec}/${c.d.id}`)).s).toBe(404);
  });
  it('todas as listas e consultas respondem, para cliente e equipe', async () => {
    const { RECURSOS } = await import('@/modules/recursos');
    for (const n of Object.keys(RECURSOS)) for (const [quem, o] of [[marina, h], [admin, h], [admin, 'todas']] as const) { const r = await quem.pedir('GET', `/api/orgs/${o}/r/${n}?q=a`); expect(r.s, `${n} ${o} ${JSON.stringify(r.d)}`).toBe(200); }
    for (const x of ['dashboard', 'relatorio&de=2020-01-01&ate=2030-01-01', 'pessoas', 'equipe', 'empresa', 'perfil', 'meus-dados', 'clientes']) { const r = await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=${x}`); expect(r.s, x + JSON.stringify(r.d)).toBe(200); if (x === 'clientes') expect(r.d).toEqual([]); }
    for (const x of ['dashboard', 'relatorio&de=2020-01-01&ate=2030-01-01', 'pessoas', 'funcionarios', 'clientes']) { const r = await admin.pedir('GET', `/api/orgs/todas/indicadores?tipo=${x}`); expect(r.s, x + JSON.stringify(r.d)).toBe(200); }
    for (const x of ['funcionarios']) expect((await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=${x}`)).s).toBe(403);
  });
  it('relatório: toda linha tem todas as colunas', async () => {
    for (const [quem, o] of [[marina, h], [admin, 'todas']] as const) for (const bl of (await quem.pedir('GET', `/api/orgs/${o}/indicadores?tipo=relatorio&de=2020-01-01&ate=2030-01-01`)).d) for (const l of bl.linhas) expect(l.length, bl.titulo).toBe(bl.colunas.length);
  });
  it('agenda respeita conflito, funcionamento e bloqueio', async () => {
    const rec = `/api/orgs/${h}/r/horarios`; const p = (await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=pessoas`)).d[0].id; const novo = (i: string, f: string) => marina.pedir('POST', rec, { title: 'Teste', assigned_to: p, starts_at: i, ends_at: f });
    expect((await novo('2030-01-08T10:00:00-03:00', '2030-01-08T11:00:00-03:00')).s).toBe(200); expect((await novo('2030-01-08T10:30:00-03:00', '2030-01-08T11:30:00-03:00')).s).toBe(409);
    expect((await novo('2030-01-08T22:00:00-03:00', '2030-01-08T23:00:00-03:00')).d.erro).toMatch(/fora do funcionamento/);
    await marina.pedir('POST', `/api/orgs/${h}/r/bloqueios`, { reason: 'Feriado', starts_at: '2030-01-09T00:00:00-03:00', ends_at: '2030-01-10T00:00:00-03:00' }); expect((await novo('2030-01-09T10:00:00-03:00', '2030-01-09T11:00:00-03:00')).d.erro).toMatch(/bloqueado/);
  });
  it('CRM: perda exige motivo, importação, distribuição e exportação', async () => {
    const d = (await marina.pedir('GET', `/api/orgs/${h}/r/oportunidades?status=open`)).d.itens[0]; const rec = `/api/orgs/${h}/r/oportunidades/${d.id}`; expect((await marina.pedir('PATCH', rec, { status: 'lost' })).d.campos.loss_reason_id).toBeTruthy();
    const m = (await marina.pedir('GET', `/api/orgs/${h}/r/motivos`)).d.itens[0].id; expect((await marina.pedir('PATCH', rec, { status: 'lost', loss_reason_id: m })).s).toBe(200);
    expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/importar-contatos`, { csv: 'nome;email\nAna;ana@x.com\n;sem@nome.com' })).d).toEqual({ importados: 1, ignorados: 1 }); expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/distribuir`, {})).d.distribuidos).toBeGreaterThan(0);
    expect((await marina.pedir('GET', `/api/orgs/${h}/exportar/contatos`)).d).toContain('"Ana"'); expect((await tiago.pedir('GET', `/api/orgs/${h}/exportar/contatos`)).s).toBe(403);
  });
  it('documentos: envia, baixa e exclui', async () => {
    const f = new FormData(); f.set('arquivo', new File(['conteúdo'], 'contrato.txt')); const r = await marina.pedir('POST', `/api/orgs/${h}/arquivos`, f); expect(r.s, JSON.stringify(r.d)).toBe(200);
    expect((await marina.pedir('GET', `/api/orgs/${h}/arquivos/${r.d.id}`)).d).toBe('conteúdo'); expect((await dono.pedir('GET', `/api/orgs/${h}/arquivos/${r.d.id}`)).s).toBe(404); expect((await marina.pedir('DELETE', `/api/orgs/${h}/arquivos/${r.d.id}`)).s).toBe(200);
    const x = new FormData(); x.set('arquivo', new File(['x'], 'virus.exe')); expect((await marina.pedir('POST', `/api/orgs/${h}/arquivos`, x)).s).toBe(400);
  });
  it('relatórios: a equipe envia, o cliente filtra e baixa', async () => {
    const f = (d: object, corpo = '%PDF-1.4 teste', arq = 'r.pdf') => { const x = new FormData(); x.set('arquivo', new File([corpo], arq)); for (const [k, v] of Object.entries(d)) x.set(k, v); return x; }; const url = `/api/orgs/${h}/relatorios`; const mes = { nome: 'Resultado de março', periodo: 'month', inicio: '2026-03-01' };
    expect((await marina.pedir('POST', url, f(mes))).s).toBe(403); const r = await admin.pedir('POST', url, f(mes)); expect(r.s, JSON.stringify(r.d)).toBe(200); expect((await admin.pedir('POST', url, f({ nome: 'Semana', periodo: 'week', inicio: '2026-03-30' }))).s).toBe(200);
    expect((await admin.pedir('POST', url, f({ ...mes, inicio: '2026-03-02' }))).d.campos.inicio).toBeTruthy(); expect((await admin.pedir('POST', url, f({ ...mes, nome: ' ' }))).d.campos.nome).toBeTruthy(); expect((await admin.pedir('POST', url, f(mes, 'MZ programa'))).s).toBe(400);
    const nomes = async (x: string) => (await marina.pedir('GET', `/api/orgs/${h}/r/relatorios?${x}`)).d.itens.map((i: any) => i.name); expect(await nomes('')).toEqual(['Semana', 'Resultado de março']); expect(await nomes('mes=2026-03')).toEqual(['Semana', 'Resultado de março']); expect(await nomes('mes=2026-04')).toEqual(['Semana']); expect(await nomes('semana=2026-03-30')).toEqual(['Semana']); expect(await nomes('q=mar%C3%A7o')).toEqual(['Resultado de março']); expect(await nomes("mes=x'")).toHaveLength(2);
    expect((await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=periodos`)).d.length).toBe(2); const b1 = await marina.pedir('GET', `${url}/${r.d.id}`); expect(b1.d).toBe('%PDF-1.4 teste'); expect(b1.r.headers.get('content-disposition')).toMatch(/attachment.*\.pdf$/);
    expect((await dono.pedir('GET', `${url}/${r.d.id}`)).s).toBe(404); expect((await tiago.pedir('GET', `${url}/${r.d.id}`)).s).toBe(404); expect((await marina.pedir('DELETE', `${url}/${r.d.id}`)).s).toBe(403); expect((await marina.pedir('GET', `${url}/${r.d.id}`)).s).toBe(200); expect((await admin.pedir('DELETE', `${url}/${r.d.id}`)).s).toBe(200); expect(await nomes('')).toEqual(['Semana']);
  });
  it('o admin recebe o alerta do que o cliente criou, com o login', async () => {
    await marina.pedir('POST', `/api/orgs/${h}/r/contatos`, { name: 'Fulana Sigilosa' }); const x = (await admin.pedir('GET', '/api/orgs/todas/r/notificacoes?limite=1')).d.itens[0]; expect(x.title).toBe(`Novo contato: Clínica Horizonte, ${CONTAS.proprietaria}`); expect(x.link).toBe(`clientes/${h}/crm`);
  });
  it('novo cliente recebe convite, cria a conta e entra na própria empresa', async () => {
    const dados = { tipo: 'person', nome: 'Helena Prado', documento: '529.982.247-25', email: 'helena@x.local' }; expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/novo-cliente`, dados)).s).toBe(403);
    const r = await admin.pedir('POST', `/api/orgs/${h}/acoes/novo-cliente`, dados); expect(r.s, JSON.stringify(r.d)).toBe(200); const token = r.d.link.split('/').pop(); const n = new Navegador();
    expect((await n.pedir('POST', '/api/auth/cadastro', { token, nome: 'Helena Prado', senha: 'uma-senha-boa', aceite: true })).s).toBe(200); expect((await n.pedir('POST', '/api/auth/aceitar-convite', { token })).s).toBe(200);
    expect((await n.pedir('POST', `/api/orgs/${r.d.id}/r/tarefas`, { title: 'Primeira' })).s).toBe(200); expect((await n.pedir('GET', `/api/orgs/${h}/r/tarefas`)).d.total).toBe(0);
    await admin.pedir('POST', `/api/orgs/${r.d.id}/acoes/situacao-cliente`, { situacao: 'suspended' }); expect((await n.pedir('GET', `/api/orgs/${r.d.id}/r/tarefas`)).d.total).toBe(0);
  });
  it('cria conta pela tela de login, espera a liberação e depois entra', async () => {
    const n = new Navegador(); const d = { nome: 'Lara Pinto', telefone: '(11) 5555-1234', email: 'lara@x.local', senha: 'uma-senha-boa', confirmar: 'uma-senha-boa', aceite: true };
    expect((await n.pedir('POST', '/api/auth/criar-conta', { ...d, confirmar: 'outra-senha-boa' })).d.campos.confirmar).toBeTruthy(); expect((await n.pedir('POST', '/api/auth/criar-conta', { ...d, aceite: false })).d.campos.aceite).toBeTruthy(); expect((await n.pedir('POST', '/api/auth/criar-conta', { ...d, cargo: 'owner' })).s).toBe(400);
    expect((await n.pedir('POST', '/api/auth/criar-conta', d)).s).toBe(200); expect(vai(await n.pedir('GET', '/'))).toBe('/sem-acesso'); expect((await n.pedir('GET', '/sem-acesso')).d).toContain('falta liberar'); expect((await n.pedir('GET', `/api/orgs/${h}/r/tarefas`)).d.total).toBe(0);
    const c = (await admin.pedir('GET', '/api/orgs/todas/indicadores?tipo=contas')).d.find((x: any) => x.email === 'lara@x.local'); expect(c).toMatchObject({ nome: 'Lara Pinto', telefone: '(11) 5555-1234' }); expect((await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=contas`)).d).toEqual([]);
    expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/liberar-conta`, { usuario: c.id, cargo: 'owner' })).s).toBe(403); expect((await admin.pedir('POST', `/api/orgs/${h}/acoes/liberar-conta`, { usuario: c.id, cargo: 'manager' })).s).toBe(200); expect(vai(await n.pedir('GET', '/'))).toBe(`/app/${h}`);
  });
  it('quadro do cliente: problemas só daquele cliente, e páginas abrem', async () => {
    const p = (await admin.pedir('GET', `/api/orgs/${t}/indicadores?tipo=problemas`)).d; expect(p.length).toBeGreaterThan(0); expect(p.every((x: any) => x.organization_id === t)).toBe(true); expect((await dono.pedir('GET', `/api/orgs/${h}/indicadores?tipo=problemas`)).d).toEqual([]);
    expect((await admin.pedir('GET', '/api/orgs/todas/r/horarios?clientes=1')).d.itens.every((x: any) => x.organization_name !== 'Athenyra')).toBe(true);
    for (const c of ['', '/clientes', `/clientes/${h}`, `/clientes/${h}/crm`, '/automacoes', '/agenda', '/tarefas', '/usuarios', '/perfil', '/configuracoes']) { const r = await admin.pedir('GET', '/admin' + c); expect(r.s === 200 && !naoExiste(r) && !vai(r), c).toBe(true); }; for (const c of [`/clientes/${h}/nada`, '/clientes/x', '/suporte']) expect(naoExiste(await admin.pedir('GET', '/admin' + c)), c).toBe(true);
    expect(vai(await marina.pedir('GET', `/admin/clientes/${h}`))).toBe('/');
  });
  it('perfil: nome, sobrenome e CPF, que só a própria pessoa vê', async () => {
    const salvar = (n: Navegador, d: object) => n.pedir('POST', `/api/orgs/${h}/acoes/perfil`, { nome: 'Marina', sobrenome: 'Alves', cpf: '', telefone: null, ...d }); expect((await salvar(marina, { cpf: '111.111.111-11' })).d.campos.cpf).toBeTruthy(); expect((await salvar(marina, { nome: '' })).d.campos.nome).toBeTruthy(); expect((await salvar(marina, { cargo: 'owner' })).s).toBe(400);
    const r = await salvar(marina, { cpf: '529.982.247-25' }); expect(r.s, JSON.stringify(r.d)).toBe(200); expect((await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=perfil`)).d).toMatchObject({ nome: 'Marina', sobrenome: 'Alves', cpf: '52998224725' }); expect(JSON.stringify((await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=meus-dados`)).d)).toContain('52998224725');
    for (const c of [`${h}/indicadores?tipo=equipe`, `${h}/indicadores?tipo=pessoas`, `todas/r/auditoria?limite=200`]) { const x = await admin.pedir('GET', `/api/orgs/${c}`); expect(x.s, c).toBe(200); expect(JSON.stringify(x.d), c).not.toContain('52998224725'); }
  });
  it('CPF fica cifrado no banco', async () => { const x = await b.sql('select cpf from profile_documents where cpf is not null'); expect(x.length).toBeGreaterThan(0); expect(JSON.stringify(x)).not.toContain('52998224725'); });
  it('cópia do acesso deixa de valer assim que a pessoa sai', async () => {
    const n = new Navegador(); await n.entrar(CONTAS.colaborador); const copia = new Navegador(); copia.pote = new Map(n.pote);
    expect((await copia.pedir('GET', `/api/orgs/${h}/r/tarefas`)).s).toBe(200); expect((await n.pedir('POST', '/api/auth/sair', {})).s).toBe(200); expect((await copia.pedir('GET', `/api/orgs/${h}/r/tarefas`)).s).toBe(401);
  });
  it('programa disfarçado de documento e senha fácil são recusados', async () => {
    const f = new FormData(); f.set('arquivo', new File(['MZ programa'], 'contrato.pdf')); f.set('file', new File(['MZ programa'], 'contrato.pdf')); const r = await marina.pedir('POST', `/api/orgs/${h}/arquivos`, f); expect(r.s).toBe(400);
    expect((await new Navegador().pedir('POST', '/api/auth/criar-conta', { nome: 'Teste Um', telefone: '11999990000', email: 'facil@teste.local', senha: 'password123456', confirmar: 'password123456', aceite: true })).d.campos.senha).toBeTruthy();
  });
  it('política de privacidade é pública e o monitoramento não existe mais', async () => {
    const p = await new Navegador().pedir('GET', '/privacidade'); expect(p.s).toBe(200); expect(p.r.headers.get('x-robots-tag')).toContain('noindex');
    expect((await admin.pedir('GET', `/api/orgs/${h}/indicadores?tipo=monitoramento`)).s).toBeGreaterThanOrEqual(400);
  });
  it('trocar e-mail exige a senha e só vale depois do link', async () => {
    const n = new Navegador(); const c = { nome: 'Rui Costa', telefone: '(11) 5555-4321', email: 'rui@x.local', senha: 'uma-senha-boa', confirmar: 'uma-senha-boa', aceite: true }; await n.pedir('POST', '/api/auth/criar-conta', c); const troca = (d: object) => n.pedir('POST', '/api/auth/trocar-email', d);
    expect((await troca({ email: 'rui2@x.local', atual: 'errada' })).d.campos.atual).toBeTruthy(); expect((await troca({ email: 'rui@x.local', atual: c.senha })).d.campos.email).toBeTruthy(); expect((await troca({ email: 'rui2@x.local', atual: c.senha })).s).toBe(200);
    expect((await new Navegador().entrar('rui2@x.local', c.senha)).s).toBe(401); const u = new URL(link); await n.pedir('GET', u.pathname + u.search); expect((await new Navegador().entrar('rui2@x.local', c.senha)).s).toBe(200); expect((await new Navegador().entrar('rui@x.local', c.senha)).s).toBe(401);
    expect((await b.sql(`select email from profiles where email like 'rui%'`)).map((x) => x.email)).toEqual(['rui2@x.local']); expect((await new Navegador().pedir('POST', '/api/auth/trocar-email', { email: 'z@x.local', atual: 'x' })).s).toBe(401);
  });
  it('ver como cliente: só o admin, sem dados internos', async () => {
    for (const c of ['owner', 'manager', 'owner/crm', 'owner/agenda', 'owner/documentos', 'owner/suporte']) { const r = await admin.pedir('GET', `/ver/${h}/${c}`); expect(r.s === 200 && !naoExiste(r) && !vai(r), c).toBe(true); }
    for (const [q, c] of [[marina, `${h}/owner`], [dono, `${t}/owner`], [admin, `${h}/super_admin`], [admin, 'x/owner'], [new Navegador(), `${h}/owner`]] as const) expect(vai(await q.pedir('GET', `/ver/${c}`)), c).toBeTruthy(); expect(naoExiste(await admin.pedir('GET', `/ver/${h}/owner/notificacoes`))).toBe(true); for (const c of ['perfil', 'configuracoes', 'relatorios']) expect(naoExiste(await admin.pedir('GET', `/ver/${h}/owner/${c}`)), c).toBe(false); expect((await admin.pedir('GET', `/api/orgs/${h}/indicadores?tipo=perfil&como=cliente`)).d.email).toBe('');
    const f = new FormData(); f.set('arquivo', new File(['x'], 'interno.txt')); const a = await admin.pedir('POST', `/api/orgs/${h}/arquivos`, f); expect((await admin.pedir('PATCH', `/api/orgs/${h}/r/documentos/${a.d.id}`, { internal: true })).s).toBe(200); const docs = async (x: string) => (await admin.pedir('GET', `/api/orgs/${h}/r/documentos?limite=200${x}`)).d.itens.some((i: any) => i.id === a.d.id); expect(await docs('')).toBe(true); expect(await docs('&como=cliente')).toBe(false);
    expect((await admin.pedir('GET', `/api/orgs/${h}/indicadores?tipo=problemas&como=cliente`)).d.every((p: any) => ['automacoes', 'chamados'].includes(p.aba))).toBe(true); expect((await admin.pedir('GET', `/api/orgs/${h}/r/ocorrencias?como=cliente`)).d.itens.every((i: any) => !('detail' in i))).toBe(true); expect((await b.sql(`select 1 from security_events where kind='ver_como_cliente'`)).length).toBeGreaterThan(0);
  });
  it('tipo de conta e convite: só a equipe Athenyra', async () => {
    const p = (await marina.pedir('GET', `/api/orgs/${h}/indicadores?tipo=equipe`)).d.membros.find((m: any) => m.cargo === 'collaborator'); const r = await marina.pedir('POST', `/api/orgs/${h}/acoes/membro`, { usuario: p.id, cargo: 'manager', situacao: 'active' }); expect(r.s).toBe(403); expect(r.d.erro).toMatch(/equipe Athenyra/);
    expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/convidar`, { email: 'g@x.local', cargo: 'manager' })).s).toBe(403); expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/convidar`, { email: 'g@x.local', cargo: 'collaborator' })).s).toBe(403); expect((await admin.pedir('POST', `/api/orgs/${h}/acoes/convidar`, { email: 'g@x.local', cargo: 'collaborator' })).s).toBe(200); expect((await admin.pedir('POST', `/api/orgs/${h}/acoes/membro`, { usuario: p.id, cargo: 'manager', situacao: 'active' })).s).toBe(200);
  });
  it('privacidade abre sem login, e tema e idioma vêm do cookie', async () => {
    const n = new Navegador(); expect((await n.pedir('GET', '/privacidade')).s).toBe(200); n.pote.set('idioma', 'en'); n.pote.set('tema', 'escuro'); const r = await n.pedir('GET', '/entrar'); expect(r.d).toContain('lang="en-US"'); expect(r.d).toContain('data-tema="escuro"'); expect(r.d).toContain('Two-step verification');
    n.pote.set('idioma', '"><script>'); n.pote.set('tema', '"><script>'); const x = await n.pedir('GET', '/entrar'); expect(x.d).toContain('lang="pt-BR"'); expect(x.d).toContain('data-tema="claro"');
  });
  it('financeiro e segredos só para a equipe', async () => {
    expect((await marina.pedir('GET', `/api/orgs/${h}/r/cobrancas`)).d.total).toBe(0); expect((await admin.pedir('POST', '/api/orgs/' + h + '/acoes/gerar-cobrancas', { mes: '2030-01' })).d.criadas).toBe(2);
    const i = await admin.pedir('POST', `/api/orgs/${h}/r/integracoes`, { name: 'n8n', kind: 'n8n' }); expect((await admin.pedir('POST', `/api/orgs/${h}/acoes/segredo`, { id: i.d.id, valor: 'chave-secreta' })).s).toBe(200); expect((await b.sql('select ciphertext from integration_secrets'))[0].ciphertext).not.toContain('chave-secreta');
  });
  it('webhook do n8n: só com assinatura válida e sem duplicar', async () => {
    const a = (await b.sql('select id from automations limit 1'))[0].id; const corpo = JSON.stringify({ evento: 'execucao-1', automacao: a, sucesso: true, inicio: new Date().toISOString() }); const m = String(Math.floor(Date.now() / 1000));
    const enviar = async (s: string) => { const r = await fetch(URL_ + '/api/webhooks/n8n', { method: 'POST', body: corpo, headers: { 'x-athenyra-momento': m, 'x-athenyra-assinatura': s } }); return [r.status, await r.json()]; }; const certa = createHmac('sha256', segredo).update(`${m}.${corpo}`).digest('hex');
    expect((await enviar('00'))[0]).toBe(401); expect(await enviar(certa)).toEqual([200, { novo: true }]); expect(await enviar(certa)).toEqual([200, { novo: false }]);
  });
  it('interessado: cria à mão, vira follow-up quando para, e o contato registrado tira da fila', async () => {
    const r = await marina.pedir('POST', `/api/orgs/${h}/acoes/novo-lead`, { nome: 'Nina Rosa', telefone: '(11) 96666-1111', anotacao: 'Quer clareamento' }); expect(r.s, JSON.stringify(r.d)).toBe(200); expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/novo-lead`, { nome: 'N', telefone: '1' })).s).toBe(400); expect((await dono.pedir('POST', `/api/orgs/${h}/acoes/novo-lead`, { nome: 'Fora', telefone: '(11) 96666-1111' })).s).toBeGreaterThanOrEqual(400);
    const fila = async () => (await marina.pedir('GET', `/api/orgs/${h}/r/followups?q=Nina`)).d.itens; expect(await fila()).toEqual([]); await b.sql(`update deals set last_contact_at=now()-interval '3 days' where id=$1`, [r.d.id]); expect((await fila())[0]).toMatchObject({ contact_name: 'Nina Rosa', stage_name: 'Novo' });
    expect((await dono.pedir('POST', `/api/orgs/${h}/acoes/follow-up`, { id: r.d.id, anotacao: 'x', proximo: '' })).s).toBe(403); expect((await marina.pedir('POST', `/api/orgs/${h}/acoes/follow-up`, { id: r.d.id, anotacao: 'Liguei', proximo: '2999-01-01' })).s).toBe(200); expect(await fila()).toEqual([]); expect((await tiago.pedir('POST', `/api/orgs/${h}/acoes/novo-lead`, { nome: 'Do Tiago', telefone: '(11) 96666-2222', anotacao: 'x' })).s).toBe(200);
  });
  it('financeiro da empresa: lança, quita e soma no mês certo', async () => {
    const p = (m: string, x: string, d?: unknown) => marina.pedir(m, `/api/orgs/${h}${x}`, d); const e = await p('POST', '/r/entradas', { description: 'Clareamento', amount_cents: 50000, due_date: '2026-03-10' }); expect(e.s, JSON.stringify(e.d)).toBe(200); expect((await p('POST', '/r/saidas', { description: 'Luvas', amount_cents: 8000, due_date: '2026-03-12', settled_on: '2026-03-12' })).s).toBe(200); expect((await p('POST', '/r/funcionarios', { name: 'Ana', salary_cents: 200000 })).s).toBe(200);
    expect((await p('POST', '/acoes/gerar-salarios', { mes: '2026-03' })).d.criados).toBe(1); expect((await p('GET', '/indicadores?tipo=caixa&mes=2026-03')).d.numeros).toMatchObject({ recebido: 0, pago: 8000, a_receber: 50000, a_pagar: 200000 });
    expect((await p('POST', '/acoes/quitar', { id: e.d.id, em: '2026-04-02' })).s).toBe(200); const abr = (await p('GET', '/indicadores?tipo=caixa&mes=2026-04')).d; expect(abr.numeros).toMatchObject({ recebido: 50000, a_receber: 0 }); expect(abr.meses.length).toBe(6); expect((await p('GET', '/r/entradas?mes=2026-04')).d.total).toBe(1); expect((await p('GET', '/r/saidas?mes=2026-04')).d.total).toBe(0);
    for (const q of [tiago, dono]) { expect((await q.pedir('GET', `/api/orgs/${h}/r/funcionarios`)).d.total ?? 0).toBe(0); expect((await q.pedir('POST', `/api/orgs/${h}/acoes/gerar-salarios`, { mes: '2026-05' })).s).toBe(403); }
  });
  it('webhook de mensagens: exige assinatura e devolve se a IA deve responder', async () => {
    const a = (await b.sql(`select id from automations where organization_id=$1 and type='ai_chat'`, [h]))[0].id; const corpo = JSON.stringify({ evento: 'mensagem-1', automacao: a, telefone: '5511922223333', nome: 'Caio', autor: 'contato', texto: 'Oi' }); const m = String(Math.floor(Date.now() / 1000)); const enviar = async (s: string) => { const r = await fetch(URL_ + '/api/webhooks/mensagens', { method: 'POST', body: corpo, headers: { 'x-athenyra-momento': m, 'x-athenyra-assinatura': s } }); return [r.status, await r.json()]; };
    expect((await enviar('00'))[0]).toBe(401); expect(await enviar(createHmac('sha256', segredo).update(`${m}.${corpo}`).digest('hex'))).toMatchObject([200, { novo: true, responder: true, etapa: 'Novo' }]); expect((await marina.pedir('GET', `/api/orgs/${h}/r/conversas?automation_id=${a}`)).d.total).toBe(1);
  });
  it('clínica: nasce do modelo, mostra só as páginas dela e cuida das faltas', async () => {
    const m = (await admin.pedir('GET', '/api/orgs/todas/indicadores?tipo=modelos')).d[0]; expect(m.nome).toBe('Clínica odontológica'); expect((await marina.pedir('GET', '/api/orgs/' + h + '/indicadores?tipo=modelos')).d).toEqual([]);
    const interna = (await b.sql(`select id from organizations where kind='internal'`))[0].id; const r = await admin.pedir('POST', `/api/orgs/${interna}/acoes/novo-cliente`, { tipo: 'company', nome: 'Clínica Teste', documento: '33222111000100', email: 'dona@clinica.local', modelo: m.id }); expect(r.s).toBe(200); const c = r.d.id;
    const dr = (await b.sql(`select id from profiles where email=$1`, [CONTAS.proprietaria]))[0].id; await b.sql(`insert into organization_members (organization_id,user_id,role) values ($1,$2,'owner')`, [c, dr]);
    const inicio = await marina.pedir('GET', `/app/${c}`); expect(inicio.s).toBe(200); expect(inicio.d).toContain('"atual":"hoje"'.replaceAll('"', '\\"')); for (const p of ['agenda', 'pacientes', 'tarefas', 'equipe', 'suporte']) expect(naoExiste(await marina.pedir('GET', `/app/${c}/${p}`)), p).toBe(false); for (const p of ['crm', 'conversas', 'dashboard']) expect(naoExiste(await marina.pedir('GET', `/app/${c}/${p}`)), p).toBe(true); expect(naoExiste(await marina.pedir('GET', `/app/${h}/hoje`))).toBe(true);
    const ped = (met: string, x: string, d?: unknown) => marina.pedir(met, `/api/orgs/${c}${x}`, d); expect((await ped('POST', '/r/pacientes', { name: 'Sem telefone' })).s).toBe(400); expect((await ped('POST', '/r/pacientes', { name: 'X', phone: '(11) 95555-0000', birth_date: '2999-01-01' })).d.campos.birth_date).toBeTruthy(); expect((await ped('POST', '/r/pacientes', { name: 'X', phone: '(11) 95555-0000', notes: 'canal' })).s).toBe(400);
    const pac = (await ped('POST', '/r/pacientes', { name: 'Ana Souza', phone: '(11) 95555-0000', birth_date: '1990-05-01' })).d.id; expect((await b.sql('select kind from contacts where id=$1', [pac]))[0].kind).toBe('customer');
    const marcar = async (quando: string, status: string) => (await b.sql(`insert into appointments (organization_id,title,contact_id,assigned_to,starts_at,ends_at,status) values ($1,'Consulta',$2,$3,now()+$4::interval,now()+$4::interval+interval '20 minutes',$5) returning id`, [c, pac, dr, quando, status]))[0].id;
    expect((await ped('PATCH', `/r/pacientes/${pac}`, { notes: 'Prefere de manhã', tags: ['vip'] })).s).toBe(200); expect((await ped('GET', `/r/pacientes/${pac}`)).d).toMatchObject({ notes: 'Prefere de manhã', tags: ['vip'], next_visit_at: null });
    const passada = await marcar('-9 months', 'done'); let j = (await ped('GET', '/indicadores?tipo=hoje')).d; expect(j.retornos.map((x: any) => x.id)).toEqual([passada]); expect(j.avisos.length).toBe(4);
    const falta = await marcar('-3 hours', 'scheduled'); expect((await ped('PATCH', `/r/consultas/${falta}`, { status: 'no_show' })).s).toBe(200); j = (await ped('GET', '/indicadores?tipo=hoje')).d; expect(j.faltas.map((x: any) => x.id)).toEqual([falta]); expect(j.taxa).toMatchObject({ faltas: 1, total: 1 });
    expect((await ped('POST', '/acoes/aviso-enviado', { consulta: falta, tipo: 'missed' })).s).toBe(200); expect((await ped('POST', '/acoes/aviso-enviado', { consulta: falta, tipo: 'missed' })).s).toBe(200); expect((await ped('GET', '/indicadores?tipo=hoje')).d.faltas[0].enviados.missed).toBeTruthy(); expect((await dono.pedir('POST', `/api/orgs/${c}/acoes/aviso-enviado`, { consulta: falta, tipo: 'return' })).s).toBe(403);
    await marcar('1 minute', 'cancelled'); j = (await ped('GET', '/indicadores?tipo=hoje')).d; expect(j.livres.length).toBe(1); await marcar('2 minutes', 'scheduled'); j = (await ped('GET', '/indicadores?tipo=hoje')).d; expect(j.livres.length).toBe(0); expect(j.retornos).toEqual([]); // horário ocupado de novo e paciente já marcado
    expect((await ped('POST', '/acoes/importar-contatos', { csv: 'nome;telefone;data de nascimento\nLeo;(11) 94444-0000;05/03/1988\nMia;(11) 93333-0000;xx', pacientes: true })).d).toEqual({ importados: 2, ignorados: 0 }); expect((await ped('GET', '/r/pacientes?q=Leo')).d.itens[0].birth_date).toBe('1988-03-05');
    for (const a of ['quadro', 'salvar-modelo', 'aplicar-modelo', 'editar-modelo', 'excluir-modelo', 'dados-cliente']) { const d = { quadro: { paginas: [{ id: 'crm' }] }, 'salvar-modelo': { nome: 'Meu' }, 'aplicar-modelo': { modelo: m.id }, 'editar-modelo': { modelo: m.id, nome: 'Meu' }, 'excluir-modelo': { modelo: m.id }, 'dados-cliente': { nome: 'xx', documento: '', email: '', telefone: '' } }[a]; expect((await ped('POST', '/acoes/' + a, d)).s, a).toBe(403); }
    const minhas = [{ id: 'agenda' }, { id: 'hoje' }, { id: 'pacientes' }, { id: 'tarefas', oculta: true }, { id: 'equipe' }, { id: 'suporte' }]; expect((await ped('POST', '/acoes/meu-quadro', { paginas: minhas })).s).toBe(200); expect(naoExiste(await marina.pedir('GET', `/app/${c}/tarefas`))).toBe(true); expect((await ped('POST', '/acoes/meu-quadro', { paginas: [...minhas, { id: 'crm' }] })).s).toBe(403);
    expect((await admin.pedir('POST', `/api/orgs/${c}/acoes/quadro`, { paginas: [{ id: 'cofre' }] })).s).toBe(400); expect((await admin.pedir('POST', `/api/orgs/${c}/acoes/quadro`, { paginas: [{ id: 'agenda' }, { id: 'crm', nome: 'Clientes' }] })).s).toBe(200); expect(naoExiste(await marina.pedir('GET', `/app/${c}/crm`))).toBe(false); expect(naoExiste(await marina.pedir('GET', `/app/${c}/hoje`))).toBe(true);
    for (const s of ['', '/agenda', '/crm', '/cadastro', '/financeiro']) expect((await admin.pedir('GET', `/admin/clientes/${c}${s}`)).s, s).toBe(200); expect((await ped('POST', '/acoes/faltas-antes', { taxa: 18.5 })).s).toBe(200); expect((await ped('GET', '/indicadores?tipo=hoje')).d.antes).toBe(18.5);
  });
  it('Google Calendar: conecta, mostra os eventos, espelha os horários e desconecta', async () => {
    const conectar = async (n: Navegador, org: string) => { const i = await n.pedir('GET', `/api/auth/google?org=${org}`); const state = new URL(i.r.headers.get('location')!).searchParams.get('state'); return (await n.pedir('GET', `/api/auth/google/callback?code=x&state=${state}`)).r.headers.get('location'); };
    const api = `/api/orgs/${h}/google-calendar`; const periodo = '?de=2031-01-01T00:00:00Z&ate=2031-02-01T00:00:00Z'; const ate = async (f: () => boolean) => { for (let i = 0; i < 50 && !f(); i++) await new Promise((r) => setTimeout(r, 100)); expect(f()).toBe(true); };
    expect((await marina.pedir('GET', '/api/auth/google/callback?code=x&state=forjado')).r.headers.get('location')).toBe(`${URL_}/?gcal=erro`);
    google.estado.escopo = 'email'; expect(await conectar(marina, h)).toBe(`${URL_}/app/${h}/agenda?gcal=permissao`); google.estado.escopo = 'https://www.googleapis.com/auth/calendar.events';
    expect(await conectar(marina, t)).toBe(`${URL_}/app/${t}/agenda?gcal=erro`); // empresa de outra pessoa
    expect(await conectar(marina, h)).toBe(`${URL_}/app/${h}/agenda?gcal=conectado`); expect(await conectar(tiago, h)).toBe(`${URL_}/app/${h}/agenda?gcal=conectado`);
    const interna = (await b.sql(`select id from organizations where kind='internal'`))[0].id; expect(await conectar(admin, interna)).toBe(`${URL_}/admin/agenda?gcal=conectado`); expect(await conectar(admin, h)).toBe(`${URL_}/admin/clientes/${h}/agenda?gcal=conectado`);
    expect(naoExiste(await admin.pedir('GET', '/admin/agenda'))).toBe(false);
    const st = (await marina.pedir('GET', api)).d; expect(st).toMatchObject({ conectado: true, google_email: 'pessoa@gmail.com' }); expect(JSON.stringify(st)).not.toMatch(/token|acesso/); expect((await b.sql('select access_token a from google_calendar_connections')).every((x) => x.a !== 'acesso')).toBe(true);
    google.eventos.set('fora', { id: 'fora', summary: 'Feriado', start: { date: '2031-01-05' }, end: { date: '2031-01-06' } });
    expect((await marina.pedir('GET', api + periodo)).d.eventos).toMatchObject([{ id: 'fora', dia_todo: true, starts_at: '2031-01-05' }]);
    const contato = (await marina.pedir('GET', `/api/orgs/${h}/r/contatos`)).d.itens[0]; const c = await marina.pedir('POST', `/api/orgs/${h}/r/horarios`, { title: 'Reunião', contact_id: contato.id, starts_at: '2031-01-08T13:00:00Z', ends_at: '2031-01-08T14:00:00Z' }); expect(c.s, JSON.stringify(c.d)).toBe(200); const ev = c.d.id.replaceAll('-', '');
    await ate(() => google.eventos.has(ev)); expect(JSON.stringify(google.eventos.get(ev))).not.toContain(contato.name); expect((await marina.pedir('GET', api + periodo)).d.eventos.length).toBe(1);
    await marina.pedir('PATCH', `/api/orgs/${h}/r/horarios/${c.d.id}`, { title: 'Outra' }); await ate(() => google.eventos.get(ev)?.summary === 'Outra');
    await marina.pedir('DELETE', `/api/orgs/${h}/r/horarios/${c.d.id}`); await ate(() => !google.eventos.has(ev));
    expect((await marina.pedir('DELETE', api)).s).toBe(200); expect(google.estado.revogados).toBe(1); expect((await marina.pedir('GET', api)).d.conectado).toBe(false);
    await admin.pedir('DELETE', api); expect(google.estado.revogados).toBe(1); // a conexão da organização interna usa a mesma conta
  });
  it('sair encerra a sessão', async () => { await tiago.pedir('POST', '/api/auth/sair', {}); expect((await tiago.pedir('GET', `/api/orgs/${h}/r/tarefas`)).s).toBe(401); });
  it('bloqueia tentativas repetidas de senha', async () => { const n = new Navegador(); let s = 0; for (let i = 0; i < 11; i++) s = (await n.entrar('alvo@x.com', 'x')).s; expect(s).toBe(429); });
});

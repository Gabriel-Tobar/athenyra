import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import QRCode from 'qrcode';
import { z } from 'zod';
import { hash } from '@/lib/cripto';
import { comoPessoa, sistema } from '@/lib/db';
import { env } from '@/lib/env';
import { Erro } from '@/lib/erros';
import { corpoJson, ip, limitar, mesmaOrigem, responder } from '@/lib/rota';
import { pendencia2fa, sessao, supabase, type Acesso } from '@/lib/sessao';
import { validar } from '@/modules/servico';

const email = z.email('E-mail inválido').max(200).transform((v) => v.toLowerCase());
const senha = z.string().min(10, 'Use pelo menos 10 caracteres').max(72, 'Use no máximo 72 caracteres')
  .refine((v) => new Set(v).size >= 5 && !/12345678|87654321|qwertyui|password|athenyra/i.test(v), 'Esta senha é fácil de adivinhar. Escolha outra');
const token = z.string().regex(/^[\w-]{43}$/, 'Convite inválido'); const codigo = z.string().regex(/^\d{6}$/, 'Digite os 6 números');
const registrar = (id: string | null, tipo: string, d: object = {}) => sistema('select private.log_security($1,$2,$3)', [id, tipo, d]);
const logado = async () => { const s = await sessao(); if (!s) throw new Erro(401, 'Entre na sua conta.'); return s; };
/** Confere a senha sem mexer na sessão atual. */
async function conferirSenha(id: string, conta: string, atual?: string) {
  await limitar(`senha:${id}`, 5, 900); const avulso = createClient(env().SUPABASE_URL, env().SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = !(await avulso.auth.signInWithPassword({ email: conta, password: atual || '-' })).error; if (ok) await avulso.auth.signOut({ scope: 'local' });
  if (!ok) throw new Erro(400, 'Confira os campos destacados.', { atual: 'Senha atual incorreta' });
}
type Acao = (dados: unknown, r: NextRequest) => Promise<object | void>;

const acoes: Record<string, Acao> = {
  async entrar(dados, r) {
    const d = validar(z.strictObject({ email, senha: z.string().min(1, 'Digite sua senha').max(200) }), dados);
    await limitar(`login:${ip(r)}`, 40, 900); await limitar(`login:${d.email}`, 10, 900);
    const { data, error } = await (await supabase()).auth.signInWithPassword({ email: d.email, password: d.senha });
    if (error && (error.status ?? 500) >= 500) throw new Erro(503, 'O serviço de acesso está fora do ar. Tente de novo em instantes.');
    if (error || !data.user) { await registrar(null, 'login_falhou', { conta: hash(d.email).slice(0, 16) }); throw new Erro(401, 'E-mail ou senha incorretos.'); }
    await registrar(data.user.id, 'login');
    const [a] = await comoPessoa({ sub: data.user.id, aal: 'aal1' }, (q) => q<{ a: Acesso }>('select private.my_access() a')); return { verificacao: !!a?.a && pendencia2fa(a.a) }; // a tela sabe se ainda falta o código
  },
  async sair() { await (await supabase()).auth.signOut({ scope: 'local' }); },
  async 'sair-outras'() { const s = await logado(); await (await supabase()).auth.signOut({ scope: 'others' }); await registrar(s.claims.sub, 'encerrou_outras_sessoes'); },
  async recuperar(dados, r) {
    const d = validar(z.strictObject({ email }), dados); await limitar(`rec:${ip(r)}`, 20, 3600); await limitar(`rec:${d.email}`, 3, 3600);
    await (await supabase()).auth.resetPasswordForEmail(d.email, { redirectTo: `${env().APP_URL}/auth/confirmar?proximo=/redefinir` }); // não revela se a conta existe
  },
  async 'nova-senha'(dados) {
    const s = await logado(); if (s.acesso.temMfa && !s.acesso.mfa) throw new Erro(401, 'Confirme a verificação em duas etapas antes de trocar a senha.');
    const d = validar(z.strictObject({ senha, atual: z.string().max(200).optional() }), dados); const c = await supabase();
    const { data } = await c.auth.getClaims(); const amr = (data?.claims.amr ?? []) as (string | { method: string })[];
    if (!amr.some((a) => ['recovery', 'otp'].includes(typeof a === 'string' ? a : a.method))) { // fora do link do e-mail, pede a senha atual
      await conferirSenha(s.claims.sub, s.acesso.email, d.atual);
    }
    const { error } = await c.auth.updateUser({ password: d.senha }); if (error) throw new Erro(400, 'Escolha uma senha diferente e mais forte.', { senha: 'Senha não aceita' });
    await c.auth.signOut({ scope: 'others' }); await registrar(s.claims.sub, 'senha_alterada');
  },
  /** O e-mail só muda depois que a pessoa abre o link enviado ao endereço novo. */
  async 'trocar-email'(dados) {
    const s = await logado(); if (pendencia2fa(s.acesso)) throw new Erro(401, 'Confirme a verificação em duas etapas.'); const d = validar(z.strictObject({ email, atual: z.string().max(200) }), dados);
    if (d.email === s.acesso.email) throw new Erro(400, 'Confira os campos destacados.', { email: 'Este já é o seu e-mail' }); await conferirSenha(s.claims.sub, s.acesso.email, d.atual);
    const { error } = await (await supabase()).auth.updateUser({ email: d.email }, { emailRedirectTo: `${env().APP_URL}/auth/confirmar?proximo=/` }); if (error) throw new Erro(400, 'Não foi possível usar este e-mail. Tente outro.');
    await registrar(s.claims.sub, 'pediu_troca_email');
  },
  async cadastro(dados, r) {
    const d = validar(z.strictObject({ token, nome: z.string().trim().min(2, 'Preencha seu nome').max(160), senha, aceite: z.literal(true, 'É preciso aceitar para continuar') }), dados); await limitar(`cad:${ip(r)}`, 20, 3600);
    const [c] = await sistema<{ email: string }>('select * from private.read_invitation($1)', [hash(d.token)]); if (!c) throw new Erro(400, 'Este convite não é mais válido.');
    const { data, error } = await (await supabase()).auth.signUp({ email: c.email, password: d.senha, options: { data: { full_name: d.nome }, emailRedirectTo: `${env().APP_URL}/auth/confirmar?proximo=/convite/${d.token}` } });
    if (error) throw new Erro(400, 'Não foi possível criar a conta. Se você já tem uma, entre com ela.');
    return { confirmarEmail: !data.session };
  },
  /** Cadastro aberto: a conta nasce sem acesso a nenhuma organização, até a equipe liberar. */
  async 'criar-conta'(dados, r) {
    const d = validar(z.strictObject({ nome: z.string().trim().min(2, 'Preencha seu nome').max(160), telefone: z.string().trim().regex(/^[\d\s()+-]{8,20}$/, 'Telefone inválido'), email, senha, confirmar: z.string().max(200), aceite: z.literal(true, 'É preciso aceitar para continuar') }), dados);
    if (d.senha !== d.confirmar) throw new Erro(400, 'Confira os campos destacados.', { confirmar: 'As senhas não são iguais' });
    await limitar(`cad:${ip(r)}`, 20, 3600); await limitar(`cad:${d.email}`, 5, 3600);
    const { data, error } = await (await supabase()).auth.signUp({ email: d.email, password: d.senha, options: { data: { full_name: d.nome, phone: d.telefone, terms: '1' }, emailRedirectTo: `${env().APP_URL}/auth/confirmar?proximo=/` } });
    if (error && (error.status ?? 500) >= 500) throw new Erro(503, 'O serviço de acesso está fora do ar. Tente de novo em instantes.');
    if (error) throw new Erro(400, 'Não foi possível criar a conta. Se você já tem uma, entre com ela.');
    return { confirmarEmail: !data.session };
  },
  async 'aceitar-convite'(dados) {
    const s = await logado(); const d = validar(z.strictObject({ token }), dados);
    await comoPessoa(s.claims, async (q) => { await q('select private.accept_invitation($1)', [hash(d.token)]); await q(`insert into consents (document,version) values ('termos_e_privacidade','1') on conflict do nothing`); });
  },
  async '2fa-iniciar'() {
    const s = await logado(); if (s.acesso.temMfa) throw new Erro(409, 'A verificação em duas etapas já está ativa.'); const c = await supabase();
    const { data: lista } = await c.auth.mfa.listFactors(); for (const f of lista?.all ?? []) if (f.status === 'unverified') await c.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await c.auth.mfa.enroll({ factorType: 'totp', issuer: 'Athenyra', friendlyName: `Athenyra ${Date.now()}` }); if (error) throw new Erro(502, 'Não foi possível iniciar. Tente de novo.');
    return { fator: data.id, chave: data.totp.secret, qr: await QRCode.toDataURL(data.totp.uri, { margin: 2, width: 220 }) };
  },
  async '2fa-confirmar'(dados) {
    const s = await logado(); const d = validar(z.strictObject({ codigo, fator: z.guid().optional() }), dados); await limitar(`2fa:${s.claims.sub}`, 8, 600); const c = await supabase();
    const fator = d.fator ?? (await c.auth.mfa.listFactors()).data?.totp[0]?.id; if (!fator) throw new Erro(400, 'Ative a verificação em duas etapas primeiro.');
    const { error } = await c.auth.mfa.challengeAndVerify({ factorId: fator, code: d.codigo });
    if (error) { await registrar(s.claims.sub, '2fa_falhou'); throw new Erro(400, 'Código incorreto. Confira no aplicativo.', { codigo: 'Código incorreto' }); }
    await registrar(s.claims.sub, '2fa_ok');
  },
  async '2fa-desativar'(dados) {
    const s = await logado(); if (s.acesso.equipe) throw new Erro(403, 'A verificação é obrigatória para a equipe Athenyra.'); if (pendencia2fa(s.acesso)) throw new Erro(401, 'Confirme o código primeiro.');
    const d = validar(z.strictObject({ codigo }), dados); await limitar(`2fa:${s.claims.sub}`, 8, 600); const c = await supabase(); const f = (await c.auth.mfa.listFactors()).data?.totp[0]; if (!f) return;
    if ((await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: d.codigo })).error) throw new Erro(400, 'Código incorreto.', { codigo: 'Código incorreto' });
    await c.auth.mfa.unenroll({ factorId: f.id }); await registrar(s.claims.sub, '2fa_desativado');
  },
};
export async function POST(req: NextRequest, { params }: { params: Promise<{ acao: string }> }) {
  try {
    mesmaOrigem(req); const { acao } = await params; const fn = Object.hasOwn(acoes, acao) ? acoes[acao] : undefined; if (!fn) throw new Erro(404, 'Ação não encontrada.');
    return NextResponse.json((await fn(await corpoJson(req, 10_000), req)) ?? { ok: true }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) { return responder(e); }
}

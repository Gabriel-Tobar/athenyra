// npm run local: sobe banco, login simulado e o sistema no seu computador. Dados ficam em .local/
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { atualizar, subirBanco } from './banco';
import { subirSimulador } from './supabase-simulado';
const PORTA = Number(process.env.PORTA ?? 3000);
mkdirSync('.local', { recursive: true });
if (!existsSync('.local/chave')) writeFileSync('.local/chave', randomBytes(32).toString('base64'));
const banco = await subirBanco(resolve('.local/banco'), 54329, true);
const auth = await subirSimulador(banco.admin, 54399, resolve('.local/arquivos'), (l) => console.log(`\n[e-mail simulado] ${l}\n`));
console.log(`\nAthenyra local: http://localhost:${PORTA}\nPara encerrar: Ctrl+C\n`);
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', String(PORTA), '-H', '127.0.0.1'], { stdio: 'inherit', env: { ...process.env, APP_URL: `http://localhost:${PORTA}`, SUPABASE_URL: 'http://127.0.0.1:54399', SUPABASE_PUBLISHABLE_KEY: 'local', DATABASE_URL: banco.urlApp, CHAVE_CRIPTOGRAFIA: readFileSync('.local/chave', 'utf8'), N8N_WEBHOOK_SECRET: 'segredo-somente-para-uso-local-123456' } });
// Migration nova entra no banco sem precisar reiniciar.
let espera: ReturnType<typeof setTimeout>; watch('supabase/migrations', () => { clearTimeout(espera); espera = setTimeout(() => void atualizar(banco.admin).then(() => console.log('Banco atualizado.'), (e: Error) => console.error(e.message)), 1500); });
// Só no seu computador: a primeira conta criada vira Super Admin. No Supabase, isso é um comando à parte.
const temAdmin = async () => !!(await banco.admin.query(`select 1 from staff_members where role='super_admin'`)).rowCount;
if (!(await temAdmin())) { console.log(`Sistema vazio. Crie a sua conta em http://localhost:${PORTA}/entrar?criar=1 : a primeira vira Super Admin.\n`);
  const r = setInterval(() => void (async () => { if (await temAdmin()) return clearInterval(r); const p = (await banco.admin.query('select email from profiles order by created_at limit 1')).rows[0]; if (p) { await banco.admin.query('select private.bootstrap_super_admin($1)', [p.email]); console.log(`Super Admin: ${p.email}`); } })().catch(() => {}), 1500); }
let saindo = false;
async function sair() { if (saindo) return; saindo = true; if (next.pid && next.exitCode === null) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(next.pid), '/t', '/f']); else next.kill(); } await auth.parar(); await banco.parar(); process.exit(0); }
process.on('SIGINT', sair); process.on('SIGTERM', sair); next.on('exit', sair);

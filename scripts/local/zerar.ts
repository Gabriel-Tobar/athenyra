// npm run local:zerar -- --sim: apaga contas, empresas, registros e arquivos do banco LOCAL. Não alcança o Supabase.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { atualizar, subirBanco, zerar } from './banco';
if (!process.argv.includes('--sim')) { console.log('\nIsto apaga TODOS os dados do banco local, sem volta. Para confirmar: npm run local:zerar -- --sim\n'); process.exit(1); }
const aberto = new pg.Pool({ connectionString: 'postgresql://postgres:local@127.0.0.1:54329/postgres', max: 2, connectionTimeoutMillis: 3000 });
const ligado = await aberto.query('select 1').then(() => true, () => false); let banco: Awaited<ReturnType<typeof subirBanco>> | undefined;
if (!ligado) { if (!existsSync('.local/banco')) { console.log('Ainda não há banco local.'); process.exit(0); } banco = await subirBanco(resolve('.local/banco'), 54329, true); }
const db = banco?.admin ?? aberto; if (ligado) await atualizar(db);
await zerar(db); if (existsSync('.local/arquivos')) for (const f of readdirSync('.local/arquivos')) rmSync(resolve('.local/arquivos', f), { recursive: true, force: true });
console.log('\nDados locais apagados. Inicie de novo com npm run local e crie a primeira conta.\n');
await banco?.parar(); await aberto.end(); process.exit(0);

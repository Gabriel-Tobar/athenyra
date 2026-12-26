// No Windows, um terminal aberto em "c:\" (minúsculo) faz o Vitest carregar duas cópias de si mesmo.
import { spawnSync } from 'node:child_process';
const pasta = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
process.exit(spawnSync(process.execPath, [`${pasta}/node_modules/vitest/vitest.mjs`, 'run', ...process.argv.slice(2)], { cwd: pasta, stdio: 'inherit' }).status ?? 1);

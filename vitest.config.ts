import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), 'server-only': fileURLToPath(new URL('./tests/vazio.ts', import.meta.url)) } },
  test: { hookTimeout: 60_000, testTimeout: 20_000, include: ['tests/**/*.test.ts'] },
});

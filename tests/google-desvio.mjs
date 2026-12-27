// Carregado antes do servidor nos testes: leva as chamadas ao Google para o simulador.
const original = globalThis.fetch;
globalThis.fetch = (alvo, opcoes) => { const u = new URL(typeof alvo === 'string' ? alvo : alvo.url ?? alvo); return u.hostname.endsWith('googleapis.com') ? original(process.env.GOOGLE_SIMULADO + u.pathname + u.search, opcoes) : original(alvo, opcoes); };

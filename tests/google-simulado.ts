import { createServer } from 'node:http';
/** Só o necessário do Google: troca de código, e-mail da conta e eventos em memória. */
export async function subirGoogle() {
  const eventos = new Map<string, any>(); const estado = { escopo: 'https://www.googleapis.com/auth/calendar.events', revogados: 0 };
  const s = createServer((req, res) => {
    let corpo = ''; req.on('data', (x) => { corpo += x; }); req.on('end', () => {
      const u = new URL(req.url!, 'http://x'); const id = /\/events\/([^/]+)$/.exec(u.pathname)?.[1]; const manda = (n: number, d?: unknown) => { res.writeHead(n, { 'content-type': 'application/json' }); res.end(d === undefined ? '' : JSON.stringify(d)); };
      if (u.pathname === '/token') return manda(200, { access_token: 'acesso', refresh_token: 'renova', expires_in: 3600, scope: estado.escopo });
      if (u.pathname === '/revoke') { estado.revogados++; return manda(200, {}); }
      if (u.pathname.endsWith('/userinfo')) return manda(200, { email: 'pessoa@gmail.com' });
      if (req.headers.authorization !== 'Bearer acesso') return manda(401, {});
      if (id) { if (!eventos.has(id)) return manda(404, {}); if (req.method === 'DELETE') { eventos.delete(id); return manda(204); } eventos.set(id, { ...eventos.get(id), ...JSON.parse(corpo) }); return manda(200, eventos.get(id)); }
      if (req.method === 'POST') { const e = JSON.parse(corpo); eventos.set(e.id, e); return manda(200, e); }
      return manda(200, { items: [...eventos.values()] });
    });
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, eventos, estado, parar: () => new Promise<void>((ok) => { s.close(() => ok()); s.closeAllConnections(); }) };
}

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
/** Renova a sessão e define a política de conteúdo. Não decide permissões: isso é do servidor e do banco. */
export async function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID()); const dev = process.env.NODE_ENV === 'development';
  const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? ` 'unsafe-eval'` : ''}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`,
    `font-src 'self'`, `worker-src 'self'`, `connect-src 'self'${dev ? ' ws:' : ''}`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
  const cab = new Headers(req.headers); cab.set('x-nonce', nonce); cab.set('content-security-policy', csp);
  let res = NextResponse.next({ request: { headers: cab } });
  if (process.env.MANUTENCAO === 'sim') { if (req.nextUrl.pathname.startsWith('/api')) return NextResponse.json({ erro: 'Sistema em manutenção.' }, { status: 503 }); res = NextResponse.rewrite(new URL('/manutencao', req.url), { request: { headers: cab }, status: 503 }); res.headers.set('content-security-policy', csp); return res; }
  const s = createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: !!process.env.APP_URL?.startsWith('https'), path: '/' },
    cookies: { getAll: () => req.cookies.getAll(), setAll: (novos) => {
      for (const { name, value } of novos) req.cookies.set(name, value);
      cab.set('cookie', req.cookies.toString()); res = NextResponse.next({ request: { headers: cab } });
      for (const { name, value, options } of novos) res.cookies.set(name, value, options);
    } },
  });
  await s.auth.getClaims();
  res.headers.set('content-security-policy', csp);
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|api/webhooks|api/saude).*)'] };

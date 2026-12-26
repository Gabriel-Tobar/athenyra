import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';
import { supabase } from '@/lib/sessao';
/** Destino dos links enviados por e-mail. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams; const destino = p.get('proximo') ?? ''; const c = await supabase();
  const seguro = destino === '/redefinir' || /^\/convite\/[\w-]{43}$/.test(destino) ? destino : '/'; // evita redirecionar para outro site
  const codigo = p.get('code'), token = p.get('token_hash');
  const r = codigo ? await c.auth.exchangeCodeForSession(codigo) : token ? await c.auth.verifyOtp({ token_hash: token, type: (p.get('type') ?? 'email') as EmailOtpType }) : { error: true };
  return NextResponse.redirect(new URL(r.error ? '/entrar?aviso=link' : seguro, env().APP_URL));
}

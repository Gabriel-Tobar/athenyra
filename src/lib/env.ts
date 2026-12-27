import 'server-only';
import { z } from 'zod';
const formato = z.object({
  APP_URL: z.url(), SUPABASE_URL: z.url(), SUPABASE_PUBLISHABLE_KEY: z.string().min(1), DATABASE_URL: z.string().startsWith('postgres'),
  DATABASE_CA: z.string().optional(),
  CHAVE_CRIPTOGRAFIA: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'precisa ter 32 bytes em base64'),
  N8N_WEBHOOK_SECRET: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  GOOGLE_CLIENT_ID: z.string().min(1).optional().or(z.literal('').transform(() => undefined)),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional().or(z.literal('').transform(() => undefined)),
});
let lido: z.infer<typeof formato> | undefined;
export function env() {
  if (lido) return lido;
  const r = formato.safeParse(process.env);
  if (!r.success) throw new Error(`Configuração incompleta no .env.local: ${r.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  return (lido = r.data);
}

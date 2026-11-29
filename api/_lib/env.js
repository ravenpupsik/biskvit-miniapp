import { createClient } from '@supabase/supabase-js';

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export const methodNotAllowed = (allow) => json({ error: 'method_not_allowed', allow }, 405);

// понятная ошибка, если Аблайхан ещё не добавил секреты в Vercel
export function missingEnv(names) {
  const missing = names.filter((n) => !process.env[n]);
  if (!missing.length) return null;
  return json(
    {
      error: 'missing_env',
      missing,
      message: `Не заданы переменные окружения: ${missing.join(', ')}. Добавь их в Vercel → Settings → Environment Variables и сделай Redeploy.`,
    },
    500
  );
}

export const shop = () => ({
  address: process.env.SHOP_ADDRESS || 'Астана, ул. Кенесары 40',
  phone: process.env.SHOP_PHONE || '+77000000000',
});

export function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return null;
}

let client;
export function supabaseAdmin() {
  if (!client) {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    client = createClient(url, process.env.SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

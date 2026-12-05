import { createClient } from '@supabase/supabase-js';
import { SHOP, PAYMENT } from '../../shared/config.js';

// без Supabase (локальный `npm run dev` без ключей) данные живут в памяти процесса
export const memoryMode = () => process.env.STORE === 'memory';

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export const methodNotAllowed = (allow) => json({ error: 'method_not_allowed', allow }, 405);

// понятная ошибка, если Аблайхан ещё не добавил секреты в Vercel
export function missingEnv(names) {
  const missing = names.filter((n) => !process.env[n] && !(n === 'SUPABASE_SECRET_KEY' && memoryMode()));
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

const env = (name, fallback) => process.env[name] || fallback;

export const shop = () => ({
  ...SHOP,
  name: env('SHOP_NAME', SHOP.name),
  city: env('SHOP_CITY', SHOP.city),
  address: env('SHOP_ADDRESS', SHOP.address),
  hours: env('SHOP_HOURS', SHOP.hours),
  phone: env('SHOP_PHONE', SHOP.phone),
  twoGisUrl: env('SHOP_2GIS_URL', SHOP.twoGisUrl),
  logoUrl: env('SHOP_LOGO_URL', SHOP.logoUrl),
});

export const payment = () => ({
  prepayPercent: Number(env('PREPAY_PERCENT', PAYMENT.prepayPercent)),
  kaspiPhone: env('KASPI_PHONE', PAYMENT.kaspiPhone),
  kaspiName: env('KASPI_NAME', PAYMENT.kaspiName),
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

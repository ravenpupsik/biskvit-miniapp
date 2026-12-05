import { webhookCallback } from 'grammy';
import { json, missingEnv, appUrl, shop, payment } from './_lib/env.js';
import { createBot } from './_lib/bot.js';
import { getStore } from './_lib/store.js';

let handler;

export function GET() {
  return json({ ok: true, message: 'Вебхук бота. Telegram шлёт сюда POST.' });
}

export async function POST(request) {
  const miss = missingEnv(['BOT_TOKEN', 'SUPABASE_SECRET_KEY', 'WEBHOOK_SECRET']);
  if (miss) return miss;
  if (!handler) {
    const bot = createBot(process.env.BOT_TOKEN, {
      store: getStore(),
      adminId: process.env.ADMIN_ID,
      appUrl: appUrl(),
      shop: shop(),
      payment: payment(),
    });
    handler = webhookCallback(bot, 'std/http', { secretToken: process.env.WEBHOOK_SECRET, timeoutMilliseconds: 9000 });
  }
  return handler(request);
}

// Бот для локального запуска (long polling) — подключается из vite.config.js при BOT_POLLING=1.
// Снимает вебхук с бота, поэтому используйте отдельного тестового бота, а не боевого.
import { createBot } from '../api/_lib/bot.js';
import { getStore } from '../api/_lib/store.js';
import { shop, payment, appUrl } from '../api/_lib/env.js';

export async function startPolling() {
  if (globalThis.__biskvitBot) return;
  const bot = createBot(process.env.BOT_TOKEN, {
    store: getStore(),
    adminId: process.env.ADMIN_ID,
    appUrl: appUrl()?.startsWith('https://') ? appUrl() : null,
    shop: shop(),
    payment: payment(),
  });
  globalThis.__biskvitBot = bot;
  await bot.api.deleteWebhook();
  bot.start({ onStart: (me) => console.log(`  Бот @${me.username} запущен локально (polling)\n`) });
}

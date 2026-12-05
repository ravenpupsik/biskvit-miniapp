import { Api } from 'grammy';
import { timingSafeEqual } from 'node:crypto';
import { json, missingEnv, appUrl } from './_lib/env.js';

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// Открыть один раз после добавления токена: /api/setup?key=WEBHOOK_SECRET
export async function GET(request) {
  const miss = missingEnv(['BOT_TOKEN', 'WEBHOOK_SECRET']);
  if (miss) return miss;
  const key = new URL(request.url).searchParams.get('key') || '';
  if (!same(key, process.env.WEBHOOK_SECRET)) return json({ error: 'forbidden', message: 'Неверный key' }, 403);
  const url = appUrl();
  if (!url) return json({ error: 'missing_env', missing: ['APP_URL'] }, 500);

  const api = new Api(process.env.BOT_TOKEN);
  const out = { app_url: url };
  const step = async (name, fn) => {
    try {
      out[name] = (await fn()) ?? true;
    } catch (e) {
      out[name] = { error: e.description || e.message };
    }
  };
  await step('bot', async () => {
    const me = await api.getMe();
    return `@${me.username}`;
  });
  await step('webhook', () =>
    api.setWebhook(`${url}/api/bot`, {
      secret_token: process.env.WEBHOOK_SECRET,
      drop_pending_updates: true,
      allowed_updates: ['message', 'callback_query'],
    })
  );
  await step('menu_button', () =>
    api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Магазин', web_app: { url } } })
  );
  const client = [{ command: 'start', description: 'Открыть кондитерскую' }];
  await step('commands', () => api.setMyCommands(client));
  if (process.env.ADMIN_ID) {
    await step('admin_commands', () =>
      api.setMyCommands(
        [
          ...client,
          { command: 'orders', description: 'Заявки' },
          { command: 'catalog', description: 'Товары: цена, наличие, скрыть, удалить' },
          { command: 'add', description: 'Добавить товар' },
          { command: 'slots', description: 'Выходные и время самовывоза' },
          { command: 'cancel', description: 'Прервать текущий шаг' },
        ],
        { scope: { type: 'chat', chat_id: Number(process.env.ADMIN_ID) } }
      )
    );
  }
  await step('webhook_info', async () => {
    const i = await api.getWebhookInfo();
    return { url: i.url, pending: i.pending_update_count, last_error: i.last_error_message || null };
  });
  const ok = ['bot', 'webhook', 'menu_button', 'commands'].every((k) => !(out[k] && typeof out[k] === 'object' && 'error' in out[k]));
  if (out.admin_commands?.error) out.admin_commands_hint = 'Напиши боту /start с аккаунта кондитера и открой эту ссылку ещё раз';
  return json({ ok, ...out }, ok ? 200 : 502);
}

export function POST() {
  return json({ error: 'method_not_allowed', allow: ['GET'] }, 405);
}

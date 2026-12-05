import { Api } from 'grammy';
import { validateInitData } from './initdata.js';
import { json, missingEnv } from './env.js';

// общая часть /api/order и /api/upload: env + подпись Telegram
export function authorize(request) {
  const initData = request.headers.get('x-init-data') || '';
  if (!initData && process.env.DEV_API === '1') return devAuth();
  const miss = missingEnv(['BOT_TOKEN', 'SUPABASE_SECRET_KEY']);
  if (miss) return { error: miss };
  try {
    const { user } = validateInitData(initData, process.env.BOT_TOKEN);
    return { user, api: new Api(process.env.BOT_TOKEN) };
  } catch (e) {
    return { error: json({ error: 'unauthorized', message: e.message }, 401) };
  }
}

// Только для `npm run dev` (флаг ставит vite.config.js): мини-апп в обычном браузере без подписи Telegram.
// Заявка идёт от имени кондитера, так что уведомления «клиенту» тоже придут ему.
function devAuth() {
  const user = { id: Number(process.env.ADMIN_ID) || 1, first_name: 'Тест', username: null };
  return { user, api: process.env.BOT_TOKEN ? new Api(process.env.BOT_TOKEN) : consoleApi() };
}

// без BOT_TOKEN сообщения не отправляются, а печатаются в консоль dev-сервера
function consoleApi() {
  let mid = 1000;
  return new Proxy({}, {
    get: (_, method) => method === 'then' ? undefined : async (chatId, payload, extra) => {
      const text = typeof payload === 'string' ? payload : extra?.caption || '[фото]';
      console.log(`\n[бот → ${chatId}] ${method}\n${text}\n`);
      return { message_id: ++mid };
    },
  });
}

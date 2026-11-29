import { Api } from 'grammy';
import { validateInitData } from './initdata.js';
import { json, missingEnv } from './env.js';

// общая часть /api/order и /api/upload: env + подпись Telegram
export function authorize(request) {
  const miss = missingEnv(['BOT_TOKEN', 'SUPABASE_SECRET_KEY']);
  if (miss) return { error: miss };
  const initData = request.headers.get('x-init-data') || '';
  try {
    const { user } = validateInitData(initData, process.env.BOT_TOKEN);
    return { user, api: new Api(process.env.BOT_TOKEN) };
  } catch (e) {
    return { error: json({ error: 'unauthorized', message: e.message }, 401) };
  }
}

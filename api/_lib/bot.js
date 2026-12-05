import { Bot, Composer, InlineKeyboard } from 'grammy';
import { randomUUID } from 'node:crypto';
import { readyLabel } from '../../shared/rules.js';
import { SHOP, PAYMENT, fullAddress } from '../../shared/config.js';
import { registerOrders } from './bot-orders.js';
import { registerCatalog } from './bot-catalog.js';
import { registerSlots } from './bot-slots.js';

const STATE_TTL = 60 * 60 * 1000; // незавершённый диалог (/add, ввод цены) забывается через час

// Бот на вебхуке без памяти между запросами: заявки, каталог и шаги диалогов хранятся в базе.
export function createBot(token, { store, adminId, appUrl, shop = {}, payment = {}, botConfig, downloadFile, now } = {}) {
  const bot = new Bot(token, botConfig);
  const S = { ...SHOP, ...shop };
  const P = { ...PAYMENT, ...payment };
  const isAdmin = (ctx) => String(ctx.from?.id) === String(adminId);
  const openKb = () => (appUrl ? new InlineKeyboard().webApp('🎂 Открыть кондитерскую', appUrl) : undefined);

  const download = downloadFile || (async (path) => {
    const r = await fetch(`https://api.telegram.org/file/bot${token}/${path}`);
    if (!r.ok) throw new Error(`Telegram file ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  });

  const steps = {}; // обработчики ответов кондитера по шагам диалога: steps[state.step](ctx, state)
  const deps = {
    store, adminId, appUrl, S, P, isAdmin, openKb, steps, now,
    onlyAdmin: (fn) => (ctx) => (isAdmin(ctx) ? fn(ctx) : ctx.answerCallbackQuery({ text: 'Нет доступа' })),
    getState: async (ctx) => {
      const st = await store.getState(ctx.chat.id);
      return st && Date.now() - (st.at || 0) < STATE_TTL ? st : null;
    },
    setState: (ctx, state) => store.setState(ctx.chat.id, { ...state, at: Date.now() }),
    clearState: (ctx) => store.setState(ctx.chat.id, null),
    async savePhoto(ctx, fileId) {
      const file = await ctx.api.getFile(fileId);
      return store.uploadCakePhoto(`${randomUUID()}.jpg`, await download(file.file_path), 'image/jpeg');
    },
  };

  bot.command('start', async (ctx) => {
    const lines = [
      `Здравствуйте! Это кондитерская «${S.name}» 🍰`,
      `Выберите торт в каталоге или опишите свой — кондитер свяжется с вами.`,
      `Самовывоз: ${fullAddress(S)}, ${S.hours}.`,
    ];
    if (isAdmin(ctx))
      lines.push(
        '',
        'Для кондитера:',
        '/orders — заявки',
        '/catalog — товары: цена, наличие, скрыть, удалить',
        '/add — добавить товар',
        '/slots — выходные и время самовывоза',
        '/cancel — прервать текущий шаг'
      );
    await ctx.reply(lines.join('\n'), { reply_markup: openKb() });
  });

  bot.command('myid', (ctx) => ctx.reply(`Твой ID: ${ctx.from.id}`));

  const h = new Composer();
  h.command('cancel', async (ctx) => {
    if (!isAdmin(ctx)) return;
    await deps.clearState(ctx);
    await ctx.reply('Отменено.');
  });
  registerOrders(h, deps);
  registerCatalog(h, deps);
  registerSlots(h, deps);

  // ответ кондитера на текущий шаг диалога (текст или фото)
  h.on('message', async (ctx, next) => {
    if (!isAdmin(ctx) || ctx.message.text?.startsWith('/')) return next();
    const st = await deps.getState(ctx);
    const step = st && steps[st.step];
    return step ? step(ctx, st) : next();
  });
  bot.use(h);

  // контакт, которым клиент поделился из мини-аппа, — номер уже подставлен в форму
  bot.on('message:contact', () => {});

  // старые или неизвестные кнопки
  bot.on('callback_query:data', (ctx) => ctx.answerCallbackQuery({ text: 'Эта кнопка уже неактуальна. Начните заново: /start' }));

  // любые другие сообщения: подсказка, где магазин
  bot.on('message', (ctx) => ctx.reply('Заказать торт можно в мини-приложении 👇', { reply_markup: openKb() }));

  bot.catch((err) => {
    const e = err.error;
    console.error('Ошибка бота:', e?.description || e?.message || e);
  });
  return bot;
}

export { readyLabel };

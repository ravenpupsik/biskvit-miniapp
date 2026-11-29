import { Bot, Composer, InlineKeyboard } from 'grammy';
import { money, dayLabelFull, readyLabel } from '../../shared/rules.js';
import { STATUS, adminText, adminKb, clientMessage } from './texts.js';

// Бот без состояния: всё хранится в Supabase, поэтому работает на вебхуке в Vercel.
export function createBot(token, { store, adminId, appUrl, shop, botConfig } = {}) {
  const bot = new Bot(token, botConfig);
  const isAdmin = (ctx) => String(ctx.from?.id) === String(adminId);

  const openKb = () => (appUrl ? new InlineKeyboard().webApp('🎂 Открыть кондитерскую', appUrl) : undefined);

  bot.command('start', async (ctx) => {
    const lines = [
      'Здравствуйте! Это кондитерская «Бисквит» 🍰',
      'Выберите торт в каталоге или опишите свой — кондитер свяжется с вами. Самовывоз: ' + shop.address + '.',
    ];
    if (isAdmin(ctx)) lines.push('', 'Для кондитера: /orders — заявки, /cakes — скрыть или показать торты.');
    await ctx.reply(lines.join('\n'), { reply_markup: openKb() });
  });

  bot.command('myid', (ctx) => ctx.reply(`Твой ID: ${ctx.from.id}`));

  const admin = new Composer();
  const ACTIONS = {
    acc: { from: 'new', to: 'accepted' },
    rej: { from: 'new', to: 'rejected' },
    rdy: { from: 'accepted', to: 'ready' },
    done: { from: 'ready', to: 'done' },
  };

  async function refresh(ctx, o) {
    const opts = { reply_markup: adminKb(o) };
    try {
      if (ctx.callbackQuery.message?.photo) await ctx.editMessageCaption({ caption: adminText(o), ...opts });
      else await ctx.editMessageText(adminText(o), opts);
    } catch {}
  }

  admin.callbackQuery(/^(acc|rej|rdy|done)_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCallbackQuery({ text: 'Нет доступа' });
    const act = ACTIONS[ctx.match[1]];
    const id = Number(ctx.match[2]);
    const updated = await store.transition(id, act.from, act.to);
    if (!updated) {
      const o = await store.getOrder(id);
      if (!o) return ctx.answerCallbackQuery({ text: 'Заявка не найдена' });
      await ctx.answerCallbackQuery({ text: `Статус уже: ${STATUS[o.status]?.ru || o.status}` });
      return refresh(ctx, o);
    }
    await ctx.answerCallbackQuery({ text: `Статус: ${STATUS[updated.status].ru}` });
    await refresh(ctx, updated);
    const msg = clientMessage(updated, shop);
    if (!msg) return;
    try {
      await ctx.api.sendMessage(updated.tg_user_id, msg.text, { reply_markup: msg.reply_markup });
    } catch (e) {
      await ctx.reply(`Клиенту не дошло уведомление (возможно, он заблокировал бота): ${e.description || e.message}`);
    }
  });

  // --- /orders ---
  const FILTERS = {
    all: { label: 'Все', status: null },
    new: { label: '🆕 Новые', status: 'new' },
    acc: { label: '✅ Принятые', status: 'accepted' },
    rdy: { label: '🎉 Готовые', status: 'ready' },
    done: { label: '📦 Выданные', status: 'done' },
    rej: { label: '❌ Отклонённые', status: 'rejected' },
  };

  async function ordersView(key) {
    const k = FILTERS[key] ? key : 'all';
    const f = FILTERS[k];
    const list = await store.listOrders(f.status, 20);
    const lines = list.map((o) => {
      const what = o.type === 'custom' ? '🎨 на заказ' : o.cake_name;
      return `${STATUS[o.status]?.icon || ''} №${o.id} · ${what} · ${o.name} · ${dayLabelFull(o.pickup_date)} ${o.pickup_slot}`;
    });
    const text = `📋 Заявки: ${f.label} (последние ${list.length})\n\n${lines.join('\n') || 'Пока пусто'}`;
    const kb = new InlineKeyboard();
    Object.entries(FILTERS).forEach(([key2, v], i) => {
      kb.text(key2 === k ? `• ${v.label}` : v.label, `of_${key2}`);
      if (i % 3 === 2) kb.row();
    });
    return { text, kb };
  }

  admin.command('orders', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const v = await ordersView('all');
    await ctx.reply(v.text, { reply_markup: v.kb });
  });

  admin.callbackQuery(/^of_(\w+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCallbackQuery({ text: 'Нет доступа' });
    await ctx.answerCallbackQuery();
    const v = await ordersView(ctx.match[1]);
    try {
      await ctx.editMessageText(v.text, { reply_markup: v.kb });
    } catch {}
  });

  // --- /cakes ---
  const CAKES_TEXT = 'Торты в каталоге. Нажми, чтобы скрыть или показать:\n👁 виден клиентам · 🙈 скрыт\n\nНовый торт добавляется в таблице cakes в Supabase.';
  async function cakesKb() {
    const kb = new InlineKeyboard();
    for (const c of await store.listCakes()) {
      const p = c.sold_by_weight ? `${money(c.price)}/кг` : money(c.price);
      kb.text(`${c.hidden ? '🙈' : '👁'} ${c.name} · ${p}`, `tg_${c.id}`).row();
    }
    return kb;
  }

  admin.command('cakes', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const kb = await cakesKb();
    if (!kb.inline_keyboard.length) return ctx.reply('Тортов пока нет. Добавь их в таблицу cakes в Supabase.');
    await ctx.reply(CAKES_TEXT, { reply_markup: kb });
  });

  admin.callbackQuery(/^tg_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCallbackQuery({ text: 'Нет доступа' });
    const cake = await store.toggleCake(Number(ctx.match[1]));
    if (!cake) return ctx.answerCallbackQuery({ text: 'Торт не найден' });
    await ctx.answerCallbackQuery({ text: cake.hidden ? `«${cake.name}» скрыт` : `«${cake.name}» снова в каталоге` });
    try {
      await ctx.editMessageReplyMarkup({ reply_markup: await cakesKb() });
    } catch {}
  });

  bot.use(admin);

  // старые или неизвестные кнопки
  bot.on('callback_query:data', (ctx) => ctx.answerCallbackQuery({ text: 'Эта кнопка уже неактуальна. Начните заново: /start' }));

  // любые другие сообщения: подсказка, где магазин
  bot.on('message', (ctx) =>
    ctx.reply('Заказать торт можно в мини-приложении 👇', { reply_markup: openKb() })
  );

  bot.catch((err) => {
    const e = err.error;
    console.error('Ошибка бота:', e?.description || e?.message || e);
  });
  return bot;
}

export { readyLabel };

import { InlineKeyboard } from 'grammy';
import { CATEGORIES, readyLabel, unitPrice } from '../../shared/rules.js';
import { parseMoney } from './texts.js';

const ON_ORDER_DAYS = 2; // «Под заказ» = готовим 2 дня
const NAME_MAX = 60;
const priceWord = (category) => (category === 'Бенто' ? 'за 1 шт.' : 'за 1 кг');

async function listView(store) {
  const cakes = await store.listCakes();
  const kb = new InlineKeyboard();
  for (const c of cakes) kb.text(`${c.hidden ? '🙈' : '👁'}${c.ready_days ? '⏳' : '✅'} ${c.name} · ${unitPrice(c)}`, `cv_${c.id}`).row();
  kb.text('➕ Добавить товар', 'cadd');
  const text = cakes.length
    ? `🗂 Каталог: ${cakes.length} шт.\nНажмите на товар, чтобы изменить цену, наличие или видимость.\n\n👁 виден · 🙈 скрыт · ✅ в наличии · ⏳ под заказ`
    : 'В каталоге пока пусто. Добавьте первый товар 👇';
  return { text, kb };
}

function cardView(c) {
  const text = [
    `🎂 ${c.name}`,
    `Категория: ${c.category}`,
    `Цена: ${unitPrice(c)}`,
    `Наличие: ${readyLabel(c.ready_days)}`,
    `В каталоге: ${c.hidden ? '🙈 скрыт' : '👁 виден клиентам'}`,
  ].join('\n');
  const kb = new InlineKeyboard()
    .text('💰 Изменить цену', `cp_${c.id}`)
    .text(c.ready_days ? '✅ → В наличии' : '⏳ → Под заказ', `cr_${c.id}`)
    .row()
    .text(c.hidden ? '👁 Показать' : '🙈 Скрыть', `ch_${c.id}`)
    .text('🗑 Удалить', `cd_${c.id}`)
    .row()
    .text('⬅️ Все товары', 'cl');
  return { text, kb };
}

const statusKb = () => new InlineKeyboard().text('✅ В наличии', 'as_0').text(`⏳ Под заказ · ${ON_ORDER_DAYS} дня`, `as_${ON_ORDER_DAYS}`);

export function registerCatalog(h, { store, isAdmin, onlyAdmin, steps, getState, setState, clearState, savePhoto }) {
  const show = (ctx, v) => ctx.editMessageText(v.text, { reply_markup: v.kb }).catch(() => {});

  async function sendList(ctx) {
    const v = await listView(store);
    await ctx.reply(v.text, { reply_markup: v.kb });
  }
  h.command(['catalog', 'cakes'], (ctx) => isAdmin(ctx) && sendList(ctx));

  h.callbackQuery('cl', onlyAdmin(async (ctx) => {
    await ctx.answerCallbackQuery();
    await show(ctx, await listView(store));
  }));

  // открыть товар или применить к нему действие
  const withCake = (fn) => onlyAdmin(async (ctx) => {
    const cake = await store.getCake(Number(ctx.match[1]));
    if (!cake) {
      await ctx.answerCallbackQuery({ text: 'Товар не найден' });
      return show(ctx, await listView(store));
    }
    return fn(ctx, cake);
  });

  h.callbackQuery(/^cv_(\d+)$/, withCake(async (ctx, c) => {
    await ctx.answerCallbackQuery();
    await show(ctx, cardView(c));
  }));

  h.callbackQuery(/^cr_(\d+)$/, withCake(async (ctx, c) => {
    const upd = await store.updateCake(c.id, { ready_days: c.ready_days ? 0 : ON_ORDER_DAYS });
    await ctx.answerCallbackQuery({ text: `«${upd.name}»: ${readyLabel(upd.ready_days)}` });
    await show(ctx, cardView(upd));
  }));

  h.callbackQuery(/^ch_(\d+)$/, withCake(async (ctx, c) => {
    const upd = await store.updateCake(c.id, { hidden: !c.hidden });
    await ctx.answerCallbackQuery({ text: upd.hidden ? `«${upd.name}» скрыт из каталога` : `«${upd.name}» снова в каталоге` });
    await show(ctx, cardView(upd));
  }));

  h.callbackQuery(/^cd_(\d+)$/, withCake(async (ctx, c) => {
    await ctx.answerCallbackQuery();
    await show(ctx, {
      text: `Удалить «${c.name}»?\nТовар исчезнет из каталога и из этого списка. Старые заявки с ним сохранятся.`,
      kb: new InlineKeyboard().text('🗑 Да, удалить', `cdy_${c.id}`).text('Отмена', `cv_${c.id}`),
    });
  }));

  h.callbackQuery(/^cdy_(\d+)$/, withCake(async (ctx, c) => {
    await store.updateCake(c.id, { deleted: true, hidden: true });
    await ctx.answerCallbackQuery({ text: `«${c.name}» удалён` });
    await show(ctx, await listView(store));
  }));

  // --- смена цены: кнопка → кондитер пишет число ---
  h.callbackQuery(/^cp_(\d+)$/, withCake(async (ctx, c) => {
    await ctx.answerCallbackQuery();
    await setState(ctx, { step: 'price', cakeId: c.id });
    await ctx.reply(`Новая цена «${c.name}» ${priceWord(c.category)} (сейчас ${unitPrice(c)}).\nНапишите число, например 12500. /cancel — отмена`);
  }));

  steps.price = async (ctx, st) => {
    const n = parseMoney(ctx.message.text);
    if (!n) return ctx.reply('Нужна цена числом, например 12500. /cancel — отмена');
    await clearState(ctx);
    const c = await store.updateCake(st.cakeId, { price: n });
    if (!c) return ctx.reply('Товар не найден — возможно, его уже удалили. /catalog');
    const v = cardView(c);
    await ctx.reply(`✅ Цена обновлена, в мини-аппе — через несколько секунд.\n\n${v.text}`, { reply_markup: v.kb });
  };

  // --- /add: название → категория → цена → фото → статус ---
  async function startAdd(ctx) {
    await setState(ctx, { step: 'add', stage: 'name', draft: {} });
    await ctx.reply('Новый товар.\nШаг 1 из 5. Как называется торт?\n\n/cancel — отмена');
  }
  h.command('add', (ctx) => isAdmin(ctx) && startAdd(ctx));
  h.callbackQuery('cadd', onlyAdmin(async (ctx) => {
    await ctx.answerCallbackQuery();
    await startAdd(ctx);
  }));

  const addState = async (ctx, stage) => {
    const st = await getState(ctx);
    if (st?.step === 'add' && st.stage === stage) return st;
    await ctx.answerCallbackQuery({ text: 'Эта кнопка уже неактуальна. Начните заново: /add' });
    return null;
  };

  h.callbackQuery(/^ac_(\d+)$/, onlyAdmin(async (ctx) => {
    const st = await addState(ctx, 'category');
    const category = CATEGORIES[Number(ctx.match[1])];
    if (!st || !category) return;
    await ctx.answerCallbackQuery();
    await setState(ctx, { ...st, stage: 'price', draft: { ...st.draft, category } });
    await ctx.editMessageText(`Категория: ${category}`).catch(() => {});
    await ctx.reply(`Шаг 3 из 5. Цена ${priceWord(category)} в тенге? Например 12500`);
  }));

  h.callbackQuery(/^as_(\d+)$/, onlyAdmin(async (ctx) => {
    const st = await addState(ctx, 'status');
    if (!st) return;
    await ctx.answerCallbackQuery();
    const d = st.draft;
    const sort = Math.max(0, ...(await store.listCakes()).map((c) => c.sort || 0)) + 10;
    const cake = await store.insertCake({
      name: d.name, category: d.category, price: d.price, photo_url: d.photo_url,
      sold_by_weight: d.category !== 'Бенто', ready_days: Number(ctx.match[1]), description: null, hidden: false, sort,
    });
    await clearState(ctx);
    await ctx.editMessageText(`Наличие: ${readyLabel(cake.ready_days)}`).catch(() => {});
    const v = cardView(cake);
    await ctx.reply(`✅ Товар добавлен и уже виден в мини-аппе.\n\n${v.text}`, { reply_markup: v.kb });
  }));

  steps.add = async (ctx, st) => {
    const m = ctx.message;
    const text = m.text?.trim();
    const next = (stage, draft) => setState(ctx, { ...st, stage, draft: { ...st.draft, ...draft } });
    switch (st.stage) {
      case 'name': {
        if (!text || text.length > NAME_MAX) return ctx.reply(`Напишите название текстом, до ${NAME_MAX} символов.`);
        await next('category', { name: text });
        const kb = new InlineKeyboard();
        CATEGORIES.forEach((c, i) => kb.text(c, `ac_${i}`));
        return ctx.reply('Шаг 2 из 5. Категория?', { reply_markup: kb });
      }
      case 'price': {
        const n = parseMoney(text);
        if (!n) return ctx.reply('Нужна цена числом, например 12500.');
        await next('photo', { price: n });
        return ctx.reply('Шаг 4 из 5. Пришлите фото торта (лучше квадратное, при хорошем свете).');
      }
      case 'photo': {
        const doc = m.document?.mime_type?.startsWith('image/') ? m.document : null;
        const fileId = m.photo?.at(-1)?.file_id || doc?.file_id;
        if (!fileId) return ctx.reply('Нужна фотография — пришлите её как фото.');
        let url;
        try {
          url = await savePhoto(ctx, fileId);
        } catch (e) {
          console.error('cake photo upload', e.message);
          return ctx.reply('Не получилось сохранить фото, пришлите ещё раз.');
        }
        await next('status', { photo_url: url });
        return ctx.reply('Шаг 5 из 5. Торт есть в наличии или готовится под заказ?', { reply_markup: statusKb() });
      }
      default:
        return ctx.reply('Выберите вариант кнопкой выше или /cancel, чтобы отменить.');
    }
  };
}

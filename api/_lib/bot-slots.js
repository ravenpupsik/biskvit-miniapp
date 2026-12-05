import { InlineKeyboard } from 'grammy';
import { SLOTS, DAYS_AHEAD, CUSTOM_MIN_DAYS, isBlocked, shopNow, dateKey, dayLabelFull } from '../../shared/rules.js';

// столько дней вперёд клиент может выбрать (7 дней + 2 дня на «под заказ»)
const DAYS_SHOWN = DAYS_AHEAD + CUSTOM_MIN_DAYS;
const DATE = '(\\d{4}-\\d{2}-\\d{2})';

function upcoming(now) {
  const t = shopNow(now);
  return Array.from({ length: DAYS_SHOWN }, (_, i) =>
    dateKey(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + i)))
  );
}

const dayClosed = (blocks, day) => blocks.some((b) => b.day === day && b.slot === '*');

function dayIcon(blocks, day) {
  if (dayClosed(blocks, day)) return '⛔';
  const off = SLOTS.filter((s) => isBlocked(blocks, day, s)).length;
  return off === SLOTS.length ? '⛔' : off ? '◐' : '✅';
}

function homeView(blocks, now) {
  const kb = new InlineKeyboard();
  upcoming(now).forEach((day, i) => {
    kb.text(`${dayIcon(blocks, day)} ${dayLabelFull(day)}${i === 0 ? ' · сегодня' : ''}`, `sd_${day}`);
    if (i % 2 === 1) kb.row();
  });
  kb.row();
  SLOTS.forEach((s, i) => kb.text(`${isBlocked(blocks, '*', s) ? '⛔' : '✅'} ${s} · каждый день`, `sg_${i}`).row());
  const text = [
    '🗓 Самовывоз: дни и время',
    '',
    'Нажмите на день, чтобы сделать его выходным или закрыть отдельные интервалы.',
    'Нижние кнопки включают и выключают интервал сразу для всех дней.',
    '',
    '✅ открыт · ◐ частично · ⛔ закрыт',
  ].join('\n');
  return { text, kb };
}

function dayView(blocks, day) {
  const closed = dayClosed(blocks, day);
  const kb = new InlineKeyboard().text(closed ? '🔓 Открыть день' : '⛔ Сделать выходным', `sdt_${day}`).row();
  if (!closed) {
    SLOTS.forEach((s, i) => {
      if (isBlocked(blocks, '*', s)) kb.text(`⛔ ${s} · выкл. для всех дней`, `sg_${i}_${day}`).row();
      else kb.text(`${isBlocked(blocks, day, s) ? '⛔' : '✅'} ${s}`, `sst_${day}_${i}`).row();
    });
  }
  kb.text('⬅️ Все дни', 'sh');
  const text = `🗓 ${dayLabelFull(day)}\n\n${
    closed ? '⛔ Выходной — заказы на этот день не принимаются.' : 'Нажмите на интервал, чтобы закрыть или открыть его.'
  }`;
  return { text, kb };
}

export function registerSlots(h, { store, isAdmin, onlyAdmin, now = () => Date.now() }) {
  const show = (ctx, v) => ctx.editMessageText(v.text, { reply_markup: v.kb }).catch(() => {});
  const home = async () => homeView(await store.listBlocks(), now());
  const day = async (d) => dayView(await store.listBlocks(), d);

  h.command('slots', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const v = await home();
    await ctx.reply(v.text, { reply_markup: v.kb });
  });

  h.callbackQuery('sh', onlyAdmin(async (ctx) => {
    await ctx.answerCallbackQuery();
    await show(ctx, await home());
  }));

  h.callbackQuery(new RegExp(`^sd_${DATE}$`), onlyAdmin(async (ctx) => {
    await ctx.answerCallbackQuery();
    await show(ctx, await day(ctx.match[1]));
  }));

  h.callbackQuery(new RegExp(`^sdt_${DATE}$`), onlyAdmin(async (ctx) => {
    const d = ctx.match[1];
    const closed = await store.toggleBlock(d, '*');
    await ctx.answerCallbackQuery({ text: `${dayLabelFull(d)}: ${closed ? 'выходной' : 'открыт'}` });
    await show(ctx, await day(d));
  }));

  h.callbackQuery(new RegExp(`^sst_${DATE}_(\\d)$`), onlyAdmin(async (ctx) => {
    const [, d, i] = ctx.match;
    const slot = SLOTS[Number(i)];
    if (!slot) return ctx.answerCallbackQuery();
    const closed = await store.toggleBlock(d, slot);
    await ctx.answerCallbackQuery({ text: `${dayLabelFull(d)}, ${slot}: ${closed ? 'закрыт' : 'открыт'}` });
    await show(ctx, await day(d));
  }));

  h.callbackQuery(new RegExp(`^sg_(\\d)(?:_${DATE})?$`), onlyAdmin(async (ctx) => {
    const [, i, d] = ctx.match;
    const slot = SLOTS[Number(i)];
    if (!slot) return ctx.answerCallbackQuery();
    const closed = await store.toggleBlock('*', slot);
    await ctx.answerCallbackQuery({ text: `${slot}: ${closed ? 'выключен для всех дней' : 'снова доступен'}` });
    await show(ctx, d ? await day(d) : await home());
  }));
}

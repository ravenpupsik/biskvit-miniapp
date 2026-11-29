import { describe, it, expect } from 'vitest';
import { createBot } from '../api/_lib/bot.js';
import { memStore, fakeApi } from './memstore.js';

const ADMIN = 896827305;
const shop = { address: 'Астана, ул. Кенесары 40', phone: '+77000000000' };
let uid = 1;

function setup() {
  const store = memStore();
  store.orders.push({ id: 1, tg_user_id: 555, name: 'Аня', tg_username: 'anya', phone: '+77001234567', type: 'ready', cake_name: 'Медовик', weight: 1, price: 9800, pickup_date: '2026-11-11', pickup_slot: '16:00–18:00', status: 'new', photo_path: null });
  const f = fakeApi();
  const bot = createBot('1:FAKE', { store, adminId: String(ADMIN), appUrl: 'https://biskvit.example', shop, botConfig: { botInfo: { id: 1, is_bot: true, first_name: 'Б', username: 'biskvit_bot', can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false } } });
  bot.api.config.use(f.transformer);
  const from = (id) => ({ id, is_bot: false, first_name: 'X' });
  const msg = (id, text) => bot.handleUpdate({ update_id: uid++, message: { message_id: uid, date: 0, chat: { id, type: 'private' }, from: from(id), text, entities: text.startsWith('/') ? [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] : undefined } });
  const press = (id, data, photo = false) =>
    bot.handleUpdate({ update_id: uid++, callback_query: { id: String(uid), from: from(id), chat_instance: '1', data, message: { message_id: 101, date: 0, chat: { id, type: 'private' }, ...(photo ? { photo: [{ file_id: 'x', file_unique_id: 'y', width: 1, height: 1 }], caption: 'c' } : { text: 't' }) } } });
  return { store, f, msg, press };
}
const last = (f, m) => f.calls.filter((c) => c.method === m).at(-1);

describe('бот', () => {
  it('/start с кнопкой мини-аппа', async () => {
    const { f, msg } = setup();
    await msg(555, '/start');
    const r = last(f, 'sendMessage');
    expect(r.payload.reply_markup.inline_keyboard[0][0]).toEqual({ text: '🎂 Открыть кондитерскую', web_app: { url: 'https://biskvit.example' } });
    expect(r.payload.text).not.toMatch(/orders/);
    await msg(ADMIN, '/start');
    expect(last(f, 'sendMessage').payload.text).toMatch(/\/orders/);
  });

  it('полный цикл статусов + уведомления клиенту', async () => {
    const { store, f, press } = setup();
    await press(ADMIN, 'acc_1');
    expect(store.orders[0].status).toBe('accepted');
    expect(last(f, 'editMessageText').payload.reply_markup.inline_keyboard[0][0].callback_data).toBe('rdy_1');
    expect(last(f, 'sendMessage').payload).toMatchObject({ chat_id: 555 });
    expect(last(f, 'sendMessage').payload.text).toMatch(/принята/);

    await press(ADMIN, 'acc_1'); // повторное нажатие
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Статус уже: принята');

    await press(ADMIN, 'rdy_1', true); // сообщение с фото: правим подпись
    expect(last(f, 'editMessageCaption').payload.caption).toMatch(/Статус: готова/);
    expect(last(f, 'sendMessage').payload.text).toMatch(/Кенесары 40/);

    await press(ADMIN, 'done_1');
    expect(store.orders[0].status).toBe('done');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Спасибо за заказ №1/);
  });

  it('отклонение — WhatsApp кондитера', async () => {
    const { f, press } = setup();
    await press(ADMIN, 'rej_1');
    const m = last(f, 'sendMessage').payload;
    expect(m.text).toMatch(/отклонена/);
    expect(m.reply_markup.inline_keyboard[0][0].url).toBe('https://wa.me/77000000000');
  });

  it('чужие и старые кнопки', async () => {
    const { store, f, press } = setup();
    await press(555, 'acc_1');
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Нет доступа');
    expect(store.orders[0].status).toBe('new');
    await press(ADMIN, 'acc_99');
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Заявка не найдена');
    await press(555, 'order_3');
    expect(last(f, 'answerCallbackQuery').payload.text).toMatch(/неактуальна/);
  });

  it('/orders и фильтры, /cakes и скрытие', async () => {
    const { store, f, msg, press } = setup();
    await msg(ADMIN, '/orders');
    expect(last(f, 'sendMessage').payload.text).toMatch(/№1 · Медовик · Аня/);
    await press(ADMIN, 'of_done');
    expect(last(f, 'editMessageText').payload.text).toMatch(/Пока пусто/);
    await msg(555, '/orders');
    expect(f.calls.filter((c) => c.method === 'sendMessage')).toHaveLength(1); // клиенту ничего
    await msg(ADMIN, '/cakes');
    expect(last(f, 'sendMessage').payload.reply_markup.inline_keyboard[0][0].text).toBe('👁 Шоколадный глянец · 12 500 ₸/кг');
    await press(ADMIN, 'tg_4');
    expect(store.cakes[0].hidden).toBe(true);
    expect(last(f, 'answerCallbackQuery').payload.text).toMatch(/скрыт/);
  });

  it('/myid и обычный текст', async () => {
    const { f, msg } = setup();
    await msg(555, '/myid');
    expect(last(f, 'sendMessage').payload.text).toBe('Твой ID: 555');
    await msg(555, 'привет');
    expect(last(f, 'sendMessage').payload.reply_markup.inline_keyboard[0][0].web_app).toBeTruthy();
  });
});

import { describe, it, expect } from 'vitest';
import { createBot } from '../api/_lib/bot.js';
import { buildOrder } from '../api/_lib/order.js';
import { memStore, fakeApi } from './memstore.js';

const ADMIN = 896827305;
const shop = { address: 'Астана, ул. Кенесары 40', phone: '+77000000000' };
let uid = 1;

function setup() {
  const store = memStore();
  store.orders.push({ id: 1, tg_user_id: 555, name: 'Аня', tg_username: 'anya', phone: '+77001234567', type: 'ready', cake_name: 'Медовик', weight: 1, price: 9800, pickup_date: '2026-11-11', pickup_slot: '16:00–18:00', status: 'new', photo_path: null });
  const f = fakeApi();
  const bot = createBot('1:FAKE', {
    store, adminId: String(ADMIN), appUrl: 'https://biskvit.example', shop,
    botConfig: { botInfo: { id: 1, is_bot: true, first_name: 'Б', username: 'biskvit_bot', can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false } },
    downloadFile: async () => Buffer.from([0xff, 0xd8, 0xff]),
    now: () => NOW,
  });
  bot.api.config.use(f.transformer);
  const from = (id) => ({ id, is_bot: false, first_name: 'X' });
  const send = (id, extra) => bot.handleUpdate({ update_id: uid++, message: { message_id: uid, date: 0, chat: { id, type: 'private' }, from: from(id), ...extra } });
  const msg = (id, text) => send(id, { text, entities: text.startsWith('/') ? [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] : undefined });
  const photo = (id) => send(id, { photo: [{ file_id: 'small', file_unique_id: 's', width: 90, height: 90 }, { file_id: 'big', file_unique_id: 'b', width: 1280, height: 1280 }] });
  const press = (id, data, photo = false, mid = 101) =>
    bot.handleUpdate({ update_id: uid++, callback_query: { id: String(uid), from: from(id), chat_instance: '1', data, message: { message_id: mid, date: 0, chat: { id, type: 'private' }, ...(photo ? { photo: [{ file_id: 'x', file_unique_id: 'y', width: 1, height: 1 }], caption: 'c' } : { text: 't' }) } } });
  return { store, f, msg, press, photo };
}
const NOW = Date.UTC(2026, 10, 9, 5, 30); // Пн 9.11, 10:30 по Астане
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

  it('полный цикл: сумма, предоплата, выдача', async () => {
    const { store, f, press, msg } = setup();
    store.orders[0].admin_message_id = 101;
    const to = (id) => f.calls.filter((c) => c.method === 'sendMessage' && String(c.payload.chat_id) === String(id)).at(-1).payload;

    await press(ADMIN, 'acc_1');
    expect(store.orders[0].status).toBe('new');
    const ask = last(f, 'sendMessage').payload;
    expect(ask.text).toMatch(/Итоговая сумма/);
    expect(ask.text).toMatch(/9 800/);
    expect(ask.reply_markup.inline_keyboard[0][0].callback_data).toBe('acck_1');

    await press(ADMIN, 'acck_1', false, 200);
    expect(store.orders[0]).toMatchObject({ status: 'accepted', final_price: 9800, prepay: 4900 });
    expect(to(555).text).toMatch(/принята/);
    expect(to(555).text).toMatch(/Предоплата 50%/);
    expect(to(555).text).toMatch(/Айгуль/);
    expect(to(555).reply_markup.inline_keyboard[0][0].callback_data).toBe('paid_1');
    const card = f.calls.filter((c) => c.method === 'editMessageText' && c.payload.message_id === 101).at(-1);
    expect(card.payload.reply_markup.inline_keyboard[0][0].callback_data).toBe('pp_1');

    await press(ADMIN, 'acc_1');
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Статус уже: принята, ждём предоплату');

    await press(555, 'paid_1', false, 300);
    expect(store.orders[0].status).toBe('accepted');
    expect(store.orders[0].client_paid_at).toBeTruthy();
    expect(to(ADMIN).text).toMatch(/об оплате/);
    expect(to(ADMIN).reply_markup.inline_keyboard[0][0].callback_data).toBe('pp_1');

    await press(ADMIN, 'pp_1', false, 400);
    expect(store.orders[0].status).toBe('paid');
    expect(to(555).text).toMatch(/получена/);

    await press(ADMIN, 'rdy_1', true, 101);
    expect(store.orders[0].status).toBe('ready');
    expect(last(f, 'editMessageCaption').payload.caption).toMatch(/готов к выдаче/);
    expect(to(555).text).toMatch(/Кенесары 40/);
    expect(to(555).text).toMatch(/16:00–18:00/);
    expect(to(555).reply_markup.inline_keyboard[0][0].url).toMatch(/2gis\.kz/);

    await press(ADMIN, 'done_1', false, 101);
    expect(store.orders[0].status).toBe('done');
    expect(to(555).text).toMatch(/Спасибо, что выбрали/);

    await press(ADMIN, 'done_1', false, 101);
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Статус уже: выдан');

    store.orders.push({ id: 2, tg_user_id: 555, name: 'Мадина', phone: '+77071112233', type: 'custom', cake_name: 'Торт на заказ', weight: 2, price: null, pickup_date: '2026-11-12', pickup_slot: '12:00–14:00', status: 'new', photo_path: null, admin_message_id: 101 });
    await press(ADMIN, 'acc_2');
    await msg(ADMIN, '25 000');
    expect(store.orders[1]).toMatchObject({ status: 'accepted', final_price: 25000, prepay: 12500 });
  });

  it('отклонение с причиной — сообщение клиенту и WhatsApp', async () => {
    const { store, f, press, msg } = setup();
    store.orders[0].admin_message_id = 101;
    await press(ADMIN, 'rej_1');
    const kb = last(f, 'editMessageText').payload.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
    expect(kb).toEqual(['rjr_1_slot', 'rjr_1_cake', 'rjr_1_other', 'back_1']);
    expect(store.orders[0].status).toBe('new');

    await press(ADMIN, 'rjr_1_slot');
    expect(store.orders[0].status).toBe('rejected');
    expect(store.orders[0].reject_reason).toMatch(/слот/);
    const m = f.calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === 555).at(-1).payload;
    expect(m.text).toMatch(/не сможем/);
    expect(m.text).toMatch(/слот/);
    expect(m.reply_markup.inline_keyboard[0][0].url).toBe('https://wa.me/77000000000');

    store.orders.push({ id: 3, tg_user_id: 555, name: 'Мадина', phone: '+77071112233', type: 'custom', cake_name: 'Торт на заказ', weight: 2, price: null, pickup_date: '2026-11-12', pickup_slot: '12:00–14:00', status: 'new', photo_path: null, admin_message_id: 101 });
    await press(ADMIN, 'rej_3');
    await press(ADMIN, 'rjr_3_other');
    await msg(ADMIN, 'На эту дату кухня закрыта на учёт.');
    expect(store.orders.at(-1)).toMatchObject({ status: 'rejected', reject_reason: 'На эту дату кухня закрыта на учёт' });
    expect(f.calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === 555).at(-1).payload.text).toMatch(/кухня закрыта/);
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

  it('/orders и фильтры', async () => {
    const { f, msg, press } = setup();
    await msg(ADMIN, '/orders');
    expect(last(f, 'sendMessage').payload.text).toMatch(/№1 · Медовик · Аня/);
    await press(ADMIN, 'of_done');
    expect(last(f, 'editMessageText').payload.text).toMatch(/Пока пусто/);
    await msg(555, '/orders');
    expect(f.calls.filter((c) => c.method === 'sendMessage')).toHaveLength(1); // клиенту ничего
  });

  it('/catalog: цена, наличие, скрыть, удалить', async () => {
    const { store, f, msg, press } = setup();
    await msg(ADMIN, '/catalog');
    const kb = last(f, 'sendMessage').payload.reply_markup.inline_keyboard;
    expect(kb[0][0]).toEqual({ text: '👁✅ Шоколадный глянец · 12 500 ₸ / кг', callback_data: 'cv_4' });
    expect(kb[1][0].text).toBe('👁⏳ Медовик · 9 800 ₸ / кг');
    expect(kb[2][0].text).toBe('👁✅ Бенто клубничный · 6 500 ₸');
    expect(kb[3][0].text).toMatch(/^🙈/);
    expect(kb.at(-1)[0].callback_data).toBe('cadd');

    await press(ADMIN, 'cv_4');
    expect(last(f, 'editMessageText').payload.text).toMatch(/Цена: 12 500 ₸ \/ кг/);
    await press(ADMIN, 'cr_4');
    expect(store.cakes[0].ready_days).toBe(2);
    expect(last(f, 'answerCallbackQuery').payload.text).toMatch(/Под заказ/);
    await press(ADMIN, 'ch_4');
    expect(store.cakes[0].hidden).toBe(true);
    expect(last(f, 'answerCallbackQuery').payload.text).toMatch(/скрыт/);

    await press(ADMIN, 'cp_4');
    await msg(ADMIN, 'дорого');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Нужна цена/);
    await msg(ADMIN, '13 900 ₸');
    expect(store.cakes[0].price).toBe(13900);
    expect(last(f, 'sendMessage').payload.text).toMatch(/13 900 ₸ \/ кг/);
    await msg(ADMIN, '15000'); // диалог закончился — обычный ответ
    expect(store.cakes[0].price).toBe(13900);

    await press(ADMIN, 'cd_4');
    expect(last(f, 'editMessageText').payload.text).toMatch(/Удалить «Шоколадный глянец»/);
    await press(ADMIN, 'cdy_4');
    expect(store.cakes[0].deleted).toBe(true);
    expect((await store.listCakes()).map((c) => c.id)).not.toContain(4);
    expect(await store.getCake(4)).toBeNull(); // и заказать его уже нельзя

    await press(555, 'ch_6');
    expect(last(f, 'answerCallbackQuery').payload.text).toBe('Нет доступа');
    expect(store.cakes[1].hidden).toBe(false);
  });

  it('/add: название → категория → цена → фото → статус', async () => {
    const { store, f, msg, press, photo } = setup();
    await msg(ADMIN, '/add');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Шаг 1/);
    await msg(ADMIN, 'Наполеон');
    const kb = last(f, 'sendMessage').payload.reply_markup.inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toEqual(['Бисквитные', 'Муссовые', 'Бенто']);
    await press(ADMIN, 'ac_0');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Шаг 3.*за 1 кг/);
    await msg(ADMIN, '8 900');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Шаг 4/);
    await msg(ADMIN, 'вот');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Нужна фотография/);
    await photo(ADMIN);
    expect(last(f, 'getFile').payload.file_id).toBe('big');
    expect(last(f, 'sendMessage').payload.text).toMatch(/Шаг 5/);
    await press(ADMIN, 'as_2');
    const cake = store.cakes.at(-1);
    expect(cake).toMatchObject({ name: 'Наполеон', category: 'Бисквитные', price: 8900, sold_by_weight: true, ready_days: 2, hidden: false });
    expect(cake.photo_url).toMatch(/^data:image\/jpeg;base64,/);
    expect(last(f, 'sendMessage').payload.text).toMatch(/Товар добавлен/);
    await press(ADMIN, 'as_0');
    expect(last(f, 'answerCallbackQuery').payload.text).toMatch(/неактуальна/);

    await msg(ADMIN, '/add');
    await msg(ADMIN, '/cancel');
    expect(await store.getState(ADMIN)).toBeNull();
  });

  it('/slots: выходной, интервал на дату, интервал на все дни', async () => {
    const { store, f, msg, press } = setup();
    await msg(ADMIN, '/slots');
    expect(last(f, 'sendMessage').payload.reply_markup.inline_keyboard[0][0]).toEqual({ text: '✅ Пн 9.11 · сегодня', callback_data: 'sd_2026-11-09' });
    await press(ADMIN, 'sdt_2026-11-10');
    expect(last(f, 'editMessageText').payload.text).toMatch(/Выходной/);
    await press(ADMIN, 'sst_2026-11-11_0');
    await press(ADMIN, 'sg_3');
    expect(store.blocks).toEqual([
      { day: '2026-11-10', slot: '*' },
      { day: '2026-11-11', slot: '12:00–14:00' },
      { day: '*', slot: '18:00–20:00' },
    ]);
    await press(ADMIN, 'sh');
    const texts = last(f, 'editMessageText').payload.reply_markup.inline_keyboard.flat().map((b) => b.text);
    expect(texts).toContain('⛔ Вт 10.11');
    expect(texts).toContain('◐ Ср 11.11');
    expect(texts).toContain('⛔ 18:00–20:00 · каждый день');
    await press(ADMIN, 'sdt_2026-11-10'); // открыть обратно
    expect(store.blocks).toHaveLength(2);

    // заявка на закрытое время не пройдёт и на сервере
    const user = { id: 555, first_name: 'Аня' };
    const body = { type: 'ready', cakeId: 4, weight: 1, date: '2026-11-11', slot: '12:00–14:00', name: 'Аня', phone: '+77001234567' };
    await expect(buildOrder(body, user, store, NOW)).rejects.toThrow(/не принимает/);
    await expect(buildOrder({ ...body, slot: '14:00–16:00' }, user, store, NOW)).resolves.toBeTruthy();
  });

  it('/myid и обычный текст', async () => {
    const { f, msg } = setup();
    await msg(555, '/myid');
    expect(last(f, 'sendMessage').payload.text).toBe('Твой ID: 555');
    await msg(555, 'привет');
    expect(last(f, 'sendMessage').payload.reply_markup.inline_keyboard[0][0].web_app).toBeTruthy();
  });
});

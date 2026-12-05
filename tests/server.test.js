import { describe, it, expect } from 'vitest';
import { validateInitData, signInitData } from '../api/_lib/initdata.js';
import { buildOrder, submitOrder, BadRequest } from '../api/_lib/order.js';
import { Api } from 'grammy';
import { memStore, fakeApi } from './memstore.js';

const TOKEN = '123456:FAKE-test-token';
const NOW = Date.UTC(2026, 10, 9, 5, 30); // 10:30 Астана
const user = { id: 555, first_name: 'Аня', username: 'anya' };
const fields = (auth = Math.floor(NOW / 1000)) => ({ query_id: 'AAE', user: JSON.stringify(user), auth_date: String(auth), signature: 'sig' });

describe('initData', () => {
  it('правильная подпись', () => {
    const r = validateInitData(signInitData(fields(), TOKEN), TOKEN, { now: NOW });
    expect(r.user.id).toBe(555);
  });
  it('чужой токен / подмена', () => {
    expect(() => validateInitData(signInitData(fields(), '1:OTHER'), TOKEN, { now: NOW })).toThrow(/Подпись/);
    const s = signInitData(fields(), TOKEN).replace('555', '556');
    expect(() => validateInitData(s, TOKEN, { now: NOW })).toThrow(/Подпись/);
    expect(() => validateInitData('', TOKEN)).toThrow();
  });
  it('старше 24 часов', () => {
    const old = signInitData(fields(Math.floor(NOW / 1000) - 86401), TOKEN);
    expect(() => validateInitData(old, TOKEN, { now: NOW })).toThrow(/устарела/);
  });
});

const ok = { type: 'ready', cakeId: 4, weight: 1.5, date: '2026-11-09', slot: '12:00–14:00', name: 'Айгерим', phone: '+7 700 123 45 67', price: 1 };

describe('заявка: проверка на сервере', () => {
  it('цена считается на сервере', async () => {
    const r = await buildOrder(ok, user, memStore(), NOW);
    expect(r.price).toBe(18750);
    expect(r.phone).toBe('+77001234567');
    expect(r.cake_name).toBe('Шоколадный глянец');
  });
  const bad = async (patch) => expect(buildOrder({ ...ok, ...patch }, user, memStore(), NOW)).rejects.toBeInstanceOf(BadRequest);
  it('отказы', async () => {
    await bad({ cakeId: 10 }); // скрытый
    await bad({ cakeId: 999 });
    await bad({ weight: 3 });
    await bad({ cakeId: 6, date: '2026-11-10' }); // медовик: 2 дня
    await bad({ slot: '10:00–12:00' });
    await bad({ phone: '123' });
    await bad({ name: '' });
    await bad({ wishes: 'x'.repeat(501) });
    await bad({ date: '2026-11-20' });
  });
  it('бенто без веса', async () => {
    const r = await buildOrder({ ...ok, cakeId: 8, weight: null }, user, memStore(), NOW);
    expect(r.price).toBe(6500);
    expect(r.weight).toBeNull();
  });
  it('торт на заказ', async () => {
    const c = { type: 'custom', wishes: 'Розовый, с единорогом', weight: 3, date: '2026-11-11', slot: '14:00–16:00', name: 'Аня', phone: '87001234567', photoPath: '555/0b8c1f7e-4a5b-4c6d-8e9f-0a1b2c3d4e5f.jpg' };
    const r = await buildOrder(c, user, memStore(), NOW);
    expect(r.price).toBeNull();
    expect(r.photo_path).toBe(c.photoPath);
    await expect(buildOrder({ ...c, date: '2026-11-10' }, user, memStore(), NOW)).rejects.toThrow();
    await expect(buildOrder({ ...c, wishes: '' }, user, memStore(), NOW)).rejects.toThrow(/Опишите/);
    await expect(buildOrder({ ...c, photoPath: '777/0b8c1f7e-4a5b-4c6d-8e9f-0a1b2c3d4e5f.jpg' }, user, memStore(), NOW)).rejects.toThrow(/Фото/);
    await expect(buildOrder({ ...c, photoPath: '555/../x.jpg' }, user, memStore(), NOW)).rejects.toThrow(/Фото/);
  });
  it('отправка кондитеру с кнопками и фото', async () => {
    const store = memStore();
    const f = fakeApi();
    const api = new Api(TOKEN);
    api.config.use(f.transformer);
    const path = '555/0b8c1f7e-4a5b-4c6d-8e9f-0a1b2c3d4e5f.jpg';
    store.files.set(path, Buffer.from([0xff, 0xd8, 0xff]));
    const { order } = await submitOrder({
      body: { type: 'custom', wishes: 'Торт', weight: 2, date: '2026-11-12', slot: '12:00–14:00', name: 'Аня', phone: '+7 700 123 45 67', photoPath: path },
      user, store, api, adminId: '896827305', now: NOW,
    });
    const [admin, client] = f.calls;
    expect(admin.method).toBe('sendPhoto');
    expect(admin.payload.chat_id).toBe('896827305');
    const kb = admin.payload.reply_markup.inline_keyboard.flat();
    expect(kb.map((b) => b.callback_data || b.url)).toEqual(['acc_1', 'rej_1', 'https://t.me/anya', 'https://wa.me/77001234567']);
    expect(store.orders[0].admin_message_id).toBe(101);
    expect(client.method).toBe('sendMessage');
    expect(client.payload.chat_id).toBe(555);
    expect(client.payload.text).toMatch(/Астана, ул\. Кенесары 40/);
    expect(client.payload.text).toMatch(/Чт 12\.11, 12:00–14:00/);
    expect(client.payload.reply_markup.inline_keyboard[0][0].url).toMatch(/2gis\.kz/);
    expect(order.id).toBe(1);
  });
});

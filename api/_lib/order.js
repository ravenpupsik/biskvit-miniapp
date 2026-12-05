import { InputFile } from 'grammy';
import {
  WEIGHTS, CUSTOM_WEIGHTS, CUSTOM_MIN_DAYS, WISHES_MAX,
  price as calcPrice, checkPickup, normalizePhone, cleanName,
} from '../../shared/rules.js';
import { adminText, adminKb, clientSentMessage } from './texts.js';

export class BadRequest extends Error {}
const bad = (m) => { throw new BadRequest(m); };

// Перепроверка всей заявки на сервере. Цена считается здесь, присланной цене не верим.
export async function buildOrder(body, user, store, now = Date.now()) {
  if (!body || typeof body !== 'object') bad('Пустая заявка');
  const type = body.type === 'custom' ? 'custom' : body.type === 'ready' ? 'ready' : bad('Неизвестный тип заявки');
  const name = cleanName(body.name) ?? bad('Укажите имя (до 40 символов)');
  const phone = normalizePhone(body.phone) ?? bad('Проверьте телефон: нужен номер вида +7 7XX XXX XX XX');
  const wishesRaw = typeof body.wishes === 'string' ? body.wishes.trim() : '';
  if (wishesRaw.length > WISHES_MAX) bad('Текст слишком длинный (до 500 символов)');
  const base = {
    tg_user_id: user.id,
    tg_name: [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 64),
    tg_username: user.username || null,
    name, phone, type,
    wishes: wishesRaw || null,
    pickup_date: body.date,
    pickup_slot: body.slot,
    status: 'new',
  };
  const blocks = await store.listBlocks();

  if (type === 'ready') {
    const id = Number(body.cakeId);
    if (!Number.isInteger(id) || id <= 0) bad('Не выбран торт');
    const cake = await store.getCake(id);
    if (!cake || cake.hidden) bad('Этого торта сейчас нет в каталоге');
    let weight = null;
    if (cake.sold_by_weight) {
      weight = Number(body.weight);
      if (!WEIGHTS.includes(weight)) bad('Выберите вес');
    }
    const err = checkPickup(body.date, body.slot, cake.ready_days || 0, now, blocks);
    if (err) bad(err);
    return { ...base, cake_id: cake.id, cake_name: cake.name, weight, price: calcPrice(cake, weight ?? 1), photo_path: null };
  }

  // торт на заказ
  if (!wishesRaw) bad('Опишите торт');
  const weight = Number(body.weight);
  if (!CUSTOM_WEIGHTS.includes(weight)) bad('Выберите вес');
  const err = checkPickup(body.date, body.slot, CUSTOM_MIN_DAYS, now, blocks);
  if (err) bad(err);
  let photo_path = null;
  if (body.photoPath) {
    const re = new RegExp(`^${user.id}/[0-9a-f-]{36}\\.jpg$`);
    if (!re.test(String(body.photoPath))) bad('Фото не найдено, загрузите ещё раз');
    photo_path = body.photoPath;
  }
  return { ...base, cake_id: null, cake_name: 'Торт на заказ', weight, price: null, photo_path };
}

// Сохраняем и шлём кондитеру. Ошибка Telegram не теряет заявку.
export async function submitOrder({ body, user, store, api, adminId, now, shop }) {
  const row = await buildOrder(body, user, store, now);
  const order = await store.insertOrder(row);
  const notes = [];
  if (adminId) {
    try {
      const opts = { reply_markup: adminKb(order) };
      let msg;
      const photo = order.photo_path ? await store.downloadReference(order.photo_path) : null;
      if (photo) msg = await api.sendPhoto(adminId, new InputFile(photo, 'reference.jpg'), { caption: adminText(order), ...opts });
      else msg = await api.sendMessage(adminId, adminText(order), opts);
      await store.setAdminMessage(order.id, msg.message_id);
      order.admin_message_id = msg.message_id;
    } catch (e) {
      notes.push('admin_notify_failed');
      console.error('Не удалось отправить заявку кондитеру:', e.description || e.message);
    }
  } else notes.push('no_admin_id');
  try {
    const msg = clientSentMessage(order, shop);
    await api.sendMessage(user.id, msg.text, { reply_markup: msg.reply_markup });
  } catch (e) {
    notes.push('client_notify_failed');
  }
  return { order, notes };
}

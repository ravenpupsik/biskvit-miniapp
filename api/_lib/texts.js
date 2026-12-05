import { InlineKeyboard } from 'grammy';
import { money, dayLabelFull, kg, calcLine } from '../../shared/rules.js';
import { SHOP, PAYMENT, fullAddress } from '../../shared/config.js';

export const STATUS = {
  new: { ru: 'новая', icon: '🆕' },
  accepted: { ru: 'принята, ждём предоплату', icon: '✅' },
  paid: { ru: 'предоплата получена, в работе', icon: '💳' },
  ready: { ru: 'готов к выдаче', icon: '🎉' },
  done: { ru: 'выдан', icon: '📦' },
  rejected: { ru: 'отклонена', icon: '❌' },
};

export const REJECT_REASONS = {
  slot: 'на выбранное время нет свободного слота',
  cake: 'мы не делаем такой торт',
};

export const digits = (p) => String(p || '').replace(/\D/g, '');
export const waLink = (p) => `https://wa.me/${digits(p)}`;
const wkg = (w) => (w ? kg(w) : null);
const when = (o) => `${dayLabelFull(o.pickup_date)}, ${o.pickup_slot}`;
export const prepayOf = (sum, P = PAYMENT) => Math.ceil((sum * P.prepayPercent) / 100);

// «12 500», «12500 ₸», «12500 тг» → 12500; меньше 100 или больше 10 млн — не цена
export function parseMoney(text) {
  const s = String(text || '').replace(/[\s\u00a0\u202f₸]|тенге|тг\.?/gi, '');
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 100 && n <= 10_000_000 ? n : null;
}

export function orderLines(o) {
  const lines = [];
  if (o.type === 'custom') {
    lines.push('🎨 Торт на заказ');
    if (o.weight) lines.push(`⚖️ Вес: ${wkg(o.weight)}`);
    if (o.wishes) lines.push(`📝 Описание: ${o.wishes}`);
    if (!o.final_price) lines.push('💰 Цену подтвердит кондитер');
    if (o.photo_path) lines.push('🖼 Фото-пример прикреплено');
  } else {
    lines.push(`🎂 ${o.cake_name}`);
    lines.push(`💰 ${o.weight ? calcLine(o.price / o.weight, o.weight) : money(o.price)}`);
    if (o.wishes) lines.push(`📝 Пожелания: ${o.wishes}`);
  }
  if (o.final_price) lines.push(`💵 Итого: ${money(o.final_price)} · предоплата ${money(o.prepay)}`);
  lines.push(`📅 Самовывоз: ${when(o)}`);
  lines.push(`📱 ${o.phone}`);
  return lines;
}

export function adminText(o) {
  const s = STATUS[o.status] || {};
  const who = `👤 ${o.name}${o.tg_username ? ' @' + o.tg_username : ''}`;
  const extra = [];
  if (o.status === 'accepted' && o.client_paid_at) extra.push('💳 Клиент сообщил об оплате — проверьте Kaspi');
  if (o.status === 'rejected' && o.reject_reason) extra.push(`Причина: ${o.reject_reason}`);
  return [`${s.icon || ''} Заявка №${o.id}`, who, ...orderLines(o), '', `Статус: ${s.ru || o.status}`, ...extra].join('\n');
}

export function adminKb(o) {
  const kb = new InlineKeyboard();
  if (o.status === 'new') kb.text('✅ Принять', `acc_${o.id}`).text('❌ Отклонить', `rej_${o.id}`).row();
  if (o.status === 'accepted') kb.text('💳 Предоплата получена', `pp_${o.id}`).row().text('❌ Отклонить', `rej_${o.id}`).row();
  if (o.status === 'paid') kb.text('🎉 Готов к выдаче', `rdy_${o.id}`).row();
  if (o.status === 'ready') kb.text('📦 Выдан', `done_${o.id}`).row();
  if (o.tg_username) kb.url('💬 Telegram клиента', `https://t.me/${o.tg_username}`);
  if (o.phone) kb.url('🟢 WhatsApp клиента', waLink(o.phone));
  return kb;
}

export const rejectKb = (o) =>
  new InlineKeyboard()
    .text('Нет свободного слота', `rjr_${o.id}_slot`).row()
    .text('Не делаем такой торт', `rjr_${o.id}_cake`).row()
    .text('✏️ Другое (ввести текст)', `rjr_${o.id}_other`).row()
    .text('⬅️ Назад', `back_${o.id}`);

const pickupBlock = (o, S) => [`📍 ${fullAddress(S)}`, `🕙 ${when(o)}`];
const gisKb = (S) => new InlineKeyboard().url('🗺 Открыть в 2ГИС', S.twoGisUrl);

// сообщения клиенту при смене статуса
export function clientMessage(o, shop = {}, payment = {}) {
  const S = { ...SHOP, ...shop };
  const P = { ...PAYMENT, ...payment };
  switch (o.status) {
    case 'accepted':
      return {
        text: [
          `Заявка №${o.id} принята ✅`,
          '',
          `Сумма заказа: ${money(o.final_price)}`,
          `Предоплата ${P.prepayPercent}%: ${money(o.prepay)}`,
          '',
          'Оплатите предоплату переводом Kaspi:',
          `📱 ${P.kaspiPhone}`,
          `👤 ${P.kaspiName}`,
          `В комментарии укажите «Заказ №${o.id}».`,
          '',
          'После перевода нажмите «Я оплатил» 👇',
        ].join('\n'),
        reply_markup: new InlineKeyboard().text('✅ Я оплатил', `paid_${o.id}`),
      };
    case 'paid':
      return {
        text: [`Предоплата по заказу №${o.id} получена, спасибо! 💛`, 'Заказ в работе. Ждём вас:', ...pickupBlock(o, S)].join('\n'),
      };
    case 'ready': {
      const rest = (o.final_price || 0) - (o.prepay || 0);
      return {
        text: [
          `Заказ №${o.id} готов к выдаче 🎉`,
          '',
          ...pickupBlock(o, S),
          ...(rest > 0 ? [`💵 Остаток при получении: ${money(rest)}`] : []),
          '',
          `Если планы изменились — позвоните: ${S.phone}`,
        ].join('\n'),
        reply_markup: gisKb(S),
      };
    }
    case 'done':
      return { text: `Спасибо, что выбрали «${S.name}»! Приятного аппетита 🍰\nБудем рады видеть вас снова.` };
    case 'rejected':
      return {
        text: [
          `К сожалению, мы не сможем выполнить заявку №${o.id} 😔`,
          o.reject_reason ? `Причина: ${o.reject_reason}.` : null,
          '',
          'Будем рады помочь с другим днём или тортом — напишите нам, подберём вариант.',
        ].filter((x) => x !== null).join('\n'),
        reply_markup: new InlineKeyboard().url('💬 Написать в WhatsApp', waLink(S.phone)),
      };
  }
  return null;
}

// подтверждение клиенту сразу после заявки: состав, адрес и выбранное время
export function clientSentMessage(o, shop = {}) {
  const S = { ...SHOP, ...shop };
  const what = o.type === 'custom'
    ? [`🎨 Торт на заказ, ${wkg(o.weight)}`, '💰 Цену подтвердит кондитер']
    : [`🎂 ${o.cake_name}`, `💰 ${o.weight ? calcLine(o.price / o.weight, o.weight) : money(o.price)}`];
  return {
    text: [
      `Заявка №${o.id} отправлена ✅`,
      '',
      ...what,
      '',
      'Самовывоз:',
      ...pickupBlock(o, S),
      `Часы работы: ${S.hours}`,
      '',
      'Кондитер подтвердит заказ и пришлёт реквизиты для предоплаты. Статус заказа придёт сюда сообщением.',
    ].join('\n'),
    reply_markup: gisKb(S),
  };
}

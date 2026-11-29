import { InlineKeyboard } from 'grammy';
import { money, dayLabelFull } from '../../shared/rules.js';

export const STATUS = {
  new: { ru: 'новая', icon: '🆕' },
  accepted: { ru: 'принята', icon: '✅' },
  rejected: { ru: 'отклонена', icon: '❌' },
  ready: { ru: 'готова', icon: '🎉' },
  done: { ru: 'выдана', icon: '📦' },
};

export const digits = (p) => String(p || '').replace(/\D/g, '');
export const waLink = (p) => `https://wa.me/${digits(p)}`;
const wkg = (w) => (w ? `${Number(w)} кг` : null);

export function orderLines(o) {
  const lines = [];
  if (o.type === 'custom') {
    lines.push('🎨 Торт на заказ');
    if (o.weight) lines.push(`⚖️ Вес: ${wkg(o.weight)}`);
    if (o.wishes) lines.push(`📝 Описание: ${o.wishes}`);
    lines.push('💰 Цену подтвердит кондитер');
    if (o.photo_path) lines.push('🖼 Фото-пример прикреплено');
  } else {
    lines.push(`🎂 ${o.cake_name}${o.weight ? `, ${wkg(o.weight)}` : ''} — ${money(o.price)}`);
    if (o.wishes) lines.push(`📝 Пожелания: ${o.wishes}`);
  }
  lines.push(`📅 Самовывоз: ${dayLabelFull(o.pickup_date)}, ${o.pickup_slot}`);
  lines.push(`📱 ${o.phone}`);
  return lines;
}

export function adminText(o) {
  const s = STATUS[o.status] || {};
  const who = `👤 ${o.name}${o.tg_username ? ' @' + o.tg_username : ''}`;
  return [`${s.icon || ''} Заявка №${o.id}`, who, ...orderLines(o), '', `Статус: ${s.ru || o.status}`].join('\n');
}

export function adminKb(o) {
  const kb = new InlineKeyboard();
  if (o.status === 'new') kb.text('✅ Принять', `acc_${o.id}`).text('❌ Отклонить', `rej_${o.id}`).row();
  if (o.status === 'accepted') kb.text('🎉 Готов', `rdy_${o.id}`).row();
  if (o.status === 'ready') kb.text('📦 Выдан', `done_${o.id}`).row();
  if (o.tg_username) kb.url('💬 Telegram клиента', `https://t.me/${o.tg_username}`);
  if (o.phone) kb.url('🟢 WhatsApp клиента', waLink(o.phone));
  return kb;
}

export function clientMessage(o, shop) {
  switch (o.status) {
    case 'accepted':
      return { text: `Заявка №${o.id} принята ✅\nКондитер скоро свяжется с вами, чтобы подтвердить детали и оплату.` };
    case 'rejected':
      return {
        text: `К сожалению, заявка №${o.id} отклонена 😔\nНапишите кондитеру, подберём другой вариант.`,
        reply_markup: new InlineKeyboard().url('💬 WhatsApp', waLink(shop.phone)),
      };
    case 'ready':
      return { text: `Заказ №${o.id} готов 🎉 Можно забирать!\n📍 ${shop.address}` };
    case 'done':
      return { text: `Спасибо за заказ №${o.id}! Приятного аппетита 🍰` };
  }
  return null;
}

export const clientSentText = (o) =>
  `Заявка №${o.id} отправлена ✅\n${orderLines(o).join('\n')}\n\nКондитер свяжется с вами для подтверждения. Статус заказа придёт сюда сообщением.`;

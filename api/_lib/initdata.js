import { createHmac, timingSafeEqual } from 'node:crypto';

// Проверка подписи Telegram initData. Возвращает { user, authDate } или кидает Error.
export function validateInitData(initData, botToken, { maxAgeSec = 86400, now = Date.now() } = {}) {
  if (!initData || typeof initData !== 'string') throw new Error('Нет данных Telegram. Откройте магазин через Telegram.');
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) throw new Error('Нет подписи Telegram');
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = createHmac('sha256', secret).update(dataCheckString).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== calc.length || !timingSafeEqual(given, calc)) throw new Error('Подпись Telegram не сходится');
  const authDate = Number(params.get('auth_date'));
  if (!authDate || now / 1000 - authDate > maxAgeSec) throw new Error('Сессия устарела. Закройте и откройте магазин заново.');
  let user;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {}
  if (!user?.id) throw new Error('Нет пользователя Telegram');
  return { user, authDate };
}

// для тестов: подписать initData поддельным токеном
export function signInitData(fields, botToken) {
  const params = new URLSearchParams(fields);
  const dcs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

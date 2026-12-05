// Общие правила для мини-аппа и сервера: цены, дни, интервалы, телефон.
// Время кондитерской: Астана, UTC+5 (без перехода на летнее время).
export const SHOP_TZ_OFFSET_MIN = 5 * 60;
export const DAYS_AHEAD = 7; // Сегодня + ещё 6 дней
export const CUSTOM_MIN_DAYS = 2; // торт на заказ — не раньше чем через 2 дня
export const WEIGHTS = [1, 1.5, 2];
export const CUSTOM_WEIGHTS = [1, 1.5, 2, 3];
export const SLOTS = ['12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
export const CATEGORIES = ['Бисквитные', 'Муссовые', 'Бенто'];
export const NAME_MAX = 40;
export const WISHES_MAX = 500;

const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const pad = (n) => String(n).padStart(2, '0');

// «Сейчас» по часам кондитерской: Date, у которого UTC-поля = местное время
export function shopNow(now = Date.now()) {
  return new Date(now + SHOP_TZ_OFFSET_MIN * 60000);
}

export function dateKey(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function slotStartHour(slot) {
  return Number(String(slot).slice(0, 2));
}

// интервал на сегодня доступен, пока не наступило его начало
export function slotAvailable(slot, offset, now = Date.now()) {
  if (!SLOTS.includes(slot)) return false;
  if (offset > 0) return true;
  const t = shopNow(now);
  return t.getUTCHours() * 60 + t.getUTCMinutes() < slotStartHour(slot) * 60;
}

// Закрытые кондитером дни и интервалы: [{ day, slot }], где day — 'YYYY-MM-DD' или '*' (каждый день),
// slot — интервал из SLOTS или '*' (весь день).
export function isBlocked(blocks, day, slot) {
  return (blocks || []).some(
    (b) => !(b.day === '*' && b.slot === '*') && (b.day === day || b.day === '*') && (b.slot === slot || b.slot === '*')
  );
}

// интервалы, которые кондитер не выключил «на каждый день»
export const activeSlots = (blocks) => SLOTS.filter((s) => !isBlocked(blocks, '*', s));

export function slotOpen(slot, day, now = Date.now(), blocks = []) {
  return slotAvailable(slot, day.offset, now) && !isBlocked(blocks, day.key, slot);
}

// Дни для выбора — только те, где есть свободный интервал: [{ key, label, offset }].
// Окно — 7 дней начиная с первого возможного (для «Под заказ · 2 дня» — с послезавтра).
export function pickupDays(minDays = 0, now = Date.now(), blocks = []) {
  const t = shopNow(now);
  const res = [];
  for (let i = minDays; i < minDays + DAYS_AHEAD; i++) {
    const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + i));
    const label = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : `${WD[d.getUTCDay()]} ${d.getUTCDate()}`;
    const day = { key: dateKey(d), label, offset: i };
    if (SLOTS.some((s) => slotOpen(s, day, now, blocks))) res.push(day);
  }
  return res;
}

// смещение дня от «сегодня» по времени кондитерской, или null если дата кривая
export function dayOffset(key, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return null;
  const [y, m, d] = key.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  if (dateKey(new Date(target)) !== key) return null;
  const t = shopNow(now);
  const today = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  return Math.round((target - today) / 86400000);
}

// «Ср 11» для даты 'YYYY-MM-DD'
export function dayLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${WD[dt.getUTCDay()]} ${d}`;
}

export function dayLabelFull(key) {
  const [, m, d] = key.split('-').map(Number);
  return `${dayLabel(key)}.${pad(m)}`;
}

// проверка дня и интервала; возвращает текст ошибки или null
export function checkPickup(date, slot, minDays = 0, now = Date.now(), blocks = []) {
  const off = dayOffset(date, now);
  if (off === null) return 'Выберите день самовывоза';
  if (off < minDays) return minDays >= 2 ? `Этот торт готовим ${minDays} дня, выберите день позже` : 'Этот день уже недоступен';
  if (off >= minDays + DAYS_AHEAD) return 'Можно заказать только на ближайшие 7 дней';
  if (!SLOTS.includes(slot)) return 'Выберите время самовывоза';
  if (!slotAvailable(slot, off, now)) return 'Это время уже прошло, выберите другое';
  if (isBlocked(blocks, date, slot)) return 'На это время кондитерская не принимает заказы, выберите другое';
  return null;
}

export function price(cake, weight) {
  if (!cake.sold_by_weight) return cake.price;
  return Math.round(cake.price * weight);
}

export function allowedWeight(cake, weight) {
  if (!cake.sold_by_weight) return weight === null || weight === undefined;
  return WEIGHTS.includes(Number(weight));
}

export const money = (n) => `${Number(n).toLocaleString('ru-RU').replace(/\u00a0|\u202f/g, ' ')} ₸`;
export const kg = (w) => `${String(Number(w)).replace('.', ',')} кг`;
// «12 500 ₸ / кг» для весовых тортов, иначе просто цена
export const unitPrice = (cake) => (cake.sold_by_weight ? `${money(cake.price)} / кг` : money(cake.price));
// «1,5 кг × 12 500 ₸ = 18 750 ₸»
export const calcLine = (perKg, weight) => `${kg(weight)} × ${money(perKg)} = ${money(Math.round(perKg * weight))}`;

export function readyLabel(days) {
  if (!days) return 'В наличии';
  const n = Math.abs(days) % 100, n1 = n % 10;
  const word = n > 10 && n < 20 ? 'дней' : n1 === 1 ? 'день' : n1 >= 2 && n1 <= 4 ? 'дня' : 'дней';
  return `Под заказ · ${days} ${word}`;
}
export function cookHint(days) {
  return readyLabel(days).replace('Под заказ · ', 'Готовим ');
}

// --- телефон Казахстана: +7 7XX XXX XX XX ---
// из любого ввода получаем 10 местных цифр (без +7)
export function phoneLocalDigits(value) {
  const v = String(value || '').trim();
  let d = v.replace(/\D/g, '');
  if (v.startsWith('+7')) d = d.slice(1);
  else if (d.length === 11 && (d[0] === '8' || d[0] === '7')) d = d.slice(1);
  return d.slice(0, 10);
}

export function formatPhone(value) {
  const d = phoneLocalDigits(value);
  if (!d) return '';
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean);
  return '+7 ' + parts.join(' ');
}

export function normalizePhone(value) {
  const d = phoneLocalDigits(value);
  return /^7\d{9}$/.test(d) ? `+7${d}` : null;
}

export function cleanName(v) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= NAME_MAX ? s : null;
}

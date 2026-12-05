import { shopNow, dateKey, price, CUSTOM_MIN_DAYS } from '../../shared/rules.js';
import { PAYMENT } from '../../shared/config.js';

const PHOTOS = 'https://swjpwgnbuhygesvubzcb.supabase.co/storage/v1/object/public/cakes/demo/';

export const demoCakes = () =>
  [
    ['Шоколадный глянец', 'Муссовые', 12500, 0, true, 'chocolate_glaze', 'Бельгийский шоколад, бисквит брауни и хрустящий пралине под зеркальной глазурью.'],
    ['Ягодное облако', 'Муссовые', 11800, 0, true, 'berry_cloud', 'Лёгкий сливочный мусс с малиной и черникой, ванильный бисквит.'],
    ['Медовик', 'Бисквитные', 9800, 2, true, 'medovik', 'Тонкие медовые коржи и сметанный крем — как у бабушки, только аккуратнее.'],
    ['Фисташка-малина', 'Бисквитные', 13500, 2, true, 'pistachio', 'Фисташковый бисквит, малиновое конфи и крем на маскарпоне.'],
    ['Бенто клубничный', 'Бенто', 6500, 0, false, 'bento', 'Маленький торт на двоих, ~450 г. Клубника, ваниль, надпись по желанию.'],
    ['Ванильный мусс', 'Муссовые', 10500, 0, true, 'mousse_vanilla', 'Мусс на мадагаскарской ванили с прослойкой из карамели.'],
  ].map(([name, category, p, ready_days, sold_by_weight, photo, description], i) => ({
    id: i + 1,
    name, category, price: p, ready_days, sold_by_weight, description,
    photo_url: `${PHOTOS}${photo}.webp`,
    hidden: false, deleted: false, sort: (i + 1) * 10,
  }));

// ближайший день недели (0 — Вс … 6 — Сб) не раньше чем через minOffset дней, по времени Астаны
function nextWeekday(wd, minOffset, now) {
  const t = shopNow(now);
  for (let i = minOffset; i < minOffset + 7; i++) {
    const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + i));
    if (d.getUTCDay() === wd) return dateKey(d);
  }
}

const prepayOf = (sum) => Math.ceil((sum * PAYMENT.prepayPercent) / 100);

// Три заявки в разных статусах. tgUserId — кому слать уведомления «клиенту» (для демо — сам кондитер).
export function demoOrders(cakes, tgUserId, now = Date.now()) {
  const find = (name) => cakes.find((c) => c.name === name) || cakes.find((c) => c.sold_by_weight) || cakes[0];
  const choco = find('Шоколадный глянец');
  const medovik = find('Медовик');
  const iso = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();
  const base = (o) => ({
    tg_user_id: tgUserId, tg_username: null, tg_name: o.name, photo_path: null,
    final_price: null, prepay: null, client_paid_at: null, paid_at: null, reject_reason: null, ...o,
  });
  const medovikSum = price(medovik, 2);
  return [
    base({
      name: 'Айгерим', phone: '+77014821537', type: 'ready',
      cake_id: choco.id, cake_name: choco.name, weight: 1.5, price: price(choco, 1.5),
      wishes: 'Надпись «С днём рождения, мама!», без орехов',
      pickup_date: nextWeekday(5, 1, now), pickup_slot: '14:00–16:00', status: 'new',
    }),
    base({
      name: 'Данияр', phone: '+77757304419', type: 'ready',
      cake_id: medovik.id, cake_name: medovik.name, weight: 2, price: medovikSum,
      wishes: 'Надпись «С юбилеем, папа! 60»',
      pickup_date: nextWeekday(6, Math.max(medovik.ready_days || 0, 1), now), pickup_slot: '16:00–18:00',
      status: 'paid', final_price: medovikSum, prepay: prepayOf(medovikSum),
      client_paid_at: iso(180), paid_at: iso(170),
    }),
    base({
      name: 'Мадина', phone: '+77089126645', type: 'custom',
      cake_id: null, cake_name: 'Торт на заказ', weight: 3, price: null,
      wishes: 'Двухъярусный, белый крем-чиз, живые цветы (эустома), надпись «10 лет вместе»',
      pickup_date: dateKey(shopNow(now)), pickup_slot: '18:00–20:00',
      status: 'ready', final_price: 36000, prepay: prepayOf(36000),
      client_paid_at: iso(CUSTOM_MIN_DAYS * 24 * 60), paid_at: iso(CUSTOM_MIN_DAYS * 24 * 60 - 20),
    }),
  ];
}

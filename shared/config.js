// Данные кондитерской. Мини-апп берёт их отсюда, сервер — отсюда же,
// но любое поле можно переопределить переменной окружения (см. api/_lib/env.js).
export const SHOP = {
  name: 'Бисквит',
  city: 'Астана',
  address: 'ул. Кенесары 40',
  hours: '10:00–20:00',
  phone: '+7 700 000 00 00',
  twoGisUrl: 'https://2gis.kz/astana/search/%D0%9A%D0%B5%D0%BD%D0%B5%D1%81%D0%B0%D1%80%D1%8B%2040',
  logoUrl: '', // ссылка на картинку логотипа; пусто — круг с буквой «Б»
  customFromPrice: 9000, // «Торт на заказ»: ориентир цены за кг
};

export const PAYMENT = {
  prepayPercent: 50,
  kaspiPhone: '+7 700 000 00 00',
  kaspiName: 'Айгуль Б.',
};

export const fullAddress = (s = SHOP) =>
  s.address.toLowerCase().includes(s.city.toLowerCase()) ? s.address : `${s.city}, ${s.address}`;

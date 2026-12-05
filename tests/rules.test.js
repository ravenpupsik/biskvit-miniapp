import { describe, it, expect } from 'vitest';
import {
  price, pickupDays, checkPickup, slotAvailable, normalizePhone, formatPhone, cleanName, dayOffset, readyLabel, money,
  isBlocked, activeSlots, unitPrice, calcLine,
} from '../shared/rules.js';

// 2026-11-09 10:30 по Астане (UTC+5) = 05:30 UTC
const MORNING = Date.UTC(2026, 10, 9, 5, 30);
// 2026-11-09 19:45 по Астане
const EVENING = Date.UTC(2026, 10, 9, 14, 45);
// 2026-11-09 23:30 по Астане = уже 18:30 UTC того же дня; 00:30 по Астане 10.11 = 19:30 UTC 9.11
const AFTER_MIDNIGHT = Date.UTC(2026, 10, 9, 19, 30);

describe('цена', () => {
  it('линейно от веса', () => {
    const c = { price: 12500, sold_by_weight: true };
    expect([1, 1.5, 2].map((w) => price(c, w))).toEqual([12500, 18750, 25000]);
    expect(price({ price: 9800, sold_by_weight: true }, 1.5)).toBe(14700);
  });
  it('бенто — одна цена', () => {
    expect(price({ price: 6500, sold_by_weight: false }, 2)).toBe(6500);
  });
  it('формат', () => {
    expect(money(18750)).toBe('18 750 ₸');
    expect(readyLabel(0)).toBe('В наличии');
    expect(readyLabel(2)).toBe('Под заказ · 2 дня');
    expect(readyLabel(5)).toBe('Под заказ · 5 дней');
    expect(unitPrice({ price: 12500, sold_by_weight: true })).toBe('12 500 ₸ / кг');
    expect(unitPrice({ price: 6500, sold_by_weight: false })).toBe('6 500 ₸');
    expect(calcLine(12500, 1.5)).toBe('1,5 кг × 12 500 ₸ = 18 750 ₸');
  });
});

describe('дни и интервалы (UTC+5)', () => {
  it('7 дней, подписи', () => {
    const d = pickupDays(0, MORNING);
    expect(d).toHaveLength(7);
    expect(d.map((x) => x.label).slice(0, 4)).toEqual(['Сегодня', 'Завтра', 'Ср 11', 'Чт 12']);
    expect(d[0].key).toBe('2026-11-09');
  });
  it('под заказ 2 дня: список начинается с первого доступного дня', () => {
    const d = pickupDays(2, MORNING);
    expect(d).toHaveLength(7);
    expect(d[0]).toMatchObject({ key: '2026-11-11', label: 'Ср 11', offset: 2 });
    expect(d.some((x) => x.label === 'Сегодня' || x.label === 'Завтра')).toBe(false);
    expect(checkPickup('2026-11-10', '12:00–14:00', 2, MORNING)).toMatch(/2 дня/);
    expect(checkPickup('2026-11-11', '12:00–14:00', 2, MORNING)).toBeNull();
    expect(checkPickup('2026-11-17', '12:00–14:00', 2, MORNING)).toBeNull(); // последний день окна
  });
  it('прошедшие интервалы сегодня', () => {
    expect(slotAvailable('12:00–14:00', 0, MORNING)).toBe(true);
    expect(slotAvailable('18:00–20:00', 0, EVENING)).toBe(false);
    expect(slotAvailable('12:00–14:00', 1, EVENING)).toBe(true);
    expect(pickupDays(0, EVENING)[0].label).toBe('Завтра'); // вечером «Сегодня» уже нельзя — его нет в списке
    expect(checkPickup('2026-11-09', '18:00–20:00', 0, EVENING)).toMatch(/прошло/);
  });
  it('закрытые кондитером дни и интервалы', () => {
    const blocks = [
      { day: '2026-11-10', slot: '*' }, // выходной
      { day: '*', slot: '18:00–20:00' }, // каждый день
      { day: '2026-11-11', slot: '12:00–14:00' },
    ];
    expect(isBlocked(blocks, '2026-11-10', '14:00–16:00')).toBe(true);
    expect(isBlocked(blocks, '2026-11-12', '18:00–20:00')).toBe(true);
    expect(isBlocked(blocks, '2026-11-12', '12:00–14:00')).toBe(false);
    expect(activeSlots(blocks)).not.toContain('18:00–20:00');
    expect(pickupDays(0, MORNING, blocks).map((x) => x.key)).not.toContain('2026-11-10');
    expect(checkPickup('2026-11-11', '12:00–14:00', 0, MORNING, blocks)).toMatch(/не принимает/);
    expect(checkPickup('2026-11-11', '14:00–16:00', 0, MORNING, blocks)).toBeNull();
  });
  it('после полуночи по Астане «сегодня» уже 10-е', () => {
    expect(dayOffset('2026-11-10', AFTER_MIDNIGHT)).toBe(0);
    expect(checkPickup('2026-11-09', '12:00–14:00', 0, AFTER_MIDNIGHT)).not.toBeNull();
  });
  it('границы', () => {
    expect(checkPickup('2026-11-16', '12:00–14:00', 0, MORNING)).toMatch(/7 дней/);
    expect(checkPickup('2026-11-15', '12:00–14:00', 0, MORNING)).toBeNull();
    expect(checkPickup('2026-02-30', '12:00–14:00', 0, MORNING)).not.toBeNull();
    expect(checkPickup('2026-11-12', '10:00–12:00', 0, MORNING)).toMatch(/время/);
  });
});

describe('телефон и имя', () => {
  it('маска', () => {
    expect(formatPhone('7')).toBe('+7 7');
    expect(formatPhone('+7 70')).toBe('+7 70');
    expect(formatPhone('7001234567')).toBe('+7 700 123 45 67');
    expect(formatPhone('87001234567')).toBe('+7 700 123 45 67');
    expect(formatPhone('+7 (700) 123-45-67')).toBe('+7 700 123 45 67');
    expect(formatPhone('+7 ')).toBe('');
  });
  it('проверка', () => {
    expect(normalizePhone('+7 700 123 45 67')).toBe('+77001234567');
    expect(normalizePhone('+7 700 123 45 6')).toBeNull();
    expect(normalizePhone('+7 900 123 45 67')).toBeNull(); // не казахстанский мобильный
    expect(normalizePhone('')).toBeNull();
  });
  it('имя', () => {
    expect(cleanName('  Айгерим ')).toBe('Айгерим');
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('a'.repeat(41))).toBeNull();
  });
});

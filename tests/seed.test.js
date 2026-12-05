import { describe, it, expect } from 'vitest';
import { demoCakes, demoOrders } from '../api/_lib/seed.js';
import { dayLabelFull } from '../shared/rules.js';

// Сб 5.12.2026, 11:00 по Астане
const NOW = Date.UTC(2026, 11, 5, 6, 0);

describe('демо-заявки', () => {
  const orders = demoOrders(demoCakes(), 1, NOW);

  it('три заявки в разных статусах, без заглушек', () => {
    expect(orders.map((o) => o.status)).toEqual(['new', 'paid', 'ready']);
    expect(orders).toHaveLength(3);
    for (const o of orders) {
      expect(o.phone).not.toMatch(/000/);
      expect(`${o.name} ${o.wishes}`).not.toMatch(/здх/i);
      expect(o.phone).toMatch(/^\+7\d{10}$/);
    }
  });

  it('Айгерим — шоколадный глянец на ближайшую пятницу', () => {
    expect(orders[0]).toMatchObject({
      name: 'Айгерим',
      cake_name: 'Шоколадный глянец',
      weight: 1.5,
      pickup_slot: '14:00–16:00',
      phone: '+77014821537',
    });
    expect(orders[0].wishes).toMatch(/С днём рождения, мама/);
    expect(orders[0].pickup_date).toBe('2026-12-11');
    expect(dayLabelFull(orders[0].pickup_date)).toBe('Пт 11.12');
    expect(orders[0].price).toBe(18750);
  });
});

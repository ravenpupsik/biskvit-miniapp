// Очищает заявки и записывает 3 демо-заказа в разных статусах.
// Supabase: npm run seed (нужны SUPABASE_URL и SUPABASE_SECRET_KEY в .env.local).
// Без ключей каталог и эти же заявки и так поднимаются в памяти при npm run dev.
import { readFileSync, existsSync } from 'node:fs';
import { demoCakes, demoOrders } from '../api/_lib/seed.js';
import { dayLabelFull, money } from '../shared/rules.js';

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const line = (o) =>
  `${o.status.padEnd(8)} ${o.name}, ${o.cake_name} ${o.weight ? String(o.weight).replace('.', ',') + ' кг' : ''}, ${dayLabelFull(o.pickup_date)} ${o.pickup_slot}, ${o.phone}${o.final_price ? ', ' + money(o.final_price) : ''}`;

if (!process.env.SUPABASE_SECRET_KEY) {
  const orders = demoOrders(demoCakes(), Number(process.env.ADMIN_ID) || 1);
  console.log('Ключа Supabase нет — в базу ничего не пишу.');
  console.log('Локальный npm run dev уже поднимает эти заявки в памяти (перезапуск сервера их обновляет):\n');
  for (const o of orders) console.log(' · ' + line(o).trim());
  process.exit(0);
}

const { getStore } = await import('../api/_lib/store.js');
const store = getStore();
const cakes = await store.listCakes();
if (!cakes.length) {
  console.error('В каталоге нет товаров. Сначала добавьте торты (бот /add или таблица cakes), затем снова npm run seed.');
  process.exit(1);
}
const removed = await store.clearOrders();
const adminId = Number(process.env.ADMIN_ID) || 1;
const created = [];
for (const row of demoOrders(cakes, adminId)) created.push(await store.insertOrder(row));
console.log(`Удалено заявок: ${removed}. Создано: ${created.length}.\n`);
for (const o of created) console.log(` · №${o.id}  ${line(o).trim()}`);

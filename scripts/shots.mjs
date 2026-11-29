// Скриншоты 390×844 (2×) тёмной и светлой темы вне Telegram (заглушка MainButton)
import { chromium } from 'playwright-core';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = new URL('../shots/', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

async function page(theme) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  p.on('dialog', (d) => { console.log('dialog', d.message()); d.dismiss(); });
  await p.route('**/api/order', (r) => r.fulfill({ json: { id: 2847, price: 9800, address: 'Астана, ул. Кенесары 40' } }));
  await p.goto(`${BASE}/?theme=${theme}`);
  await p.waitForSelector('.tile img');
  await p.waitForFunction(() => [...document.images].slice(0, 4).every((i) => i.complete && i.naturalWidth));
  return p;
}
const shot = (p, name) => p.screenshot({ path: OUT + name });
const waitImgs = (p) => p.waitForFunction(() => [...document.images].every((i) => i.complete));

for (const theme of ['dark', 'light']) {
  const p = await page(theme);
  await shot(p, `01_catalog_${theme}.png`);
  await p.click('.tile:has-text("Шоколадный глянец")');
  await p.click('.chip:has-text("1.5 кг")');
  await waitImgs(p);
  await shot(p, `02_card_${theme}.png`);
  await p.keyboard.press('Escape');
  await p.click('.tile:has-text("Медовик")');
  await p.click('.stub-mb button');
  const enabledBefore = await p.isEnabled('.stub-mb button');
  await p.click('.chip:not([disabled]) >> nth=0'); // первый доступный день
  await p.click('.chip:has-text("16:00–18:00")');
  await p.fill('input[placeholder="Как к вам обращаться"]', 'Айгерим');
  await p.locator('input[type=tel]').pressSequentially('7001234567');
  await p.fill('textarea', 'Надпись «С днём рождения»\nбез орехов');
  await waitImgs(p);
  console.log(theme, 'button enabled before/after:', enabledBefore, await p.isEnabled('.stub-mb button'), 'phone:', await p.inputValue('input[type=tel]'));
  await shot(p, `03_order_${theme}.png`);
  await p.click('.stub-mb button');
  await p.waitForSelector('.success');
  await shot(p, `04_success_${theme}.png`);
  await p.click('.stub-mb button');
  await p.click('.tab:has-text("Торт на заказ")');
  await shot(p, `06_custom_${theme}.png`);
  await p.click('.tab:has-text("Каталог")');
  await p.click('.chip:has-text("Бенто")');
  await p.click('.tile:has-text("Бенто")');
  await waitImgs(p);
  await shot(p, `07_bento_${theme}.png`);
  await p.context().close();
}
await browser.close();

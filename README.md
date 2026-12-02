# «Бисквит» — Telegram Mini App кондитерской (демо)

Каталог тортов, карточка с выбором веса, оформление заявки на самовывоз и «Торт на заказ».
Заявки сохраняются в Supabase и приходят кондитеру в Telegram с кнопками
«Принять / Отклонить → Готов → Выдан», клиенту бот присылает статус.

Стек: Vite + React (мини-апп), функции Vercel в `/api` (Node), grammY (бот на вебхуке), Supabase (база и фото).

## Структура

```
index.html            подключает telegram-web-app.js
src/
  App.jsx             все экраны: Каталог, Торт на заказ, Карточка, Оформление, Заявка отправлена
  buttons.jsx         родные MainButton и BackButton Telegram (+ заглушка вне Telegram)
  tg.js               тема (тёмная/светлая по colorScheme), цвета шапки и фона
  api.js              каталог из Supabase (публичный ключ), отправка заявки, загрузка фото
  styles.css          палитры и размеры по ТЗ
shared/rules.js       общие правила для клиента и сервера: цена от веса, дни, интервалы (UTC+5), телефон
api/
  order.js            POST /api/order — проверка подписи Telegram, перепроверка заявки и цены, запись, сообщение кондитеру
  upload.js           POST /api/upload — фото-пример в приватный бакет references/<tg_id>/<uuid>.jpg
  bot.js              POST /api/bot — вебхук бота (секрет в заголовке X-Telegram-Bot-Api-Secret-Token)
  setup.js            GET  /api/setup?key=WEBHOOK_SECRET — регистрирует вебхук, кнопку меню и команды
  _lib/               общий код сервера (не отдельные функции)
tests/                vitest: подпись initData, цена, дни/интервалы, телефон, бот на поддельном API
scripts/shots.mjs     скриншоты 390×844 в shots/ (нужен Chrome)
```

## Как кондитер добавляет торт (Supabase → Table Editor → `cakes` → Insert row)

1. Загрузить квадратное фото (лучше WebP или JPG ~800×800): **Storage → бакет `cakes` → Upload**,
   затем у файла **Get URL** и скопировать ссылку.
2. В таблице `cakes` нажать **Insert → Insert row** и заполнить:

| Колонка | Что писать |
|---|---|
| `name` | Название, например «Медовик» |
| `description` | 1–2 предложения для карточки |
| `price` | Цена в тенге **за 1 кг** (для бенто — за весь торт) |
| `category` | Ровно одно из: `Бисквитные`, `Муссовые`, `Бенто` |
| `ready_days` | `0` — «В наличии», `2` — «Под заказ · 2 дня» (клиент не сможет выбрать сегодня и завтра) |
| `sold_by_weight` | `true` — выбор 1 / 1.5 / 2 кг, `false` — одна цена без веса |
| `photo_url` | Ссылка на фото из шага 1 |
| `hidden` | `false` — виден в каталоге, `true` — скрыт |
| `sort` | Порядок: чем меньше, тем выше |

`id` и `created_at` заполняются сами. Подсказки к колонкам видны прямо в Table Editor.
Скрыть или вернуть торт можно и в боте командой `/cakes`.

## Переменные окружения (Vercel → Settings → Environment Variables)

| Имя | Что это |
|---|---|
| `BOT_TOKEN` | **секрет**, токен бота из @BotFather |
| `SUPABASE_SECRET_KEY` | **секрет**, Supabase → Project Settings → API Keys → Secret key (`sb_secret_…`) или legacy `service_role` |
| `SUPABASE_URL`, `VITE_SUPABASE_URL` | адрес проекта Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | публичный ключ (`sb_publishable_…`), им мини-апп читает каталог |
| `ADMIN_ID` | Telegram ID кондитера, куда приходят заявки |
| `WEBHOOK_SECRET` | секрет вебхука и ключ для `/api/setup` |
| `APP_URL` | адрес мини-аппа, например `https://biskvit-miniapp.vercel.app` |
| `SHOP_ADDRESS`, `SHOP_PHONE` | адрес самовывоза и телефон (WhatsApp) кондитерской |

После изменения переменных нужен **Redeploy**. Затем один раз открыть
`APP_URL/api/setup?key=WEBHOOK_SECRET` — бот получит вебхук, кнопку меню «Магазин» и команды.

## Запуск на своём компьютере

```bash
npm install
cp .env.example .env.local     # заполнить VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                    # http://localhost:5173 — вне Telegram нижняя кнопка рисуется в странице
npm run dev -- --host          # открыть с телефона в той же сети
npm test                       # тесты
```

Тема вне Telegram: `?theme=light` или `?theme=dark`. Отправка заявки работает только внутри Telegram
(серверу нужна подпись initData). Для проверки в Telegram мини-апп должен быть по HTTPS, проще всего — на Vercel.

## Правила (shared/rules.js)

- Цена = цена за кг × вес (1 / 1.5 / 2 кг); у тортов с `sold_by_weight = false` одна цена.
- Самовывоз: 7 дней вперёд, интервалы 12–14, 14–16, 16–18, 18–20. Время Астаны (UTC+5).
  Сегодняшние интервалы, которые уже начались, недоступны. Для «Под заказ · 2 дня» и «Торта на заказ» — не раньше чем через 2 дня.
- Телефон: только казахстанский мобильный `+7 7XX XXX XX XX`. Имя 1–40 символов, пожелания до 500.
- Сервер всё перепроверяет сам и цену берёт из базы, а не из запроса.
